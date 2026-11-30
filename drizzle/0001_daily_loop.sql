-- ============================================================================
-- EsportBos Daily Loop, Energy, Meal Schedule & Consumables Migration
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS energy double precision NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS max_energy integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS last_energy_tick_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS last_meal_checked_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS last_training_date text,
  ADD COLUMN IF NOT EXISTS last_training_penalty_date text,
  ADD COLUMN IF NOT EXISTS active_buffs jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tactics_locked_until timestamptz,
  ADD COLUMN IF NOT EXISTS pending_skill_delta integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.player_inventory (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES public.profiles(uid),
  item_id text NOT NULL,
  category text NOT NULL,
  quantity integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_player_inventory_user_id ON public.player_inventory(user_id);

CREATE TABLE IF NOT EXISTS public.daily_logs (
  seq serial PRIMARY KEY,
  id text NOT NULL UNIQUE,
  user_id text NOT NULL REFERENCES public.profiles(uid),
  london_date text NOT NULL,
  slot_hour integer,
  event_type text NOT NULL,
  energy_delta double precision NOT NULL DEFAULT 0,
  skill_delta integer NOT NULL DEFAULT 0,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date ON public.daily_logs(user_id, london_date);
