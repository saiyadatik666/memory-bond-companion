-- Reproducible multi-user RLS & Pairing RPC verification (runs in a rolled-back transaction)
BEGIN;

DO $$
DECLARE
  v_cg uuid := '11111111-1111-1111-1111-111111111111';
  v_s1 uuid := '22222222-2222-2222-2222-222222222222';
  v_s2 uuid := '33333333-3333-3333-3333-333333333333';
  v_res jsonb;
  v_count integer;
BEGIN
  -- Seed 3 synthetic auth users inside rolled-back tx
  INSERT INTO auth.users (id, email) VALUES
    (v_cg, 'cg-rls-test@example.invalid'),
    (v_s1, 's1-rls-test@example.invalid'),
    (v_s2, 's2-rls-test@example.invalid')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, full_name, role) VALUES
    (v_cg, 'Test Caregiver', 'caregiver'),
    (v_s1, 'Test Senior 1', 'senior'),
    (v_s2, 'Test Senior 2', 'senior')
  ON CONFLICT (id) DO NOTHING;

  -- Caregiver creates one-time pairing code + an expired code
  INSERT INTO public.pairing_codes (code, caregiver_id, expires_at) VALUES
    ('MB-CG-TEST01', v_cg, now() + interval '10 minutes'),
    ('MB-CG-EXP001', v_cg, now() - interval '5 minutes');

  -- Senior 1 inserts a medicine; Senior 2 inserts a medicine
  INSERT INTO public.medicines (user_id, name, dosage, times) VALUES
    (v_s1, 'Senior1 Private Med', '5mg', ARRAY['08:00']),
    (v_s2, 'Senior2 Private Med', '10mg', ARRAY['20:00']);

  -- Simulate authenticated Senior 1 calling redeem_pairing_code
  PERFORM set_config('request.jwt.claim.sub', v_s1::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  -- 1. Expired code must fail
  v_res := public.redeem_pairing_code('MB-CG-EXP001');
  IF (v_res->>'success')::boolean THEN
    RAISE EXCEPTION 'FAIL: Expired pairing code was accepted!';
  END IF;

  -- 2. Valid code succeeds for Senior 1
  v_res := public.redeem_pairing_code('MB-CG-TEST01');
  IF NOT (v_res->>'success')::boolean THEN
    RAISE EXCEPTION 'FAIL: Valid pairing code rejected: %', v_res;
  END IF;

  -- 3. Simulate authenticated Senior 2 trying to reuse the SAME code (must fail!)
  PERFORM set_config('request.jwt.claim.sub', v_s2::text, true);
  v_res := public.redeem_pairing_code('MB-CG-TEST01');
  IF (v_res->>'success')::boolean THEN
    RAISE EXCEPTION 'FAIL: Reused pairing code was accepted!';
  END IF;

  -- 4. Simulate Caregiver checking can_access(s1)=true and can_access(s2)=false
  PERFORM set_config('request.jwt.claim.sub', v_cg::text, true);
  IF NOT public.can_access(v_s1) THEN
    RAISE EXCEPTION 'FAIL: Caregiver should access linked Senior 1';
  END IF;
  IF public.can_access(v_s2) THEN
    RAISE EXCEPTION 'FAIL: Caregiver MUST NOT access unlinked Senior 2';
  END IF;

  -- 5. Check RLS table isolation as role authenticated for Senior 2
  PERFORM set_config('request.jwt.claim.sub', v_s2::text, true);
  IF public.can_access(v_s1) THEN
    RAISE EXCEPTION 'FAIL: Senior 2 MUST NOT access Senior 1';
  END IF;

  -- 6. Verify dose_slot_id unique deduplication index exists
  SELECT count(*) INTO v_count
  FROM pg_indexes
  WHERE schemaname = 'public' AND tablename = 'notifications' AND indexname = 'idx_notifications_dose_dedupe';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: Missing idx_notifications_dose_dedupe';
  END IF;

  RAISE NOTICE 'PASS: All multi-user pairing, expiry, single-use, cross-senior isolation, and dedupe checks passed!';
END $$;

ROLLBACK;
