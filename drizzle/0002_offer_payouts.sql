CREATE TABLE IF NOT EXISTS "offer_payouts" (
  "id" text PRIMARY KEY NOT NULL,
  "tx_id" text NOT NULL UNIQUE,
  "user_id" text NOT NULL REFERENCES "profiles"("uid"),
  "player_name" text DEFAULT 'Manager' NOT NULL,
  "avatar_url" text,
  "country" text DEFAULT 'ID',
  "network" text DEFAULT 'TheoremReach' NOT NULL,
  "currency" double precision DEFAULT 0 NOT NULL,
  "offer_id" text,
  "offer_name" text DEFAULT 'Survey' NOT NULL,
  "placement_id" text,
  "amount" double precision DEFAULT 0 NOT NULL,
  "payout" double precision DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'complete' NOT NULL,
  "reversed" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reversed_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "idx_offer_payouts_created_at" ON "offer_payouts" ("created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_offer_payouts_user_id" ON "offer_payouts" ("user_id");
