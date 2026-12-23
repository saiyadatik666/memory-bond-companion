-- ============================================================================
-- MEMORY BOND — MIGRATION 0003: REVOKE ANON EXECUTE ON SECURITY DEFINER RPCS
-- Addresses Supabase advisor warning `0028_anon_security_definer_function_executable`
-- and cleans up duplicate permissive DELETE policy on `caregiver_links`.
-- ============================================================================

REVOKE EXECUTE ON FUNCTION public.can_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access(uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.redeem_pairing_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_pairing_code(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "links delete own" ON public.caregiver_links;
