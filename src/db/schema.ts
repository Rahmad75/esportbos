import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull(),
  diamond: doublePrecision('diamond').notNull().default(0),
  gold: doublePrecision('gold').notNull().default(0),
  currency: doublePrecision('currency').notNull().default(0),
  dailyMatches: integer('daily_matches').notNull().default(0),
  lastMatchDate: text('last_match_date'),
  lastMatchTimestamp: timestamp('last_match_timestamp', { withTimezone: true }),
  totalMatches: integer('total_matches').notNull().default(0),
  lastWeeklyClaimAt: timestamp('last_weekly_claim_at', { withTimezone: true }),
  lastWeeklyWeekKey: text('last_weekly_week_key'),
  lastWeeklyLondonDate: text('last_weekly_london_date'),
  activeWithdrawId: text('active_withdraw_id'),
  lastWithdrawAt: timestamp('last_withdraw_at', { withTimezone: true }),
  kycVerified: boolean('kyc_verified').notNull().default(false),
  kycStatus: text('kyc_status').notNull().default('unverified'),
  kycSubmittedAt: timestamp('kyc_submitted_at', { withTimezone: true }),
  kycVerifiedAt: timestamp('kyc_verified_at', { withTimezone: true }),
  kycIdentityHash: text('kyc_identity_hash'),
  kycData: jsonb('kyc_data'),
  referralCode: text('referral_code').unique(),
  referredBy: text('referred_by'),
  referralStatus: text('referral_status').notNull().default('NONE'),
  referralBoundAt: timestamp('referral_bound_at', { withTimezone: true }),
  referralTenureExpiresAt: timestamp('referral_tenure_expires_at', { withTimezone: true }),
  referralCommissionMatches: integer('referral_commission_matches').notNull().default(0),
  referralTotalMatches: integer('referral_total_matches').notNull().default(0),
  lastUplineUid: text('last_upline_uid'),
  energy: doublePrecision('energy').notNull().default(100),
  maxEnergy: integer('max_energy').notNull().default(100),
  lastEnergyTickAt: timestamp('last_energy_tick_at', { withTimezone: true }).defaultNow().notNull(),
  lastMealCheckedAt: timestamp('last_meal_checked_at', { withTimezone: true }).defaultNow().notNull(),
  lastTrainingDate: text('last_training_date'),
  lastTrainingPenaltyDate: text('last_training_penalty_date'),
  activeBuffs: jsonb('active_buffs').notNull().default([]),
  tacticsLockedUntil: timestamp('tactics_locked_until', { withTimezone: true }),
  pendingSkillDelta: integer('pending_skill_delta').notNull().default(0),
  security: jsonb('security').notNull().default({}),
  accountCreatedAt: timestamp('account_created_at', { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export const ledger = pgTable('ledger', {
  seq: serial('seq').primaryKey(),
  id: text('id').notNull().unique(),
  waktu: timestamp('waktu', { withTimezone: true }).defaultNow().notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => profiles.uid),
  akun: text('akun').notNull(),
  jenisTransaksi: text('jenis_transaksi').notNull(),
  kategori: text('kategori').notNull(),
  mataUang: text('mata_uang').notNull(),
  jumlah: doublePrecision('jumlah').notNull(),
  fee: doublePrecision('fee').notNull().default(0),
  saldoSebelum: doublePrecision('saldo_sebelum').notNull(),
  saldoSesudah: doublePrecision('saldo_sesudah').notNull(),
  refId: text('ref_id'),
  keterangan: text('keterangan').notNull().default('')
});

export const matches = pgTable('matches', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => profiles.uid),
  opponent: text('opponent').notNull(),
  homeScore: integer('home_score').notNull(),
  awayScore: integer('away_score').notNull(),
  result: text('result').notNull(),
  rewardCurrency: doublePrecision('reward_currency').notNull().default(0),
  matchDateLondon: text('match_date_london').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true })
});

