-- ============================================================================
-- MEMORY BOND — MIGRATION 0002: SERVER-SIDE PAIRING, REALTIME & LOCATION CONSENT
-- Apply to Supabase project yusljlvaoxsotdbzzhfi before enabling live multi-device sync.
-- ============================================================================

-- 1. One-time expiring pairing codes (never accept a code solely by format)
CREATE TABLE IF NOT EXISTS public.pairing_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  caregiver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  relationship text DEFAULT 'Family Caregiver',
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  used_at timestamptz,
  used_by_senior_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pairing_codes ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pairing_codes TO authenticated;
GRANT ALL ON public.pairing_codes TO service_role;

DROP POLICY IF EXISTS "caregiver manages own pairing codes" ON public.pairing_codes;
CREATE POLICY "caregiver manages own pairing codes" ON public.pairing_codes
  FOR ALL TO authenticated
  USING (caregiver_id = auth.uid())
  WITH CHECK (caregiver_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_pairing_codes_lookup
  ON public.pairing_codes (code, expires_at, used_at, revoked_at);

-- Atomic server-side redemption RPC (enforces expiration, single-use, revocation & consent)
CREATE OR REPLACE FUNCTION public.redeem_pairing_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_senior uuid := auth.uid();
  v_row public.pairing_codes%ROWTYPE;
BEGIN
  IF v_senior IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  SELECT * INTO v_row
  FROM public.pairing_codes
  WHERE upper(code) = upper(trim(p_code))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pairing code not found.');
  END IF;

  IF v_row.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pairing code has been revoked.');
  END IF;

  IF v_row.used_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pairing code has already been used.');
  END IF;

  IF v_row.expires_at < now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pairing code has expired.');
  END IF;

  IF v_row.caregiver_id = v_senior THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot pair an account with itself.');
  END IF;

  UPDATE public.pairing_codes
  SET used_at = now(), used_by_senior_id = v_senior
  WHERE id = v_row.id;

  INSERT INTO public.caregiver_links (senior_id, caregiver_id, status)
  VALUES (v_senior, v_row.caregiver_id, 'accepted')
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object(
    'success', true,
    'caregiver_id', v_row.caregiver_id,
    'senior_id', v_senior
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.redeem_pairing_code(text) TO authenticated;

-- Allow caregiver or senior to revoke an existing link
DROP POLICY IF EXISTS "links delete by either party" ON public.caregiver_links;
CREATE POLICY "links delete by either party" ON public.caregiver_links
  FOR DELETE TO authenticated
  USING (senior_id = auth.uid() OR caregiver_id = auth.uid());

-- 2. Delivery receipt & unique dose slot columns on notifications
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS acknowledged_at timestamptz,
  ADD COLUMN IF NOT EXISTS dose_slot_id text;

-- 2b. Appointment completion tracking (idempotent)
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'scheduled',
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dose_dedupe
  ON public.notifications (user_id, dose_slot_id)
  WHERE dose_slot_id IS NOT NULL;

-- 3. Consent-based live location sharing (explicit opt-in, stop sharing, accuracy & timestamp)
CREATE TABLE IF NOT EXISTS public.location_shares (
  senior_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  consent_granted boolean NOT NULL DEFAULT false,
  sharing_active boolean NOT NULL DEFAULT false,
  latitude double precision,
  longitude double precision,
  accuracy_m double precision,
  safe_zone_lat double precision,
  safe_zone_lng double precision,
  safe_zone_radius_m integer,
  recorded_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.location_shares ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.location_shares TO authenticated;
GRANT ALL ON public.location_shares TO service_role;

DROP POLICY IF EXISTS "senior manages own location share" ON public.location_shares;
CREATE POLICY "senior manages own location share" ON public.location_shares
  FOR ALL TO authenticated
  USING (senior_id = auth.uid())
  WITH CHECK (senior_id = auth.uid());

DROP POLICY IF EXISTS "authorized caregiver reads active location share" ON public.location_shares;
CREATE POLICY "authorized caregiver reads active location share" ON public.location_shares
  FOR SELECT TO authenticated
  USING (
    consent_granted = true
    AND sharing_active = true
    AND public.can_access(senior_id)
  );

-- 3b. Web Push Subscriptions (no secrets stored client-side; server scheduler reads via service_role)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text UNIQUE NOT NULL,
  p256dh text NOT NULL,
  auth_key text NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  user_agent text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

DROP POLICY IF EXISTS "user manages own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "user manages own push subscriptions" ON public.push_subscriptions
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 4. Enable Supabase Realtime publication for two-way live sync
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'caregiver_links',
    'medicines',
    'medicine_logs',
    'reminders',
    'daily_routines',
    'appointments',
    'emergency_contacts',
    'memory_cues',
    'memory_journal',
    'game_sessions',
    'notifications',
    'sos_events',
    'location_shares'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END $$;
