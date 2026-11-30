-- ============================================================================
-- EsportBos Supabase Row Level Security (RLS) - Strict Admin Protection
-- Hanya 3 email admin resmi yang diizinkan melakukan UPDATE / DELETE
-- pada tabel penting (profiles, ledger, withdraw_queue, dan tabel sistem).
-- ============================================================================

-- 1. Fungsi helper pengecekan 3 email admin resmi dari JWT Supabase Auth
CREATE OR REPLACE FUNCTION public.is_esportbos_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    LOWER(COALESCE(auth.jwt() ->> 'email', '')) = ANY (ARRAY[
      'muhammadgazali75@gmail.com',
      'angriyani1977@gmail.com',
      'm.gazali1975@gmail.com'
    ])
    AND COALESCE((auth.jwt() ->> 'email_verified')::boolean, false) = true;
$$;

-- 2. Aktifkan RLS pada semua tabel inti
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdraw_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topup_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_earnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_auctions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_logs ENABLE ROW LEVEL SECURITY;

-- 3. Bersihkan policy lama (idempotent)
DROP POLICY IF EXISTS profiles_select_owner_or_admin ON public.profiles;
DROP POLICY IF EXISTS profiles_insert_admin_only ON public.profiles;
DROP POLICY IF EXISTS profiles_update_admin_only ON public.profiles;
DROP POLICY IF EXISTS profiles_delete_admin_only ON public.profiles;

DROP POLICY IF EXISTS ledger_select_owner_or_admin ON public.ledger;
DROP POLICY IF EXISTS ledger_insert_admin_only ON public.ledger;
DROP POLICY IF EXISTS ledger_update_admin_only ON public.ledger;
DROP POLICY IF EXISTS ledger_delete_admin_only ON public.ledger;

DROP POLICY IF EXISTS withdraw_select_owner_or_admin ON public.withdraw_queue;
DROP POLICY IF EXISTS withdraw_insert_admin_only ON public.withdraw_queue;
DROP POLICY IF EXISTS withdraw_update_admin_only ON public.withdraw_queue;
DROP POLICY IF EXISTS withdraw_delete_admin_only ON public.withdraw_queue;

DROP POLICY IF EXISTS matches_select_owner_or_admin ON public.matches;
DROP POLICY IF EXISTS matches_insert_admin_only ON public.matches;
DROP POLICY IF EXISTS matches_update_admin_only ON public.matches;
DROP POLICY IF EXISTS matches_delete_admin_only ON public.matches;

DROP POLICY IF EXISTS topup_select_owner_or_admin ON public.topup_requests;
DROP POLICY IF EXISTS topup_insert_admin_only ON public.topup_requests;
DROP POLICY IF EXISTS topup_update_admin_only ON public.topup_requests;
DROP POLICY IF EXISTS topup_delete_admin_only ON public.topup_requests;

DROP POLICY IF EXISTS security_events_admin_all ON public.security_events;
DROP POLICY IF EXISTS referral_earnings_select_party_or_admin ON public.referral_earnings;
DROP POLICY IF EXISTS referral_earnings_write_admin_only ON public.referral_earnings;
DROP POLICY IF EXISTS referral_auctions_select_signed_in ON public.referral_auctions;
DROP POLICY IF EXISTS referral_auctions_write_admin_only ON public.referral_auctions;
DROP POLICY IF EXISTS player_inventory_select_owner_or_admin ON public.player_inventory;
DROP POLICY IF EXISTS player_inventory_write_admin_only ON public.player_inventory;
DROP POLICY IF EXISTS daily_logs_select_owner_or_admin ON public.daily_logs;
DROP POLICY IF EXISTS daily_logs_write_admin_only ON public.daily_logs;

-- 4. Policy tabel PROFILES (UPDATE & DELETE eksklusif 3 email admin)
CREATE POLICY profiles_select_owner_or_admin
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid()::text = uid OR public.is_esportbos_admin());

CREATE POLICY profiles_insert_admin_only
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY profiles_update_admin_only
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY profiles_delete_admin_only
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_esportbos_admin());

-- 5. Policy tabel LEDGER (UPDATE & DELETE eksklusif 3 email admin)
CREATE POLICY ledger_select_owner_or_admin
  ON public.ledger FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id OR public.is_esportbos_admin());

CREATE POLICY ledger_insert_admin_only
  ON public.ledger FOR INSERT
  TO authenticated
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY ledger_update_admin_only
  ON public.ledger FOR UPDATE
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY ledger_delete_admin_only
  ON public.ledger FOR DELETE
  TO authenticated
  USING (public.is_esportbos_admin());

-- 6. Policy tabel WITHDRAW_QUEUE (UPDATE & DELETE eksklusif 3 email admin)
CREATE POLICY withdraw_select_owner_or_admin
  ON public.withdraw_queue FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id OR public.is_esportbos_admin());

CREATE POLICY withdraw_insert_admin_only
  ON public.withdraw_queue FOR INSERT
  TO authenticated
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY withdraw_update_admin_only
  ON public.withdraw_queue FOR UPDATE
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY withdraw_delete_admin_only
  ON public.withdraw_queue FOR DELETE
  TO authenticated
  USING (public.is_esportbos_admin());

-- 7. Policy tabel pendukung lainnya (matches, topup_requests, security_events, referral)
CREATE POLICY matches_select_owner_or_admin
  ON public.matches FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id OR public.is_esportbos_admin());

CREATE POLICY matches_insert_admin_only
  ON public.matches FOR INSERT
  TO authenticated
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY matches_update_admin_only
  ON public.matches FOR UPDATE
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY matches_delete_admin_only
  ON public.matches FOR DELETE
  TO authenticated
  USING (public.is_esportbos_admin());

CREATE POLICY topup_select_owner_or_admin
  ON public.topup_requests FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id OR public.is_esportbos_admin());

CREATE POLICY topup_insert_admin_only
  ON public.topup_requests FOR INSERT
  TO authenticated
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY topup_update_admin_only
  ON public.topup_requests FOR UPDATE
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY topup_delete_admin_only
  ON public.topup_requests FOR DELETE
  TO authenticated
  USING (public.is_esportbos_admin());

CREATE POLICY security_events_admin_all
  ON public.security_events FOR ALL
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY referral_earnings_select_party_or_admin
  ON public.referral_earnings FOR SELECT
  TO authenticated
  USING (auth.uid()::text = upline_uid OR auth.uid()::text = downline_uid OR public.is_esportbos_admin());

CREATE POLICY referral_earnings_write_admin_only
  ON public.referral_earnings FOR ALL
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY referral_auctions_select_signed_in
  ON public.referral_auctions FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY referral_auctions_write_admin_only
  ON public.referral_auctions FOR ALL
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY player_inventory_select_owner_or_admin
  ON public.player_inventory FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id OR public.is_esportbos_admin());

CREATE POLICY player_inventory_write_admin_only
  ON public.player_inventory FOR ALL
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

CREATE POLICY daily_logs_select_owner_or_admin
  ON public.daily_logs FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id OR public.is_esportbos_admin());

CREATE POLICY daily_logs_write_admin_only
  ON public.daily_logs FOR ALL
  TO authenticated
  USING (public.is_esportbos_admin())
  WITH CHECK (public.is_esportbos_admin());