export const withdrawQueue = pgTable('withdraw_queue', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => profiles.uid),
  akun: text('akun').notNull(),
  status: text('status').notNull(),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export const topupRequests = pgTable('topup_requests', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => profiles.uid),
  akun: text('akun').notNull(),
  status: text('status').notNull().default('PENDING_VERIFICATION'),
  paymentMethod: text('payment_method').notNull(),
  packageId: text('package_id').notNull(),
  referenceCode: text('reference_code'),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export const securityEvents = pgTable('security_events', {
  seq: serial('seq').primaryKey(),
  id: text('id').notNull().unique(),
  waktu: timestamp('waktu', { withTimezone: true }).defaultNow().notNull(),
  userId: text('user_id').notNull(),
  akun: text('akun').notNull(),
  eventType: text('event_type').notNull(),
  severity: text('severity').notNull().default('medium'),
  ip: text('ip'),
  deviceId: text('device_id'),
  detail: text('detail').notNull().default(''),
  meta: jsonb('meta')
});

export const referralEarnings = pgTable('referral_earnings', {
  seq: serial('seq').primaryKey(),
  id: text('id').notNull().unique(),
  waktu: timestamp('waktu', { withTimezone: true }).defaultNow().notNull(),
  uplineUid: text('upline_uid').notNull(),
  uplineAkun: text('upline_akun').notNull(),
  downlineUid: text('downline_uid')
    .notNull()
    .references(() => profiles.uid),
  downlineAkun: text('downline_akun').notNull(),
  matchId: text('match_id').notNull(),
  matchRewardCurrency: doublePrecision('match_reward_currency').notNull().default(0),
  commissionPercent: doublePrecision('commission_percent').notNull().default(5),
  commissionAmount: doublePrecision('commission_amount').notNull().default(0),
  recipientType: text('recipient_type').notNull().default('UPLINE'),
  downlineMatchNumber: integer('downline_match_number').notNull().default(1),
  ledgerId: text('ledger_id')
});

export const referralAuctions = pgTable('referral_auctions', {
  id: text('id').primaryKey(),
  downlineUid: text('downline_uid')
    .notNull()
    .references(() => profiles.uid),
  downlineAkun: text('downline_akun').notNull(),
  previousUplineUid: text('previous_upline_uid'),
  status: text('status').notNull().default('OPEN'),
  minBidGold: doublePrecision('min_bid_gold').notNull().default(20),
  currentBidGold: doublePrecision('current_bid_gold').notNull().default(0),
  bidCount: integer('bid_count').notNull().default(0),
  highestBidderUid: text('highest_bidder_uid'),
  highestBidderAkun: text('highest_bidder_akun'),
  winnerUid: text('winner_uid'),
  winnerAkun: text('winner_akun'),
  tenureDaysOnWin: integer('tenure_days_on_win').notNull().default(90),
  bidsHistory: jsonb('bids_history').notNull().default([]),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  settledAt: timestamp('settled_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export const playerInventory = pgTable('player_inventory', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => profiles.uid),
  itemId: text('item_id').notNull(),
  category: text('category').notNull(),
  quantity: integer('quantity').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export const dailyLogs = pgTable('daily_logs', {
  seq: serial('seq').primaryKey(),
  id: text('id').notNull().unique(),
  userId: text('user_id')
    .notNull()
    .references(() => profiles.uid),
  londonDate: text('london_date').notNull(),
  slotHour: integer('slot_hour'),
  eventType: text('event_type').notNull(),
  energyDelta: doublePrecision('energy_delta').notNull().default(0),
  skillDelta: integer('skill_delta').notNull().default(0),
  meta: jsonb('meta').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

export const offerPayouts = pgTable('offer_payouts', {
  id: text('id').primaryKey(),
  txId: text('tx_id').notNull().unique(),
  userId: text('user_id')
    .notNull()
    .references(() => profiles.uid),
  playerName: text('player_name').notNull().default('Manager'),
  avatarUrl: text('avatar_url'),
  country: text('country').default('ID'),
  network: text('network').notNull().default('TheoremReach'),
  currency: doublePrecision('currency').notNull().default(0),
  offerId: text('offer_id'),
  offerName: text('offer_name').notNull().default('Survey'),
  placementId: text('placement_id'),
  amount: doublePrecision('amount').notNull().default(0),
  payout: doublePrecision('payout').notNull().default(0),
  status: text('status').notNull().default('complete'),
  reversed: boolean('reversed').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  reversedAt: timestamp('reversed_at', { withTimezone: true })
});

