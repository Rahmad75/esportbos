import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import { and, desc, eq, gte, inArray, lt, lte, ne, or, sql } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db, isDatabaseConfigured } from '../db/index.js';
import {
  dailyLogs,
  ledger,
  matches,
  offerPayouts,
  playerInventory,
  profiles,
  referralAuctions,
  referralEarnings,
  securityEvents,
  topupRequests,
  withdrawQueue
} from '../db/schema.js';
import { verifyFirebaseToken } from '../lib/firebase-admin.js';
import { createToroxWallSessionForRequest } from '../../api/torox-wall.js';
import { processToroxPostback } from '../../api/torox-postback.js';
import {
  buildDashboardMiniGameSlots,
  getMiniGameById
} from './minigames-catalog.js';
import defaultEconomyConfig from '../../economy.config.json' with { type: 'json' };

export const ADMIN_EMAILS: string[] = Array.isArray((defaultEconomyConfig as { admin?: { allowedEmails?: string[] } })?.admin?.allowedEmails)
  ? (defaultEconomyConfig as { admin?: { allowedEmails?: string[] } }).admin!.allowedEmails!.map((e) =>
      String(e || '').trim().toLowerCase()
    ).filter(Boolean)
  : ['muhammadgazali75@gmail.com', 'angriyani1977@gmail.com', 'm.gazali1975@gmail.com'];

const DEFAULT_MATCH_COOLDOWN_MS = 4 * 60 * 60 * 1000;
const WEEKLY_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  createdAtMs: number | null;
}

export interface RequestMetaInput {
  ip?: string;
  forwardedFor?: string;
  xForwardedFor?: string;
  deviceId?: string;
  userAgent?: string;
  suspiciousFlag?: boolean;
}

export interface LondonTimeInfo {
  nowMs: number;
  utcIso: string;
  dateTime: string;
  timeZone: string;
  londonDate: string;
  londonTime: string;
  londonZoneAbbr: string;
  isDstBst: boolean;
  wibResetTime: string;
  londonWeekKey: string;
}

export interface HttpError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown> | null;
}

interface SecurityState {
  flagged: boolean;
  riskScore: number;
  flags: string[];
  flagReasons: string[];
  botSpamAttempts: number;
  fastMatchAttempts: number;
  duplicateKycAttempts: number;
  holdCount: number;
  matchAttemptTimestamps: number[];
  rewardedMatchIds: string[];
  knownIps: string[];
  knownDevices: string[];
  lastIp: string | null;
  lastDeviceId: string | null;
  primaryDeviceId: string | null;
  teamName: string | null;
  isTestAccount: boolean;
  isBlocked: boolean;
  blockedReason: string | null;
  lastFlaggedAt: string | null;
  clearedBy?: string | null;
  clearedAt?: string | null;
  bonusX2MatchIds?: string[];
  leaderboard?: {
    dailyKey: string;
    dailyScore: number;
    weeklyKey: string;
    weeklyScore: number;
    allTimeScore: number;
    lastMatchId?: string | null;
    updatedAt?: string | null;
  } | null;
  pendingMatch?: {
    matchId: string;
    opponent: string;
    homeScore: number;
    awayScore: number;
    result: 'win' | 'draw' | 'lose';
    energyCost?: number;
    createdAtMs: number;
    startedAt: string;
  } | null;
  minigames?: {
    solitaireClaimsDate: string;
    solitaireClaimsToday: number;
    solitaireLastClaimAtMs?: number;
    solitaireSessions: Array<{
      sessionId: string;
      startedAtMs: number;
      completedAtMs?: number | null;
      won?: boolean;
      score?: number;
      elapsedSec?: number;
      energyClaimed?: boolean;
      leaderboardOnly?: boolean;
      matchId?: string | null;
    }>;
    solitaireClaimedSessionIds: string[];
    solitaireClaimedMatchIds?: string[];
    solitaireRecordedWinMatchIds?: string[];
    solitaireLeaderboard?: {
      dailyKey: string;
      dailyBestScore: number;
      dailyBestTimeSec: number;
      weeklyKey: string;
      weeklyBestScore: number;
      weeklyBestTimeSec: number;
      allTimeBestScore: number;
      allTimeBestTimeSec: number;
      updatedAt?: string | null;
    } | null;
  } | null;
}

export interface ActiveBuffItem {
  id: string;
  itemId: string;
  name: string;
  type: 'energy_buff';
  startedAt: string;
  expiresAt: string;
  drainMultiplier: number;
}

export interface ConsumableItemSpec {
  id: string;
  name: string;
  category: 'meal' | 'energy_buff';
  slotHour: number | null;
  priceCurrency: number;
  energyRestore: number;
  buffDurationHours: number;
  description: string;
}

export interface MealSlotSpec {
  slotHour: number;
  id: string;
  label: string;
  itemId: string;
}

export interface DailyLoopConfig {
  energyMax?: number;
  energyDrainPerHour?: number;
  matchEnergyMin?: number;
  matchEnergyMax?: number;
  mealSlots?: MealSlotSpec[];
  mealWarningMinutesBefore?: number;
  mealWindowDurationHours?: number;
  missedMealEnergyPenalty?: number;
  missedMealSkillPenalty?: number;
  trainingMaxPerDay?: number;
  trainingSkillGain?: number;
  missedTrainingSkillPenalty?: number;
  maxCatchUpPenaltyDays?: number;
  dailyMatchScheduleHour?: number;
  tacticsLockMinutesBefore?: number;
  consumableShop?: Record<string, ConsumableItemSpec>;
}

interface EconomyConfig {
  version: string;
  admin?: {
    allowedEmails?: string[];
  };
  starterBalance: {
    diamonds: number;
    gold: number;
    currency: number;
  };
  rates: {
    diamondToUsdt: number;
    diamondToGold: number;
    goldToCurrency: number;
    diamondToCurrency: number;
  };
  withdraw: {
    minDiamond: number;
    feePercent: number;
    minAccountAgeDays: number;
    cooldownDays: number;
    maxActiveRequestsPerAccount: number;
    requireKycBeforeFirstWithdraw: boolean;
    processingMode: string;
  };
  fees: {
    marketTaxPercent: number;
    listingFeePercent: number;
    currencyToGoldFeePercent: number;
    goldToDiamondFeePercent: number;
    diamondToGoldFeePercent?: number;
    goldToCurrencyFeePercent?: number;
  };
  matchReward: {
    perMatchCurrency: number;
    maxMatchesPerDay: number;
    winBonusCurrency: number;
    drawBonusCurrency: number;
    lossBonusCurrency: number;
    eventBonusCurrency: number;
  };
  dailyLoop?: DailyLoopConfig;
  weeklySink: {
    playerSalariesCurrency: number;
    staffSalariesCurrency: number;
    stadiumMaintenanceCurrency: number;
    youthAcademyCurrency: number;
  };
  medicalSink?: {
    enabled?: boolean;
    currency?: 'currency';
    tiers?: Record<
      string,
      {
        id: string;
        label: string;
        costCurrency: number;
        staminaRestore: number;
      }
    >;
  };
  referral?: {
    enabled?: boolean;
    commissionPercent?: number;
    maxCommissionMatches?: number;
    initialTenureDays?: number;
    lockExtendDays?: number;
    lockCostGold?: number;
    auctionDurationDays?: number;
    auctionWonTenureDays?: number;
    minBidGold?: number;
    bidIncrementGold?: number;
  };
  defaultPrices: {
    players: {
      rookieGold: { min: number; max: number };
      topGold: { min: number; max: number };
    };
    staff: {
      regularGold: { min: number; max: number };
    };
    upgrades: {
      stadiumGold: { min: number; max: number };
      academyGold: { min: number; max: number };
    };
  };
  guards?: {
    oneKycIdentityPerWithdrawAccount?: boolean;
  };
  antiAbuse?: {
    minMatchIntervalSeconds?: number;
    maxMatchRequestsPerHour?: number;
    botFlagThresholdAttempts?: number;
    maxExpectedDailyCurrencyGain?: number;
    holdOnSuspiciousActivity?: boolean;
    holdOnNewIpOrDevice?: boolean;
  };
  topUp?: {
    dana?: { label?: string };
    solana?: { label?: string; walletAddress?: string };
    packages?: Record<
      string,
      {
        id: string;
        name: string;
        priceIdr: number;
        priceUsdt: number;
        diamonds: number;
        bonusGold?: number;
      }
    >;
  };
}

function round4(val: unknown): number {
  return Math.round((Number(val || 0) + Number.EPSILON) * 10000) / 10000;
}

function round2(val: unknown): number {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

function createHttpError(
  status: number,
  message: string,
  code = 'ECONOMY_ERROR',
  details: Record<string, unknown> | null = null
): HttpError {
  const err = new Error(message) as HttpError;
  err.status = status;
  err.code = code;
  if (details) err.details = details;
  return err;
}

function isHttpError(err: unknown): err is HttpError {
  return Boolean(err && typeof err === 'object' && 'status' in err && typeof (err as HttpError).status === 'number');
}

function sanitizeDbError(err: unknown, contextMsg: string): never {
  if (isHttpError(err)) {
    throw err;
  }

  console.error(`[Database] ${contextMsg}:`, err);

  if (!isDatabaseConfigured()) {
    const wrapped = createHttpError(
      500,
      'DATABASE_URL belum diatur di Environment Variables server.',
      'DB_CONFIG_MISSING'
    );
    (wrapped as Error & { cause?: unknown }).cause = err;
    throw wrapped;
  }

  const pgErr = (err && typeof err === 'object' ? err : {}) as {
    code?: unknown;
    message?: unknown;
    cause?: { code?: unknown; message?: unknown };
  };
  const errCode = String(pgErr.code || pgErr.cause?.code || '').toUpperCase();
  const errMsg = String(pgErr.message || pgErr.cause?.message || '').toUpperCase();

  let userMessage = 'Terjadi gangguan sementara pada layanan database. Silakan coba lagi beberapa saat.';
  let publicCode = 'DATABASE_ERROR';

  if (errCode === '42P01' || (errMsg.includes('RELATION') && errMsg.includes('DOES NOT EXIST'))) {
    publicCode = 'DB_TABLE_MISSING';
    userMessage = 'Tabel database belum dibuat di Supabase. Jalankan script SQL pembuatan tabel di Supabase SQL Editor.';
  } else if (
    errCode === '42703' ||
    errCode === '42P10' ||
    errCode === '23502' ||
    errCode === '22P02' ||
    errMsg.includes('DOES NOT EXIST') ||
    errMsg.includes('ON CONFLICT')
  ) {
    publicCode = 'DB_SCHEMA_MISMATCH';
    userMessage =
      'Struktur kolom tabel di Supabase belum cocok dengan skema aplikasi. Jalankan script SQL sinkronisasi/ALTER TABLE di Supabase SQL Editor.';
  } else if (errCode === '28P01' || errCode === '28000' || errMsg.includes('PASSWORD AUTHENTICATION FAILED')) {
    publicCode = 'DB_AUTH_FAILED';
    userMessage = 'Autentikasi ke database Supabase ditolak. Periksa kembali password di DATABASE_URL.';
  } else if (
    errCode === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    errCode === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    errCode === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    errCode.startsWith('ERR_TLS')
  ) {
    publicCode = 'DB_SSL_ERROR';
    userMessage = 'Koneksi SSL ke database Supabase gagal diverifikasi.';
  } else if (errCode === '53300' || errMsg.includes('MAXCLIENTSINSESSIONMODE') || errMsg.includes('TOO MANY CLIENTS')) {
    publicCode = 'DB_POOL_LIMIT';
    userMessage =
      'Batas koneksi aktif Session Pooler Supabase sedang penuh. Gunakan Transaction Pooler (port 6543) atau coba beberapa detik lagi.';
  } else if (
    errCode === 'ECONNREFUSED' ||
    errCode === 'ENOTFOUND' ||
    errCode === 'ENETUNREACH' ||
    errCode === 'EAI_AGAIN' ||
    errCode === 'CONNECT_TIMEOUT' ||
    errCode === 'ETIMEDOUT' ||
    errMsg.includes('CONNECT_TIMEOUT')
  ) {
    publicCode = 'DB_CONNECTION_ERROR';
    userMessage =
      'Server tidak dapat terhubung ke database Supabase. Pastikan DATABASE_URL memakai Pooler IPv4 (Session 5432 atau Transaction 6543).';
  }

  const wrapped = createHttpError(500, userMessage, publicCode);
  (wrapped as Error & { cause?: unknown }).cause = err;
  throw wrapped;
}

export function getLondonTimeInfo(nowMs = Date.now()): LondonTimeInfo {
  const dt = new Date(nowMs);
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(dt);
  const getPart = (parts: Intl.DateTimeFormatPart[], type: string) =>
    parts.find((p) => p.type === type)?.value || '';
  const londonDate = `${getPart(dateParts, 'year')}-${getPart(dateParts, 'month')}-${getPart(dateParts, 'day')}`;

  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZoneName: 'short'
  }).formatToParts(dt);
  const londonTime = `${getPart(timeParts, 'hour')}:${getPart(timeParts, 'minute')}:${getPart(timeParts, 'second')}`;
  const londonZoneAbbr = getPart(timeParts, 'timeZoneName') || 'GMT';
  const isDstBst = londonZoneAbbr === 'BST' || londonZoneAbbr.includes('+1');
  const wibResetTime = isDstBst ? '06:00 WIB' : '07:00 WIB';

  const [y, m, d] = londonDate.split('-').map(Number);
  const londonUtcMidnight = new Date(Date.UTC(y, m - 1, d));
  const dayNum = londonUtcMidnight.getUTCDay() || 7;
  const thursday = new Date(londonUtcMidnight);
  thursday.setUTCDate(londonUtcMidnight.getUTCDate() + (4 - dayNum));
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((thursday.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  const londonWeekKey = `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  return {
    nowMs,
    utcIso: dt.toISOString(),
    dateTime: dt.toISOString(),
    timeZone: 'Europe/London',
    londonDate,
    londonTime,
    londonZoneAbbr,
    isDstBst,
    wibResetTime,
    londonWeekKey
  };
}

function normalizeSecurity(raw: unknown): SecurityState {
  const s = raw && typeof raw === 'object' ? { ...(raw as Record<string, unknown>) } : {};
  return {
    flagged: Boolean(s.flagged),
    riskScore: Number.isFinite(Number(s.riskScore)) ? Number(s.riskScore) : 0,
    flags: Array.isArray(s.flags) ? s.flags.map(String) : [],
    flagReasons: Array.isArray(s.flagReasons) ? s.flagReasons.map(String) : [],
    botSpamAttempts: Number.isFinite(Number(s.botSpamAttempts)) ? Number(s.botSpamAttempts) : 0,
    fastMatchAttempts: Number.isFinite(Number(s.fastMatchAttempts)) ? Number(s.fastMatchAttempts) : 0,
    duplicateKycAttempts: Number.isFinite(Number(s.duplicateKycAttempts)) ? Number(s.duplicateKycAttempts) : 0,
    holdCount: Number.isFinite(Number(s.holdCount)) ? Number(s.holdCount) : 0,
    matchAttemptTimestamps: Array.isArray(s.matchAttemptTimestamps)
      ? s.matchAttemptTimestamps.map(Number).filter(Number.isFinite)
      : [],
    rewardedMatchIds: Array.isArray(s.rewardedMatchIds) ? s.rewardedMatchIds.map(String) : [],
    knownIps: Array.isArray(s.knownIps) ? s.knownIps.map(String) : [],
    knownDevices: Array.isArray(s.knownDevices) ? s.knownDevices.map(String) : [],
    lastIp: typeof s.lastIp === 'string' ? s.lastIp : null,
    lastDeviceId: typeof s.lastDeviceId === 'string' ? s.lastDeviceId : null,
    primaryDeviceId: typeof s.primaryDeviceId === 'string' ? s.primaryDeviceId : null,
    teamName: typeof s.teamName === 'string' ? s.teamName : null,
    isTestAccount: Boolean(s.isTestAccount),
    isBlocked: Boolean(s.isBlocked),
    blockedReason: typeof s.blockedReason === 'string' ? s.blockedReason : null,
    lastFlaggedAt: typeof s.lastFlaggedAt === 'string' ? s.lastFlaggedAt : null,
    clearedBy: typeof s.clearedBy === 'string' ? s.clearedBy : null,
    clearedAt: typeof s.clearedAt === 'string' ? s.clearedAt : null,
    bonusX2MatchIds: Array.isArray(s.bonusX2MatchIds) ? s.bonusX2MatchIds.map(String) : [],
    leaderboard:
      s.leaderboard && typeof s.leaderboard === 'object'
        ? {
            dailyKey: String((s.leaderboard as Record<string, unknown>).dailyKey || ''),
            dailyScore: Math.max(0, Number((s.leaderboard as Record<string, unknown>).dailyScore || 0) || 0),
            weeklyKey: String((s.leaderboard as Record<string, unknown>).weeklyKey || ''),
            weeklyScore: Math.max(0, Number((s.leaderboard as Record<string, unknown>).weeklyScore || 0) || 0),
            allTimeScore: Math.max(0, Number((s.leaderboard as Record<string, unknown>).allTimeScore || 0) || 0),
            lastMatchId:
              typeof (s.leaderboard as Record<string, unknown>).lastMatchId === 'string'
                ? String((s.leaderboard as Record<string, unknown>).lastMatchId)
                : null,
            updatedAt:
              typeof (s.leaderboard as Record<string, unknown>).updatedAt === 'string'
                ? String((s.leaderboard as Record<string, unknown>).updatedAt)
                : null
          }
        : null,
    pendingMatch:
      s.pendingMatch && typeof s.pendingMatch === 'object'
        ? (s.pendingMatch as SecurityState['pendingMatch'])
        : null,
    minigames: normalizeMinigamesState(s.minigames)
  };
}

const MIN_MATCH_ENERGY = 40;
const SOLITAIRE_MAX_CLAIMS_PER_DAY = 20;
const SOLITAIRE_ENERGY_REWARD = 2; // Klaim tertunda lama tetap +2%
const SOLITAIRE_REWARDED_ENERGY_REWARD = 3; // Klaim baru format "rewarded" = +3%
const SOLITAIRE_BANNER_ENERGY_REWARD = 1; // Klaim baru format "banner" = +1%
const SOLITAIRE_CLAIM_COOLDOWN_SEC = 120; // Jeda 120 detik antar klaim energi
const SOLITAIRE_PAR_SECONDS = 600;
const SOLITAIRE_BASE_WIN_SCORE = 520;
const SOLITAIRE_MIN_ELAPSED_SEC = 5;
const SOLITAIRE_MATCH_ID_RE = /^[a-zA-Z0-9._:-]{3,120}$/;

function normalizeMinigamesState(raw: unknown): NonNullable<SecurityState['minigames']> {
  const m = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawSessions = Array.isArray(m.solitaireSessions) ? m.solitaireSessions : [];
  const sessions = rawSessions
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      sessionId: String(item.sessionId || '').trim(),
      startedAtMs: Number.isFinite(Number(item.startedAtMs)) ? Number(item.startedAtMs) : 0,
      completedAtMs: Number.isFinite(Number(item.completedAtMs)) ? Number(item.completedAtMs) : null,
      won: Boolean(item.won),
      score: Number.isFinite(Number(item.score)) ? Math.max(0, Math.floor(Number(item.score))) : 0,
      elapsedSec: Number.isFinite(Number(item.elapsedSec)) ? Math.max(0, Math.floor(Number(item.elapsedSec))) : 0,
      energyClaimed: Boolean(item.energyClaimed),
      leaderboardOnly: Boolean(item.leaderboardOnly),
      matchId: typeof item.matchId === 'string' && item.matchId.trim() ? item.matchId.trim().slice(0, 120) : null
    }))
    .filter((item) => item.sessionId.length > 0 && item.startedAtMs > 0)
    .slice(-40);

  const rawLb = m.solitaireLeaderboard && typeof m.solitaireLeaderboard === 'object'
    ? (m.solitaireLeaderboard as Record<string, unknown>)
    : null;

  return {
    solitaireClaimsDate: typeof m.solitaireClaimsDate === 'string' ? m.solitaireClaimsDate : '',
    solitaireClaimsToday: Number.isFinite(Number(m.solitaireClaimsToday))
      ? Math.max(0, Math.floor(Number(m.solitaireClaimsToday)))
      : 0,
    solitaireLastClaimAtMs: Number.isFinite(Number(m.solitaireLastClaimAtMs))
      ? Math.max(0, Math.floor(Number(m.solitaireLastClaimAtMs)))
      : 0,
    solitaireSessions: sessions,
    solitaireClaimedSessionIds: Array.isArray(m.solitaireClaimedSessionIds)
      ? m.solitaireClaimedSessionIds.map(String).filter(Boolean).slice(-200)
      : [],
    solitaireClaimedMatchIds: Array.isArray(m.solitaireClaimedMatchIds)
      ? m.solitaireClaimedMatchIds.map(String).filter(Boolean).slice(-200)
      : [],
    solitaireRecordedWinMatchIds: Array.isArray(m.solitaireRecordedWinMatchIds)
      ? m.solitaireRecordedWinMatchIds.map(String).filter(Boolean).slice(-200)
      : [],
    solitaireLeaderboard: rawLb
      ? {
          dailyKey: String(rawLb.dailyKey || ''),
          dailyBestScore: Math.max(0, Math.floor(Number(rawLb.dailyBestScore || 0) || 0)),
          dailyBestTimeSec: Math.max(0, Math.floor(Number(rawLb.dailyBestTimeSec || 0) || 0)),
          weeklyKey: String(rawLb.weeklyKey || ''),
          weeklyBestScore: Math.max(0, Math.floor(Number(rawLb.weeklyBestScore || 0) || 0)),
          weeklyBestTimeSec: Math.max(0, Math.floor(Number(rawLb.weeklyBestTimeSec || 0) || 0)),
          allTimeBestScore: Math.max(0, Math.floor(Number(rawLb.allTimeBestScore || 0) || 0)),
          allTimeBestTimeSec: Math.max(0, Math.floor(Number(rawLb.allTimeBestTimeSec || 0) || 0)),
          updatedAt: typeof rawLb.updatedAt === 'string' ? rawLb.updatedAt : null
        }
      : null
  };
}

function getSolitaireClaimsTodayCount(mg: NonNullable<SecurityState['minigames']>, todayStr: string): number {
  return mg.solitaireClaimsDate === todayStr ? Math.max(0, Math.floor(Number(mg.solitaireClaimsToday || 0))) : 0;
}

function isBetterSolitaireRecord(
  newScore: number,
  newTimeSec: number,
  prevScore: number,
  prevTimeSec: number
): boolean {
  if (prevScore <= 0) return true;
  if (newScore > prevScore) return true;
  if (newScore === prevScore && newTimeSec < prevTimeSec) return true;
  return false;
}

function computeMatchScorePoints(result: 'win' | 'draw' | 'lose', homeScore: number, awayScore: number): number {
  const h = Math.max(0, Math.floor(Number(homeScore || 0)));
  const a = Math.max(0, Math.floor(Number(awayScore || 0)));
  if (result === 'win') {
    return 100 + Math.max(0, h - a) * 15;
  }
  if (result === 'draw') {
    return 60 + Math.min(10, h) * 5;
  }
  return 30 + Math.min(10, h) * 5;
}

function applyMatchPointsToSecurity(
  sec: SecurityState,
  pointsDelta: number,
  londonInfo: LondonTimeInfo,
  matchId: string
) {
  const pts = Math.max(0, Math.round(Number(pointsDelta || 0)));
  const prev = sec.leaderboard || {
    dailyKey: londonInfo.londonDate,
    dailyScore: 0,
    weeklyKey: londonInfo.londonWeekKey,
    weeklyScore: 0,
    allTimeScore: 0,
    lastMatchId: null,
    updatedAt: null
  };
  const dailyBase = prev.dailyKey === londonInfo.londonDate ? Number(prev.dailyScore || 0) : 0;
  const weeklyBase = prev.weeklyKey === londonInfo.londonWeekKey ? Number(prev.weeklyScore || 0) : 0;
  const allTimeBase = Number(prev.allTimeScore || 0);

  sec.leaderboard = {
    dailyKey: londonInfo.londonDate,
    dailyScore: dailyBase + pts,
    weeklyKey: londonInfo.londonWeekKey,
    weeklyScore: weeklyBase + pts,
    allTimeScore: allTimeBase + pts,
    lastMatchId: matchId,
    updatedAt: londonInfo.utcIso
  };
  return sec.leaderboard;
}

function normalizeRequestMeta(reqMeta: RequestMetaInput = {}) {
  const rawForwarded = String(reqMeta?.forwardedFor || reqMeta?.xForwardedFor || '').trim();
  const forwardedList = rawForwarded
    ? rawForwarded
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const ip = String(reqMeta?.ip || forwardedList[0] || '').trim().slice(0, 80) || null;
  const deviceId = String(reqMeta?.deviceId || '').trim().slice(0, 120) || null;
  const userAgent = String(reqMeta?.userAgent || '').trim().slice(0, 200) || null;
  return {
    ip,
    deviceId,
    userAgent,
    proxyHopCount: forwardedList.length,
    suspiciousFlag: Boolean(reqMeta?.suspiciousFlag)
  };
}

function recordContextIntoSecurity(sec: SecurityState, meta: ReturnType<typeof normalizeRequestMeta>): boolean {
  let changed = false;
  if (meta.ip) {
    if (sec.lastIp !== meta.ip) {
      sec.lastIp = meta.ip;
      changed = true;
    }
    if (!sec.knownIps.includes(meta.ip)) {
      sec.knownIps.push(meta.ip);
      if (sec.knownIps.length > 10) sec.knownIps = sec.knownIps.slice(-10);
      changed = true;
    }
  }
  if (meta.deviceId) {
    if (sec.lastDeviceId !== meta.deviceId) {
      sec.lastDeviceId = meta.deviceId;
      changed = true;
    }
    if (!sec.knownDevices.includes(meta.deviceId)) {
      sec.knownDevices.push(meta.deviceId);
      if (sec.knownDevices.length > 10) sec.knownDevices = sec.knownDevices.slice(-10);
      changed = true;
    }
  }
  return changed;
}

type ProfileRow = typeof profiles.$inferSelect;
type LedgerRow = typeof ledger.$inferSelect;
type WithdrawRow = typeof withdrawQueue.$inferSelect;
type TopupRow = typeof topupRequests.$inferSelect;
type SecurityEventRow = typeof securityEvents.$inferSelect;

function profileToWallet(row: ProfileRow) {
  const kycData = (row.kycData && typeof row.kycData === 'object' ? row.kycData : {}) as Record<string, unknown>;
  const sec = normalizeSecurity(row.security);
  const lastMatchIso = row.lastMatchTimestamp ? row.lastMatchTimestamp.toISOString() : null;
  return {
    user_id: row.uid,
    uid: row.uid,
    akun: row.email,
    diamond: round4(row.diamond),
    gold: round4(row.gold),
    currency: round4(row.currency),
    matchesToday: Number(row.dailyMatches || 0),
    dailyMatches: Number(row.dailyMatches || 0),
    lastDailyReset: row.lastMatchDate || null,
    lastMatchDate: row.lastMatchDate || null,
    lastMatchAt: lastMatchIso,
    lastMatchTimestamp: lastMatchIso,
    lastWeeklyClaimAt: row.lastWeeklyClaimAt ? row.lastWeeklyClaimAt.toISOString() : null,
    lastWeeklyWeekKey: row.lastWeeklyWeekKey || null,
    lastWeeklyLondonDate: row.lastWeeklyLondonDate || null,
    activeWithdrawId: row.activeWithdrawId || null,
    lastWithdrawAt: row.lastWithdrawAt ? row.lastWithdrawAt.toISOString() : null,
    kycVerified: Boolean(row.kycVerified),
    kycStatus: row.kycStatus || (row.kycVerified ? 'verified' : 'unverified'),
    kycSubmittedAt: row.kycSubmittedAt ? row.kycSubmittedAt.toISOString() : null,
    kycVerifiedAt: row.kycVerifiedAt ? row.kycVerifiedAt.toISOString() : null,
    kycIdentityHash: row.kycIdentityHash || null,
    kycFullName: typeof kycData.fullName === 'string' ? kycData.fullName : null,
    kycIdType: typeof kycData.idType === 'string' ? kycData.idType : null,
    kycWalletAddress: typeof kycData.walletAddress === 'string' ? kycData.walletAddress : null,
    referralCode: row.referralCode || null,
    referredBy: row.referredBy || null,
    referralStatus: row.referralStatus || 'NONE',
    referralBoundAt: row.referralBoundAt ? row.referralBoundAt.toISOString() : null,
    referralTenureExpiresAt: row.referralTenureExpiresAt ? row.referralTenureExpiresAt.toISOString() : null,
    referralCommissionMatches: Number(row.referralCommissionMatches || 0),
    referralTotalMatches: Number(row.referralTotalMatches || 0),
    lastUplineUid: row.lastUplineUid || null,
    accountCreatedAt: row.accountCreatedAt ? row.accountCreatedAt.toISOString() : row.createdAt.toISOString(),
    totalMatches: Number(row.totalMatches || 0),
    energy: round2(row.energy ?? 100),
    maxEnergy: Number(row.maxEnergy ?? 100),
    lastEnergyTickAt: row.lastEnergyTickAt ? row.lastEnergyTickAt.toISOString() : null,
    lastTrainingDate: row.lastTrainingDate || null,
    activeBuffs: Array.isArray(row.activeBuffs) ? row.activeBuffs : [],
    tacticsLockedUntil: row.tacticsLockedUntil ? row.tacticsLockedUntil.toISOString() : null,
    pendingSkillDelta: Number(row.pendingSkillDelta || 0),
    security: sec,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString()
  };
}

function generateReferralCodeForUid(uid: string): string {
  const hash = crypto.createHash('sha1').update(String(uid || '')).digest('hex').slice(0, 8).toUpperCase();
  return `ESB-${hash}`;
}

function maskEmailOrName(raw: string | null | undefined): string {
  const val = String(raw || '').trim();
  if (!val) return 'Manager';
  if (!val.includes('@')) return val.length > 12 ? `${val.slice(0, 8)}...` : val;
  const [local, domain] = val.split('@');
  const head = local.slice(0, Math.min(3, local.length));
  return `${head}***@${domain}`;
}

function ledgerRowToClient(row: LedgerRow) {
  return {
    id: row.id,
    seq: row.seq,
    waktu: row.waktu.toISOString(),
    user_id: row.userId,
    akun: row.akun,
    jenis_transaksi: row.jenisTransaksi,
    tipe: row.jenisTransaksi,
    kategori: row.kategori,
    mata_uang: row.mataUang,
    jumlah: round4(row.jumlah),
    fee: round4(row.fee),
    saldo_sebelum: round4(row.saldoSebelum),
    saldo_sesudah: round4(row.saldoSesudah),
    ref_id: row.refId || null,
    keterangan: row.keterangan || ''
  };
}

function withdrawRowToClient(row: WithdrawRow) {
  const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Record<string, unknown>;
  return {
    ...payload,
    id: row.id,
    user_id: row.userId,
    akun: row.akun,
    status: row.status,
    created_at: typeof payload.created_at === 'string' ? payload.created_at : row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString()
  };
}

function topupRowToClient(row: TopupRow) {
  const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Record<string, unknown>;
  return {
    ...payload,
    id: row.id,
    user_id: row.userId,
    akun: row.akun,
    status: row.status,
    payment_method: row.paymentMethod,
    package_id: row.packageId,
    created_at: typeof payload.created_at === 'string' ? payload.created_at : row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString()
  };
}

function securityEventRowToClient(row: SecurityEventRow) {
  return {
    id: row.id,
    seq: row.seq,
    waktu: row.waktu.toISOString(),
    user_id: row.userId,
    akun: row.akun,
    eventType: row.eventType,
    severity: row.severity,
    ip: row.ip || null,
    deviceId: row.deviceId || null,
    detail: row.detail || '',
    meta: row.meta || null
  };
}

function detectTamperedFields(body: unknown, forbiddenKeys: string[]): string[] {
  if (!body || typeof body !== 'object') return [];
  return forbiddenKeys.filter((k) => Object.prototype.hasOwnProperty.call(body, k));
}

export interface EconomyPgServiceOptions {
  rootDir?: string;
  configPath?: string;
  nowFn?: () => number;
  matchCooldownMs?: number;
  weeklyCooldownMs?: number;
  verifyTokenFn?: (idToken: string) => Promise<AuthUser>;
}

export function createEconomyPgService(options: EconomyPgServiceOptions = {}) {
  const rootDir = options.rootDir || process.cwd();
  const configPath = options.configPath || path.join(rootDir, 'economy.config.json');
  const nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();
  const hasExplicitMatchCooldown = Number.isFinite(options.matchCooldownMs);
  const matchCooldownMs = hasExplicitMatchCooldown
    ? Number(options.matchCooldownMs)
    : DEFAULT_MATCH_COOLDOWN_MS;
  const getEffectiveMatchCooldownMs = (cfg: EconomyConfig) => {
    if (hasExplicitMatchCooldown) return matchCooldownMs;
    return Number(cfg.matchReward?.maxMatchesPerDay ?? 1) <= 1 ? 0 : matchCooldownMs;
  };
  const weeklyCooldownMs = Number.isFinite(options.weeklyCooldownMs)
    ? Number(options.weeklyCooldownMs)
    : WEEKLY_COOLDOWN_MS;

  function loadConfig(): EconomyConfig {
    if (options.configPath && fs.existsSync(options.configPath)) {
      const raw = fs.readFileSync(options.configPath, 'utf8');
      return JSON.parse(raw) as EconomyConfig;
    }
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      return JSON.parse(raw) as EconomyConfig;
    }
    return defaultEconomyConfig as unknown as EconomyConfig;
  }

  async function verifyFirebaseIdToken(idToken: string): Promise<AuthUser> {
    if (typeof options.verifyTokenFn === 'function') {
      return options.verifyTokenFn(idToken);
    }
    if (typeof idToken !== 'string' || !idToken.trim()) {
      throw createHttpError(401, 'Token autentikasi Firebase tidak ditemukan.', 'AUTH_MISSING');
    }
    try {
      const decoded = await verifyFirebaseToken(idToken.trim());
      if (!decoded || !decoded.uid) {
        throw createHttpError(401, 'Akun pengguna tidak terverifikasi.', 'AUTH_USER_NOT_FOUND');
      }
      const authTimeMs = Number.isFinite(decoded.auth_time) ? decoded.auth_time * 1000 : null;
      return {
        uid: decoded.uid,
        email: decoded.email || '',
        emailVerified: Boolean(decoded.email_verified),
        createdAtMs: authTimeMs
      };
    } catch (err) {
      if (isHttpError(err)) throw err;
      throw createHttpError(401, 'Token login tidak valid atau kedaluwarsa.', 'AUTH_INVALID');
    }
  }

  let referralSchemaPromise: Promise<void> | null = null;

  async function ensureReferralSchemaOnce() {
    if (!isDatabaseConfigured()) return;
    if (!referralSchemaPromise) {
      referralSchemaPromise = (async () => {
        try {
          await db.execute(sql`
            ALTER TABLE profiles
            ADD COLUMN IF NOT EXISTS referral_code text UNIQUE,
            ADD COLUMN IF NOT EXISTS referred_by text,
            ADD COLUMN IF NOT EXISTS referral_status text NOT NULL DEFAULT 'NONE',
            ADD COLUMN IF NOT EXISTS referral_bound_at timestamptz,
            ADD COLUMN IF NOT EXISTS referral_tenure_expires_at timestamptz,
            ADD COLUMN IF NOT EXISTS referral_commission_matches integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS referral_total_matches integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS last_upline_uid text;
          `);
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS referral_earnings (
              seq serial PRIMARY KEY,
              id text NOT NULL UNIQUE,
              waktu timestamptz NOT NULL DEFAULT now(),
              upline_uid text NOT NULL,
              upline_akun text NOT NULL,
              downline_uid text NOT NULL REFERENCES profiles(uid),
              downline_akun text NOT NULL,
              match_id text NOT NULL,
              match_reward_currency double precision NOT NULL DEFAULT 0,
              commission_percent double precision NOT NULL DEFAULT 5,
              commission_amount double precision NOT NULL DEFAULT 0,
              recipient_type text NOT NULL DEFAULT 'UPLINE',
              downline_match_number integer NOT NULL DEFAULT 1,
              ledger_id text
            );
          `);
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS referral_auctions (
              id text PRIMARY KEY,
              downline_uid text NOT NULL REFERENCES profiles(uid),
              downline_akun text NOT NULL,
              previous_upline_uid text,
              status text NOT NULL DEFAULT 'OPEN',
              min_bid_gold double precision NOT NULL DEFAULT 20,
              current_bid_gold double precision NOT NULL DEFAULT 0,
              bid_count integer NOT NULL DEFAULT 0,
              highest_bidder_uid text,
              highest_bidder_akun text,
              winner_uid text,
              winner_akun text,
              tenure_days_on_win integer NOT NULL DEFAULT 90,
              bids_history jsonb NOT NULL DEFAULT '[]'::jsonb,
              started_at timestamptz NOT NULL DEFAULT now(),
              ends_at timestamptz NOT NULL,
              settled_at timestamptz,
              created_at timestamptz NOT NULL DEFAULT now(),
              updated_at timestamptz NOT NULL DEFAULT now()
            );
          `);
        } catch (err) {
          referralSchemaPromise = null;
          throw err;
        }
      })();
    }
    await referralSchemaPromise;
  }

  function getReferralSettings(cfg: EconomyConfig) {
    const ref = cfg.referral || {};
    return {
      enabled: ref.enabled !== false,
      commissionPercent: Math.max(0, Number(ref.commissionPercent ?? 5)),
      maxCommissionMatches: Math.max(1, Math.floor(Number(ref.maxCommissionMatches ?? 100))),
      initialTenureDays: Math.max(1, Math.floor(Number(ref.initialTenureDays ?? 90))),
      lockExtendDays: Math.max(1, Math.floor(Number(ref.lockExtendDays ?? 30))),
      lockCostGold: Math.max(1, round4(Number(ref.lockCostGold ?? 20))),
      auctionDurationDays: Math.max(1, Math.floor(Number(ref.auctionDurationDays ?? 7))),
      auctionWonTenureDays: Math.max(1, Math.floor(Number(ref.auctionWonTenureDays ?? 90))),
      minBidGold: Math.max(1, round4(Number(ref.minBidGold ?? 20))),
      bidIncrementGold: Math.max(1, round4(Number(ref.bidIncrementGold ?? 5)))
    };
  }

  let dailyLoopSchemaPromise: Promise<void> | null = null;

  async function ensureDailyLoopSchemaOnce() {
    if (!isDatabaseConfigured()) return;
    if (!dailyLoopSchemaPromise) {
      dailyLoopSchemaPromise = (async () => {
        try {
          await db.execute(sql`
            ALTER TABLE profiles
            ADD COLUMN IF NOT EXISTS energy double precision NOT NULL DEFAULT 100,
            ADD COLUMN IF NOT EXISTS max_energy integer NOT NULL DEFAULT 100,
            ADD COLUMN IF NOT EXISTS last_energy_tick_at timestamptz NOT NULL DEFAULT now(),
            ADD COLUMN IF NOT EXISTS last_meal_checked_at timestamptz NOT NULL DEFAULT now(),
            ADD COLUMN IF NOT EXISTS last_training_date text,
            ADD COLUMN IF NOT EXISTS last_training_penalty_date text,
            ADD COLUMN IF NOT EXISTS active_buffs jsonb NOT NULL DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS tactics_locked_until timestamptz,
            ADD COLUMN IF NOT EXISTS pending_skill_delta integer NOT NULL DEFAULT 0;
          `);
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS player_inventory (
              id text PRIMARY KEY,
              user_id text NOT NULL REFERENCES profiles(uid),
              item_id text NOT NULL,
              category text NOT NULL,
              quantity integer NOT NULL DEFAULT 0,
              updated_at timestamptz NOT NULL DEFAULT now()
            );
          `);
          await db.execute(sql`
            CREATE INDEX IF NOT EXISTS idx_player_inventory_user_id ON player_inventory(user_id);
          `);
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS daily_logs (
              seq serial PRIMARY KEY,
              id text NOT NULL UNIQUE,
              user_id text NOT NULL REFERENCES profiles(uid),
              london_date text NOT NULL,
              slot_hour integer,
              event_type text NOT NULL,
              energy_delta double precision NOT NULL DEFAULT 0,
              skill_delta integer NOT NULL DEFAULT 0,
              meta jsonb NOT NULL DEFAULT '{}'::jsonb,
              created_at timestamptz NOT NULL DEFAULT now()
            );
          `);
          await db.execute(sql`
            CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date ON daily_logs(user_id, london_date);
          `);
        } catch (err) {
          dailyLoopSchemaPromise = null;
          throw err;
        }
      })();
    }
    await dailyLoopSchemaPromise;
  }

  let offersSchemaPromise: Promise<void> | null = null;

  async function ensureOffersSchemaOnce() {
    if (!isDatabaseConfigured()) return;
    if (!offersSchemaPromise) {
      offersSchemaPromise = (async () => {
        try {
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS offer_payouts (
              id text PRIMARY KEY,
              tx_id text NOT NULL UNIQUE,
              user_id text NOT NULL REFERENCES profiles(uid),
              player_name text NOT NULL DEFAULT 'Manager',
              avatar_url text,
              country text DEFAULT 'ID',
              network text NOT NULL DEFAULT 'TheoremReach',
              currency double precision NOT NULL DEFAULT 0,
              offer_id text,
              offer_name text NOT NULL DEFAULT 'Survey',
              placement_id text,
              amount double precision NOT NULL DEFAULT 0,
              payout double precision NOT NULL DEFAULT 0,
              status text NOT NULL DEFAULT 'complete',
              reversed boolean NOT NULL DEFAULT false,
              created_at timestamptz NOT NULL DEFAULT now(),
              reversed_at timestamptz
            );
          `);
          await db.execute(sql`
            CREATE INDEX IF NOT EXISTS idx_offer_payouts_created_at ON offer_payouts(created_at DESC);
          `);
          await db.execute(sql`
            CREATE INDEX IF NOT EXISTS idx_offer_payouts_user_id ON offer_payouts(user_id);
          `);
        } catch (err) {
          offersSchemaPromise = null;
          throw err;
        }
      })();
    }
    await offersSchemaPromise;
  }

  function getDailyLoopSettings(cfg: EconomyConfig) {
    const dl = cfg.dailyLoop || {};
    const defaultMealSlots: MealSlotSpec[] = [
      { slotHour: 0, id: 'snack', label: 'Snack (00:00)', itemId: 'meal_snack' },
      { slotHour: 6, id: 'breakfast', label: 'Breakfast (06:00)', itemId: 'meal_breakfast' },
      { slotHour: 12, id: 'lunch', label: 'Lunch (12:00)', itemId: 'meal_lunch' },
      { slotHour: 18, id: 'dinner', label: 'Dinner (18:00)', itemId: 'meal_dinner' }
    ];
    return {
      energyMax: Math.max(10, Math.round(Number(dl.energyMax ?? 100))),
      energyDrainPerHour: Math.max(0, Number(dl.energyDrainPerHour ?? 2)),
      matchEnergyMin: Math.max(1, Math.round(Number(dl.matchEnergyMin ?? 10))),
      matchEnergyMax: Math.max(1, Math.round(Number(dl.matchEnergyMax ?? 20))),
      mealSlots: Array.isArray(dl.mealSlots) && dl.mealSlots.length > 0 ? dl.mealSlots : defaultMealSlots,
      mealWarningMinutesBefore: Math.max(5, Math.round(Number(dl.mealWarningMinutesBefore ?? 60))),
      mealWindowDurationHours: Math.max(1, Number(dl.mealWindowDurationHours ?? 2)),
      missedMealEnergyPenalty: Math.max(0, Number(dl.missedMealEnergyPenalty ?? 15)),
      missedMealSkillPenalty: Math.max(0, Math.round(Number(dl.missedMealSkillPenalty ?? 1))),
      trainingMaxPerDay: Math.max(1, Math.round(Number(dl.trainingMaxPerDay ?? 1))),
      trainingSkillGain: Math.max(1, Math.round(Number(dl.trainingSkillGain ?? 1))),
      missedTrainingSkillPenalty: Math.max(0, Math.round(Number(dl.missedTrainingSkillPenalty ?? 1))),
      maxCatchUpPenaltyDays: Math.max(1, Math.round(Number(dl.maxCatchUpPenaltyDays ?? 14))),
      dailyMatchScheduleHour: Math.min(23, Math.max(1, Math.round(Number(dl.dailyMatchScheduleHour ?? 20)))),
      tacticsLockMinutesBefore: Math.max(5, Math.round(Number(dl.tacticsLockMinutesBefore ?? 60))),
      consumableShop: dl.consumableShop || {}
    };
  }

  function getLondonDateTimeParts(nowMs: number) {
    const dt = new Date(nowMs);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).formatToParts(dt);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0');
    const year = get('year');
    const month = get('month');
    const day = get('day');
    const hour = get('hour') % 24;
    const minute = get('minute');
    const second = get('second');
    const londonDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { year, month, day, hour, minute, second, londonDate };
  }

  function shiftLondonDate(londonDate: string, deltaDays: number): string {
    const [y, m, d] = londonDate.split('-').map(Number);
    const utc = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
    const yy = utc.getUTCFullYear();
    const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(utc.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function londonDateTimeToUtcMs(londonDate: string, hour: number, minute = 0, second = 0): number {
    const [y, m, d] = londonDate.split('-').map(Number);
    const targetUtcAsIfLondon = Date.UTC(y, (m || 1) - 1, d || 1, hour, minute, second);
    let candidate = targetUtcAsIfLondon;
    for (let i = 0; i < 2; i += 1) {
      const p = getLondonDateTimeParts(candidate);
      const renderedAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
      const diff = targetUtcAsIfLondon - renderedAsUtc;
      if (diff === 0) break;
      candidate += diff;
    }
    return candidate;
  }

  function normalizeBuffsList(raw: unknown): ActiveBuffItem[] {
    if (!Array.isArray(raw)) return [];
    const out: ActiveBuffItem[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const startedAt = typeof obj.startedAt === 'string' ? obj.startedAt : '';
      const expiresAt = typeof obj.expiresAt === 'string' ? obj.expiresAt : '';
      if (!startedAt || !expiresAt) continue;
      const sMs = new Date(startedAt).getTime();
      const eMs = new Date(expiresAt).getTime();
      if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) continue;
      out.push({
        id: String(obj.id || `BUF-${sMs}`),
        itemId: String(obj.itemId || 'buff_softdrink'),
        name: String(obj.name || 'Energy Buff'),
        type: 'energy_buff',
        startedAt,
        expiresAt,
        drainMultiplier: Number.isFinite(Number(obj.drainMultiplier)) ? Number(obj.drainMultiplier) : 0
      });
    }
    return out;
  }

  function computeTacticsLockStatus(cfg: EconomyConfig, nowMs: number) {
    const dl = getDailyLoopSettings(cfg);
    const londonInfo = getLondonTimeInfo(nowMs);
    const todayMatchStartMs = londonDateTimeToUtcMs(londonInfo.londonDate, dl.dailyMatchScheduleHour, 0, 0);
    const lockOffsetMs = dl.tacticsLockMinutesBefore * 60 * 1000;
    const todayLockStartMs = todayMatchStartMs - lockOffsetMs;
    const locked = nowMs >= todayLockStartMs && nowMs < todayMatchStartMs;

    const nextMatchStartMs = nowMs < todayMatchStartMs
      ? todayMatchStartMs
      : londonDateTimeToUtcMs(shiftLondonDate(londonInfo.londonDate, 1), dl.dailyMatchScheduleHour, 0, 0);
    const nextLockStartMs = nextMatchStartMs - lockOffsetMs;

    return {
      locked,
      dailyMatchScheduleHour: dl.dailyMatchScheduleHour,
      tacticsLockMinutesBefore: dl.tacticsLockMinutesBefore,
      lockStartAt: new Date(locked ? todayLockStartMs : nextLockStartMs).toISOString(),
      matchStartAt: new Date(locked ? todayMatchStartMs : nextMatchStartMs).toISOString(),
      unlocksAt: locked ? new Date(todayMatchStartMs).toISOString() : null,
      secondsUntilUnlock: locked ? Math.max(0, Math.ceil((todayMatchStartMs - nowMs) / 1000)) : 0,
      secondsUntilLock: locked ? 0 : Math.max(0, Math.ceil((nextLockStartMs - nowMs) / 1000)),
      secondsUntilMatch: Math.max(0, Math.ceil((nextMatchStartMs - nowMs) / 1000)),
      serverNowMs: nowMs,
      londonDate: londonInfo.londonDate,
      londonTime: londonInfo.londonTime,
      londonZoneAbbr: londonInfo.londonZoneAbbr
    };
  }

  async function lockAndEnsureProfileTx(tx: DbTx, authUser: AuthUser, cfg: EconomyConfig): Promise<ProfileRow> {
    await getOrCreateProfileTx(tx, authUser, cfg);
    const [locked] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.uid, authUser.uid))
      .limit(1)
      .for('update');
    if (!locked) {
      throw createHttpError(404, 'Akun player tidak ditemukan.', 'USER_NOT_FOUND');
    }
    return locked;
  }

  async function syncPlayerDailyStateTx(
    tx: DbTx,
    row: ProfileRow,
    cfg: EconomyConfig,
    nowMs: number
  ) {
    const dl = getDailyLoopSettings(cfg);
    const nowDt = new Date(nowMs);
    const londonInfo = getLondonTimeInfo(nowMs);
    const todayLondon = londonInfo.londonDate;
    const yesterdayLondon = shiftLondonDate(todayLondon, -1);
    const HOUR_MS = 3600 * 1000;

    let energy = Number.isFinite(Number(row.energy)) ? Number(row.energy) : dl.energyMax;
    const maxEnergy = Math.max(10, Number(row.maxEnergy || dl.energyMax));
    energy = Math.max(0, Math.min(maxEnergy, round2(energy)));

    const allBuffs = normalizeBuffsList(row.activeBuffs);
    const activeBuffs = allBuffs.filter((b) => new Date(b.expiresAt).getTime() > nowMs);

    let pendingSkillDelta = Number(row.pendingSkillDelta || 0);
    let energyTicksApplied = 0;
    let mealPenaltiesApplied = 0;
    let trainingPenaltiesApplied = 0;

    // 1. Hourly Energy Drain (-2%/jam London server clock, protected by active 6h/12h buff)
    const rawLastTickMs = row.lastEnergyTickAt ? row.lastEnergyTickAt.getTime() : nowMs;
    const currentHourFloorMs = Math.floor(nowMs / HOUR_MS) * HOUR_MS;
    const lastTickHourFloorMs = Math.floor(rawLastTickMs / HOUR_MS) * HOUR_MS;
    let nextLastEnergyTickAt = row.lastEnergyTickAt || nowDt;

    if (currentHourFloorMs > lastTickHourFloorMs) {
      const startHourMs = Math.max(
        lastTickHourFloorMs + HOUR_MS,
        currentHourFloorMs - dl.maxCatchUpPenaltyDays * 24 * HOUR_MS
      );
      for (let hMs = startHourMs; hMs <= currentHourFloorMs; hMs += HOUR_MS) {
        const hParts = getLondonDateTimeParts(hMs);
        const tickId = `energy:${row.uid}:${hParts.londonDate}T${String(hParts.hour).padStart(2, '0')}`;
        const protectingBuff = allBuffs.find((b) => {
          const sMs = new Date(b.startedAt).getTime();
          const eMs = new Date(b.expiresAt).getTime();
          return sMs <= hMs && eMs >= hMs;
        });
        const drain = protectingBuff ? round2(dl.energyDrainPerHour * protectingBuff.drainMultiplier) : dl.energyDrainPerHour;
        const nextE = Math.max(0, round2(energy - drain));
        const actualDelta = round2(nextE - energy);

        const inserted = await tx
          .insert(dailyLogs)
          .values({
            id: tickId,
            userId: row.uid,
            londonDate: hParts.londonDate,
            slotHour: hParts.hour,
            eventType: 'ENERGY_TICK',
            energyDelta: actualDelta,
            skillDelta: 0,
            meta: {
              protectedByBuff: protectingBuff ? protectingBuff.itemId : null,
              energyBefore: energy,
              energyAfter: nextE
            },
            createdAt: new Date(hMs)
          })
          .onConflictDoNothing({ target: dailyLogs.id })
          .returning({ id: dailyLogs.id });

        if (inserted.length > 0) {
          energy = nextE;
          energyTicksApplied += 1;
        }
      }
      nextLastEnergyTickAt = new Date(currentHourFloorMs);
    }

    // 2. Meal Schedule Penalties (00:00, 06:00, 12:00, 18:00 London)
    const rawLastMealCheckMs = row.lastMealCheckedAt
      ? row.lastMealCheckedAt.getTime()
      : (row.accountCreatedAt ? row.accountCreatedAt.getTime() : nowMs);
    const earliestMealDate = shiftLondonDate(todayLondon, -Math.min(7, dl.maxCatchUpPenaltyDays));
    const checkStartDate = getLondonDateTimeParts(rawLastMealCheckMs).londonDate;
    let cursorDate = checkStartDate < earliestMealDate ? earliestMealDate : checkStartDate;

    while (cursorDate <= todayLondon) {
      for (const slot of dl.mealSlots) {
        const slotStartMs = londonDateTimeToUtcMs(cursorDate, slot.slotHour, 0, 0);
        const deadlineMs = slotStartMs + dl.mealWindowDurationHours * HOUR_MS;
        if (deadlineMs > rawLastMealCheckMs && deadlineMs <= nowMs) {
          const fedId = `meal:${row.uid}:${cursorDate}:${slot.slotHour}`;
          const [fedLog] = await tx
            .select({ id: dailyLogs.id })
            .from(dailyLogs)
            .where(eq(dailyLogs.id, fedId))
            .limit(1);

          if (!fedLog) {
            const missId = `mealmiss:${row.uid}:${cursorDate}:${slot.slotHour}`;
            const nextE = Math.max(0, round2(energy - dl.missedMealEnergyPenalty));
            const actualEDelta = round2(nextE - energy);
            const insertedMiss = await tx
              .insert(dailyLogs)
              .values({
                id: missId,
                userId: row.uid,
                londonDate: cursorDate,
                slotHour: slot.slotHour,
                eventType: 'MEAL_MISSED_PENALTY',
                energyDelta: actualEDelta,
                skillDelta: -dl.missedMealSkillPenalty,
                meta: {
                  slotId: slot.id,
                  slotLabel: slot.label,
                  deadlineAt: new Date(deadlineMs).toISOString()
                },
                createdAt: new Date(deadlineMs)
              })
              .onConflictDoNothing({ target: dailyLogs.id })
              .returning({ id: dailyLogs.id });

            if (insertedMiss.length > 0) {
              energy = nextE;
              pendingSkillDelta -= dl.missedMealSkillPenalty;
              mealPenaltiesApplied += 1;
            }
          }
        }
      }
      cursorDate = shiftLondonDate(cursorDate, 1);
    }

    // 3. Daily Training Inactivity Decay (-1 skill per missed London day)
    let nextLastTrainingPenaltyDate = row.lastTrainingPenaltyDate || yesterdayLondon;
    if (nextLastTrainingPenaltyDate < yesterdayLondon) {
      const minPenaltyCheckStart = shiftLondonDate(todayLondon, -dl.maxCatchUpPenaltyDays);
      let dCursor = shiftLondonDate(nextLastTrainingPenaltyDate, 1);
      if (dCursor < minPenaltyCheckStart) dCursor = minPenaltyCheckStart;

      while (dCursor <= yesterdayLondon) {
        const trainId = `train:${row.uid}:${dCursor}`;
        let trainedOnDay = row.lastTrainingDate === dCursor;
        if (!trainedOnDay) {
          const [trainLog] = await tx
            .select({ id: dailyLogs.id })
            .from(dailyLogs)
            .where(eq(dailyLogs.id, trainId))
            .limit(1);
          trainedOnDay = Boolean(trainLog);
        }

        if (!trainedOnDay) {
          const missTrainId = `trainmiss:${row.uid}:${dCursor}`;
          const insertedDecay = await tx
            .insert(dailyLogs)
            .values({
              id: missTrainId,
              userId: row.uid,
              londonDate: dCursor,
              slotHour: null,
              eventType: 'TRAINING_MISSED_PENALTY',
              energyDelta: 0,
              skillDelta: -dl.missedTrainingSkillPenalty,
              meta: { reason: 'Tidak melaksanakan sesi latihan harian' },
              createdAt: new Date(londonDateTimeToUtcMs(shiftLondonDate(dCursor, 1), 0, 0, 0))
            })
            .onConflictDoNothing({ target: dailyLogs.id })
            .returning({ id: dailyLogs.id });

          if (insertedDecay.length > 0) {
            pendingSkillDelta -= dl.missedTrainingSkillPenalty;
            trainingPenaltiesApplied += 1;
          }
        }
        dCursor = shiftLondonDate(dCursor, 1);
      }
      nextLastTrainingPenaltyDate = yesterdayLondon;
    }

    // 4. Tactics lock window (19:00 - 20:00 London)
    const tacticsLock = computeTacticsLockStatus(cfg, nowMs);
    const nextTacticsLockedUntil = tacticsLock.locked && tacticsLock.unlocksAt ? new Date(tacticsLock.unlocksAt) : null;

    const prevBuffsJson = JSON.stringify(row.activeBuffs || []);
    const nextBuffsJson = JSON.stringify(activeBuffs);
    const needsProfileUpdate =
      energy !== round2(row.energy ?? 100) ||
      nextLastEnergyTickAt.getTime() !== (row.lastEnergyTickAt ? row.lastEnergyTickAt.getTime() : 0) ||
      (row.lastMealCheckedAt ? row.lastMealCheckedAt.getTime() : 0) < nowMs ||
      nextLastTrainingPenaltyDate !== (row.lastTrainingPenaltyDate || '') ||
      prevBuffsJson !== nextBuffsJson ||
      pendingSkillDelta !== Number(row.pendingSkillDelta || 0) ||
      (nextTacticsLockedUntil?.getTime() || null) !== (row.tacticsLockedUntil ? row.tacticsLockedUntil.getTime() : null);

    let updatedRow = row;
    if (needsProfileUpdate) {
      const [saved] = await tx
        .update(profiles)
        .set({
          energy,
          maxEnergy,
          lastEnergyTickAt: nextLastEnergyTickAt,
          lastMealCheckedAt: nowDt,
          lastTrainingPenaltyDate: nextLastTrainingPenaltyDate,
          activeBuffs,
          tacticsLockedUntil: nextTacticsLockedUntil,
          pendingSkillDelta,
          updatedAt: nowDt
        })
        .where(eq(profiles.uid, row.uid))
        .returning();
      if (saved) updatedRow = saved;
    }

    return {
      row: updatedRow,
      tacticsLock,
      syncStats: {
        energyTicksApplied,
        mealPenaltiesApplied,
        trainingPenaltiesApplied
      }
    };
  }

  async function syncReferralLifecycleTx(tx: DbTx, cfg: EconomyConfig, nowMs: number) {
    const refCfg = getReferralSettings(cfg);
    const nowDt = new Date(nowMs);
    const auctionEndsAt = new Date(nowMs + refCfg.auctionDurationDays * DAY_MS);

    // 1. Lepaskan (Release) downline yang masa baktinya sudah habis -> FREE
    const expiredDownlines = await tx
      .select()
      .from(profiles)
      .where(
        and(
          eq(profiles.referralStatus, 'BOUND'),
          lte(profiles.referralTenureExpiresAt, nowDt)
        )
      )
      .for('update');

    for (const d of expiredDownlines) {
      await tx
        .update(profiles)
        .set({
          referralStatus: 'FREE',
          lastUplineUid: d.referredBy || d.lastUplineUid || null,
          referredBy: null,
          updatedAt: nowDt
        })
        .where(eq(profiles.uid, d.uid));
    }

    // 2. Selesaikan (Settle) lelang yang sudah lewat 7 hari
    const endedAuctions = await tx
      .select()
      .from(referralAuctions)
      .where(
        and(
          eq(referralAuctions.status, 'OPEN'),
          lte(referralAuctions.endsAt, nowDt)
        )
      )
      .for('update');

    for (const auc of endedAuctions) {
      if (auc.highestBidderUid && Number(auc.bidCount || 0) > 0 && Number(auc.currentBidGold || 0) > 0) {
        const tenureDays = Number(auc.tenureDaysOnWin || refCfg.auctionWonTenureDays);
        const newExpiresAt = new Date(nowMs + tenureDays * DAY_MS);

        await tx
          .update(referralAuctions)
          .set({
            status: 'SETTLED',
            winnerUid: auc.highestBidderUid,
            winnerAkun: auc.highestBidderAkun || auc.highestBidderUid,
            settledAt: nowDt,
            updatedAt: nowDt
          })
          .where(eq(referralAuctions.id, auc.id));

        await tx
          .update(profiles)
          .set({
            referredBy: auc.highestBidderUid,
            referralStatus: 'BOUND',
            referralBoundAt: nowDt,
            referralTenureExpiresAt: newExpiresAt,
            referralCommissionMatches: 0,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, auc.downlineUid));
      } else {
        await tx
          .update(referralAuctions)
          .set({
            status: 'UNSOLD',
            settledAt: nowDt,
            updatedAt: nowDt
          })
          .where(eq(referralAuctions.id, auc.id));
      }
    }

    // 3. Pastikan semua player berstatus FREE masuk ke daftar Lelang Referral OPEN (7 hari)
    const freeProfiles = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.referralStatus, 'FREE'));

    if (freeProfiles.length > 0) {
      const openAuctions = await tx
        .select({ downlineUid: referralAuctions.downlineUid })
        .from(referralAuctions)
        .where(eq(referralAuctions.status, 'OPEN'));
      const openDownlineSet = new Set(openAuctions.map((a) => a.downlineUid));

      for (const fp of freeProfiles) {
        if (!openDownlineSet.has(fp.uid)) {
          const aucId = `AUC-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          await tx.insert(referralAuctions).values({
            id: aucId,
            downlineUid: fp.uid,
            downlineAkun: fp.email || fp.uid,
            previousUplineUid: fp.lastUplineUid || null,
            status: 'OPEN',
            minBidGold: refCfg.minBidGold,
            currentBidGold: 0,
            bidCount: 0,
            tenureDaysOnWin: refCfg.auctionWonTenureDays,
            bidsHistory: [],
            startedAt: nowDt,
            endsAt: auctionEndsAt,
            createdAt: nowDt,
            updatedAt: nowDt
          });
          openDownlineSet.add(fp.uid);
        }
      }
    }
  }

  type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

  async function getOrCreateProfileTx(tx: DbTx, authUser: AuthUser, cfg: EconomyConfig): Promise<ProfileRow> {
    const nowMs = nowFn();
    const nowDt = new Date(nowMs);
    const starter = cfg.starterBalance;
    const accountCreatedAt = Number.isFinite(authUser.createdAtMs)
      ? new Date(Number(authUser.createdAtMs))
      : nowDt;
    const generatedRefCode = generateReferralCodeForUid(authUser.uid);
    const dl = getDailyLoopSettings(cfg);
    const todayLondon = getLondonTimeInfo(nowMs).londonDate;
    const yesterdayLondon = shiftLondonDate(todayLondon, -1);

    await tx
      .insert(profiles)
      .values({
        uid: authUser.uid,
        email: authUser.email || authUser.uid,
        diamond: Number(starter.diamonds),
        gold: Number(starter.gold),
        currency: Number(starter.currency),
        dailyMatches: 0,
        totalMatches: 0,
        kycVerified: false,
        kycStatus: 'unverified',
        referralCode: generatedRefCode,
        referralStatus: 'NONE',
        referralCommissionMatches: 0,
        referralTotalMatches: 0,
        energy: dl.energyMax,
        maxEnergy: dl.energyMax,
        lastEnergyTickAt: nowDt,
        lastMealCheckedAt: nowDt,
        lastTrainingPenaltyDate: yesterdayLondon,
        activeBuffs: [],
        pendingSkillDelta: 0,
        security: normalizeSecurity({}),
        accountCreatedAt,
        createdAt: nowDt,
        updatedAt: nowDt
      })
      .onConflictDoNothing({ target: profiles.uid });

    const [row] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.uid, authUser.uid))
      .for('update');

    if (!row) {
      throw createHttpError(500, 'Gagal memuat profil wallet pemain.', 'PROFILE_LOAD_FAILED');
    }

    const patch: Partial<typeof profiles.$inferInsert> = {};
    if (authUser.email && (!row.email || row.email === row.uid)) {
      patch.email = authUser.email;
    }
    if (!row.referralCode) {
      patch.referralCode = generatedRefCode;
    }
    if (Object.keys(patch).length > 0) {
      patch.updatedAt = nowDt;
      const [updated] = await tx
        .update(profiles)
        .set(patch)
        .where(eq(profiles.uid, authUser.uid))
        .returning();
      return updated;
    }

    return row;
  }

  async function insertImmutableLedgerTx(
    tx: DbTx,
    entry: {
      user_id: string;
      akun: string;
      jenis_transaksi: 'masuk' | 'keluar' | 'sink';
      kategori: string;
      mata_uang: 'currency' | 'gold' | 'diamond';
      jumlah: number;
      fee?: number;
      saldo_sebelum: number;
      saldo_sesudah: number;
      ref_id?: string | null;
      keterangan?: string;
    }
  ) {
    const nowMs = nowFn();
    const id = `LDG-${nowMs}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const [inserted] = await tx
      .insert(ledger)
      .values({
        id,
        waktu: new Date(nowMs),
        userId: String(entry.user_id),
        akun: String(entry.akun || entry.user_id),
        jenisTransaksi: entry.jenis_transaksi,
        kategori: String(entry.kategori),
        mataUang: entry.mata_uang,
        jumlah: round4(entry.jumlah),
        fee: round4(entry.fee || 0),
        saldoSebelum: round4(entry.saldo_sebelum),
        saldoSesudah: round4(entry.saldo_sesudah),
        refId: entry.ref_id ? String(entry.ref_id) : null,
        keterangan: String(entry.keterangan || '')
      })
      .returning();
    return ledgerRowToClient(inserted);
  }

  async function insertSecurityEventTx(
    tx: DbTx,
    event: {
      user_id: string;
      akun: string;
      eventType: string;
      severity?: string;
      ip?: string | null;
      deviceId?: string | null;
      detail?: string;
      meta?: Record<string, unknown> | null;
    }
  ) {
    const nowMs = nowFn();
    const id = `SEC-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const [inserted] = await tx
      .insert(securityEvents)
      .values({
        id,
        waktu: new Date(nowMs),
        userId: String(event.user_id || ''),
        akun: String(event.akun || event.user_id || ''),
        eventType: String(event.eventType || 'SECURITY_ALERT'),
        severity: String(event.severity || 'medium'),
        ip: event.ip || null,
        deviceId: event.deviceId || null,
        detail: String(event.detail || ''),
        meta: event.meta || null
      })
      .returning();
    return securityEventRowToClient(inserted);
  }

  async function flagProfileSecurityTx(
    tx: DbTx,
    row: ProfileRow,
    sec: SecurityState,
    params: {
      flagCode: string;
      reason: string;
      scoreDelta?: number;
      meta?: ReturnType<typeof normalizeRequestMeta>;
      markFlagged?: boolean;
      eventType?: string;
      severity?: string;
      extraMeta?: Record<string, unknown> | null;
    }
  ) {
    const nowIso = new Date(nowFn()).toISOString();
    if (params.markFlagged !== false) {
      sec.flagged = true;
      sec.lastFlaggedAt = nowIso;
    }
    sec.riskScore = Math.min(100, Number(sec.riskScore || 0) + Number(params.scoreDelta || 0));
    if (params.flagCode && !sec.flags.includes(params.flagCode)) {
      sec.flags.push(params.flagCode);
    }
    if (params.reason) {
      sec.flagReasons.push(`${nowIso.slice(0, 19)}Z: ${params.reason}`);
      if (sec.flagReasons.length > 15) sec.flagReasons = sec.flagReasons.slice(-15);
    }

    await insertSecurityEventTx(tx, {
      user_id: row.uid,
      akun: row.email,
      eventType: params.eventType || params.flagCode,
      severity: params.severity || 'high',
      ip: params.meta?.ip || null,
      deviceId: params.meta?.deviceId || null,
      detail: params.reason,
      meta: params.extraMeta || null
    });
  }

  function getAllowedAdminEmails(cfg?: EconomyConfig): string[] {
    const envRaw = String(process.env.ADMIN_EMAILS || '').trim();
    if (envRaw) {
      return envRaw
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
    }
    const activeCfg = cfg || loadConfig();
    const list = Array.isArray(activeCfg?.admin?.allowedEmails) ? activeCfg.admin.allowedEmails : [];
    return list
      .map((e) => String(e || '').trim().toLowerCase())
      .filter(Boolean);
  }

  function isAllowedAdminEmail(email: string, cfg?: EconomyConfig): boolean {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized) return false;
    return getAllowedAdminEmails(cfg).includes(normalized);
  }

  async function recordUnauthorizedAdminAttempt(
    authUser: AuthUser | null,
    reqMeta: RequestMetaInput = {},
    routeInfo: { method?: string; path?: string; reason?: string } = {}
  ) {
    const meta = normalizeRequestMeta(reqMeta);
    const email = String(authUser?.email || '').trim().toLowerCase() || 'unknown';
    const uid = String(authUser?.uid || '').trim() || 'anonymous';
    const method = String(routeInfo.method || 'UNKNOWN').toUpperCase();
    const reqPath = String(routeInfo.path || '/api/admin').slice(0, 200);
    const reason = String(routeInfo.reason || 'EMAIL_NOT_IN_ADMIN_ALLOWLIST').slice(0, 120);

    console.warn(
      `[SECURITY][UNAUTHORIZED_ADMIN_ACCESS] email=${email} uid=${uid} method=${method} path=${reqPath} ip=${meta.ip || '-'} device=${meta.deviceId || '-'} reason=${reason}`
    );

    if (!isDatabaseConfigured()) return;

    try {
      await db.transaction(async (tx) => {
        const detail = `Percobaan akses ilegal ke endpoint Admin (${method} ${reqPath}) oleh ${email} [${reason}]`;
        await insertSecurityEventTx(tx, {
          user_id: uid,
          akun: email,
          eventType: 'UNAUTHORIZED_ADMIN_ACCESS',
          severity: 'critical',
          ip: meta.ip || null,
          deviceId: meta.deviceId || null,
          detail,
          meta: {
            method,
            path: reqPath,
            reason,
            userAgent: meta.userAgent || null
          }
        });

        if (authUser?.uid) {
          const [existing] = await tx
            .select()
            .from(profiles)
            .where(eq(profiles.uid, authUser.uid))
            .for('update');
          if (existing) {
            const sec = normalizeSecurity(existing.security);
            const nowIso = new Date(nowFn()).toISOString();
            sec.flagged = true;
            sec.lastFlaggedAt = nowIso;
            sec.riskScore = Math.min(100, Number(sec.riskScore || 0) + 40);
            if (!sec.flags.includes('UNAUTHORIZED_ADMIN_ACCESS')) {
              sec.flags.push('UNAUTHORIZED_ADMIN_ACCESS');
            }
            sec.flagReasons.push(`${nowIso.slice(0, 19)}Z: ${detail}`);
            if (sec.flagReasons.length > 15) sec.flagReasons = sec.flagReasons.slice(-15);
            recordContextIntoSecurity(sec, meta);
            await tx
              .update(profiles)
              .set({ security: sec, updatedAt: new Date(nowFn()) })
              .where(eq(profiles.uid, authUser.uid));
          }
        }
      });
    } catch (err) {
      console.error('[SecurityAudit] Gagal menyimpan log percobaan akses admin ilegal ke DB:', err);
    }
  }

  function assertAdmin(authUser: AuthUser, message = 'Hanya Admin/Owner yang dapat mengakses fitur ini.') {
    const email = String(authUser?.email || '').trim().toLowerCase();
    if (!isAllowedAdminEmail(email)) {
      throw createHttpError(403, message, 'FORBIDDEN');
    }
    return email;
  }

  async function getWallet(authUser: AuthUser, reqMeta: RequestMetaInput = {}) {
    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const meta = normalizeRequestMeta(reqMeta);
      const wallet = await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const nowMs = nowFn();
        const { row } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        const changed = recordContextIntoSecurity(sec, meta);
        if (changed) {
          const [updated] = await tx
            .update(profiles)
            .set({ security: sec, updatedAt: new Date(nowMs) })
            .where(eq(profiles.uid, authUser.uid))
            .returning();
          return profileToWallet(updated);
        }
        return profileToWallet(row);
      });
      return {
        wallet,
        configVersion: cfg.version
      };
    } catch (err) {
      sanitizeDbError(err, 'getWallet');
    }
  }

  async function getLedger(authUser: AuthUser, opts: { limit?: unknown } = {}) {
    try {
      const limit = Math.min(Math.max(Number(opts.limit || 100), 1), 500);
      const rows = await db
        .select()
        .from(ledger)
        .where(eq(ledger.userId, authUser.uid))
        .orderBy(desc(ledger.seq))
        .limit(limit);
      return rows.map(ledgerRowToClient);
    } catch (err) {
      sanitizeDbError(err, 'getLedger');
    }
  }

  async function startMatch(authUser: AuthUser, _body: Record<string, unknown> = {}, reqMeta: RequestMetaInput = {}) {
    try {
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const dl = getDailyLoopSettings(cfg);
      const meta = normalizeRequestMeta(reqMeta);
      const anti = cfg.antiAbuse || {};
      const effectiveCooldownMs = getEffectiveMatchCooldownMs(cfg);

      return await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const nowMs = nowFn();
        const { row } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        const londonInfo = getLondonTimeInfo(nowMs);
        const serverDateTime = londonInfo.utcIso;
        const todayStr = londonInfo.londonDate;

        const effectiveDailyMatches = row.lastMatchDate === todayStr ? Number(row.dailyMatches || 0) : 0;

        const maxMatchesPerDay = Number(cfg.matchReward.maxMatchesPerDay);
        if (effectiveDailyMatches >= maxMatchesPerDay) {
          throw createHttpError(
            429,
            `Batas harian tercapai! Anda sudah memainkan ${maxMatchesPerDay} pertandingan hari ini (Reset 00:00 London).`,
            'DAILY_MATCH_LIMIT',
            { matchesToday: effectiveDailyMatches, maxMatchesPerDay, serverNowMs: nowMs, serverDateTime }
          );
        }

        const minIntervalSec = Number(anti.minMatchIntervalSeconds || 120);
        if (row.lastMatchTimestamp) {
          const lastMs = row.lastMatchTimestamp.getTime();
          const elapsedMs = nowMs - lastMs;
          if (Number.isFinite(lastMs) && elapsedMs < minIntervalSec * 1000) {
            const elapsedSec = Math.max(0, Math.round(elapsedMs / 1000));
            throw createHttpError(
              429,
              `Permintaan ditolak sistem Anti-Bot: Tunggu minimal ${minIntervalSec} detik antar pertandingan (baru ${elapsedSec} detik).`,
              'BOT_MATCH_TOO_FAST',
              { elapsedSec, minIntervalSec, serverNowMs: nowMs, serverDateTime }
            );
          }
          if (effectiveCooldownMs > 0 && Number.isFinite(lastMs) && elapsedMs < effectiveCooldownMs) {
            const remainMinutes = Math.ceil((effectiveCooldownMs - elapsedMs) / 60000);
            throw createHttpError(
              429,
              `Cooldown match aktif. Tunggu ${remainMinutes} menit lagi.`,
              'MATCH_COOLDOWN',
              { remainMinutes, serverNowMs: nowMs, serverDateTime }
            );
          }
        }

        const energyCost =
          dl.matchEnergyMax > dl.matchEnergyMin
            ? crypto.randomInt(dl.matchEnergyMin, dl.matchEnergyMax + 1)
            : dl.matchEnergyMin;
        const currentEnergy = round2(row.energy ?? dl.energyMax);
        const requiredEnergy = Math.max(MIN_MATCH_ENERGY, energyCost);
        if (currentEnergy < requiredEnergy) {
          throw createHttpError(
            400,
            `Energi minimal ${requiredEnergy}% buat main. Energi kamu sekarang ${currentEnergy}%.`,
            'INSUFFICIENT_ENERGY',
            { currentEnergy, requiredEnergy, serverNowMs: nowMs }
          );
        }

        const opponents = [
          'Bot Garuda Esports',
          'Bot Naga Merah',
          'Bot Banteng FC',
          'Bot Elang Jawa',
          'Bot Harimau Sumatra',
          'Bot Satria Muda',
          'Bot Bima Sakti',
          'Bot Persija Cyber',
          'Bot Persib Legends'
        ];
        const opponent = opponents[crypto.randomInt(0, opponents.length)];
        const homeScore = crypto.randomInt(0, 6);
        const awayScore = crypto.randomInt(0, 6);
        const result: 'win' | 'draw' | 'lose' =
          homeScore > awayScore ? 'win' : homeScore === awayScore ? 'draw' : 'lose';
        const matchId = `MCH-${nowMs}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

        sec.pendingMatch = {
          matchId,
          opponent,
          homeScore,
          awayScore,
          result,
          energyCost,
          createdAtMs: nowMs,
          startedAt: serverDateTime
        };
        recordContextIntoSecurity(sec, meta);

        await tx
          .update(profiles)
          .set({
            dailyMatches: effectiveDailyMatches,
            lastMatchDate: todayStr,
            security: sec,
            updatedAt: new Date(nowMs)
          })
          .where(eq(profiles.uid, authUser.uid));

        return {
          match: {
            matchId,
            opponent,
            homeScore,
            awayScore,
            result,
            energyCost,
            startedAt: serverDateTime
          },
          energy: currentEnergy,
          energyCost,
          matchesToday: effectiveDailyMatches,
          dailyMatches: effectiveDailyMatches,
          maxMatchesPerDay,
          serverNowMs: nowMs,
          serverDateTime,
          todayStr,
          serverTime: londonInfo,
          nextMatchAvailableAt: new Date(
            effectiveCooldownMs > 0
              ? nowMs + effectiveCooldownMs
              : londonDateTimeToUtcMs(shiftLondonDate(todayStr, 1), 0, 0, 0)
          ).toISOString()
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'startMatch');
    }
  }

  async function claimMatchReward(authUser: AuthUser, body: Record<string, unknown> = {}, reqMeta: RequestMetaInput = {}) {
    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const dl = getDailyLoopSettings(cfg);
      const meta = normalizeRequestMeta(reqMeta);
      const anti = cfg.antiAbuse || {};
      const effectiveCooldownMs = getEffectiveMatchCooldownMs(cfg);

      const tampered = detectTamperedFields(body, [
        'reward',
        'amount',
        'currency',
        'diamonds',
        'gold',
        'balance',
        'newBalance',
        'user_id',
        'uid'
      ]);

      return await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const nowMs = nowFn();
        const { row } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        await syncReferralLifecycleTx(tx, cfg, nowMs);
        const londonInfo = getLondonTimeInfo(nowMs);
        const todayStr = londonInfo.londonDate;

        // Reset hitungan harian ke 0 jika hari London berganti
        const currentDailyMatches = row.lastMatchDate === todayStr ? Number(row.dailyMatches || 0) : 0;

        const oneHourAgo = nowMs - 60 * 60 * 1000;
        sec.matchAttemptTimestamps = sec.matchAttemptTimestamps.filter((ts) => Number(ts) >= oneHourAgo);
        sec.matchAttemptTimestamps.push(nowMs);

        const maxPerHour = Number(anti.maxMatchRequestsPerHour || 10);
        const minIntervalSec = Number(anti.minMatchIntervalSeconds || 120);
        const flagThreshold = Number(anti.botFlagThresholdAttempts || 3);
        const attemptsIn1Min = sec.matchAttemptTimestamps.filter((ts) => nowMs - Number(ts) <= 60 * 1000).length;

        if (sec.matchAttemptTimestamps.length > maxPerHour) {
          sec.botSpamAttempts += 1;
          await flagProfileSecurityTx(tx, row, sec, {
            flagCode: 'BOT_HOURLY_RATE_LIMIT',
            reason: `Bot rate limit terlampaui (${sec.matchAttemptTimestamps.length} request match dalam 1 jam, batas ${maxPerHour}/jam).`,
            scoreDelta: 40,
            meta,
            markFlagged: true
          });
          await tx
            .update(profiles)
            .set({ security: sec, updatedAt: new Date(nowMs) })
            .where(eq(profiles.uid, authUser.uid));
          throw createHttpError(
            429,
            `Akses ditolak sistem Anti-Bot: Terlalu banyak request match dalam 1 jam (${sec.matchAttemptTimestamps.length}/${maxPerHour}). Akun Anda telah ditandai untuk review.`,
            'BOT_RATE_LIMIT',
            { flagged: true, security: sec }
          );
        }

        const incomingMatchId =
          typeof body?.matchId === 'string' && body.matchId.trim() ? body.matchId.trim().slice(0, 128) : null;

        let alreadyClaimedMatch = false;
        if (incomingMatchId) {
          if (sec.rewardedMatchIds.includes(incomingMatchId)) {
            alreadyClaimedMatch = true;
          } else {
            const [existingMatch] = await tx
              .select({ id: matches.id })
              .from(matches)
              .where(eq(matches.id, incomingMatchId))
              .limit(1);
            if (existingMatch) alreadyClaimedMatch = true;
          }
        }

        if (alreadyClaimedMatch && incomingMatchId) {
          sec.botSpamAttempts += 1;
          await flagProfileSecurityTx(tx, row, sec, {
            flagCode: 'BOT_REPLAY_MATCH',
            reason: `Percobaan klaim ulang Match ID duplikat (${incomingMatchId}).`,
            scoreDelta: 30,
            meta,
            markFlagged: sec.botSpamAttempts >= flagThreshold
          });
          await tx
            .update(profiles)
            .set({ security: sec, updatedAt: new Date(nowMs) })
            .where(eq(profiles.uid, authUser.uid));
          throw createHttpError(
            409,
            `Permintaan ditolak server: Match ID (${incomingMatchId}) sudah pernah diklaim sebelumnya.`,
            'DUPLICATE_MATCH_ID'
          );
        }

        if (row.lastMatchTimestamp) {
          const lastMs = row.lastMatchTimestamp.getTime();
          const elapsedMs = nowMs - lastMs;
          if (Number.isFinite(lastMs) && elapsedMs < minIntervalSec * 1000) {
            sec.fastMatchAttempts += 1;
            sec.botSpamAttempts += 1;
            const elapsedSec = Math.max(0, Math.round(elapsedMs / 1000));
            const shouldFlag = attemptsIn1Min >= flagThreshold || sec.fastMatchAttempts >= 2;
            await flagProfileSecurityTx(tx, row, sec, {
              flagCode: 'BOT_RAPID_MATCH',
              reason: `Interval match tidak wajar (${elapsedSec} detik setelah match sebelumnya, minimal ${minIntervalSec} detik). Percobaan 1 menit terakhir: ${attemptsIn1Min}.`,
              scoreDelta: shouldFlag ? 35 : 15,
              meta,
              markFlagged: shouldFlag
            });
            await tx
              .update(profiles)
              .set({ security: sec, updatedAt: new Date(nowMs) })
              .where(eq(profiles.uid, authUser.uid));
            throw createHttpError(
              429,
              `Permintaan ditolak sistem Anti-Bot: Waktu penyelesaian match terlalu cepat (${elapsedSec} detik, minimal ${minIntervalSec} detik antar match).${shouldFlag ? ' Akun telah ditandai mencurigakan.' : ''}`,
              'BOT_MATCH_TOO_FAST',
              { flagged: sec.flagged, elapsedSec, minIntervalSec, attemptsIn1Min }
            );
          }
        }

        const maxMatchesPerDay = Number(cfg.matchReward.maxMatchesPerDay);
        if (currentDailyMatches >= maxMatchesPerDay) {
          sec.botSpamAttempts += 1;
          if (attemptsIn1Min >= flagThreshold || sec.botSpamAttempts >= flagThreshold) {
            await flagProfileSecurityTx(tx, row, sec, {
              flagCode: 'BOT_DAILY_SPAM',
              reason: `Spam request setelah batas harian (${maxMatchesPerDay} match/hari) tercapai.`,
              scoreDelta: 25,
              meta,
              markFlagged: true
            });
          }
          await tx
            .update(profiles)
            .set({
              dailyMatches: currentDailyMatches,
              lastMatchDate: todayStr,
              security: sec,
              updatedAt: new Date(nowMs)
            })
            .where(eq(profiles.uid, authUser.uid));
          throw createHttpError(
            429,
            `Batas harian tercapai! Maksimal ${maxMatchesPerDay} match per hari.${sec.flagged ? ' Aktivitas spam Anda telah ditandai.' : ''}`,
            'DAILY_MATCH_LIMIT',
            { flagged: sec.flagged }
          );
        }

        if (row.lastMatchTimestamp && effectiveCooldownMs > 0) {
          const lastMs = row.lastMatchTimestamp.getTime();
          if (Number.isFinite(lastMs) && nowMs - lastMs < effectiveCooldownMs) {
            sec.botSpamAttempts += 1;
            if (attemptsIn1Min >= flagThreshold || sec.botSpamAttempts >= flagThreshold) {
              await flagProfileSecurityTx(tx, row, sec, {
                flagCode: 'BOT_COOLDOWN_SPAM',
                reason: `Spam request match selama masa cooldown.`,
                scoreDelta: 25,
                meta,
                markFlagged: true
              });
            }
            await tx
              .update(profiles)
              .set({ security: sec, updatedAt: new Date(nowMs) })
              .where(eq(profiles.uid, authUser.uid));
            const remainMinutes = Math.ceil((effectiveCooldownMs - (nowMs - lastMs)) / 60000);
            throw createHttpError(
              429,
              `Cooldown match aktif. Tunggu ${remainMinutes} menit lagi.`,
              'MATCH_COOLDOWN',
              { flagged: sec.flagged }
            );
          }
        }

        const allowedResults = new Set(['win', 'draw', 'lose']);
        const hasPending = Boolean(
          sec.pendingMatch && (!incomingMatchId || sec.pendingMatch.matchId === incomingMatchId)
        );
        const pending = sec.pendingMatch;
        const result: 'win' | 'draw' | 'lose' = hasPending && pending
          ? pending.result
          : allowedResults.has(String(body?.result))
            ? (body.result as 'win' | 'draw' | 'lose')
            : 'lose';
        const opponent = hasPending && pending
          ? pending.opponent
          : typeof body?.opponent === 'string' && body.opponent.trim()
            ? body.opponent.trim().slice(0, 80)
            : 'Bot Lawan';
        const homeScore = hasPending && pending ? Number(pending.homeScore || 0) : result === 'win' ? 2 : result === 'draw' ? 1 : 0;
        const awayScore = hasPending && pending ? Number(pending.awayScore || 0) : result === 'win' ? 0 : result === 'draw' ? 1 : 2;
        const matchId = hasPending && pending ? pending.matchId : incomingMatchId || `MCH-${nowMs}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const startedAt = hasPending && pending ? new Date(pending.startedAt) : new Date(nowMs);

        const energyCost =
          hasPending && pending && Number.isFinite(Number(pending.energyCost))
            ? Number(pending.energyCost)
            : (dl.matchEnergyMax > dl.matchEnergyMin
                ? crypto.randomInt(dl.matchEnergyMin, dl.matchEnergyMax + 1)
                : dl.matchEnergyMin);
        const currentEnergy = round2(row.energy ?? dl.energyMax);
        if (currentEnergy < energyCost) {
          throw createHttpError(
            400,
            `Energi klub tidak cukup (${currentEnergy}%), butuh ${energyCost}% untuk menyelesaikan pertandingan.`,
            'INSUFFICIENT_ENERGY',
            { currentEnergy, requiredEnergy: energyCost }
          );
        }
        const nextEnergy = Math.max(0, round2(currentEnergy - energyCost));

        const mr = cfg.matchReward;
        const base = Number(mr.perMatchCurrency);
        const eventBonus = Number(mr.eventBonusCurrency || 0);
        const outcomeBonus =
          result === 'win'
            ? Number(mr.winBonusCurrency)
            : result === 'draw'
              ? Number(mr.drawBonusCurrency)
              : Number(mr.lossBonusCurrency);
        const reward = round4(base + outcomeBonus + eventBonus);

        const beforeCurrency = round4(row.currency);
        const nextDailyMatches = currentDailyMatches + 1;
        const serverDt = new Date(nowMs);
        const serverDateTime = serverDt.toISOString();

        const matchScorePoints = computeMatchScorePoints(result, homeScore, awayScore);
        sec.pendingMatch = null;
        sec.rewardedMatchIds.push(matchId);
        if (sec.rewardedMatchIds.length > 50) sec.rewardedMatchIds = sec.rewardedMatchIds.slice(-50);
        if (typeof body?.teamName === 'string' && body.teamName.trim()) {
          sec.teamName = body.teamName.trim().slice(0, 80);
        }
        const updatedLeaderboard = applyMatchPointsToSecurity(sec, matchScorePoints, londonInfo, matchId);
        recordContextIntoSecurity(sec, meta);

        // Penambahan saldo & pemotongan energi atomik di SQL
        const [updatedRow] = await tx
          .update(profiles)
          .set({
            currency: sql`ROUND((COALESCE(${profiles.currency}, 0) + ${reward})::numeric, 4)::double precision`,
            energy: nextEnergy,
            dailyMatches: nextDailyMatches,
            lastMatchDate: todayStr,
            lastMatchTimestamp: serverDt,
            totalMatches: sql`COALESCE(${profiles.totalMatches}, 0) + 1`,
            security: sec,
            updatedAt: serverDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        const afterCurrency = round4(updatedRow.currency);

        await tx.insert(matches).values({
          id: matchId,
          userId: authUser.uid,
          opponent,
          homeScore,
          awayScore,
          result,
          rewardCurrency: reward,
          matchDateLondon: todayStr,
          startedAt,
          finishedAt: serverDt
        });

        await tx
          .insert(dailyLogs)
          .values({
            id: `match:${authUser.uid}:${matchId}`,
            userId: authUser.uid,
            londonDate: todayStr,
            slotHour: getLondonDateTimeParts(nowMs).hour,
            eventType: 'MATCH_COMPLETED',
            energyDelta: -energyCost,
            skillDelta: 0,
            meta: {
              matchId,
              opponent,
              result,
              rewardCurrency: reward,
              energyBefore: currentEnergy,
              energyAfter: nextEnergy
            },
            createdAt: serverDt
          })
          .onConflictDoNothing({ target: dailyLogs.id });

        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: updatedRow.email,
          jenis_transaksi: 'masuk',
          kategori: 'match_reward',
          mata_uang: 'currency',
          jumlah: reward,
          fee: 0,
          saldo_sebelum: beforeCurrency,
          saldo_sesudah: afterCurrency,
          ref_id: matchId,
          keterangan: `Hadiah Pertandingan (${result.toUpperCase()} vs ${opponent}, Energi -${energyCost}%)`
        });

        // Referral Bagi Hasil (5% ke Upline selama Masa Bakti & <= maxCommissionMatches, atau ke Admin jika FREE)
        let referralCommissionInfo: Record<string, unknown> | null = null;
        const refCfg = getReferralSettings(cfg);
        let latestDownline = updatedRow;

        if (refCfg.enabled && reward > 0 && refCfg.commissionPercent > 0) {
          const [refetchedDownline] = await tx
            .select()
            .from(profiles)
            .where(eq(profiles.uid, authUser.uid))
            .for('update');
          if (refetchedDownline) {
            latestDownline = refetchedDownline;
          }

          const commissionAmount = round4((reward * refCfg.commissionPercent) / 100);
          const nextMatchNum = Number(latestDownline.referralCommissionMatches || 0) + 1;
          const nextTotalRefMatches = Number(latestDownline.referralTotalMatches || 0) + 1;

          if (
            commissionAmount > 0 &&
            latestDownline.referralStatus === 'BOUND' &&
            latestDownline.referredBy &&
            latestDownline.referredBy !== authUser.uid &&
            (!latestDownline.referralTenureExpiresAt || latestDownline.referralTenureExpiresAt.getTime() > nowMs) &&
            Number(latestDownline.referralCommissionMatches || 0) < refCfg.maxCommissionMatches
          ) {
            const [uplineRow] = await tx
              .select()
              .from(profiles)
              .where(eq(profiles.uid, latestDownline.referredBy))
              .for('update');

            if (uplineRow) {
              const uplineBefore = round4(uplineRow.currency);
              const [uplineUpdated] = await tx
                .update(profiles)
                .set({
                  currency: sql`ROUND((COALESCE(${profiles.currency}, 0) + ${commissionAmount})::numeric, 4)::double precision`,
                  updatedAt: serverDt
                })
                .where(eq(profiles.uid, uplineRow.uid))
                .returning();
              const uplineAfter = round4(uplineUpdated.currency);

              const refLedger = await insertImmutableLedgerTx(tx, {
                user_id: uplineRow.uid,
                akun: uplineRow.email,
                jenis_transaksi: 'masuk',
                kategori: 'referral_commission',
                mata_uang: 'currency',
                jumlah: commissionAmount,
                fee: 0,
                saldo_sebelum: uplineBefore,
                saldo_sesudah: uplineAfter,
                ref_id: matchId,
                keterangan: `Komisi Referral ${refCfg.commissionPercent}% dari ${maskEmailOrName(updatedRow.email)} (Match #${nextMatchNum}/${refCfg.maxCommissionMatches})`
              });

              const earningId = `RFE-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
              await tx.insert(referralEarnings).values({
                id: earningId,
                waktu: serverDt,
                uplineUid: uplineRow.uid,
                uplineAkun: uplineRow.email,
                downlineUid: authUser.uid,
                downlineAkun: updatedRow.email,
                matchId,
                matchRewardCurrency: reward,
                commissionPercent: refCfg.commissionPercent,
                commissionAmount,
                recipientType: 'UPLINE',
                downlineMatchNumber: nextMatchNum,
                ledgerId: refLedger.id
              });

              const [patchedDownline] = await tx
                .update(profiles)
                .set({
                  referralCommissionMatches: nextMatchNum,
                  referralTotalMatches: nextTotalRefMatches,
                  updatedAt: serverDt
                })
                .where(eq(profiles.uid, authUser.uid))
                .returning();
              if (patchedDownline) latestDownline = patchedDownline;

              referralCommissionInfo = {
                recipientType: 'UPLINE',
                uplineUid: uplineRow.uid,
                commissionAmount,
                commissionPercent: refCfg.commissionPercent,
                downlineMatchNumber: nextMatchNum,
                maxCommissionMatches: refCfg.maxCommissionMatches
              };
            }
          } else if (commissionAmount > 0 && latestDownline.referralStatus === 'FREE') {
            // Masa bakti habis (FREE): komisi 5% masuk ke kas platform / Admin
            const allowedAdminEmails = getAllowedAdminEmails(cfg);
            const adminProfiles = allowedAdminEmails.length > 0
              ? await tx
                  .select()
                  .from(profiles)
                  .where(inArray(sql`LOWER(${profiles.email})`, allowedAdminEmails))
                  .for('update')
              : [];
            const primaryAdmin =
              (allowedAdminEmails[0]
                ? adminProfiles.find((p) => p.uid !== authUser.uid && p.email.toLowerCase() === allowedAdminEmails[0])
                : null) ||
              adminProfiles.find((p) => p.uid !== authUser.uid) ||
              null;

            let adminLedgerId: string | null = null;
            if (primaryAdmin) {
              const adminBefore = round4(primaryAdmin.currency);
              const [adminUpdated] = await tx
                .update(profiles)
                .set({
                  currency: sql`ROUND((COALESCE(${profiles.currency}, 0) + ${commissionAmount})::numeric, 4)::double precision`,
                  updatedAt: serverDt
                })
                .where(eq(profiles.uid, primaryAdmin.uid))
                .returning();
              const adminAfter = round4(adminUpdated.currency);
              const adminLedger = await insertImmutableLedgerTx(tx, {
                user_id: primaryAdmin.uid,
                akun: primaryAdmin.email,
                jenis_transaksi: 'masuk',
                kategori: 'referral_commission',
                mata_uang: 'currency',
                jumlah: commissionAmount,
                fee: 0,
                saldo_sebelum: adminBefore,
                saldo_sesudah: adminAfter,
                ref_id: matchId,
                keterangan: `Komisi Referral Platform ${refCfg.commissionPercent}% (Downline FREE: ${maskEmailOrName(updatedRow.email)})`
              });
              adminLedgerId = adminLedger.id;
            }

            const earningId = `RFE-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
            await tx.insert(referralEarnings).values({
              id: earningId,
              waktu: serverDt,
              uplineUid: primaryAdmin ? primaryAdmin.uid : 'PLATFORM_ADMIN',
              uplineAkun: primaryAdmin ? primaryAdmin.email : 'PLATFORM_ADMIN',
              downlineUid: authUser.uid,
              downlineAkun: updatedRow.email,
              matchId,
              matchRewardCurrency: reward,
              commissionPercent: refCfg.commissionPercent,
              commissionAmount,
              recipientType: 'ADMIN',
              downlineMatchNumber: nextTotalRefMatches,
              ledgerId: adminLedgerId
            });

            const [patchedDownline] = await tx
              .update(profiles)
              .set({
                referralTotalMatches: nextTotalRefMatches,
                updatedAt: serverDt
              })
              .where(eq(profiles.uid, authUser.uid))
              .returning();
            if (patchedDownline) latestDownline = patchedDownline;

            referralCommissionInfo = {
              recipientType: 'ADMIN',
              uplineUid: primaryAdmin ? primaryAdmin.uid : 'PLATFORM_ADMIN',
              commissionAmount,
              commissionPercent: refCfg.commissionPercent
            };
          }
        }

        return {
          matchId,
          matchScorePoints,
          leaderboard: updatedLeaderboard,
          wallet: profileToWallet(latestDownline),
          reward,
          energyCost,
          energy: round2(latestDownline.energy ?? 100),
          matchesToday: nextDailyMatches,
          dailyMatches: nextDailyMatches,
          maxMatchesPerDay,
          totalMatches: Number(latestDownline.totalMatches || 1),
          serverNowMs: nowMs,
          serverDateTime,
          todayStr,
          ledgerEntry,
          referralCommission: referralCommissionInfo,
          serverValidation: {
            sourceOfTruth: 'economy.config.json',
            ignoredClientFields: tampered
          }
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'claimMatchReward');
    }
  }

  async function executeConversion(authUser: AuthUser, body: Record<string, unknown> = {}, reqMeta: RequestMetaInput = {}) {
    try {
      const cfg = loadConfig();
      const meta = normalizeRequestMeta(reqMeta);
      const rawDirection = String(body?.direction || '').trim().toLowerCase();
      const rawFrom = String(body?.from || '').trim().toLowerCase();
      const rawTo = String(body?.to || '').trim().toLowerCase();
      const direction = rawDirection || (rawFrom && rawTo ? `${rawFrom}-${rawTo}` : '');
      const amount = Number(body?.amount);
      const tampered = detectTamperedFields(body, [
        'rate',
        'fee',
        'feePercent',
        'amount_to',
        'result',
        'netOut',
        'balance',
        'user_id'
      ]);

      if (direction === 'diamond-currency' || direction === 'currency-diamond') {
        throw createHttpError(
          400,
          'Tidak bisa tukar langsung, tukar dulu Diamond ke Gold, lalu Gold ke Currency',
          'DIRECT_CONVERSION_BLOCKED'
        );
      }

      const allowedDirections = new Set(['currency-gold', 'gold-diamond', 'diamond-gold', 'gold-currency']);
      if (!allowedDirections.has(direction)) {
        throw createHttpError(400, 'Arah konversi tidak valid.', 'INVALID_DIRECTION');
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        throw createHttpError(400, 'Jumlah konversi harus lebih dari 0.', 'INVALID_AMOUNT');
      }

      const deductAmount = round4(amount);
      if (deductAmount <= 0) {
        throw createHttpError(400, 'Jumlah konversi terlalu kecil.', 'AMOUNT_TOO_SMALL');
      }

      const diamondToGold = Number(cfg.rates.diamondToGold || 1000);
      const goldToCurrency = Number(cfg.rates.goldToCurrency || 1000);

      let fromKey: 'currency' | 'gold' | 'diamond';
      let toKey: 'currency' | 'gold' | 'diamond';
      let grossOut: number;
      let feePercent: number;

      if (direction === 'currency-gold') {
        fromKey = 'currency';
        toKey = 'gold';
        grossOut = deductAmount / goldToCurrency;
        feePercent = Number(cfg.fees.currencyToGoldFeePercent ?? 10);
      } else if (direction === 'gold-diamond') {
        fromKey = 'gold';
        toKey = 'diamond';
        grossOut = deductAmount / diamondToGold;
        feePercent = Number(cfg.fees.goldToDiamondFeePercent ?? 10);
      } else if (direction === 'diamond-gold') {
        fromKey = 'diamond';
        toKey = 'gold';
        grossOut = deductAmount * diamondToGold;
        feePercent = Number(cfg.fees.diamondToGoldFeePercent ?? 5);
      } else {
        fromKey = 'gold';
        toKey = 'currency';
        grossOut = deductAmount * goldToCurrency;
        feePercent = Number(cfg.fees.goldToCurrencyFeePercent ?? 5);
      }

      const feeOut = round4(grossOut * (feePercent / 100));
      const netOut = round4(grossOut - feeOut);

      if (netOut <= 0) {
        throw createHttpError(400, 'Jumlah konversi terlalu kecil setelah pajak.', 'AMOUNT_TOO_SMALL');
      }

      const readBalance = (row: ProfileRow, key: 'currency' | 'gold' | 'diamond') => {
        if (key === 'currency') return round4(row.currency);
        if (key === 'gold') return round4(row.gold);
        return round4(row.diamond);
      };

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const sec = normalizeSecurity(row.security);
        recordContextIntoSecurity(sec, meta);

        const beforeFrom = readBalance(row, fromKey);
        if (beforeFrom < deductAmount) {
          throw createHttpError(
            400,
            `Saldo ${fromKey} tidak mencukupi (tersedia: ${beforeFrom}, dibutuhkan: ${deductAmount}).`,
            'INSUFFICIENT_BALANCE'
          );
        }

        const beforeTo = readBalance(row, toKey);
        const nowMs = nowFn();
        const serverDt = new Date(nowMs);
        const convRef = `CNV-${nowMs}`;

        const fromCol =
          fromKey === 'currency' ? profiles.currency : fromKey === 'gold' ? profiles.gold : profiles.diamond;

        let updateSet: Record<string, unknown>;
        if (direction === 'currency-gold') {
          updateSet = {
            currency: sql`ROUND((COALESCE(${profiles.currency}, 0) - ${deductAmount})::numeric, 4)::double precision`,
            gold: sql`ROUND((COALESCE(${profiles.gold}, 0) + ${netOut})::numeric, 4)::double precision`,
            security: sec,
            updatedAt: serverDt
          };
        } else if (direction === 'gold-diamond') {
          updateSet = {
            gold: sql`ROUND((COALESCE(${profiles.gold}, 0) - ${deductAmount})::numeric, 4)::double precision`,
            diamond: sql`ROUND((COALESCE(${profiles.diamond}, 0) + ${netOut})::numeric, 4)::double precision`,
            security: sec,
            updatedAt: serverDt
          };
        } else if (direction === 'diamond-gold') {
          updateSet = {
            diamond: sql`ROUND((COALESCE(${profiles.diamond}, 0) - ${deductAmount})::numeric, 4)::double precision`,
            gold: sql`ROUND((COALESCE(${profiles.gold}, 0) + ${netOut})::numeric, 4)::double precision`,
            security: sec,
            updatedAt: serverDt
          };
        } else {
          updateSet = {
            gold: sql`ROUND((COALESCE(${profiles.gold}, 0) - ${deductAmount})::numeric, 4)::double precision`,
            currency: sql`ROUND((COALESCE(${profiles.currency}, 0) + ${netOut})::numeric, 4)::double precision`,
            security: sec,
            updatedAt: serverDt
          };
        }

        const [updatedRow] = await tx
          .update(profiles)
          .set(updateSet)
          .where(
            and(
              eq(profiles.uid, authUser.uid),
              sql`ROUND(COALESCE(${fromCol}, 0)::numeric, 4) >= ${deductAmount}`
            )
          )
          .returning();

        if (!updatedRow) {
          throw createHttpError(
            400,
            `Saldo ${fromKey} tidak mencukupi (tersedia: ${beforeFrom}, dibutuhkan: ${deductAmount}).`,
            'INSUFFICIENT_BALANCE'
          );
        }

        const afterFrom = readBalance(updatedRow, fromKey);
        const afterTo = readBalance(updatedRow, toKey);

        const outEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: updatedRow.email,
          jenis_transaksi: 'keluar',
          kategori: 'konversi_keluar',
          mata_uang: fromKey,
          jumlah: deductAmount,
          fee: 0,
          saldo_sebelum: beforeFrom,
          saldo_sesudah: afterFrom,
          ref_id: convRef,
          keterangan: `Konversi ${deductAmount} ${fromKey.toUpperCase()} → ${netOut} ${toKey.toUpperCase()}`
        });

        const inEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: updatedRow.email,
          jenis_transaksi: 'masuk',
          kategori: 'konversi_masuk',
          mata_uang: toKey,
          jumlah: netOut,
          fee: feeOut,
          saldo_sebelum: beforeTo,
          saldo_sesudah: afterTo,
          ref_id: convRef,
          keterangan: `Hasil konversi ke ${toKey.toUpperCase()} (Pajak ${feePercent}% = ${feeOut} ${toKey.toUpperCase()})`
        });

        return {
          wallet: profileToWallet(updatedRow),
          serverNowMs: nowMs,
          serverDateTime: serverDt.toISOString(),
          conversion: {
            direction,
            amountFrom: deductAmount,
            amountTo: netOut,
            feeAmount: feeOut,
            feePercent
          },
          ledgerEntries: [outEntry, inEntry],
          serverValidation: {
            sourceOfTruth: 'economy.config.json',
            ignoredClientFields: tampered
          }
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'executeConversion');
    }
  }

  async function settleWeeklySink(authUser: AuthUser, body: Record<string, unknown> = {}) {
    try {
      const cfg = loadConfig();
      const tampered = detectTamperedFields(body, ['expense', 'sink', 'total', 'income', 'netChange', 'balance', 'user_id']);

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const nowMs = nowFn();
        const londonInfo = getLondonTimeInfo(nowMs);

        if (weeklyCooldownMs > 0) {
          const lastWeekKey =
            row.lastWeeklyWeekKey ||
            (row.lastWeeklyClaimAt && Number.isFinite(row.lastWeeklyClaimAt.getTime())
              ? getLondonTimeInfo(row.lastWeeklyClaimAt.getTime()).londonWeekKey
              : null);
          if (lastWeekKey && lastWeekKey === londonInfo.londonWeekKey) {
            throw createHttpError(
              429,
              `Settlement gaji mingguan sudah dilakukan untuk minggu London ${londonInfo.londonWeekKey}. Reset setiap Senin 00:00 London (${londonInfo.wibResetTime}).`,
              'WEEKLY_COOLDOWN'
            );
          }
        }

        const ws = cfg.weeklySink;
        const sinkItems = [
          { kategori: 'weekly_sink_gaji_pemain', label: 'Gaji Pemain Mingguan', amount: Number(ws.playerSalariesCurrency) },
          { kategori: 'weekly_sink_gaji_staf', label: 'Gaji Staf Mingguan', amount: Number(ws.staffSalariesCurrency) },
          { kategori: 'weekly_sink_stadion', label: 'Maintenance Stadion Mingguan', amount: Number(ws.stadiumMaintenanceCurrency) },
          { kategori: 'weekly_sink_akademi', label: 'Biaya Akademi Muda Mingguan', amount: Number(ws.youthAcademyCurrency) }
        ];
        const totalSink = round4(sinkItems.reduce((sum, item) => sum + item.amount, 0));
        const eventBonus = round4(Number(cfg.matchReward.eventBonusCurrency || 0));

        const availableAfterEvent = round4(Number(row.currency) + eventBonus);
        if (availableAfterEvent < totalSink) {
          throw createHttpError(
            400,
            `Saldo Currency tidak cukup untuk settlement biaya mingguan (butuh ${totalSink.toLocaleString('id-ID')} Currency, saldo Anda ${Number(row.currency).toLocaleString('id-ID')} Currency).`,
            'INSUFFICIENT_BALANCE'
          );
        }

        const settleRef = `WK-${nowMs}`;
        const ledgerEntries = [];
        let runningBalance = round4(row.currency);

        if (eventBonus > 0) {
          const before = runningBalance;
          runningBalance = round4(runningBalance + eventBonus);
          ledgerEntries.push(
            await insertImmutableLedgerTx(tx, {
              user_id: authUser.uid,
              akun: row.email,
              jenis_transaksi: 'masuk',
              kategori: 'event_bonus_mingguan',
              mata_uang: 'currency',
              jumlah: eventBonus,
              fee: 0,
              saldo_sebelum: before,
              saldo_sesudah: runningBalance,
              ref_id: settleRef,
              keterangan: 'Bonus Sponsor / Event Mingguan'
            })
          );
        }

        for (const item of sinkItems) {
          const before = runningBalance;
          runningBalance = round4(runningBalance - item.amount);
          ledgerEntries.push(
            await insertImmutableLedgerTx(tx, {
              user_id: authUser.uid,
              akun: row.email,
              jenis_transaksi: 'keluar',
              kategori: item.kategori,
              mata_uang: 'currency',
              jumlah: item.amount,
              fee: 0,
              saldo_sebelum: before,
              saldo_sesudah: runningBalance,
              ref_id: settleRef,
              keterangan: item.label
            })
          );
        }

        const netDelta = round4(eventBonus - totalSink);
        const nowDt = new Date(nowMs);
        const [updatedRow] = await tx
          .update(profiles)
          .set({
            currency: sql`ROUND((COALESCE(${profiles.currency}, 0) + ${netDelta})::numeric, 4)::double precision`,
            lastWeeklyClaimAt: nowDt,
            lastWeeklyWeekKey: londonInfo.londonWeekKey,
            lastWeeklyLondonDate: londonInfo.londonDate,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        return {
          wallet: profileToWallet(updatedRow),
          income: eventBonus,
          expense: totalSink,
          netChange: netDelta,
          londonWeekKey: londonInfo.londonWeekKey,
          serverTime: londonInfo,
          sinkBreakdown: sinkItems,
          ledgerEntries,
          serverValidation: {
            sourceOfTruth: 'economy.config.json',
            ignoredClientFields: tampered
          }
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'settleWeeklySink');
    }
  }

  function evaluateWithdrawGate(
    wallet: ReturnType<typeof profileToWallet>,
    userActiveQueue: ReturnType<typeof withdrawRowToClient>[],
    cfg: EconomyConfig,
    requestedDiamond: number,
    nowMs: number
  ) {
    const wd = cfg.withdraw;
    const minDiamond = Number(wd.minDiamond);
    const minAccountAgeDays = Number(wd.minAccountAgeDays);
    const cooldownDays = Number(wd.cooldownDays);
    const maxActiveRequests = Number(wd.maxActiveRequestsPerAccount);
    const requireKyc = Boolean(wd.requireKycBeforeFirstWithdraw);

    const createdMs = new Date(wallet.accountCreatedAt || wallet.created_at || nowMs).getTime();
    const accountAgeDaysExact = Math.max(0, (nowMs - createdMs) / DAY_MS);
    const accountAgeDays = Math.floor(accountAgeDaysExact);

    const activeQueueItems = userActiveQueue.filter((q) => q.status === 'queued' || q.status === 'hold');
    const activeCount = Math.max(activeQueueItems.length, wallet.activeWithdrawId ? 1 : 0);

    let cooldownRemainingDays = 0;
    if (wallet.lastWithdrawAt) {
      const lastWdMs = new Date(wallet.lastWithdrawAt).getTime();
      if (Number.isFinite(lastWdMs)) {
        const elapsedMs = nowMs - lastWdMs;
        const cooldownMs = cooldownDays * DAY_MS;
        if (elapsedMs < cooldownMs) {
          cooldownRemainingDays = Math.ceil((cooldownMs - elapsedMs) / DAY_MS);
        }
      }
    }

    const checks = {
      noActiveRequestOk: activeCount < maxActiveRequests,
      cooldownOk: cooldownRemainingDays === 0,
      minAmountOk: Number.isFinite(requestedDiamond) && requestedDiamond >= minDiamond,
      sufficientBalanceOk: round4(wallet.diamond) >= requestedDiamond,
      accountAgeOk: accountAgeDaysExact >= minAccountAgeDays,
      kycOk: !requireKyc || Boolean(wallet.kycVerified)
    };

    return {
      minDiamond,
      minAccountAgeDays,
      cooldownDays,
      maxActiveRequests,
      requireKyc,
      accountAgeDays,
      accountAgeDaysExact: round2(accountAgeDaysExact),
      activeCount,
      activeRequestId: activeQueueItems[0]?.id || wallet.activeWithdrawId || null,
      cooldownRemainingDays,
      kycVerified: Boolean(wallet.kycVerified),
      kycStatus: wallet.kycStatus || (wallet.kycVerified ? 'verified' : 'unverified'),
      checks,
      eligible: Object.values(checks).every(Boolean)
    };
  }

  async function getWithdrawStatus(authUser: AuthUser) {
    try {
      const cfg = loadConfig();
      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const wallet = profileToWallet(row);
        const queueRows = await tx
          .select()
          .from(withdrawQueue)
          .where(eq(withdrawQueue.userId, authUser.uid))
          .orderBy(desc(withdrawQueue.createdAt))
          .limit(10);
        const userQueue = queueRows.map(withdrawRowToClient);
        const nowMs = nowFn();
        const gate = evaluateWithdrawGate(wallet, userQueue, cfg, Number(cfg.withdraw.minDiamond), nowMs);

        return {
          wallet,
          gate,
          queue: userQueue,
          serverNowMs: nowMs,
          serverDateTime: new Date(nowMs).toISOString()
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'getWithdrawStatus');
    }
  }

  async function submitKyc(authUser: AuthUser, body: Record<string, unknown> = {}, reqMeta: RequestMetaInput = {}) {
    try {
      const cfg = loadConfig();
      const meta = normalizeRequestMeta(reqMeta);

      const fullName = String(body?.fullName || '').trim();
      const idNumber = String(body?.idNumber || '').trim();
      const idType = String(body?.idType || 'KTP').trim().slice(0, 20);
      const walletAddress = String(body?.walletAddress || '').trim();

      if (fullName.length < 3 || fullName.length > 100) {
        throw createHttpError(400, 'Nama lengkap KYC wajib diisi (3-100 karakter).', 'INVALID_KYC_NAME');
      }
      if (idNumber.length < 6 || idNumber.length > 40) {
        throw createHttpError(400, 'Nomor identitas KYC (KTP/Paspor) tidak valid.', 'INVALID_KYC_ID');
      }
      if (walletAddress.length < 10 || walletAddress.length > 128) {
        throw createHttpError(400, 'Alamat dompet USDT tujuan wajib diisi dengan benar.', 'INVALID_WALLET_ADDRESS');
      }

      const idTypeNorm = idType.toUpperCase();
      const idNumberNorm = idNumber.replace(/[\s.-]+/g, '').toUpperCase();
      const walletAddrNorm = walletAddress.toLowerCase();
      const idHash = crypto.createHash('sha256').update(`${idTypeNorm}:${idNumberNorm}`).digest('hex');

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const sec = normalizeSecurity(row.security);

        if (cfg.guards?.oneKycIdentityPerWithdrawAccount !== false) {
          const otherProfiles = await tx
            .select({
              uid: profiles.uid,
              email: profiles.email,
              kycIdentityHash: profiles.kycIdentityHash,
              kycData: profiles.kycData
            })
            .from(profiles)
            .where(ne(profiles.uid, authUser.uid));

          const dupIdentity = otherProfiles.find((p) => p.kycIdentityHash && p.kycIdentityHash === idHash);
          if (dupIdentity) {
            sec.duplicateKycAttempts += 1;
            await flagProfileSecurityTx(tx, row, sec, {
              flagCode: 'MULTI_ACCOUNT_KYC',
              reason: `Percobaan multi-akun KYC ditolak: Identitas ${idTypeNorm} sudah terhubung ke akun ${dupIdentity.email || dupIdentity.uid}.`,
              scoreDelta: 50,
              meta,
              markFlagged: true,
              extraMeta: { conflictUserId: dupIdentity.uid }
            });
            await tx
              .update(profiles)
              .set({ security: sec, updatedAt: new Date(nowFn()) })
              .where(eq(profiles.uid, authUser.uid));
            throw createHttpError(
              409,
              `Pengajuan KYC ditolak server: Identitas KYC (${idTypeNorm}) ini sudah terdaftar pada akun game lain. Kebijakan sistem melarang 1 identitas KYC dipakai di lebih dari 1 akun.`,
              'DUPLICATE_KYC_IDENTITY',
              { flagged: true }
            );
          }

          const dupWallet = otherProfiles.find((p) => {
            const kd = (p.kycData && typeof p.kycData === 'object' ? p.kycData : {}) as Record<string, unknown>;
            return typeof kd.walletAddress === 'string' && kd.walletAddress.trim().toLowerCase() === walletAddrNorm;
          });
          if (dupWallet) {
            sec.duplicateKycAttempts += 1;
            await flagProfileSecurityTx(tx, row, sec, {
              flagCode: 'MULTI_ACCOUNT_WALLET',
              reason: `Alamat dompet USDT (${walletAddress.slice(0, 12)}...) sudah dipakai oleh akun ${dupWallet.email || dupWallet.uid}.`,
              scoreDelta: 40,
              meta,
              markFlagged: true,
              extraMeta: { conflictUserId: dupWallet.uid }
            });
            await tx
              .update(profiles)
              .set({ security: sec, updatedAt: new Date(nowFn()) })
              .where(eq(profiles.uid, authUser.uid));
            throw createHttpError(
              409,
              'Pengajuan KYC ditolak server: Alamat dompet USDT ini sudah terdaftar pada akun game lain.',
              'DUPLICATE_WITHDRAW_WALLET',
              { flagged: true }
            );
          }
        }

        const nowDt = new Date(nowFn());
        recordContextIntoSecurity(sec, meta);

        const [updatedRow] = await tx
          .update(profiles)
          .set({
            kycStatus: row.kycVerified ? 'verified' : 'pending',
            kycSubmittedAt: nowDt,
            kycIdentityHash: idHash,
            kycData: {
              fullName,
              idType: idTypeNorm,
              walletAddress
            },
            security: sec,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        return {
          wallet: profileToWallet(updatedRow),
          message: updatedRow.kycVerified
            ? 'Akun Anda sudah terverifikasi KYC.'
            : 'Pengajuan KYC diterima server dan menunggu verifikasi Admin.'
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'submitKyc');
    }
  }

  async function adminVerifyKyc(authUser: AuthUser, body: Record<string, unknown> = {}) {
    assertAdmin(authUser, 'Hanya Admin/Owner yang dapat memverifikasi KYC.');
    const targetUid = String(body?.targetUid || authUser.uid).trim();

    try {
      return await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.uid, targetUid))
          .for('update');
        if (!existing) {
          throw createHttpError(404, 'Wallet user tidak ditemukan.', 'WALLET_NOT_FOUND');
        }
        const nowDt = new Date(nowFn());
        const [updated] = await tx
          .update(profiles)
          .set({
            kycVerified: true,
            kycStatus: 'verified',
            kycVerifiedAt: nowDt,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, targetUid))
          .returning();
        return { wallet: profileToWallet(updated) };
      });
    } catch (err) {
      sanitizeDbError(err, 'adminVerifyKyc');
    }
  }

  async function renumberQueuedWithdrawsTx(tx: DbTx) {
    const queuedRows = await tx
      .select()
      .from(withdrawQueue)
      .where(eq(withdrawQueue.status, 'queued'))
      .orderBy(withdrawQueue.createdAt);

    let pos = 1;
    for (const q of queuedRows) {
      const payload = (q.payload && typeof q.payload === 'object' ? { ...(q.payload as Record<string, unknown>) } : {});
      if (payload.queuePosition !== pos) {
        payload.queuePosition = pos;
        await tx
          .update(withdrawQueue)
          .set({ payload })
          .where(eq(withdrawQueue.id, q.id));
      }
      pos += 1;
    }
  }

  async function adminApproveWithdraw(authUser: AuthUser, body: Record<string, unknown> = {}) {
    const adminEmail = assertAdmin(authUser, 'Hanya Admin/Owner yang dapat menyetujui (Approve) withdraw.');
    const withdrawId = String(body?.withdrawId || '').trim();
    if (!withdrawId) {
      throw createHttpError(400, 'ID request withdraw wajib diisi.', 'INVALID_WITHDRAW_ID');
    }

    try {
      return await db.transaction(async (tx) => {
        const [targetRow] = await tx
          .select()
          .from(withdrawQueue)
          .where(eq(withdrawQueue.id, withdrawId))
          .for('update');
        if (!targetRow) {
          throw createHttpError(404, 'Request withdraw dalam antrean tidak ditemukan.', 'WITHDRAW_NOT_FOUND');
        }
        if (targetRow.status !== 'queued' && targetRow.status !== 'hold') {
          throw createHttpError(
            409,
            `Request withdraw ${targetRow.id} sudah diproses sebelumnya (${targetRow.status}).`,
            'WITHDRAW_ALREADY_PROCESSED'
          );
        }

        const [targetProfile] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.uid, targetRow.userId))
          .for('update');

        const nowDt = new Date(nowFn());
        const nowIso = nowDt.toISOString();
        const prevStatus = targetRow.status;
        const payload = {
          ...((targetRow.payload && typeof targetRow.payload === 'object' ? targetRow.payload : {}) as Record<string, unknown>),
          reviewed_from_status: prevStatus,
          approved_by: adminEmail,
          approved_at: nowIso,
          completed_at: nowIso,
          ...(body?.txHash ? { txHash: String(body.txHash).trim().slice(0, 128) } : {})
        };

        const [updatedWd] = await tx
          .update(withdrawQueue)
          .set({
            status: 'approved',
            payload,
            updatedAt: nowDt
          })
          .where(eq(withdrawQueue.id, withdrawId))
          .returning();

        await renumberQueuedWithdrawsTx(tx);

        let updatedWallet = targetProfile ? profileToWallet(targetProfile) : null;
        if (targetProfile) {
          const [p] = await tx
            .update(profiles)
            .set({
              activeWithdrawId: targetProfile.activeWithdrawId === targetRow.id ? null : targetProfile.activeWithdrawId,
              updatedAt: nowDt
            })
            .where(eq(profiles.uid, targetProfile.uid))
            .returning();
          updatedWallet = profileToWallet(p);
        }

        const item = withdrawRowToClient(updatedWd);
        return {
          withdraw: item,
          wallet: updatedWallet,
          message: `Withdraw ${item.id} (${String((item as Record<string, unknown>).netUsdt || 0)} USDT) berhasil di-Approve.`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'adminApproveWithdraw');
    }
  }

  async function adminRejectWithdraw(authUser: AuthUser, body: Record<string, unknown> = {}) {
    const adminEmail = assertAdmin(authUser, 'Hanya Admin/Owner yang dapat menolak (Reject) withdraw.');
    const withdrawId = String(body?.withdrawId || '').trim();
    if (!withdrawId) {
      throw createHttpError(400, 'ID request withdraw wajib diisi.', 'INVALID_WITHDRAW_ID');
    }
    const reason = String(body?.reason || 'Ditolak oleh Admin').trim().slice(0, 200) || 'Ditolak oleh Admin';

    try {
      const cfg = loadConfig();
      return await db.transaction(async (tx) => {
        const [targetRow] = await tx
          .select()
          .from(withdrawQueue)
          .where(eq(withdrawQueue.id, withdrawId))
          .for('update');
        if (!targetRow) {
          throw createHttpError(404, 'Request withdraw dalam antrean tidak ditemukan.', 'WITHDRAW_NOT_FOUND');
        }
        if (targetRow.status !== 'queued' && targetRow.status !== 'hold') {
          throw createHttpError(
            409,
            `Request withdraw ${targetRow.id} sudah diproses sebelumnya (${targetRow.status}).`,
            'WITHDRAW_ALREADY_PROCESSED'
          );
        }

        const targetProfile = await getOrCreateProfileTx(
          tx,
          { uid: targetRow.userId, email: targetRow.akun, emailVerified: true, createdAtMs: null },
          cfg
        );
        const nowDt = new Date(nowFn());
        const nowIso = nowDt.toISOString();
        const rawPayload = (targetRow.payload && typeof targetRow.payload === 'object' ? targetRow.payload : {}) as Record<
          string,
          unknown
        >;
        const refundDiamond = round4(rawPayload.grossDiamond || 0);
        const beforeDiamond = round4(targetProfile.diamond);

        let restoredLastWithdrawAt: Date | null = null;
        if (rawPayload.previousLastWithdrawAt !== undefined) {
          restoredLastWithdrawAt = rawPayload.previousLastWithdrawAt
            ? new Date(String(rawPayload.previousLastWithdrawAt))
            : null;
        } else {
          const prevRows = await tx
            .select()
            .from(withdrawQueue)
            .where(
              and(
                eq(withdrawQueue.userId, targetRow.userId),
                ne(withdrawQueue.id, targetRow.id),
                ne(withdrawQueue.status, 'rejected')
              )
            )
            .orderBy(desc(withdrawQueue.createdAt))
            .limit(1);
          restoredLastWithdrawAt = prevRows[0] ? prevRows[0].createdAt : null;
        }

        const [updatedProfile] = await tx
          .update(profiles)
          .set({
            diamond: sql`ROUND((COALESCE(${profiles.diamond}, 0) + ${refundDiamond})::numeric, 4)::double precision`,
            activeWithdrawId: targetProfile.activeWithdrawId === targetRow.id ? null : targetProfile.activeWithdrawId,
            lastWithdrawAt: restoredLastWithdrawAt,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, targetProfile.uid))
          .returning();

        const afterDiamond = round4(updatedProfile.diamond);

        const nextPayload = {
          ...rawPayload,
          reject_reason: reason,
          rejected_by: adminEmail,
          rejected_at: nowIso,
          refundedDiamond: refundDiamond
        };

        const [updatedWd] = await tx
          .update(withdrawQueue)
          .set({
            status: 'rejected',
            payload: nextPayload,
            updatedAt: nowDt
          })
          .where(eq(withdrawQueue.id, withdrawId))
          .returning();

        await renumberQueuedWithdrawsTx(tx);

        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: targetRow.userId,
          akun: updatedProfile.email || targetRow.akun,
          jenis_transaksi: 'masuk',
          kategori: 'withdraw_refund',
          mata_uang: 'diamond',
          jumlah: refundDiamond,
          fee: 0,
          saldo_sebelum: beforeDiamond,
          saldo_sesudah: afterDiamond,
          ref_id: targetRow.id,
          keterangan: `Withdraw ${targetRow.id} Ditolak Admin (Refund ${refundDiamond} Diamond): ${reason}`
        });

        return {
          withdraw: withdrawRowToClient(updatedWd),
          wallet: profileToWallet(updatedProfile),
          ledgerEntry,
          refundedDiamond: refundDiamond,
          message: `Withdraw ${targetRow.id} ditolak & saldo ${refundDiamond} Diamond dikembalikan ke ${updatedProfile.email}.`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'adminRejectWithdraw');
    }
  }

  async function adminClearSecurityFlag(authUser: AuthUser, body: Record<string, unknown> = {}) {
    const adminEmail = assertAdmin(authUser, 'Hanya Admin/Owner yang dapat mereset status bendera keamanan.');
    const targetUid = String(body?.targetUid || '').trim();
    if (!targetUid) {
      throw createHttpError(400, 'targetUid wajib diisi.', 'INVALID_UID');
    }

    try {
      return await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.uid, targetUid))
          .for('update');
        if (!existing) {
          throw createHttpError(404, 'Wallet user tidak ditemukan.', 'WALLET_NOT_FOUND');
        }
        const nowDt = new Date(nowFn());
        const sec = normalizeSecurity(existing.security);
        sec.flagged = false;
        sec.riskScore = 0;
        sec.flags = [];
        sec.clearedBy = adminEmail;
        sec.clearedAt = nowDt.toISOString();

        const [updated] = await tx
          .update(profiles)
          .set({ security: sec, updatedAt: nowDt })
          .where(eq(profiles.uid, targetUid))
          .returning();

        await insertSecurityEventTx(tx, {
          user_id: targetUid,
          akun: updated.email,
          eventType: 'ADMIN_CLEAR_FLAG',
          severity: 'low',
          detail: `Flag keamanan dibersihkan oleh ${adminEmail}`
        });

        return { wallet: profileToWallet(updated) };
      });
    } catch (err) {
      sanitizeDbError(err, 'adminClearSecurityFlag');
    }
  }

  async function adminCompleteWithdraw(authUser: AuthUser, body: Record<string, unknown> = {}) {
    assertAdmin(authUser, 'Hanya Admin/Owner yang dapat menyelesaikan antrean withdraw.');
    const withdrawId = String(body?.withdrawId || '').trim();

    try {
      return await db.transaction(async (tx) => {
        let targetRow: WithdrawRow | undefined;
        if (withdrawId) {
          [targetRow] = await tx.select().from(withdrawQueue).where(eq(withdrawQueue.id, withdrawId)).for('update');
        } else {
          [targetRow] = await tx
            .select()
            .from(withdrawQueue)
            .where(eq(withdrawQueue.status, 'queued'))
            .orderBy(withdrawQueue.createdAt)
            .limit(1)
            .for('update');
        }
        if (!targetRow) {
          throw createHttpError(404, 'Request withdraw dalam antrean tidak ditemukan.', 'WITHDRAW_NOT_FOUND');
        }
        if (targetRow.status !== 'queued') {
          throw createHttpError(
            409,
            `Request withdraw ${targetRow.id} sudah diproses (${targetRow.status}).`,
            'WITHDRAW_ALREADY_PROCESSED'
          );
        }

        const nowDt = new Date(nowFn());
        const payload = {
          ...((targetRow.payload && typeof targetRow.payload === 'object' ? targetRow.payload : {}) as Record<string, unknown>),
          completed_at: nowDt.toISOString()
        };

        const [updatedWd] = await tx
          .update(withdrawQueue)
          .set({ status: 'completed', payload, updatedAt: nowDt })
          .where(eq(withdrawQueue.id, targetRow.id))
          .returning();

        await renumberQueuedWithdrawsTx(tx);

        const [targetProfile] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.uid, targetRow.userId))
          .for('update');

        let wallet = targetProfile ? profileToWallet(targetProfile) : null;
        if (targetProfile) {
          const [p] = await tx
            .update(profiles)
            .set({
              activeWithdrawId: targetProfile.activeWithdrawId === targetRow.id ? null : targetProfile.activeWithdrawId,
              updatedAt: nowDt
            })
            .where(eq(profiles.uid, targetProfile.uid))
            .returning();
          wallet = profileToWallet(p);
        }

        return { withdraw: withdrawRowToClient(updatedWd), wallet };
      });
    } catch (err) {
      sanitizeDbError(err, 'adminCompleteWithdraw');
    }
  }

  function computePeriodEconomyMetrics(
    ledgerEntries: ReturnType<typeof ledgerRowToClient>[],
    cfg: EconomyConfig,
    cutoffMs: number | null
  ) {
    const goldToCurrency = Number(cfg.rates.goldToCurrency);
    const diamondToCurrency = Number(cfg.rates.diamondToCurrency);

    const toEquivCurrency = (mataUang: string, val: number) => {
      const num = Number(val || 0);
      if (mataUang === 'diamond') return num * diamondToCurrency;
      if (mataUang === 'gold') return num * goldToCurrency;
      return num;
    };

    const byCurrency: Record<'currency' | 'gold' | 'diamond', { masuk: number; keluar: number; net: number }> = {
      currency: { masuk: 0, keluar: 0, net: 0 },
      gold: { masuk: 0, keluar: 0, net: 0 },
      diamond: { masuk: 0, keluar: 0, net: 0 }
    };

    const FAUCET_CATEGORIES = new Set(['match_reward', 'event_bonus_mingguan', 'transfer_jual', 'referral_commission']);
    const SINK_CATEGORIES = new Set([
      'weekly_sink_gaji_pemain',
      'weekly_sink_gaji_staf',
      'weekly_sink_stadion',
      'weekly_sink_akademi',
      'biaya_medis_pemain',
      'referral_lock_extend',
      'referral_auction_bid',
      'stadion_upgrade',
      'kantor_upgrade',
      'rekrut_staf',
      'akademi_scout',
      'akademi_upgrade',
      'transfer_beli'
    ]);

    let faucetCurrency = 0;
    let sinkCurrency = 0;
    let conversionFeeSinkCurrency = 0;
    let marketFeeSinkCurrency = 0;
    let withdrawFeeSinkCurrency = 0;
    let withdrawNetOutflowDiamond = 0;
    let transactionCount = 0;

    const feeByWithdrawId = new Map<string, number>();
    for (const e of ledgerEntries) {
      if (e.kategori === 'withdraw_request' && e.ref_id) {
        feeByWithdrawId.set(e.ref_id, Number(e.fee || 0));
      }
    }

    for (const entry of ledgerEntries) {
      if (cutoffMs !== null) {
        const ts = new Date(entry.waktu).getTime();
        if (!Number.isFinite(ts) || ts < cutoffMs) continue;
      }
      if (entry.kategori === 'admin_reset') continue;

      transactionCount += 1;
      const curr = entry.mata_uang as 'currency' | 'gold' | 'diamond';
      const jumlah = Number(entry.jumlah || 0);
      const fee = Number(entry.fee || 0);

      if (byCurrency[curr]) {
        if (entry.jenis_transaksi === 'masuk') {
          byCurrency[curr].masuk = round4(byCurrency[curr].masuk + jumlah);
        } else if (entry.jenis_transaksi === 'keluar' || entry.jenis_transaksi === 'sink') {
          byCurrency[curr].keluar = round4(byCurrency[curr].keluar + jumlah);
        }
      }

      if (FAUCET_CATEGORIES.has(entry.kategori) && entry.jenis_transaksi === 'masuk') {
        faucetCurrency += toEquivCurrency(curr, jumlah);
      }
      if (
        entry.jenis_transaksi === 'sink' ||
        (SINK_CATEGORIES.has(entry.kategori) && entry.jenis_transaksi === 'keluar')
      ) {
        sinkCurrency += toEquivCurrency(curr, jumlah);
      }
      if (entry.kategori === 'referral_auction_refund' && entry.jenis_transaksi === 'masuk') {
        sinkCurrency = Math.max(0, sinkCurrency - toEquivCurrency(curr, jumlah));
      }
      if (entry.kategori === 'konversi_masuk' && fee > 0) {
        const feeEq = toEquivCurrency(curr, fee);
        sinkCurrency += feeEq;
        conversionFeeSinkCurrency += feeEq;
      }
      if (entry.kategori === 'transfer_jual' && fee > 0) {
        const feeEq = toEquivCurrency(curr, fee);
        sinkCurrency += feeEq;
        marketFeeSinkCurrency += feeEq;
      }
      if (entry.kategori === 'withdraw_request') {
        const feeEq = toEquivCurrency('diamond', fee);
        sinkCurrency += feeEq;
        withdrawFeeSinkCurrency += feeEq;
        withdrawNetOutflowDiamond += Math.max(0, jumlah - fee);
      }
      if (entry.kategori === 'withdraw_refund') {
        const origFee = (entry.ref_id && feeByWithdrawId.get(entry.ref_id)) || 0;
        const feeEq = toEquivCurrency('diamond', origFee);
        sinkCurrency = Math.max(0, sinkCurrency - feeEq);
        withdrawFeeSinkCurrency = Math.max(0, withdrawFeeSinkCurrency - feeEq);
        withdrawNetOutflowDiamond = Math.max(0, withdrawNetOutflowDiamond - Math.max(0, jumlah - origFee));
      }
    }

    for (const curr of Object.keys(byCurrency) as Array<'currency' | 'gold' | 'diamond'>) {
      byCurrency[curr].net = round4(byCurrency[curr].masuk - byCurrency[curr].keluar);
    }

    const totalFaucetCurrency = round2(faucetCurrency);
    const totalSinkCurrency = round2(sinkCurrency);
    const netEmissionCurrency = round2(totalFaucetCurrency - totalSinkCurrency);
    const sinkCoveragePercent =
      totalFaucetCurrency > 0 ? round2((totalSinkCurrency / totalFaucetCurrency) * 100) : totalSinkCurrency > 0 ? 100 : 0;

    return {
      transactionCount,
      totalFaucetCurrency,
      totalSinkCurrency,
      netEmissionCurrency,
      totalFaucetDiamond: round4(totalFaucetCurrency / diamondToCurrency),
      totalSinkDiamond: round4(totalSinkCurrency / diamondToCurrency),
      netEmissionDiamond: round4(netEmissionCurrency / diamondToCurrency),
      sinkCoveragePercent,
      sinkBreakdownCurrency: {
        gameplayAndWeekly: round2(
          totalSinkCurrency - conversionFeeSinkCurrency - marketFeeSinkCurrency - withdrawFeeSinkCurrency
        ),
        conversionFees: round2(conversionFeeSinkCurrency),
        marketFees: round2(marketFeeSinkCurrency),
        withdrawFees: round2(withdrawFeeSinkCurrency)
      },
      withdrawNetOutflowDiamond: round4(withdrawNetOutflowDiamond),
      byCurrency
    };
  }

  async function getAdminEconomyDashboard(authUser: AuthUser) {
    assertAdmin(authUser, 'Hanya Admin/Owner yang dapat melihat dashboard ekonomi.');

    try {
      await ensureReferralSchemaOnce();
      const cfg = loadConfig();
      const [profileRows, queueRows, ledgerRows, topupRows, secRows, refEarningRows, refAuctionRows] = await Promise.all([
        db.select().from(profiles),
        db.select().from(withdrawQueue),
        db.select().from(ledger).orderBy(ledger.seq),
        db.select().from(topupRequests),
        db.select().from(securityEvents).orderBy(desc(securityEvents.seq)).limit(30),
        db.select().from(referralEarnings),
        db.select().from(referralAuctions)
      ]);

      const allWallets = profileRows.map(profileToWallet);
      const queue = queueRows.map(withdrawRowToClient) as Array<
        ReturnType<typeof withdrawRowToClient> & { grossDiamond?: number; netUsdt?: number }
      >;
      const ledgerEntries = ledgerRows.map(ledgerRowToClient);
      const topups = topupRows.map(topupRowToClient);
      const recentEvents = secRows.map(securityEventRowToClient);
      const nowMs = nowFn();

      const metrics = {
        allTime: computePeriodEconomyMetrics(ledgerEntries, cfg, null),
        daily: computePeriodEconomyMetrics(ledgerEntries, cfg, nowMs - DAY_MS),
        weekly: computePeriodEconomyMetrics(ledgerEntries, cfg, nowMs - 7 * DAY_MS),
        monthly: computePeriodEconomyMetrics(ledgerEntries, cfg, nowMs - 30 * DAY_MS)
      };

      const diamondToGold = Number(cfg.rates.diamondToGold);
      const diamondToCurrency = Number(cfg.rates.diamondToCurrency);
      const diamondToUsdt = Number(cfg.rates.diamondToUsdt);

      const circulatingDiamonds = round4(allWallets.reduce((s, w) => s + Number(w.diamond || 0), 0));
      const circulatingGold = round4(allWallets.reduce((s, w) => s + Number(w.gold || 0), 0));
      const circulatingCurrency = round2(allWallets.reduce((s, w) => s + Number(w.currency || 0), 0));

      const queuedItems = queue.filter((q) => q.status === 'queued' || q.status === 'hold');
      const holdItems = queue.filter((q) => q.status === 'hold');
      const queuedWithdrawDiamonds = round4(queuedItems.reduce((s, q) => s + Number(q.grossDiamond || 0), 0));
      const queuedWithdrawNetUsdt = round2(queuedItems.reduce((s, q) => s + Number(q.netUsdt || 0), 0));
      const totalDiamondLiability = round4(circulatingDiamonds + queuedWithdrawDiamonds);
      const totalUsdtLiability = round2(totalDiamondLiability * diamondToUsdt);

      const rankedWallets = allWallets
        .map((w) => {
          const diamond = round4(w.diamond || 0);
          const gold = round4(w.gold || 0);
          const currency = round2(w.currency || 0);
          const equivalentDiamond = round4(diamond + gold / diamondToGold + currency / diamondToCurrency);
          return {
            user_id: w.user_id,
            akun: w.akun || w.user_id,
            diamond,
            gold,
            currency,
            equivalentDiamond,
            equivalentUsdt: round2(equivalentDiamond * diamondToUsdt),
            kycStatus: w.kycStatus || (w.kycVerified ? 'verified' : 'unverified'),
            activeWithdrawId: w.activeWithdrawId || null
          };
        })
        .sort((a, b) => {
          if (b.equivalentDiamond !== a.equivalentDiamond) return b.equivalentDiamond - a.equivalentDiamond;
          if (b.diamond !== a.diamond) return b.diamond - a.diamond;
          if (b.gold !== a.gold) return b.gold - a.gold;
          return b.currency - a.currency;
        });

      const totalSystemEquivDiamond = round4(rankedWallets.reduce((s, w) => s + w.equivalentDiamond, 0));
      const top1Count = rankedWallets.length === 0 ? 0 : Math.max(1, Math.ceil(rankedWallets.length * 0.01));
      const top1Users = rankedWallets.slice(0, top1Count).map((w, idx) => ({
        rank: idx + 1,
        ...w,
        sharePercent: totalSystemEquivDiamond > 0 ? round2((w.equivalentDiamond / totalSystemEquivDiamond) * 100) : 0
      }));

      const sortedQueue = [...queue].sort((a, b) => {
        const rankStatus = (s: string) => (s === 'hold' ? 0 : s === 'queued' ? 1 : 2);
        const ra = rankStatus(a.status);
        const rb = rankStatus(b.status);
        if (ra !== rb) return ra - rb;
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });

      const flaggedAccounts = allWallets
        .filter((w) => w.security?.flagged || (w.security?.riskScore || 0) > 0)
        .map((w) => {
          const sec = w.security;
          return {
            user_id: w.user_id,
            akun: w.akun || w.user_id,
            flagged: Boolean(sec.flagged),
            riskScore: Number(sec.riskScore || 0),
            flags: [...sec.flags],
            flagReasons: [...sec.flagReasons],
            botSpamAttempts: sec.botSpamAttempts,
            fastMatchAttempts: sec.fastMatchAttempts,
            duplicateKycAttempts: sec.duplicateKycAttempts,
            holdCount: sec.holdCount,
            lastIp: sec.lastIp,
            lastDeviceId: sec.lastDeviceId,
            lastFlaggedAt: sec.lastFlaggedAt
          };
        })
        .sort((a, b) => b.riskScore - a.riskScore);

      const sortedTopups = [...topups].sort((a, b) => {
        const rank = (s: string) => (s === 'PENDING_VERIFICATION' ? 0 : 1);
        const ra = rank(a.status);
        const rb = rank(b.status);
        if (ra !== rb) return ra - rb;
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });
      const topupPendingCount = sortedTopups.filter((r) => r.status === 'PENDING_VERIFICATION').length;

      return {
        rates: cfg.rates,
        metrics,
        liability: {
          totalUsers: allWallets.length,
          circulatingDiamonds,
          circulatingGold,
          circulatingCurrency,
          queuedCount: queuedItems.length,
          holdCount: holdItems.length,
          topupPendingCount,
          queuedWithdrawDiamonds,
          queuedWithdrawNetUsdt,
          totalDiamondLiability,
          totalUsdtLiability
        },
        withdrawQueue: sortedQueue,
        topupQueue: sortedTopups,
        top1Percent: {
          topCount: top1Count,
          totalUsers: rankedWallets.length,
          thresholdPercent: 1,
          totalSystemEquivDiamond,
          users: top1Users
        },
        securitySummary: {
          flaggedAccountsCount: flaggedAccounts.filter((a) => a.flagged).length,
          holdWithdrawCount: holdItems.length,
          flaggedAccounts,
          recentEvents,
          walletAccounts: allWallets.map((w) => ({
            user_id: w.user_id,
            akun: w.akun || w.user_id,
            primaryDeviceId: w.security.primaryDeviceId || null,
            lastDeviceId: w.security.lastDeviceId || null,
            knownDevices: [...(w.security.knownDevices || [])],
            lastIp: w.security.lastIp || null,
            knownIps: [...(w.security.knownIps || [])],
            teamName: w.security.teamName || null,
            isTestAccount: Boolean(w.security.isTestAccount),
            isBlocked: Boolean(w.security.isBlocked),
            blockedReason: w.security.blockedReason || null
          }))
        },
        referralSummary: {
          totalUplineCommissionCurrency: round2(
            refEarningRows
              .filter((r) => r.recipientType === 'UPLINE')
              .reduce((s, r) => s + Number(r.commissionAmount || 0), 0)
          ),
          totalPlatformCommissionCurrency: round2(
            refEarningRows
              .filter((r) => r.recipientType === 'ADMIN')
              .reduce((s, r) => s + Number(r.commissionAmount || 0), 0)
          ),
          totalReferralGoldSink: round4(
            ledgerEntries
              .filter((e) => e.kategori === 'referral_lock_extend' || e.kategori === 'referral_auction_bid')
              .reduce((s, e) => s + Number(e.jumlah || 0), 0) -
              ledgerEntries
                .filter((e) => e.kategori === 'referral_auction_refund')
                .reduce((s, e) => s + Number(e.jumlah || 0), 0)
          ),
          boundUsersCount: profileRows.filter((p) => p.referralStatus === 'BOUND').length,
          freeUsersCount: profileRows.filter((p) => p.referralStatus === 'FREE').length,
          openAuctionsCount: refAuctionRows.filter((a) => a.status === 'OPEN').length,
          settledAuctionsCount: refAuctionRows.filter((a) => a.status === 'SETTLED').length
        }
      };
    } catch (err) {
      sanitizeDbError(err, 'getAdminEconomyDashboard');
    }
  }

  function evaluateWithdrawSuspicion(
    wallet: ReturnType<typeof profileToWallet>,
    allWallets: ReturnType<typeof profileToWallet>[],
    userLedgerEntries: ReturnType<typeof ledgerRowToClient>[],
    cfg: EconomyConfig,
    meta: ReturnType<typeof normalizeRequestMeta>,
    nowMs: number
  ) {
    const reasons: string[] = [];
    let riskDelta = 0;
    const sec = wallet.security;
    const anti = cfg.antiAbuse || {};

    if (sec.flagged) {
      reasons.push(`Akun sebelumnya ditandai sistem keamanan (${sec.flags.join(', ') || 'FLAGGED'})`);
      riskDelta += 45;
    }

    let ledgerDiamondIn = 0;
    let ledgerDiamondOut = 0;
    let dailyCurrencyGain = 0;
    const dayAgo = nowMs - DAY_MS;

    for (const e of userLedgerEntries) {
      const amt = Number(e.jumlah || 0);
      if (e.mata_uang === 'diamond') {
        if (e.jenis_transaksi === 'masuk') ledgerDiamondIn += amt;
        if (e.jenis_transaksi === 'keluar') ledgerDiamondOut += amt;
      }
      if (
        e.mata_uang === 'currency' &&
        e.jenis_transaksi === 'masuk' &&
        (e.kategori === 'match_reward' || e.kategori === 'event_bonus_mingguan')
      ) {
        const ts = new Date(e.waktu).getTime();
        if (Number.isFinite(ts) && ts >= dayAgo) {
          dailyCurrencyGain += amt;
        }
      }
    }

    const verifiedNetDiamond = round4(ledgerDiamondIn - ledgerDiamondOut);
    if (round4(wallet.diamond) > round4(verifiedNetDiamond + 0.01)) {
      const unexplained = round4(wallet.diamond - verifiedNetDiamond);
      reasons.push(`Lonjakan saldo Diamond tidak wajar (+${unexplained} D tidak memiliki jejak konversi/pendapatan di Ledger)`);
      riskDelta += 50;
    }

    const maxDailyCurrency = Number(anti.maxExpectedDailyCurrencyGain || 30000);
    if (dailyCurrencyGain > maxDailyCurrency) {
      reasons.push(
        `Lonjakan pendapatan 24 jam (${dailyCurrencyGain.toLocaleString('id-ID')} C) melebihi batas wajar (${maxDailyCurrency.toLocaleString('id-ID')} C)`
      );
      riskDelta += 35;
    }

    if (anti.holdOnNewIpOrDevice !== false) {
      if (meta.ip && sec.knownIps.length > 0 && !sec.knownIps.includes(meta.ip)) {
        reasons.push(`IP withdraw berbeda dari riwayat normal akun (${meta.ip})`);
        riskDelta += 30;
      }
      if (meta.deviceId && sec.knownDevices.length > 0 && !sec.knownDevices.includes(meta.deviceId)) {
        reasons.push(`Device ID withdraw tidak dikenal (${meta.deviceId})`);
        riskDelta += 35;
      }
    }

    if (meta.proxyHopCount > 2 || meta.suspiciousFlag) {
      reasons.push(`Sinyal jaringan / proxy mencurigakan (hop: ${meta.proxyHopCount})`);
      riskDelta += 25;
    }

    const otherWallets = allWallets.filter((w) => w.user_id !== wallet.user_id);
    if (meta.deviceId) {
      const sharedDev = otherWallets.find(
        (w) => (w.security?.knownDevices || []).includes(meta.deviceId!) && (w.kycSubmittedAt || w.activeWithdrawId)
      );
      if (sharedDev) {
        reasons.push(`Device ID (${meta.deviceId}) terdeteksi dipakai bersama akun lain (${sharedDev.akun || sharedDev.user_id})`);
        riskDelta += 40;
      }
    }
    if (meta.ip) {
      const sharedIp = otherWallets.find(
        (w) => (w.security?.knownIps || []).includes(meta.ip!) && (w.kycSubmittedAt || w.activeWithdrawId)
      );
      if (sharedIp) {
        reasons.push(`IP (${meta.ip}) terdeteksi dipakai bersama akun withdraw/KYC lain (${sharedIp.akun || sharedIp.user_id})`);
        riskDelta += 30;
      }
    }

    return {
      isSuspicious: reasons.length > 0 && anti.holdOnSuspiciousActivity !== false,
      reasons,
      riskDelta
    };
  }

  async function requestWithdraw(authUser: AuthUser, body: Record<string, unknown> = {}, reqMeta: RequestMetaInput = {}) {
    try {
      const cfg = loadConfig();
      const meta = normalizeRequestMeta(reqMeta);
      const tampered = detectTamperedFields(body, [
        'fee',
        'feePercent',
        'netUsdt',
        'netDiamond',
        'status',
        'instant',
        'balance',
        'user_id',
        'kycVerified',
        'accountAgeDays',
        'bypassCooldown',
        'bypassGate',
        'bypassHold'
      ]);

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const wallet = profileToWallet(row);
        const sec = normalizeSecurity(row.security);

        const [allProfileRows, queueRows, userLedgerRows] = await Promise.all([
          tx.select().from(profiles),
          tx.select().from(withdrawQueue),
          tx.select().from(ledger).where(eq(ledger.userId, authUser.uid))
        ]);

        const allWallets = allProfileRows.map(profileToWallet);
        const queue = queueRows.map(withdrawRowToClient);
        const userQueue = queue.filter((q) => q.user_id === authUser.uid);
        const userLedgerEntries = userLedgerRows.map(ledgerRowToClient);

        const nowMs = nowFn();
        const wd = cfg.withdraw;
        const requestedDiamond = body?.amount !== undefined ? Number(body.amount) : Number(wd.minDiamond);
        const gate = evaluateWithdrawGate(wallet, userQueue, cfg, requestedDiamond, nowMs);

        if (!gate.checks.noActiveRequestOk) {
          throw createHttpError(
            409,
            `Request ditolak server: Maksimal ${gate.maxActiveRequests} request withdraw aktif per akun. Request Anda (${gate.activeRequestId}) masih berada dalam antrean (queue/hold).`,
            'ACTIVE_WITHDRAW_EXISTS',
            { gate }
          );
        }
        if (!gate.checks.cooldownOk) {
          throw createHttpError(
            429,
            `Request ditolak server: Masih dalam masa cooldown withdraw ${gate.cooldownDays} hari. Silakan tunggu ${gate.cooldownRemainingDays} hari lagi.`,
            'WITHDRAW_COOLDOWN',
            { gate }
          );
        }
        if (!gate.checks.minAmountOk) {
          throw createHttpError(
            400,
            `Request ditolak server: Minimum withdraw adalah ${gate.minDiamond} Diamond.`,
            'BELOW_MIN_WITHDRAW',
            { gate }
          );
        }

        const beforeDiamond = round4(wallet.diamond);
        if (!gate.checks.sufficientBalanceOk) {
          throw createHttpError(
            400,
            `Request ditolak server: Saldo Diamond tidak cukup! Saldo Anda ${beforeDiamond} Diamond, dibutuhkan minimal ${requestedDiamond} Diamond.`,
            'INSUFFICIENT_DIAMOND',
            { gate }
          );
        }
        if (!gate.checks.accountAgeOk) {
          const kurangHari = Math.max(1, Math.ceil(gate.minAccountAgeDays - gate.accountAgeDaysExact));
          throw createHttpError(
            403,
            `Request ditolak server: Umur akun minimal ${gate.minAccountAgeDays} hari untuk withdraw. Umur akun Anda baru ${gate.accountAgeDays} hari (kurang ${kurangHari} hari lagi).`,
            'ACCOUNT_TOO_NEW',
            { gate }
          );
        }
        if (!gate.checks.kycOk) {
          throw createHttpError(
            403,
            'Request ditolak server: Akun belum terverifikasi KYC. Wajib menyelesaikan verifikasi KYC sebelum withdraw pertama.',
            'KYC_REQUIRED',
            { gate }
          );
        }

        if (cfg.guards?.oneKycIdentityPerWithdrawAccount !== false && row.kycIdentityHash) {
          const dupOwner = allWallets.find(
            (w) => w.user_id !== authUser.uid && w.kycIdentityHash === row.kycIdentityHash
          );
          if (dupOwner) {
            throw createHttpError(
              409,
              'Request ditolak server: Terdeteksi duplikasi identitas KYC antar akun.',
              'DUPLICATE_KYC_IDENTITY',
              { gate }
            );
          }
        }

        const suspicion = evaluateWithdrawSuspicion(wallet, allWallets, userLedgerEntries, cfg, meta, nowMs);
        const targetStatus = suspicion.isSuspicious ? 'hold' : 'queued';

        const feePercent = Number(wd.feePercent);
        const feeDiamond = round4(requestedDiamond * (feePercent / 100));
        const netDiamond = round4(requestedDiamond - feeDiamond);
        const netUsdt = round2(netDiamond * Number(cfg.rates.diamondToUsdt));
        const wdId = `WD-${nowMs}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const nowDt = new Date(nowMs);
        const nowIso = nowDt.toISOString();

        if (suspicion.isSuspicious) {
          sec.holdCount += 1;
          await flagProfileSecurityTx(tx, row, sec, {
            flagCode: 'WITHDRAW_AUTO_HOLD',
            reason: `Withdraw ${wdId} otomatis ditangguhkan (HOLD): ${suspicion.reasons.join(' | ')}`,
            scoreDelta: suspicion.riskDelta,
            meta,
            markFlagged: true,
            eventType: 'WITHDRAW_AUTO_HOLD',
            severity: 'high',
            extraMeta: { withdrawId: wdId, reasons: suspicion.reasons }
          });
        } else {
          recordContextIntoSecurity(sec, meta);
        }

        const queuePosition =
          targetStatus === 'queued' ? queue.filter((q) => q.status === 'queued').length + 1 : null;

        const payload = {
          grossDiamond: round4(requestedDiamond),
          feePercent,
          feeDiamond,
          netDiamond,
          netUsdt,
          destinationWallet: wallet.kycWalletAddress || null,
          holdReasons: suspicion.isSuspicious ? suspicion.reasons : [],
          riskScoreAtRequest: sec.riskScore,
          requestIp: meta.ip,
          requestDeviceId: meta.deviceId,
          queuePosition,
          processingMode: suspicion.isSuspicious ? 'manual_security_hold' : wd.processingMode,
          accountAgeDaysAtRequest: gate.accountAgeDays,
          previousLastWithdrawAt: wallet.lastWithdrawAt || null,
          created_at: nowIso
        };

        const [insertedWd] = await tx
          .insert(withdrawQueue)
          .values({
            id: wdId,
            userId: authUser.uid,
            akun: wallet.akun,
            status: targetStatus,
            payload,
            createdAt: nowDt,
            updatedAt: nowDt
          })
          .returning();

        const [updatedProfile] = await tx
          .update(profiles)
          .set({
            diamond: sql`ROUND((COALESCE(${profiles.diamond}, 0) - ${requestedDiamond})::numeric, 4)::double precision`,
            activeWithdrawId: wdId,
            lastWithdrawAt: nowDt,
            security: sec,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        const afterDiamond = round4(updatedProfile.diamond);

        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: updatedProfile.email,
          jenis_transaksi: 'keluar',
          kategori: 'withdraw_request',
          mata_uang: 'diamond',
          jumlah: round4(requestedDiamond),
          fee: feeDiamond,
          saldo_sebelum: beforeDiamond,
          saldo_sesudah: afterDiamond,
          ref_id: wdId,
          keterangan: suspicion.isSuspicious
            ? `Withdraw ${requestedDiamond} Diamond → Net ${netUsdt} USDT [HOLD - Review Admin: ${suspicion.reasons[0]}]`
            : `Withdraw ${requestedDiamond} Diamond → Net ${netUsdt} USDT (fee ${feePercent}%, antrean #${queuePosition}, mode: ${wd.processingMode})`
        });

        const updatedWallet = profileToWallet(updatedProfile);
        const queueRecord = withdrawRowToClient(insertedWd);
        const nextGate = evaluateWithdrawGate(updatedWallet, [...userQueue, queueRecord], cfg, Number(wd.minDiamond), nowMs);

        return {
          wallet: updatedWallet,
          withdraw: queueRecord,
          heldForReview: suspicion.isSuspicious,
          holdReasons: suspicion.isSuspicious ? suspicion.reasons : [],
          ledgerEntry,
          gate: nextGate,
          message: suspicion.isSuspicious
            ? `Withdraw ${wdId} masuk status HOLD (ditangguhkan) untuk review manual Admin karena terdeteksi aktivitas mencurigakan.`
            : `Withdraw ${wdId} berhasil masuk antrean #${queuePosition}.`,
          serverValidation: {
            sourceOfTruth: 'economy.config.json',
            ignoredClientFields: tampered
          }
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'requestWithdraw');
    }
  }

  function computeServerSpendSpec(cfg: EconomyConfig, body: Record<string, unknown>) {
    const action = String(body?.action || '').trim();
    const dp = cfg.defaultPrices;

    if (action === 'stadion_upgrade') {
      const currentLevel = Number(body?.currentLevel);
      if (![1, 2, 3].includes(currentLevel)) {
        throw createHttpError(400, 'Level stadion tidak valid untuk upgrade.', 'INVALID_LEVEL');
      }
      const range = dp.upgrades.stadiumGold;
      const min = Number(range.min);
      const max = Number(range.max);
      const mid = Math.round((min + max) / 2);
      const costMap: Record<number, number> = { 1: min, 2: mid, 3: max };
      return {
        mode: 'debit' as const,
        currency: 'gold' as const,
        amount: costMap[currentLevel],
        fee: 0,
        kategori: 'stadion_upgrade',
        keterangan: `Upgrade Stadion dari Level ${currentLevel} ke Level ${currentLevel + 1}`
      };
    }

    if (action === 'kantor_upgrade') {
      const currentLevel = Number(body?.currentLevel);
      if (![1, 2, 3].includes(currentLevel)) {
        throw createHttpError(400, 'Level fasilitas kantor tidak valid untuk upgrade.', 'INVALID_LEVEL');
      }
      const range = dp.upgrades.stadiumGold;
      const min = Number(range.min);
      const max = Number(range.max);
      const cost = Math.round(min + ((max - min) * currentLevel) / 3);
      return {
        mode: 'debit' as const,
        currency: 'gold' as const,
        amount: cost,
        fee: 0,
        kategori: 'kantor_upgrade',
        keterangan: `Upgrade Fasilitas Kantor ke Level ${currentLevel + 1}`
      };
    }

    if (action === 'staff_hire') {
      const staffOrder = ['coach', 'physio', 'analyst', 'manager'];
      const staffId = String(body?.staffId || '');
      const tierIndex = staffOrder.indexOf(staffId);
      const currentLevel = Number(body?.currentLevel ?? 0);
      if (tierIndex === -1 || !Number.isInteger(currentLevel) || currentLevel < 0 || currentLevel > 10) {
        throw createHttpError(400, 'Data staff tidak valid.', 'INVALID_STAFF');
      }
      const range = dp.staff.regularGold;
      const min = Number(range.min);
      const max = Number(range.max);
      const baseCost = Math.round(min + ((max - min) * tierIndex) / (staffOrder.length - 1));
      const cost = baseCost * (currentLevel + 1);
      return {
        mode: 'debit' as const,
        currency: 'gold' as const,
        amount: cost,
        fee: 0,
        kategori: 'rekrut_staf',
        keterangan: `${currentLevel > 0 ? 'Upgrade' : 'Rekrut'} Staf ${staffId} ke Level ${currentLevel + 1}`
      };
    }

    if (action === 'akademi_scout') {
      const academyLevel = Number(body?.academyLevel ?? 1);
      if (![1, 2, 3, 4, 5].includes(academyLevel)) {
        throw createHttpError(400, 'Level akademi tidak valid.', 'INVALID_LEVEL');
      }
      const rookie = dp.players.rookieGold;
      const rMin = Number(rookie.min);
      const rMax = Number(rookie.max);
      const cost = Math.round(rMin + ((rMax - rMin) * (academyLevel - 1)) / 4);
      return {
        mode: 'debit' as const,
        currency: 'gold' as const,
        amount: cost,
        fee: 0,
        kategori: 'akademi_scout',
        keterangan: `Scout Pemain Muda Akademi Level ${academyLevel}`
      };
    }

    if (action === 'akademi_upgrade') {
      const academyLevel = Number(body?.academyLevel);
      if (![1, 2, 3, 4].includes(academyLevel)) {
        throw createHttpError(400, 'Level akademi tidak valid untuk upgrade.', 'INVALID_LEVEL');
      }
      const upg = dp.upgrades.academyGold;
      const uMin = Number(upg.min);
      const uMax = Number(upg.max);
      const cost = Math.round(uMin + ((uMax - uMin) * (academyLevel - 1)) / 3);
      return {
        mode: 'debit' as const,
        currency: 'gold' as const,
        amount: cost,
        fee: 0,
        kategori: 'akademi_upgrade',
        keterangan: `Upgrade Akademi Muda dari Level ${academyLevel} ke Level ${academyLevel + 1}`
      };
    }

    if (action === 'transfer_buy') {
      const price = Number(body?.price);
      const minAllowed = Number(dp.players.rookieGold.min);
      const maxAllowed = Number(dp.players.topGold.max);
      if (!Number.isFinite(price) || price < minAllowed || price > maxAllowed) {
        throw createHttpError(
          400,
          `Harga beli pemain harus berada di rentang config (${minAllowed}-${maxAllowed} Gold).`,
          'INVALID_PRICE'
        );
      }
      const playerName = String(body?.playerName || 'Pemain').slice(0, 80);
      return {
        mode: 'debit' as const,
        currency: 'gold' as const,
        amount: Math.round(price),
        fee: 0,
        kategori: 'transfer_beli',
        keterangan: `Pembelian Pemain Transfer: ${playerName}`
      };
    }

    if (action === 'transfer_sell') {
      const marketValue = Number(body?.marketValue);
      const maxAllowed = Number(dp.players.topGold.max) * 2;
      if (!Number.isFinite(marketValue) || marketValue <= 0 || marketValue > maxAllowed) {
        throw createHttpError(400, 'Nilai jual pemain tidak valid.', 'INVALID_PRICE');
      }
      const taxPct = Number(cfg.fees.marketTaxPercent || 0);
      const listingPct = Number(cfg.fees.listingFeePercent || 0);
      const totalFeePct = taxPct + listingPct;
      const gross = Math.round(marketValue);
      const fee = Math.ceil(gross * (totalFeePct / 100));
      const netGold = Math.max(0, Math.floor(gross * (1 - totalFeePct / 100)));
      const playerName = String(body?.playerName || 'Pemain').slice(0, 80);
      return {
        mode: 'credit' as const,
        currency: 'gold' as const,
        amount: netGold,
        fee,
        kategori: 'transfer_jual',
        keterangan: `Penjualan Pemain Transfer: ${playerName} (Market tax ${taxPct}% + listing ${listingPct}%)`
      };
    }

    throw createHttpError(400, 'Aksi pengeluaran tidak dikenali server.', 'INVALID_ACTION');
  }

  async function spendOrTrade(authUser: AuthUser, body: Record<string, unknown> = {}) {
    try {
      const cfg = loadConfig();
      const spec = computeServerSpendSpec(cfg, body);

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const before = round4(spec.currency === 'gold' ? row.gold : row.currency);

        if (spec.mode === 'debit' && before < spec.amount) {
          throw createHttpError(
            400,
            `Saldo ${spec.currency} tidak mencukupi (tersedia: ${before}, butuh: ${spec.amount}).`,
            'INSUFFICIENT_BALANCE'
          );
        }

        const delta = spec.mode === 'debit' ? -spec.amount : spec.amount;
        const nowMs = nowFn();
        const nowDt = new Date(nowMs);

        const [updatedRow] = await tx
          .update(profiles)
          .set({
            gold: sql`ROUND((COALESCE(${profiles.gold}, 0) + ${delta})::numeric, 4)::double precision`,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        const after = round4(updatedRow.gold);
        const jenis: 'masuk' | 'keluar' = spec.mode === 'debit' ? 'keluar' : 'masuk';

        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: updatedRow.email,
          jenis_transaksi: jenis,
          kategori: spec.kategori,
          mata_uang: spec.currency,
          jumlah: spec.amount,
          fee: spec.fee || 0,
          saldo_sebelum: before,
          saldo_sesudah: after,
          ref_id: `TRD-${nowMs}`,
          keterangan: spec.keterangan
        });

        return {
          wallet: profileToWallet(updatedRow),
          amount: spec.amount,
          fee: spec.fee || 0,
          ledgerEntry
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'spendOrTrade');
    }
  }

  function getMedicalConfig() {
    const cfg = loadConfig();
    const med = cfg.medicalSink || {};
    return {
      enabled: med.enabled !== false,
      currency: 'currency',
      tiers: med.tiers || {}
    };
  }

  async function payMedicalSink(authUser: AuthUser, body: Record<string, unknown> = {}, reqMeta: RequestMetaInput = {}) {
    try {
      const tampered = detectTamperedFields(body, [
        'amount',
        'cost',
        'costCurrency',
        'reward',
        'balance',
        'currency',
        'gold',
        'diamond',
        'user_id',
        'jenis_transaksi',
        'tipe'
      ]);
      if (tampered.length > 0) {
        throw createHttpError(
          400,
          'Payload tidak valid: biaya medis ditentukan penuh oleh server.',
          'INVALID_CLIENT_INPUT'
        );
      }

      const cfg = loadConfig();
      const med = cfg.medicalSink || {};
      if (med.enabled === false) {
        throw createHttpError(400, 'Fitur Biaya Medis Pemain sedang dinonaktifkan.', 'MEDICAL_SINK_DISABLED');
      }

      const tierId = String(body?.tier || 'basic').trim().toLowerCase();
      const tierCfg = med.tiers?.[tierId];
      if (!tierCfg || !Number.isFinite(Number(tierCfg.costCurrency)) || Number(tierCfg.costCurrency) <= 0) {
        throw createHttpError(400, 'Paket perawatan medis tidak ditemukan di konfigurasi server.', 'INVALID_MEDICAL_TIER');
      }

      const costCurrency = round4(Number(tierCfg.costCurrency));
      const playerName = String(body?.playerName || '')
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, 80);
      const playerId = String(body?.playerId || '')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64);
      const meta = normalizeRequestMeta(reqMeta);

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const sec = normalizeSecurity(row.security);
        recordContextIntoSecurity(sec, meta);

        const before = round4(row.currency);
        if (before < costCurrency) {
          throw createHttpError(
            400,
            `Saldo Currency tidak mencukupi untuk Biaya Medis (${tierCfg.label}: butuh ${costCurrency.toLocaleString('id-ID')} C, tersedia ${before.toLocaleString('id-ID')} C).`,
            'INSUFFICIENT_BALANCE'
          );
        }

        const nowMs = nowFn();
        const nowDt = new Date(nowMs);

        const [updatedRow] = await tx
          .update(profiles)
          .set({
            currency: sql`ROUND((COALESCE(${profiles.currency}, 0) - ${costCurrency})::numeric, 4)::double precision`,
            security: sec,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        const after = round4(updatedRow.currency);
        const targetLabel = playerName ? ` untuk ${playerName}` : '';
        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: updatedRow.email,
          jenis_transaksi: 'sink',
          kategori: 'biaya_medis_pemain',
          mata_uang: 'currency',
          jumlah: costCurrency,
          fee: 0,
          saldo_sebelum: before,
          saldo_sesudah: after,
          ref_id: playerId ? `MED-${playerId}-${nowMs}` : `MED-${nowMs}`,
          keterangan: `Biaya Medis Pemain (${tierCfg.label})${targetLabel}`
        });

        return {
          wallet: profileToWallet(updatedRow),
          tier: {
            id: tierCfg.id,
            label: tierCfg.label,
            costCurrency,
            staminaRestore: Number(tierCfg.staminaRestore || 0)
          },
          deductedCurrency: costCurrency,
          ledgerEntry,
          message: `Perawatan medis ${tierCfg.label}${targetLabel} berhasil! Saldo terpotong ${costCurrency.toLocaleString('id-ID')} Currency (SINK).`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'payMedicalSink');
    }
  }

  function getReferralConfig() {
    const cfg = loadConfig();
    return getReferralSettings(cfg);
  }

  async function bindReferral(authUser: AuthUser, body: Record<string, unknown> = {}) {
    try {
      await ensureReferralSchemaOnce();
      const cfg = loadConfig();
      const refCfg = getReferralSettings(cfg);
      const rawCode = String(body?.referralCode || body?.referredBy || '').trim().slice(0, 128);

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        if (!rawCode) {
          return {
            bound: false,
            wallet: profileToWallet(row),
            message: 'Tidak ada kode referral yang dimasukkan.'
          };
        }

        if (row.referredBy || row.referralStatus !== 'NONE' || Number(row.totalMatches || 0) > 0) {
          return {
            bound: false,
            alreadyBound: true,
            wallet: profileToWallet(row),
            message: 'Akun sudah terdaftar atau sudah pernah terikat referral sebelumnya.'
          };
        }

        const upperCode = rawCode.toUpperCase();
        const [uplineRow] = await tx
          .select()
          .from(profiles)
          .where(or(eq(profiles.referralCode, upperCode), eq(profiles.uid, rawCode)))
          .limit(1);

        if (!uplineRow) {
          throw createHttpError(404, 'Kode referral upline tidak ditemukan.', 'REFERRAL_CODE_NOT_FOUND');
        }
        if (uplineRow.uid === authUser.uid) {
          throw createHttpError(400, 'Anda tidak dapat menggunakan kode referral milik sendiri.', 'SELF_REFERRAL_FORBIDDEN');
        }

        const nowMs = nowFn();
        const nowDt = new Date(nowMs);
        const expiresAt = new Date(nowMs + refCfg.initialTenureDays * DAY_MS);

        const [updated] = await tx
          .update(profiles)
          .set({
            referredBy: uplineRow.uid,
            referralStatus: 'BOUND',
            referralBoundAt: nowDt,
            referralTenureExpiresAt: expiresAt,
            referralCommissionMatches: 0,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        return {
          bound: true,
          wallet: profileToWallet(updated),
          uplineUid: uplineRow.uid,
          uplineLabel: maskEmailOrName(uplineRow.email),
          tenureExpiresAt: expiresAt.toISOString(),
          tenureDays: refCfg.initialTenureDays,
          message: `Berhasil terikat ke upline selama ${refCfg.initialTenureDays} hari!`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'bindReferral');
    }
  }

  async function getReferralSummary(authUser: AuthUser) {
    try {
      await ensureReferralSchemaOnce();
      const cfg = loadConfig();
      const refCfg = getReferralSettings(cfg);

      return await db.transaction(async (tx) => {
        const nowMs = nowFn();
        const me = await getOrCreateProfileTx(tx, authUser, cfg);
        await syncReferralLifecycleTx(tx, cfg, nowMs);

        const [freshMe] = await tx.select().from(profiles).where(eq(profiles.uid, authUser.uid));
        const myRow = freshMe || me;

        const [downlineRows, earningRows, uplineRows] = await Promise.all([
          tx
            .select()
            .from(profiles)
            .where(or(eq(profiles.referredBy, authUser.uid), eq(profiles.lastUplineUid, authUser.uid)))
            .orderBy(desc(profiles.updatedAt)),
          tx
            .select()
            .from(referralEarnings)
            .where(eq(referralEarnings.uplineUid, authUser.uid))
            .orderBy(desc(referralEarnings.seq))
            .limit(100),
          myRow.referredBy
            ? tx.select().from(profiles).where(eq(profiles.uid, myRow.referredBy)).limit(1)
            : Promise.resolve([])
        ]);

        const earningsByDownline = new Map<string, number>();
        let totalCommissionCurrency = 0;
        for (const e of earningRows) {
          const amt = Number(e.commissionAmount || 0);
          totalCommissionCurrency = round4(totalCommissionCurrency + amt);
          earningsByDownline.set(e.downlineUid, round4((earningsByDownline.get(e.downlineUid) || 0) + amt));
        }

        const downlines = downlineRows.map((d) => {
          const isCurrentlyMine = d.referredBy === authUser.uid && d.referralStatus === 'BOUND';
          const expiresMs = d.referralTenureExpiresAt ? d.referralTenureExpiresAt.getTime() : null;
          const remainingMs = expiresMs !== null ? Math.max(0, expiresMs - nowMs) : 0;
          const daysRemaining = isCurrentlyMine ? Math.ceil(remainingMs / DAY_MS) : 0;
          return {
            uid: d.uid,
            akun: maskEmailOrName(d.email),
            status: isCurrentlyMine ? 'BOUND' : d.referralStatus,
            isCurrentlyBoundToMe: isCurrentlyMine,
            boundAt: d.referralBoundAt ? d.referralBoundAt.toISOString() : null,
            expiresAt: d.referralTenureExpiresAt ? d.referralTenureExpiresAt.toISOString() : null,
            daysRemaining,
            commissionMatches: Number(d.referralCommissionMatches || 0),
            maxCommissionMatches: refCfg.maxCommissionMatches,
            totalMatches: Number(d.totalMatches || 0),
            totalEarnedCurrency: earningsByDownline.get(d.uid) || 0,
            canExtend: isCurrentlyMine
          };
        });

        const refCode = myRow.referralCode || generateReferralCodeForUid(myRow.uid);

        return {
          referralCode: refCode,
          inviteUrl: `https://esportbos.com/?ref=${encodeURIComponent(refCode)}`,
          myStatus: myRow.referralStatus || 'NONE',
          myTenureExpiresAt: myRow.referralTenureExpiresAt ? myRow.referralTenureExpiresAt.toISOString() : null,
          myUpline: uplineRows[0] ? { uid: uplineRows[0].uid, akun: maskEmailOrName(uplineRows[0].email) } : null,
          config: refCfg,
          stats: {
            totalCommissionCurrency: round2(totalCommissionCurrency),
            totalDownlines: downlines.length,
            boundDownlines: downlines.filter((d) => d.isCurrentlyBoundToMe).length,
            freeDownlines: downlines.filter((d) => !d.isCurrentlyBoundToMe && d.status === 'FREE').length,
            totalCommissionCount: earningRows.length
          },
          downlines,
          earnings: earningRows.map((e) => ({
            id: e.id,
            waktu: e.waktu.toISOString(),
            downlineUid: e.downlineUid,
            downlineAkun: maskEmailOrName(e.downlineAkun),
            matchId: e.matchId,
            matchRewardCurrency: round4(e.matchRewardCurrency),
            commissionPercent: Number(e.commissionPercent || 5),
            commissionAmount: round4(e.commissionAmount),
            downlineMatchNumber: e.downlineMatchNumber,
            recipientType: e.recipientType
          })),
          wallet: profileToWallet(myRow)
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'getReferralSummary');
    }
  }

  async function extendReferralLock(
    authUser: AuthUser,
    body: Record<string, unknown> = {},
    reqMeta: RequestMetaInput = {}
  ) {
    try {
      await ensureReferralSchemaOnce();
      const tampered = detectTamperedFields(body, [
        'cost',
        'costGold',
        'amount',
        'gold',
        'balance',
        'jenis_transaksi',
        'tipe',
        'days',
        'expiresAt'
      ]);
      if (tampered.length > 0) {
        throw createHttpError(
          400,
          'Payload tidak valid: biaya Gold & durasi perpanjangan ditentukan penuh oleh server.',
          'INVALID_CLIENT_INPUT'
        );
      }

      const cfg = loadConfig();
      const refCfg = getReferralSettings(cfg);
      const downlineUid = String(body?.downlineUid || '').trim().slice(0, 128);
      const months = Math.floor(Number(body?.months ?? 1));
      if (!downlineUid) {
        throw createHttpError(400, 'UID downline wajib diisi.', 'MISSING_DOWNLINE_UID');
      }
      if (!Number.isFinite(months) || months < 1 || months > 12) {
        throw createHttpError(400, 'Durasi perpanjangan harus antara 1 sampai 12 bulan.', 'INVALID_MONTHS');
      }

      const costGold = round4(refCfg.lockCostGold * months);
      const extendDays = refCfg.lockExtendDays * months;
      const meta = normalizeRequestMeta(reqMeta);

      return await db.transaction(async (tx) => {
        const nowMs = nowFn();
        const nowDt = new Date(nowMs);
        await syncReferralLifecycleTx(tx, cfg, nowMs);

        const uplineRow = await getOrCreateProfileTx(tx, authUser, cfg);
        const sec = normalizeSecurity(uplineRow.security);
        recordContextIntoSecurity(sec, meta);

        const [downlineRow] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.uid, downlineUid))
          .for('update');

        if (!downlineRow) {
          throw createHttpError(404, 'Data downline tidak ditemukan.', 'DOWNLINE_NOT_FOUND');
        }
        if (downlineRow.referralStatus !== 'BOUND' || downlineRow.referredBy !== authUser.uid) {
          throw createHttpError(
            400,
            'Downline ini sudah berstatus FREE atau bukan terikat pada akun Anda. Gunakan Lelang Referral untuk merekrut ulang.',
            'DOWNLINE_NOT_BOUND_TO_USER'
          );
        }

        const beforeGold = round4(uplineRow.gold);
        if (beforeGold < costGold) {
          throw createHttpError(
            400,
            `Saldo Gold tidak mencukupi untuk memperpanjang masa bakti (butuh ${costGold.toLocaleString('id-ID')} Gold, tersedia ${beforeGold.toLocaleString('id-ID')} Gold).`,
            'INSUFFICIENT_BALANCE'
          );
        }

        const [uplineUpdated] = await tx
          .update(profiles)
          .set({
            gold: sql`ROUND((COALESCE(${profiles.gold}, 0) - ${costGold})::numeric, 4)::double precision`,
            security: sec,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();
        const afterGold = round4(uplineUpdated.gold);

        const baseExpiryMs = Math.max(
          nowMs,
          downlineRow.referralTenureExpiresAt ? downlineRow.referralTenureExpiresAt.getTime() : nowMs
        );
        const newExpiryDt = new Date(baseExpiryMs + extendDays * DAY_MS);

        await tx
          .update(profiles)
          .set({
            referralTenureExpiresAt: newExpiryDt,
            referralCommissionMatches: 0,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, downlineUid));

        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: uplineUpdated.email,
          jenis_transaksi: 'sink',
          kategori: 'referral_lock_extend',
          mata_uang: 'gold',
          jumlah: costGold,
          fee: 0,
          saldo_sebelum: beforeGold,
          saldo_sesudah: afterGold,
          ref_id: `LOCK-${downlineUid}-${nowMs}`,
          keterangan: `Perpanjang Masa Bakti Referral +${extendDays} hari (${maskEmailOrName(downlineRow.email)})`
        });

        return {
          wallet: profileToWallet(uplineUpdated),
          downlineUid,
          extendedDays: extendDays,
          costGold,
          newExpiresAt: newExpiryDt.toISOString(),
          ledgerEntry,
          message: `Berhasil mengunci masa bakti ${maskEmailOrName(downlineRow.email)} +${extendDays} hari (${costGold} Gold SINK).`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'extendReferralLock');
    }
  }

  async function getReferralAuctions(authUser: AuthUser) {
    try {
      await ensureReferralSchemaOnce();
      const cfg = loadConfig();
      const refCfg = getReferralSettings(cfg);

      return await db.transaction(async (tx) => {
        const nowMs = nowFn();
        const me = await getOrCreateProfileTx(tx, authUser, cfg);
        await syncReferralLifecycleTx(tx, cfg, nowMs);

        const [allAuctions, allProfiles] = await Promise.all([
          tx.select().from(referralAuctions).orderBy(desc(referralAuctions.createdAt)).limit(100),
          tx.select({
            uid: profiles.uid,
            totalMatches: profiles.totalMatches,
            referralTotalMatches: profiles.referralTotalMatches,
            referralStatus: profiles.referralStatus
          }).from(profiles)
        ]);

        const profileStatsMap = new Map(allProfiles.map((p) => [p.uid, p]));

        const openAuctions = allAuctions
          .filter((a) => a.status === 'OPEN')
          .map((a) => {
            const pStat = profileStatsMap.get(a.downlineUid);
            const currentBid = round4(a.currentBidGold || 0);
            const minBid = round4(a.minBidGold || refCfg.minBidGold);
            const nextMinBid = currentBid > 0 ? round4(currentBid + refCfg.bidIncrementGold) : minBid;
            const remainingMs = Math.max(0, a.endsAt.getTime() - nowMs);
            return {
              id: a.id,
              downlineUid: a.downlineUid,
              downlineAkun: maskEmailOrName(a.downlineAkun),
              isSelf: a.downlineUid === authUser.uid,
              status: a.status,
              minBidGold: minBid,
              currentBidGold: currentBid,
              nextMinBidGold: nextMinBid,
              bidCount: Number(a.bidCount || 0),
              highestBidderUid: a.highestBidderUid || null,
              highestBidderAkun: a.highestBidderAkun ? maskEmailOrName(a.highestBidderAkun) : null,
              isHighestBidder: a.highestBidderUid === authUser.uid,
              tenureDaysOnWin: Number(a.tenureDaysOnWin || refCfg.auctionWonTenureDays),
              downlineTotalMatches: Number(pStat?.totalMatches || 0),
              startedAt: a.startedAt.toISOString(),
              endsAt: a.endsAt.toISOString(),
              remainingMs
            };
          });

        const settledAuctions = allAuctions
          .filter((a) => a.status === 'SETTLED')
          .slice(0, 20)
          .map((a) => ({
            id: a.id,
            downlineAkun: maskEmailOrName(a.downlineAkun),
            winningBidGold: round4(a.currentBidGold || 0),
            winnerAkun: a.winnerAkun ? maskEmailOrName(a.winnerAkun) : '-',
            isWinner: a.winnerUid === authUser.uid,
            tenureDaysOnWin: Number(a.tenureDaysOnWin || refCfg.auctionWonTenureDays),
            settledAt: a.settledAt ? a.settledAt.toISOString() : a.updatedAt.toISOString()
          }));

        return {
          serverNowMs: nowMs,
          config: refCfg,
          wallet: profileToWallet(me),
          openAuctions,
          settledAuctions
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'getReferralAuctions');
    }
  }

  async function placeReferralBid(
    authUser: AuthUser,
    body: Record<string, unknown> = {},
    reqMeta: RequestMetaInput = {}
  ) {
    try {
      await ensureReferralSchemaOnce();
      const tampered = detectTamperedFields(body, [
        'winnerUid',
        'status',
        'jenis_transaksi',
        'tipe',
        'user_id',
        'saldo_sebelum',
        'saldo_sesudah'
      ]);
      if (tampered.length > 0) {
        throw createHttpError(400, 'Payload bid tidak valid.', 'INVALID_CLIENT_INPUT');
      }

      const cfg = loadConfig();
      const refCfg = getReferralSettings(cfg);
      const auctionId = String(body?.auctionId || '').trim().slice(0, 128);
      const bidGold = round4(Number(body?.bidGold));
      if (!auctionId) {
        throw createHttpError(400, 'ID lelang wajib diisi.', 'MISSING_AUCTION_ID');
      }
      if (!Number.isFinite(bidGold) || bidGold <= 0) {
        throw createHttpError(400, 'Nominal bid Gold harus lebih besar dari 0.', 'INVALID_BID_AMOUNT');
      }

      const meta = normalizeRequestMeta(reqMeta);

      return await db.transaction(async (tx) => {
        const nowMs = nowFn();
        const nowDt = new Date(nowMs);
        await syncReferralLifecycleTx(tx, cfg, nowMs);

        const bidderRow = await getOrCreateProfileTx(tx, authUser, cfg);
        const sec = normalizeSecurity(bidderRow.security);
        recordContextIntoSecurity(sec, meta);

        const [auction] = await tx
          .select()
          .from(referralAuctions)
          .where(eq(referralAuctions.id, auctionId))
          .for('update');

        if (!auction) {
          throw createHttpError(404, 'Listing lelang referral tidak ditemukan.', 'AUCTION_NOT_FOUND');
        }
        if (auction.status !== 'OPEN' || auction.endsAt.getTime() <= nowMs) {
          throw createHttpError(400, 'Lelang ini sudah berakhir atau sudah diselesaikan.', 'AUCTION_CLOSED');
        }
        if (auction.downlineUid === authUser.uid) {
          throw createHttpError(400, 'Anda tidak dapat menawar akun Anda sendiri di Lelang Referral.', 'SELF_BID_FORBIDDEN');
        }
        if (auction.highestBidderUid === authUser.uid) {
          throw createHttpError(400, 'Anda sudah menjadi penawar tertinggi pada lelang ini.', 'ALREADY_HIGHEST_BIDDER');
        }

        const currentBid = round4(auction.currentBidGold || 0);
        const minRequired = currentBid > 0
          ? round4(currentBid + refCfg.bidIncrementGold)
          : round4(auction.minBidGold || refCfg.minBidGold);

        if (bidGold < minRequired) {
          throw createHttpError(
            400,
            `Nominal bid terlalu rendah. Minimal bid saat ini adalah ${minRequired.toLocaleString('id-ID')} Gold.`,
            'BID_TOO_LOW',
            { minRequired }
          );
        }

        const bidderBefore = round4(bidderRow.gold);
        if (bidderBefore < bidGold) {
          throw createHttpError(
            400,
            `Saldo Gold Anda tidak mencukupi (butuh ${bidGold.toLocaleString('id-ID')} Gold, tersedia ${bidderBefore.toLocaleString('id-ID')} Gold).`,
            'INSUFFICIENT_BALANCE'
          );
        }

        // Refund penawar tertinggi sebelumnya jika ada yang mengungguli bid-nya
        if (auction.highestBidderUid && currentBid > 0) {
          const [prevBidder] = await tx
            .select()
            .from(profiles)
            .where(eq(profiles.uid, auction.highestBidderUid))
            .for('update');

          if (prevBidder) {
            const prevBefore = round4(prevBidder.gold);
            const [prevUpdated] = await tx
              .update(profiles)
              .set({
                gold: sql`ROUND((COALESCE(${profiles.gold}, 0) + ${currentBid})::numeric, 4)::double precision`,
                updatedAt: nowDt
              })
              .where(eq(profiles.uid, prevBidder.uid))
              .returning();
            const prevAfter = round4(prevUpdated.gold);

            await insertImmutableLedgerTx(tx, {
              user_id: prevBidder.uid,
              akun: prevBidder.email,
              jenis_transaksi: 'masuk',
              kategori: 'referral_auction_refund',
              mata_uang: 'gold',
              jumlah: currentBid,
              fee: 0,
              saldo_sebelum: prevBefore,
              saldo_sesudah: prevAfter,
              ref_id: auction.id,
              keterangan: `Refund Bid Lelang Referral karena tersalip (${maskEmailOrName(auction.downlineAkun)})`
            });
          }
        }

        const [bidderUpdated] = await tx
          .update(profiles)
          .set({
            gold: sql`ROUND((COALESCE(${profiles.gold}, 0) - ${bidGold})::numeric, 4)::double precision`,
            security: sec,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();
        const bidderAfter = round4(bidderUpdated.gold);

        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: bidderUpdated.email,
          jenis_transaksi: 'sink',
          kategori: 'referral_auction_bid',
          mata_uang: 'gold',
          jumlah: bidGold,
          fee: 0,
          saldo_sebelum: bidderBefore,
          saldo_sesudah: bidderAfter,
          ref_id: auction.id,
          keterangan: `Bid Lelang Referral ${bidGold} Gold untuk ${maskEmailOrName(auction.downlineAkun)}`
        });

        const prevHistory = Array.isArray(auction.bidsHistory) ? auction.bidsHistory : [];
        const nextHistory = [
          ...prevHistory.slice(-24),
          {
            bidderUid: authUser.uid,
            bidderAkun: maskEmailOrName(bidderUpdated.email),
            bidGold,
            waktu: nowDt.toISOString()
          }
        ];

        const [updatedAuction] = await tx
          .update(referralAuctions)
          .set({
            currentBidGold: bidGold,
            bidCount: Number(auction.bidCount || 0) + 1,
            highestBidderUid: authUser.uid,
            highestBidderAkun: bidderUpdated.email,
            bidsHistory: nextHistory,
            updatedAt: nowDt
          })
          .where(eq(referralAuctions.id, auction.id))
          .returning();

        return {
          wallet: profileToWallet(bidderUpdated),
          auction: {
            id: updatedAuction.id,
            currentBidGold: round4(updatedAuction.currentBidGold),
            bidCount: updatedAuction.bidCount,
            highestBidderAkun: maskEmailOrName(updatedAuction.highestBidderAkun),
            endsAt: updatedAuction.endsAt.toISOString()
          },
          ledgerEntry,
          message: `Bid ${bidGold.toLocaleString('id-ID')} Gold berhasil dipasang untuk ${maskEmailOrName(auction.downlineAkun)}!`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'placeReferralBid');
    }
  }

  async function adminResetWallet(authUser: AuthUser) {
    assertAdmin(authUser, 'Hanya Admin/Owner yang dapat mereset saldo.');
    try {
      const cfg = loadConfig();
      const starter = cfg.starterBalance;

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const entries = [];
        const nowMs = nowFn();
        const nowDt = new Date(nowMs);

        const pairs: Array<['currency' | 'gold' | 'diamond', number, number]> = [
          ['currency', round4(row.currency), Number(starter.currency)],
          ['gold', round4(row.gold), Number(starter.gold)],
          ['diamond', round4(row.diamond), Number(starter.diamonds)]
        ];

        for (const [curr, before, target] of pairs) {
          if (before !== target) {
            const diff = Math.abs(round4(before - target));
            const jenis: 'masuk' | 'keluar' = before > target ? 'keluar' : 'masuk';
            entries.push(
              await insertImmutableLedgerTx(tx, {
                user_id: authUser.uid,
                akun: row.email,
                jenis_transaksi: jenis,
                kategori: 'admin_reset',
                mata_uang: curr,
                jumlah: diff,
                fee: 0,
                saldo_sebelum: before,
                saldo_sesudah: target,
                ref_id: `RST-${nowMs}`,
                keterangan: `Admin Reset ke starterBalance (${target})`
              })
            );
          }
        }

        const [updatedRow] = await tx
          .update(profiles)
          .set({
            currency: Number(starter.currency),
            gold: Number(starter.gold),
            diamond: Number(starter.diamonds),
            dailyMatches: 0,
            lastMatchDate: null,
            lastMatchTimestamp: null,
            lastWeeklyClaimAt: null,
            lastWeeklyWeekKey: null,
            lastWeeklyLondonDate: null,
            activeWithdrawId: null,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        return { wallet: profileToWallet(updatedRow), ledgerEntries: entries };
      });
    } catch (err) {
      sanitizeDbError(err, 'adminResetWallet');
    }
  }

  function validateReceiptImage(dataUrl: unknown): string | null {
    if (dataUrl === undefined || dataUrl === null || dataUrl === '') return null;
    if (typeof dataUrl !== 'string') {
      throw createHttpError(400, 'Format foto struk tidak valid.', 'INVALID_RECEIPT_IMAGE');
    }
    const trimmed = dataUrl.trim();
    if (trimmed.length > 2 * 1024 * 1024) {
      throw createHttpError(400, 'Ukuran foto struk maksimal 2 MB.', 'RECEIPT_IMAGE_TOO_LARGE');
    }
    const match = trimmed.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      throw createHttpError(400, 'Foto struk harus berupa gambar PNG, JPG, atau WEBP.', 'INVALID_RECEIPT_IMAGE');
    }
    return trimmed;
  }

  function getTopupConfig() {
    const cfg = loadConfig();
    return { topUp: cfg.topUp || null };
  }

  async function getSolanaQrSvg() {
    const cfg = loadConfig();
    const addr = String(cfg?.topUp?.solana?.walletAddress || '').trim();
    if (!addr) {
      throw createHttpError(500, 'Alamat wallet Solana belum dikonfigurasi.', 'SOLANA_CONFIG_MISSING');
    }
    return QRCode.toString(addr, {
      type: 'svg',
      width: 220,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });
  }

  async function submitTopupRequest(authUser: AuthUser, body: Record<string, unknown> = {}, reqMeta: RequestMetaInput = {}) {
    try {
      const cfg = loadConfig();
      const topUpCfg = cfg.topUp || {};
      const packages = topUpCfg.packages || {};
      const meta = normalizeRequestMeta(reqMeta);
      const tampered = detectTamperedFields(body, [
        'status',
        'diamonds',
        'bonusGold',
        'bonus_gold',
        'gold',
        'priceIdr',
        'price_idr',
        'priceUsdt',
        'price_usdt',
        'user_id',
        'approved_by',
        'approved_at'
      ]);

      const packageId = String(body?.packageId || '').trim().toLowerCase();
      const pkg = packages[packageId];
      if (!pkg) {
        throw createHttpError(400, 'Paket top-up tidak valid atau tidak ditemukan.', 'INVALID_TOPUP_PACKAGE');
      }

      const paymentMethod = String(body?.paymentMethod || '').trim().toLowerCase();
      if (paymentMethod !== 'dana_qris' && paymentMethod !== 'usdt_solana') {
        throw createHttpError(400, 'Metode pembayaran harus QRIS DANA Bisnis atau Crypto (USDT Solana).', 'INVALID_PAYMENT_METHOD');
      }

      let referenceNumber: string | null = null;
      let receiptImage: string | null = null;
      let txid: string | null = null;
      let proofNorm: string | null = null;

      if (paymentMethod === 'dana_qris') {
        referenceNumber = typeof body?.referenceNumber === 'string' ? body.referenceNumber.trim().slice(0, 80) : '';
        receiptImage = validateReceiptImage(body?.receiptImage);
        if (!referenceNumber && !receiptImage) {
          throw createHttpError(
            400,
            'Untuk QRIS DANA Bisnis, wajib mengisi Nomor Referensi atau mengunggah Foto Struk transfer.',
            'MISSING_DANA_PROOF'
          );
        }
        if (referenceNumber && referenceNumber.length < 4) {
          throw createHttpError(400, 'Nomor Referensi DANA minimal 4 karakter.', 'INVALID_DANA_REFERENCE');
        }
        if (referenceNumber) {
          proofNorm = `DANA:${referenceNumber.replace(/\s+/g, '').toUpperCase()}`;
        } else {
          referenceNumber = null;
        }
      } else {
        txid = typeof body?.txid === 'string' ? body.txid.trim() : '';
        if (!/^[A-Za-z0-9]{16,128}$/.test(txid)) {
          throw createHttpError(
            400,
            'TXID (Transaction Hash) Solana tidak valid. Masukkan 16-128 karakter alfanumerik.',
            'INVALID_SOLANA_TXID'
          );
        }
        proofNorm = `SOL:${txid}`;
      }

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const sec = normalizeSecurity(row.security);

        if (proofNorm) {
          const [dup] = await tx
            .select({ id: topupRequests.id })
            .from(topupRequests)
            .where(and(ne(topupRequests.status, 'REJECTED'), eq(topupRequests.referenceCode, proofNorm)))
            .limit(1);
          if (dup) {
            if (paymentMethod === 'dana_qris') {
              throw createHttpError(
                409,
                `Nomor Referensi (${referenceNumber}) sudah pernah digunakan pada transaksi ${dup.id}.`,
                'DUPLICATE_TOPUP_PROOF'
              );
            } else {
              throw createHttpError(
                409,
                `TXID (${txid}) sudah pernah digunakan pada transaksi ${dup.id}.`,
                'DUPLICATE_TOPUP_PROOF'
              );
            }
          }
        }

        const nowMs = nowFn();
        const nowDt = new Date(nowMs);
        const nowIso = nowDt.toISOString();
        const topupId = `TOP-${nowMs}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const methodLabel =
          paymentMethod === 'dana_qris'
            ? topUpCfg.dana?.label || 'QRIS DANA Bisnis'
            : topUpCfg.solana?.label || 'Crypto (USDT Solana)';

        const payload = {
          package_id: pkg.id,
          package_name: pkg.name,
          payment_method: paymentMethod,
          payment_method_label: methodLabel,
          price_idr: Number(pkg.priceIdr),
          price_usdt: Number(pkg.priceUsdt),
          diamonds: Number(pkg.diamonds),
          bonus_gold: Number(pkg.bonusGold || 0),
          reference_number: referenceNumber,
          receipt_image: receiptImage,
          txid,
          proof_norm: proofNorm,
          request_ip: meta.ip,
          request_device_id: meta.deviceId,
          created_at: nowIso
        };

        const [insertedTopup] = await tx
          .insert(topupRequests)
          .values({
            id: topupId,
            userId: authUser.uid,
            akun: row.email || authUser.email || authUser.uid,
            status: 'PENDING_VERIFICATION',
            paymentMethod,
            packageId: pkg.id,
            referenceCode: proofNorm,
            payload,
            createdAt: nowDt,
            updatedAt: nowDt
          })
          .returning();

        recordContextIntoSecurity(sec, meta);
        const [updatedRow] = await tx
          .update(profiles)
          .set({ security: sec, updatedAt: nowDt })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        return {
          topup: topupRowToClient(insertedTopup),
          wallet: profileToWallet(updatedRow),
          message: `Permintaan Top-Up ${pkg.name} (${topupId}) berhasil dikirim dengan status PENDING_VERIFICATION. Saldo akan ditambahkan setelah diverifikasi Admin.`,
          serverValidation: {
            sourceOfTruth: 'economy.config.json',
            immediateBalanceAdded: false,
            ignoredClientFields: tampered
          }
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'submitTopupRequest');
    }
  }

  async function getMyTopupRequests(authUser: AuthUser) {
    try {
      const rows = await db
        .select()
        .from(topupRequests)
        .where(eq(topupRequests.userId, authUser.uid))
        .orderBy(desc(topupRequests.createdAt));
      return { requests: rows.map(topupRowToClient) };
    } catch (err) {
      sanitizeDbError(err, 'getMyTopupRequests');
    }
  }

  async function getAdminTopupQueue(authUser: AuthUser, opts: { status?: unknown } = {}) {
    assertAdmin(authUser, 'Hanya Admin/Owner yang dapat melihat antrean Top-Up.');
    try {
      const rows = await db.select().from(topupRequests);
      const all = rows.map(topupRowToClient).sort((a, b) => {
        const rank = (s: string) => (s === 'PENDING_VERIFICATION' ? 0 : 1);
        const ra = rank(a.status);
        const rb = rank(b.status);
        if (ra !== rb) return ra - rb;
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });
      const statusFilter =
        typeof opts?.status === 'string' && opts.status.trim() ? opts.status.trim().toUpperCase() : null;
      const filtered = statusFilter ? all.filter((r) => String(r.status || '').toUpperCase() === statusFilter) : all;
      const pendingCount = all.filter((r) => r.status === 'PENDING_VERIFICATION').length;

      return {
        requests: filtered,
        pendingCount,
        totalCount: all.length
      };
    } catch (err) {
      sanitizeDbError(err, 'getAdminTopupQueue');
    }
  }

  async function adminApproveTopup(authUser: AuthUser, body: Record<string, unknown> = {}) {
    const adminEmail = assertAdmin(authUser, 'Hanya Admin/Owner yang dapat menyetujui (Approve) Top-Up.');
    const topupId = String(body?.topupId || '').trim();
    if (!topupId) {
      throw createHttpError(400, 'ID transaksi Top-Up wajib diisi.', 'INVALID_TOPUP_ID');
    }

    try {
      const cfg = loadConfig();
      return await db.transaction(async (tx) => {
        const [target] = await tx
          .select()
          .from(topupRequests)
          .where(eq(topupRequests.id, topupId))
          .for('update');
        if (!target) {
          throw createHttpError(404, 'Permintaan Top-Up tidak ditemukan.', 'TOPUP_NOT_FOUND');
        }
        if (target.status !== 'PENDING_VERIFICATION') {
          throw createHttpError(
            409,
            `Transaksi Top-Up ${target.id} sudah diproses sebelumnya (${target.status}).`,
            'TOPUP_ALREADY_PROCESSED'
          );
        }

        const targetProfile = await getOrCreateProfileTx(
          tx,
          { uid: target.userId, email: target.akun, emailVerified: true, createdAtMs: null },
          cfg
        );
        const payload = (target.payload && typeof target.payload === 'object' ? { ...(target.payload as Record<string, unknown>) } : {});
        const nowDt = new Date(nowFn());
        const nowIso = nowDt.toISOString();
        const creditDiamonds = round4(payload.diamonds || 0);
        const creditGold = round4(payload.bonus_gold || 0);

        const beforeDiamond = round4(targetProfile.diamond);
        const beforeGold = round4(targetProfile.gold);

        const [updatedProfile] = await tx
          .update(profiles)
          .set({
            diamond: sql`ROUND((COALESCE(${profiles.diamond}, 0) + ${creditDiamonds})::numeric, 4)::double precision`,
            gold: sql`ROUND((COALESCE(${profiles.gold}, 0) + ${creditGold})::numeric, 4)::double precision`,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, targetProfile.uid))
          .returning();

        const afterDiamond = round4(updatedProfile.diamond);
        const afterGold = round4(updatedProfile.gold);

        const proofLabel = payload.txid
          ? `TXID: ${String(payload.txid)}`
          : payload.reference_number
            ? `Ref: ${String(payload.reference_number)}`
            : 'Foto Struk';

        const ledgerEntries = [];
        if (creditDiamonds > 0) {
          ledgerEntries.push(
            await insertImmutableLedgerTx(tx, {
              user_id: target.userId,
              akun: updatedProfile.email || target.akun,
              jenis_transaksi: 'masuk',
              kategori: 'topup_diamond',
              mata_uang: 'diamond',
              jumlah: creditDiamonds,
              fee: 0,
              saldo_sebelum: beforeDiamond,
              saldo_sesudah: afterDiamond,
              ref_id: target.id,
              keterangan: `Top-Up Paket ${String(payload.package_name || target.packageId)} (${String(payload.payment_method_label || target.paymentMethod)}) disetujui Admin [${proofLabel}]`
            })
          );
        }

        if (creditGold > 0) {
          ledgerEntries.push(
            await insertImmutableLedgerTx(tx, {
              user_id: target.userId,
              akun: updatedProfile.email || target.akun,
              jenis_transaksi: 'masuk',
              kategori: 'topup_bonus_gold',
              mata_uang: 'gold',
              jumlah: creditGold,
              fee: 0,
              saldo_sebelum: beforeGold,
              saldo_sesudah: afterGold,
              ref_id: target.id,
              keterangan: `Bonus Gold Top-Up Paket ${String(payload.package_name || target.packageId)} (${String(payload.payment_method_label || target.paymentMethod)}) disetujui Admin`
            })
          );
        }

        payload.approved_by = adminEmail;
        payload.approved_at = nowIso;
        payload.ledger_entry_ids = ledgerEntries.map((e) => e.id);

        const [updatedTopup] = await tx
          .update(topupRequests)
          .set({
            status: 'APPROVED',
            payload,
            updatedAt: nowDt
          })
          .where(eq(topupRequests.id, topupId))
          .returning();

        return {
          topup: topupRowToClient(updatedTopup),
          wallet: profileToWallet(updatedProfile),
          ledgerEntries,
          message: `Top-Up ${target.id} disetujui! +${creditDiamonds} Diamond & +${creditGold} Gold ditambahkan ke ${updatedProfile.email} lewat Ledger.`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'adminApproveTopup');
    }
  }

  async function adminRejectTopup(authUser: AuthUser, body: Record<string, unknown> = {}) {
    const adminEmail = assertAdmin(authUser, 'Hanya Admin/Owner yang dapat menolak (Reject) Top-Up.');
    const topupId = String(body?.topupId || '').trim();
    if (!topupId) {
      throw createHttpError(400, 'ID transaksi Top-Up wajib diisi.', 'INVALID_TOPUP_ID');
    }
    const reason =
      String(body?.reason || 'Bukti transfer tidak valid / tidak ditemukan').trim().slice(0, 200) ||
      'Bukti transfer tidak valid / tidak ditemukan';

    try {
      return await db.transaction(async (tx) => {
        const [target] = await tx
          .select()
          .from(topupRequests)
          .where(eq(topupRequests.id, topupId))
          .for('update');
        if (!target) {
          throw createHttpError(404, 'Permintaan Top-Up tidak ditemukan.', 'TOPUP_NOT_FOUND');
        }
        if (target.status !== 'PENDING_VERIFICATION') {
          throw createHttpError(
            409,
            `Transaksi Top-Up ${target.id} sudah diproses sebelumnya (${target.status}).`,
            'TOPUP_ALREADY_PROCESSED'
          );
        }

        const nowDt = new Date(nowFn());
        const nowIso = nowDt.toISOString();
        const payload = {
          ...((target.payload && typeof target.payload === 'object' ? target.payload : {}) as Record<string, unknown>),
          reject_reason: reason,
          rejected_by: adminEmail,
          rejected_at: nowIso
        };

        const [updatedTopup] = await tx
          .update(topupRequests)
          .set({
            status: 'REJECTED',
            payload,
            updatedAt: nowDt
          })
          .where(eq(topupRequests.id, topupId))
          .returning();

        return {
          topup: topupRowToClient(updatedTopup),
          message: `Top-Up ${target.id} ditolak (${reason}). Saldo player tetap tidak bertambah.`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'adminRejectTopup');
    }
  }

  async function buildDailyStatePayloadTx(
    tx: DbTx,
    row: ProfileRow,
    cfg: EconomyConfig,
    nowMs: number,
    precomputedTacticsLock?: ReturnType<typeof computeTacticsLockStatus>
  ) {
    const dl = getDailyLoopSettings(cfg);
    const londonInfo = getLondonTimeInfo(nowMs);
    const todayLondon = londonInfo.londonDate;
    const tomorrowLondon = shiftLondonDate(todayLondon, 1);
    const HOUR_MS = 3600 * 1000;
    const warnMs = dl.mealWarningMinutesBefore * 60 * 1000;
    const windowMs = dl.mealWindowDurationHours * HOUR_MS;

    const invRows = await tx
      .select()
      .from(playerInventory)
      .where(eq(playerInventory.userId, row.uid));

    const stockByItem: Record<string, number> = {};
    for (const inv of invRows) {
      stockByItem[inv.itemId] = Math.max(0, Number(inv.quantity || 0));
    }

    const recentLogs = await tx
      .select()
      .from(dailyLogs)
      .where(eq(dailyLogs.userId, row.uid))
      .orderBy(desc(dailyLogs.createdAt))
      .limit(35);

    const logIdSet = new Set(recentLogs.map((l) => l.id));

    const mealSlots = dl.mealSlots.map((slot) => {
      const slotStartMs = londonDateTimeToUtcMs(todayLondon, slot.slotHour, 0, 0);
      const warnStartMs = slotStartMs - warnMs;
      const deadlineMs = slotStartMs + windowMs;
      const fedId = `meal:${row.uid}:${todayLondon}:${slot.slotHour}`;
      const missId = `mealmiss:${row.uid}:${todayLondon}:${slot.slotHour}`;

      const isFed = logIdSet.has(fedId);
      const isMissed = logIdSet.has(missId) || (!isFed && nowMs >= deadlineMs);

      let status: 'FED' | 'MISSED' | 'ACTIVE_WINDOW' | 'WARNING_T1H' | 'UPCOMING' = 'UPCOMING';
      if (isFed) {
        status = 'FED';
      } else if (isMissed) {
        status = 'MISSED';
      } else if (nowMs >= slotStartMs && nowMs < deadlineMs) {
        status = 'ACTIVE_WINDOW';
      } else if (nowMs >= warnStartMs && nowMs < slotStartMs) {
        status = 'WARNING_T1H';
      }

      return {
        id: slot.id,
        slotHour: slot.slotHour,
        label: slot.label,
        itemId: slot.itemId,
        targetLondonDate: todayLondon,
        status,
        stockCount: stockByItem[slot.itemId] || 0,
        startsAt: new Date(slotStartMs).toISOString(),
        warningAt: new Date(warnStartMs).toISOString(),
        deadlineAt: new Date(deadlineMs).toISOString(),
        secondsUntilStart: Math.max(0, Math.ceil((slotStartMs - nowMs) / 1000)),
        secondsUntilDeadline: Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000))
      };
    });

    // Check upcoming tomorrow 00:00 Snack when London clock is in 23:00-23:59 (T-1h window)
    let upcomingMealWarning: Record<string, unknown> | null = null;
    const activeSlot = mealSlots.find((s) => s.status === 'ACTIVE_WINDOW');
    const todayWarningSlot = mealSlots.find((s) => s.status === 'WARNING_T1H');

    if (activeSlot) {
      const spec = dl.consumableShop[activeSlot.itemId] || null;
      upcomingMealWarning = {
        ...activeSlot,
        isUrgent: true,
        itemSpec: spec,
        bannerText: `Waktunya ${activeSlot.label}! Segera beri makan sebelum terlewat (-${dl.missedMealEnergyPenalty}% energi, -${dl.missedMealSkillPenalty} skill).`
      };
    } else if (todayWarningSlot) {
      const spec = dl.consumableShop[todayWarningSlot.itemId] || null;
      upcomingMealWarning = {
        ...todayWarningSlot,
        isUrgent: false,
        itemSpec: spec,
        bannerText: `1 jam menuju jadwal ${todayWarningSlot.label}. Siapkan makanan di inventory sekarang!`
      };
    } else {
      const midnightSlot = dl.mealSlots.find((s) => s.slotHour === 0);
      if (midnightSlot) {
        const tmrStartMs = londonDateTimeToUtcMs(tomorrowLondon, 0, 0, 0);
        const tmrWarnStartMs = tmrStartMs - warnMs;
        const tmrDeadlineMs = tmrStartMs + windowMs;
        const tmrFedId = `meal:${row.uid}:${tomorrowLondon}:0`;
        if (nowMs >= tmrWarnStartMs && nowMs < tmrStartMs && !logIdSet.has(tmrFedId)) {
          const spec = dl.consumableShop[midnightSlot.itemId] || null;
          upcomingMealWarning = {
            id: midnightSlot.id,
            slotHour: 0,
            label: midnightSlot.label,
            itemId: midnightSlot.itemId,
            targetLondonDate: tomorrowLondon,
            status: 'WARNING_T1H',
            stockCount: stockByItem[midnightSlot.itemId] || 0,
            startsAt: new Date(tmrStartMs).toISOString(),
            warningAt: new Date(tmrWarnStartMs).toISOString(),
            deadlineAt: new Date(tmrDeadlineMs).toISOString(),
            secondsUntilStart: Math.max(0, Math.ceil((tmrStartMs - nowMs) / 1000)),
            secondsUntilDeadline: Math.max(0, Math.ceil((tmrDeadlineMs - nowMs) / 1000)),
            isUrgent: false,
            itemSpec: spec,
            bannerText: `1 jam menuju jadwal ${midnightSlot.label} (besok). Siapkan makanan di inventory!`
          };
        }
      }
    }

    const activeBuffs = normalizeBuffsList(row.activeBuffs)
      .filter((b) => new Date(b.expiresAt).getTime() > nowMs)
      .map((b) => ({
        ...b,
        remainingSeconds: Math.max(0, Math.ceil((new Date(b.expiresAt).getTime() - nowMs) / 1000))
      }));

    const consumableShop = Object.values(dl.consumableShop).map((item) => ({
      ...item,
      stock: stockByItem[item.id] || 0
    }));

    const tacticsLock = precomputedTacticsLock || computeTacticsLockStatus(cfg, nowMs);
    const maxMatchesPerDay = Math.max(1, Number(cfg.matchReward?.maxMatchesPerDay ?? 1));
    const matchesPlayedToday = row.lastMatchDate === todayLondon ? Number(row.dailyMatches || 0) : 0;

    return {
      energy: round2(Number(row.energy ?? dl.energyMax)),
      maxEnergy: Math.max(10, Number(row.maxEnergy || dl.energyMax)),
      energyDrainPerHour: dl.energyDrainPerHour,
      protectedFromDrain: activeBuffs.length > 0,
      activeBuffs,
      pendingSkillDelta: Number(row.pendingSkillDelta || 0),
      inventory: consumableShop.map((c) => ({
        itemId: c.id,
        name: c.name,
        category: c.category,
        slotHour: c.slotHour,
        quantity: c.stock,
        energyRestore: c.energyRestore,
        buffDurationHours: c.buffDurationHours,
        priceCurrency: c.priceCurrency,
        description: c.description
      })),
      consumableShop,
      mealSlots,
      upcomingMealWarning,
      training: {
        completedToday: row.lastTrainingDate === todayLondon,
        maxPerDay: dl.trainingMaxPerDay,
        skillGain: dl.trainingSkillGain,
        missedSkillPenalty: dl.missedTrainingSkillPenalty,
        lastTrainingDate: row.lastTrainingDate || null
      },
      match: {
        matchesPlayedToday,
        maxMatchesPerDay,
        remainingToday: Math.max(0, maxMatchesPerDay - matchesPlayedToday),
        rewardCurrency: Number(cfg.matchReward?.perMatchCurrency ?? 1000),
        energyMin: dl.matchEnergyMin,
        energyMax: dl.matchEnergyMax,
        minEnergyRequired: MIN_MATCH_ENERGY,
        dailyScheduleHour: dl.dailyMatchScheduleHour
      },
      tacticsLock,
      recentLogs: recentLogs.slice(0, 20).map((l) => ({
        id: l.id,
        londonDate: l.londonDate,
        slotHour: l.slotHour,
        eventType: l.eventType,
        energyDelta: round2(l.energyDelta),
        skillDelta: l.skillDelta,
        meta: l.meta || {},
        createdAt: l.createdAt.toISOString()
      })),
      serverTime: londonInfo
    };
  }

  async function getDailyState(authUser: AuthUser, reqMeta: RequestMetaInput = {}) {
    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const meta = normalizeRequestMeta(reqMeta);
      const nowMs = nowFn();
      const londonInfo = getLondonTimeInfo(nowMs);

      const data = await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const { row, tacticsLock, syncStats } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        if (recordContextIntoSecurity(sec, meta)) {
          await tx
            .update(profiles)
            .set({ security: sec, updatedAt: new Date(nowMs) })
            .where(eq(profiles.uid, authUser.uid));
        }
        const daily = await buildDailyStatePayloadTx(tx, row, cfg, nowMs, tacticsLock);
        return {
          wallet: profileToWallet(row),
          daily,
          syncStats,
          serverNowMs: nowMs,
          serverDateTime: londonInfo.dateTime,
          todayStr: londonInfo.londonDate
        };
      });

      return data;
    } catch (err) {
      sanitizeDbError(err, 'getDailyState');
    }
  }

  async function buyShopItem(
    authUser: AuthUser,
    body: Record<string, unknown> = {},
    _reqMeta: RequestMetaInput = {}
  ) {
    const itemId = String(body?.itemId || '').trim();
    const quantity = Math.floor(Number(body?.quantity ?? 1));
    if (!itemId) {
      throw createHttpError(400, 'ID item wajib diisi.', 'INVALID_ITEM_ID');
    }
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 20) {
      throw createHttpError(400, 'Jumlah pembelian harus antara 1 sampai 20 unit.', 'INVALID_QUANTITY');
    }

    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const dl = getDailyLoopSettings(cfg);
      const item = dl.consumableShop[itemId];
      if (!item) {
        throw createHttpError(404, 'Item tidak ditemukan di Shop Konsumsi.', 'ITEM_NOT_FOUND');
      }

      const nowMs = nowFn();
      const nowDt = new Date(nowMs);
      const londonInfo = getLondonTimeInfo(nowMs);
      const totalCost = round2(Number(item.priceCurrency) * quantity);

      return await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const { row, tacticsLock } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);

        const beforeCurrency = round2(row.currency);
        if (beforeCurrency < totalCost) {
          throw createHttpError(
            400,
            `Saldo Currency tidak cukup! Dibutuhkan ${totalCost.toLocaleString('id-ID')} Currency, saldo Anda ${beforeCurrency.toLocaleString('id-ID')} Currency.`,
            'INSUFFICIENT_CURRENCY'
          );
        }

        const afterCurrency = round2(beforeCurrency - totalCost);
        const [updatedRow] = await tx
          .update(profiles)
          .set({
            currency: afterCurrency,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, row.uid))
          .returning();

        const invId = `${row.uid}:${item.id}`;
        const [existingInv] = await tx
          .select()
          .from(playerInventory)
          .where(eq(playerInventory.id, invId))
          .for('update');

        let newStock = quantity;
        if (existingInv) {
          newStock = Math.max(0, Number(existingInv.quantity || 0)) + quantity;
          await tx
            .update(playerInventory)
            .set({ quantity: newStock, updatedAt: nowDt })
            .where(eq(playerInventory.id, invId));
        } else {
          await tx.insert(playerInventory).values({
            id: invId,
            userId: row.uid,
            itemId: item.id,
            category: item.category,
            quantity: newStock,
            updatedAt: nowDt
          });
        }

        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: row.uid,
          akun: row.email,
          jenis_transaksi: 'sink',
          kategori: 'consumable_shop',
          mata_uang: 'currency',
          jumlah: totalCost,
          fee: 0,
          saldo_sebelum: beforeCurrency,
          saldo_sesudah: afterCurrency,
          ref_id: `SHOP-${item.id}-${nowMs}`,
          keterangan: `Beli ${quantity}x ${item.name} di Shop Konsumsi`
        });

        await tx.insert(dailyLogs).values({
          id: `shopbuy:${row.uid}:${nowMs}:${crypto.randomBytes(3).toString('hex')}`,
          userId: row.uid,
          londonDate: londonInfo.londonDate,
          slotHour: item.slotHour,
          eventType: 'SHOP_BUY',
          energyDelta: 0,
          skillDelta: 0,
          meta: {
            itemId: item.id,
            itemName: item.name,
            quantity,
            totalCostCurrency: totalCost
          },
          createdAt: nowDt
        });

        const daily = await buildDailyStatePayloadTx(tx, updatedRow, cfg, nowMs, tacticsLock);
        return {
          wallet: profileToWallet(updatedRow),
          daily,
          purchased: { itemId: item.id, name: item.name, quantity, totalCost, newStock },
          ledgerEntry,
          message: `Berhasil membeli ${quantity}x ${item.name} (-${totalCost.toLocaleString('id-ID')} Currency).`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'buyShopItem');
    }
  }

  async function useInventoryItem(
    authUser: AuthUser,
    body: Record<string, unknown> = {},
    _reqMeta: RequestMetaInput = {}
  ) {
    const itemId = String(body?.itemId || '').trim();
    if (!itemId) {
      throw createHttpError(400, 'ID item wajib diisi.', 'INVALID_ITEM_ID');
    }

    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const dl = getDailyLoopSettings(cfg);
      const item = dl.consumableShop[itemId];
      if (!item) {
        throw createHttpError(404, 'Item konsumsi tidak dikenali.', 'ITEM_NOT_FOUND');
      }

      const nowMs = nowFn();
      const nowDt = new Date(nowMs);
      const londonInfo = getLondonTimeInfo(nowMs);
      const todayLondon = londonInfo.londonDate;
      const tomorrowLondon = shiftLondonDate(todayLondon, 1);
      const HOUR_MS = 3600 * 1000;
      const warnMs = dl.mealWarningMinutesBefore * 60 * 1000;
      const windowMs = dl.mealWindowDurationHours * HOUR_MS;

      return await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const { row, tacticsLock } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);

        const invId = `${row.uid}:${item.id}`;
        const [invRow] = await tx
          .select()
          .from(playerInventory)
          .where(eq(playerInventory.id, invId))
          .for('update');

        if (!invRow || Number(invRow.quantity || 0) < 1) {
          throw createHttpError(
            400,
            `Stok ${item.name} di inventory kosong! Silakan beli di Shop Konsumsi terlebih dahulu.`,
            'INSUFFICIENT_INVENTORY'
          );
        }

        const nextQty = Number(invRow.quantity) - 1;
        await tx
          .update(playerInventory)
          .set({ quantity: nextQty, updatedAt: nowDt })
          .where(eq(playerInventory.id, invId));

        const maxEnergy = Math.max(10, Number(row.maxEnergy || dl.energyMax));
        const beforeEnergy = round2(Number(row.energy ?? maxEnergy));
        const afterEnergy = Math.min(maxEnergy, round2(beforeEnergy + Number(item.energyRestore || 0)));
        const actualEnergyDelta = round2(afterEnergy - beforeEnergy);

        const activeBuffs = normalizeBuffsList(row.activeBuffs).filter(
          (b) => new Date(b.expiresAt).getTime() > nowMs
        );

        let fedSlotDate: string | null = null;
        let appliedBuff: ActiveBuffItem | null = null;

        if (item.category === 'energy_buff' && Number(item.buffDurationHours || 0) > 0) {
          const durationMs = Number(item.buffDurationHours) * HOUR_MS;
          const expiresAtIso = new Date(nowMs + durationMs).toISOString();
          appliedBuff = {
            id: `BUF-${nowMs}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
            itemId: item.id,
            name: item.name,
            type: 'energy_buff',
            startedAt: nowDt.toISOString(),
            expiresAt: expiresAtIso,
            drainMultiplier: 0
          };
          activeBuffs.push(appliedBuff);

          await tx.insert(dailyLogs).values({
            id: `buff:${row.uid}:${nowMs}:${crypto.randomBytes(3).toString('hex')}`,
            userId: row.uid,
            londonDate: todayLondon,
            slotHour: null,
            eventType: 'BUFF_USED',
            energyDelta: actualEnergyDelta,
            skillDelta: 0,
            meta: {
              itemId: item.id,
              itemName: item.name,
              buffDurationHours: item.buffDurationHours,
              expiresAt: expiresAtIso
            },
            createdAt: nowDt
          });
        } else if (item.category === 'meal' && item.slotHour !== null) {
          const candidateDates = item.slotHour === 0 ? [todayLondon, tomorrowLondon] : [todayLondon];
          let matchedDate: string | null = null;

          for (const d of candidateDates) {
            const startMs = londonDateTimeToUtcMs(d, item.slotHour, 0, 0);
            const warnStartMs = startMs - warnMs;
            const deadlineMs = startMs + windowMs;
            if (nowMs >= warnStartMs && nowMs < deadlineMs) {
              const fedId = `meal:${row.uid}:${d}:${item.slotHour}`;
              const [alreadyFed] = await tx
                .select({ id: dailyLogs.id })
                .from(dailyLogs)
                .where(eq(dailyLogs.id, fedId))
                .limit(1);
              if (!alreadyFed) {
                matchedDate = d;
                break;
              }
            }
          }

          if (matchedDate) {
            fedSlotDate = matchedDate;
            await tx.insert(dailyLogs).values({
              id: `meal:${row.uid}:${matchedDate}:${item.slotHour}`,
              userId: row.uid,
              londonDate: matchedDate,
              slotHour: item.slotHour,
              eventType: 'MEAL_FED',
              energyDelta: actualEnergyDelta,
              skillDelta: 0,
              meta: {
                itemId: item.id,
                itemName: item.name,
                fedAt: nowDt.toISOString()
              },
              createdAt: nowDt
            });
          } else {
            await tx.insert(dailyLogs).values({
              id: `mealsnack:${row.uid}:${nowMs}:${crypto.randomBytes(3).toString('hex')}`,
              userId: row.uid,
              londonDate: todayLondon,
              slotHour: item.slotHour,
              eventType: 'MEAL_EXTRA_ENERGY',
              energyDelta: actualEnergyDelta,
              skillDelta: 0,
              meta: {
                itemId: item.id,
                itemName: item.name,
                note: 'Dikonsumsi di luar jendela T-1h..+2h jadwal makan'
              },
              createdAt: nowDt
            });
          }
        }

        const [updatedRow] = await tx
          .update(profiles)
          .set({
            energy: afterEnergy,
            activeBuffs,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, row.uid))
          .returning();

        const daily = await buildDailyStatePayloadTx(tx, updatedRow, cfg, nowMs, tacticsLock);
        const msg = appliedBuff
          ? `${item.name} aktif! Energi +${actualEnergyDelta}% (${afterEnergy}/${maxEnergy}) & kebal pengurangan -2%/jam selama ${item.buffDurationHours} jam.`
          : fedSlotDate
          ? `${item.name} dikonsumsi! Jadwal makan (${fedSlotDate}) terpenuhi & Energi +${actualEnergyDelta}% (${afterEnergy}/${maxEnergy}).`
          : `${item.name} dikonsumsi! Energi +${actualEnergyDelta}% (${afterEnergy}/${maxEnergy}).`;

        return {
          wallet: profileToWallet(updatedRow),
          daily,
          usedItem: {
            itemId: item.id,
            name: item.name,
            remainingStock: nextQty,
            energyDelta: actualEnergyDelta,
            fedSlotDate,
            appliedBuff
          },
          message: msg
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'useInventoryItem');
    }
  }

  async function executeTraining(
    authUser: AuthUser,
    body: Record<string, unknown> = {},
    _reqMeta: RequestMetaInput = {}
  ) {
    const playerId = String(body?.playerId || '').trim();
    const playerName = String(body?.playerName || 'Pemain').trim().slice(0, 80);

    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const dl = getDailyLoopSettings(cfg);
      const nowMs = nowFn();
      const nowDt = new Date(nowMs);
      const londonInfo = getLondonTimeInfo(nowMs);
      const todayLondon = londonInfo.londonDate;

      return await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const { row, tacticsLock } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);

        const trainId = `train:${row.uid}:${todayLondon}`;
        const [existingTrain] = await tx
          .select({ id: dailyLogs.id })
          .from(dailyLogs)
          .where(eq(dailyLogs.id, trainId))
          .limit(1);

        if (row.lastTrainingDate === todayLondon || existingTrain) {
          throw createHttpError(
            429,
            `Batas latihan harian (${dl.trainingMaxPerDay}x/hari) sudah tercapai. Latihan berikutnya dibuka 00:00 London.`,
            'DAILY_TRAINING_LIMIT'
          );
        }

        const [updatedRow] = await tx
          .update(profiles)
          .set({
            lastTrainingDate: todayLondon,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, row.uid))
          .returning();

        await tx.insert(dailyLogs).values({
          id: trainId,
          userId: row.uid,
          londonDate: todayLondon,
          slotHour: null,
          eventType: 'TRAINING_DONE',
          energyDelta: 0,
          skillDelta: dl.trainingSkillGain,
          meta: {
            playerId: playerId || null,
            playerName,
            skillGain: dl.trainingSkillGain
          },
          createdAt: nowDt
        });

        const daily = await buildDailyStatePayloadTx(tx, updatedRow, cfg, nowMs, tacticsLock);
        return {
          wallet: profileToWallet(updatedRow),
          daily,
          skillGain: dl.trainingSkillGain,
          todayStr: todayLondon,
          serverNowMs: nowMs,
          serverDateTime: londonInfo.dateTime,
          message: `Latihan harian selesai! ${playerName} mendapatkan +${dl.trainingSkillGain} Skill.`
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'executeTraining');
    }
  }

  async function acknowledgeSkillDelta(authUser: AuthUser, body: Record<string, unknown> = {}) {
    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const nowDt = new Date(nowFn());

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const currentPending = Math.trunc(Number(row.pendingSkillDelta || 0));
        if (currentPending === 0) {
          return {
            wallet: profileToWallet(row),
            pendingSkillDelta: 0
          };
        }

        const rawApplied = Math.trunc(Number(body?.appliedDelta ?? currentPending));
        let nextPending = currentPending;
        if (currentPending < 0 && rawApplied < 0) {
          const ack = Math.max(currentPending, rawApplied);
          nextPending = currentPending - ack;
        } else if (currentPending > 0 && rawApplied > 0) {
          const ack = Math.min(currentPending, rawApplied);
          nextPending = currentPending - ack;
        }

        const [updatedRow] = await tx
          .update(profiles)
          .set({
            pendingSkillDelta: nextPending,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, row.uid))
          .returning();

        return {
          wallet: profileToWallet(updatedRow),
          pendingSkillDelta: Number(updatedRow.pendingSkillDelta || 0)
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'acknowledgeSkillDelta');
    }
  }

  async function checkTacticsLock(_authUser: AuthUser) {
    const cfg = loadConfig();
    const nowMs = nowFn();
    const tacticsLock = computeTacticsLockStatus(cfg, nowMs);
    if (tacticsLock.locked) {
      throw createHttpError(
        423,
        `Taktik & Formasi DIKUNCI hingga ${tacticsLock.dailyMatchScheduleHour}:00 London (1 jam sebelum pertandingan dimulai). Sisa waktu: ${tacticsLock.secondsUntilUnlock} detik.`,
        'TACTICS_LOCKED',
        { tacticsLock }
      );
    }
    return {
      locked: false,
      tacticsLock,
      message: 'Taktik dapat diubah.'
    };
  }

  async function runHourlyCronTick() {
    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const nowMs = nowFn();
      const londonInfo = getLondonTimeInfo(nowMs);

      const allUids = await db.select({ uid: profiles.uid }).from(profiles);
      let processedProfiles = 0;
      let energyTicksApplied = 0;
      let mealPenaltiesApplied = 0;
      let trainingPenaltiesApplied = 0;

      for (const item of allUids) {
        await db.transaction(async (tx) => {
          const [lockedRow] = await tx
            .select()
            .from(profiles)
            .where(eq(profiles.uid, item.uid))
            .for('update');
          if (!lockedRow) return;
          const { syncStats } = await syncPlayerDailyStateTx(tx, lockedRow, cfg, nowMs);
          processedProfiles += 1;
          energyTicksApplied += syncStats.energyTicksApplied;
          mealPenaltiesApplied += syncStats.mealPenaltiesApplied;
          trainingPenaltiesApplied += syncStats.trainingPenaltiesApplied;
        });
      }

      await db.transaction(async (tx) => {
        await syncReferralLifecycleTx(tx, cfg, nowMs);
      });

      return {
        processedProfiles,
        energyTicksApplied,
        mealPenaltiesApplied,
        trainingPenaltiesApplied,
        serverNowMs: nowMs,
        londonDate: londonInfo.londonDate,
        londonTime: londonInfo.londonTime,
        londonZoneAbbr: londonInfo.londonZoneAbbr
      };
    } catch (err) {
      sanitizeDbError(err, 'runHourlyCronTick');
    }
  }

  function getCurrentOfferContestPeriod(nowMs: number) {
    const dt = new Date(nowMs);
    const year = dt.getUTCFullYear();
    const month = dt.getUTCMonth();
    const day = dt.getUTCDate();
    if (day <= 14) {
      const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
      const end = new Date(Date.UTC(year, month, 15, 0, 0, 0, 0));
      const displayEnd = new Date(Date.UTC(year, month, 14, 23, 59, 59, 999));
      return {
        periodKey: `${year}-${String(month + 1).padStart(2, '0')}-P1`,
        start,
        end,
        displayEnd
      };
    }
    const start = new Date(Date.UTC(year, month, 15, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0));
    const displayEnd = new Date(end.getTime() - 1);
    return {
      periodKey: `${year}-${String(month + 1).padStart(2, '0')}-P2`,
      start,
      end,
      displayEnd
    };
  }

  function timingSafeStringMatch(a: string, b: string): boolean {
    if (!a || !b || a.length !== b.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
    } catch {
      return false;
    }
  }

  function stripHashParamFromUrl(rawUrl: string): string {
    const qIdx = rawUrl.indexOf('?');
    if (qIdx === -1) return rawUrl;
    const base = rawUrl.slice(0, qIdx);
    const query = rawUrl.slice(qIdx + 1);
    const kept = query
      .split('&')
      .filter((part) => {
        if (!part) return false;
        const eqIdx = part.indexOf('=');
        const key = (eqIdx === -1 ? part : part.slice(0, eqIdx)).toLowerCase();
        return key !== 'hash';
      });
    return kept.length > 0 ? `${base}?${kept.join('&')}` : base;
  }

  function verifyTheoremReachSignature(
    providedHash: string,
    secretKey: string,
    urlCandidates: string[],
    canonicalPayloads: string[]
  ): boolean {
    const cleanProvided = providedHash.trim();
    if (!cleanProvided || !secretKey) return false;

    const providedVariants = [...new Set([cleanProvided, cleanProvided.replace(/ /g, '+')])];
    const payloads = [...new Set([...urlCandidates, ...canonicalPayloads].filter(Boolean))];
    for (const payload of payloads) {
      for (const algo of ['sha1', 'sha256'] as const) {
        const rawDigest = crypto.createHmac(algo, secretKey).update(payload, 'utf8').digest();
        const b64 = rawDigest.toString('base64');
        const b64NoPad = b64.replace(/=+$/g, '');
        const b64Url = b64NoPad.replace(/\+/g, '-').replace(/\//g, '_');
        const hex = rawDigest.toString('hex');
        for (const candidateHash of providedVariants) {
          if (
            timingSafeStringMatch(candidateHash, b64) ||
            timingSafeStringMatch(candidateHash, b64NoPad) ||
            timingSafeStringMatch(candidateHash, b64Url) ||
            timingSafeStringMatch(candidateHash.toLowerCase(), hex.toLowerCase())
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function getTheoremReachPublicConfig() {
    return {
      THEOREMREACH_APP_ID: String(process.env.THEOREMREACH_APP_ID || '').trim(),
      BITLABS_APP_ID: String(process.env.BITLABS_APP_ID || '').trim()
    };
  }

  async function handleTheoremReachPostback(
    rawParams: Record<string, unknown>,
    urlInfo: { protocol: string; host: string; originalUrl: string }
  ) {
    try {
      const secretKey = String(process.env.THEOREMREACH_SECRET_KEY || '').trim();
      if (!secretKey) {
        throw createHttpError(
          503,
          'THEOREMREACH_SECRET_KEY belum dikonfigurasi di environment server.',
          'THEOREMREACH_NOT_CONFIGURED'
        );
      }

      const providedHash = String(rawParams.hash ?? '').trim();
      const userId = String(rawParams.user_id ?? '').trim().slice(0, 128);
      const txId = String(rawParams.tx_id || rawParams.transaction_id || '').trim().slice(0, 180);
      const rewardRaw = Number(rawParams.reward);
      const reward = Number.isFinite(rewardRaw) ? round4(rewardRaw) : NaN;
      const amountNum = Number.isFinite(Number(rawParams.amount)) ? round4(Number(rawParams.amount)) : 0;
      const payoutNum = Number.isFinite(Number(rawParams.payout)) ? round4(Number(rawParams.payout)) : 0;
      const offerId = rawParams.offer_id != null ? String(rawParams.offer_id).trim().slice(0, 128) : null;
      const offerName = String(rawParams.offer_name || 'Survey').trim().slice(0, 160) || 'Survey';
      const placementId = rawParams.placement_id != null ? String(rawParams.placement_id).trim().slice(0, 128) : null;
      const statusNorm = String(rawParams.status ?? '').trim().toLowerCase();
      const reversalNorm = String(rawParams.reversal ?? '').trim().toLowerCase();
      const isReversal = reversalNorm === '1' || reversalNorm === 'true' || reversalNorm === 'yes';
      const isComplete =
        !isReversal &&
        (statusNorm === '' ||
          statusNorm === 'complete' ||
          statusNorm === 'completed' ||
          statusNorm === '1' ||
          statusNorm === 'true' ||
          statusNorm === 'success' ||
          statusNorm === 'approved');

      const cleanedOriginalUrl = stripHashParamFromUrl(urlInfo.originalUrl || '');
      const cleanHost = String(urlInfo.host || '').trim();
      const protoSet = new Set<string>(['https', 'http', String(urlInfo.protocol || 'https').toLowerCase()]);
      const urlCandidates: string[] = [];
      if (cleanHost) {
        for (const p of protoSet) {
          urlCandidates.push(`${p}://${cleanHost}${cleanedOriginalUrl}`);
        }
      }
      if (cleanedOriginalUrl) {
        urlCandidates.push(cleanedOriginalUrl);
      }

      const canonicalPayloads: string[] = [];
      if (txId && userId) {
        canonicalPayloads.push(`${txId}:${userId}:${rawParams.reward ?? ''}`);
        canonicalPayloads.push(`${userId}:${txId}:${rawParams.reward ?? ''}`);
      }

      const sigOk = verifyTheoremReachSignature(
        providedHash,
        secretKey,
        urlCandidates,
        canonicalPayloads
      );
      if (!sigOk) {
        throw createHttpError(403, 'Invalid TheoremReach signature hash.', 'INVALID_POSTBACK_HASH');
      }

      if (!userId || !txId) {
        throw createHttpError(400, 'Parameter user_id dan tx_id/transaction_id wajib diisi.', 'INVALID_POSTBACK_PARAMS');
      }
      if (!isReversal && !isComplete) {
        return { status: 'ignored' as const, payout: null };
      }
      if (!Number.isFinite(reward) || reward <= 0) {
        throw createHttpError(400, 'Parameter reward tidak valid.', 'INVALID_REWARD');
      }

      await ensureDailyLoopSchemaOnce();
      await ensureOffersSchemaOnce();

      const cfg = loadConfig();
      const nowMs = nowFn();
      const nowDt = new Date(nowMs);

      const result = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(offerPayouts)
          .where(eq(offerPayouts.txId, txId))
          .for('update');

        if (!isReversal) {
          if (existing) {
            return { status: 'duplicate' as const, payout: existing };
          }
          if (!isComplete) {
            return { status: 'ignored' as const, payout: null };
          }

          const profile = await getOrCreateProfileTx(
            tx,
            {
              uid: userId,
              email: '',
              emailVerified: false,
              createdAtMs: null
            },
            cfg
          );

          const profileSec = normalizeSecurity(profile.security);
          if (profileSec.isTestAccount || profileSec.isBlocked) {
            return { status: 'ignored' as const, payout: null };
          }

          const prevCurrency = round4(profile.currency);
          const nextCurrency = round4(prevCurrency + reward);

          await tx
            .update(profiles)
            .set({
              currency: nextCurrency,
              updatedAt: nowDt
            })
            .where(eq(profiles.uid, userId));

          await insertImmutableLedgerTx(tx, {
            user_id: userId,
            akun: profile.email || userId,
            jenis_transaksi: 'masuk',
            kategori: 'offer_reward',
            mata_uang: 'currency',
            jumlah: reward,
            saldo_sebelum: prevCurrency,
            saldo_sesudah: nextCurrency,
            ref_id: txId,
            keterangan: `TheoremReach Offer: ${offerName}`
          });

          const rawEmail = String(profile.email || '').trim();
          const fallbackName =
            rawEmail && rawEmail !== userId && !rawEmail.endsWith('@firebase.local')
              ? rawEmail.split('@')[0].slice(0, 64)
              : `Manager-${userId.slice(0, 6)}`;

          const payoutRecordId = `OFF-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          const [inserted] = await tx
            .insert(offerPayouts)
            .values({
              id: payoutRecordId,
              txId,
              userId,
              playerName: fallbackName,
              avatarUrl: null,
              country: 'ID',
              network: 'TheoremReach',
              currency: reward,
              offerId,
              offerName,
              placementId,
              amount: amountNum,
              payout: payoutNum,
              status: 'complete',
              reversed: false,
              createdAt: nowDt,
              reversedAt: null
            })
            .returning();

          return { status: 'credited' as const, payout: inserted };
        }

        // Reversal flow
        if (existing && existing.reversed) {
          return { status: 'already_reversed' as const, payout: existing };
        }

        const profile = await getOrCreateProfileTx(
          tx,
          {
            uid: userId,
            email: '',
            emailVerified: false,
            createdAtMs: null
          },
          cfg
        );

        const deductAmount = existing ? round4(existing.currency) : reward;
        const prevCurrency = round4(profile.currency);
        const nextCurrency = round4(Math.max(0, prevCurrency - deductAmount));
        const actualDeducted = round4(prevCurrency - nextCurrency);

        await tx
          .update(profiles)
          .set({
            currency: nextCurrency,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, userId));

        if (actualDeducted > 0) {
          await insertImmutableLedgerTx(tx, {
            user_id: userId,
            akun: profile.email || userId,
            jenis_transaksi: 'keluar',
            kategori: 'offer_reversal',
            mata_uang: 'currency',
            jumlah: actualDeducted,
            saldo_sebelum: prevCurrency,
            saldo_sesudah: nextCurrency,
            ref_id: txId,
            keterangan: `TheoremReach Reversal: ${offerName}`
          });
        }

        if (existing) {
          const [updated] = await tx
            .update(offerPayouts)
            .set({
              reversed: true,
              status: 'reversed',
              reversedAt: nowDt
            })
            .where(eq(offerPayouts.txId, txId))
            .returning();
          return { status: 'reversed' as const, payout: updated };
        }

        const payoutRecordId = `OFF-REV-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const [inserted] = await tx
          .insert(offerPayouts)
          .values({
            id: payoutRecordId,
            txId,
            userId,
            playerName: `Manager-${userId.slice(0, 6)}`,
            avatarUrl: null,
            country: 'ID',
            network: 'TheoremReach',
            currency: deductAmount,
            offerId,
            offerName,
            placementId,
            amount: amountNum,
            payout: payoutNum,
            status: 'reversed',
            reversed: true,
            createdAt: nowDt,
            reversedAt: nowDt
          })
          .returning();

        return { status: 'reversed' as const, payout: inserted };
      });

      return result;
    } catch (err) {
      sanitizeDbError(err, 'handleTheoremReachPostback');
    }
  }

  async function getOfferPayoutsSummary(authUser?: AuthUser | null) {
    try {
      const nowMs = nowFn();
      const period = getCurrentOfferContestPeriod(nowMs);
      if (!isDatabaseConfigured()) {
        return {
          latestPayouts: [],
          contest: {
            periodKey: period.periodKey,
            periodStart: period.start.toISOString(),
            periodEnd: period.displayEnd.toISOString(),
            totalEarned: 0,
            offersCompleted: 0,
            ranking: []
          },
          myStats: {
            TheoremReach: {
              offersCompleted: 0,
              totalCurrencyPayout: 0
            },
            BitLabs: {
              offersCompleted: 0,
              totalCurrencyPayout: 0
            },
            Torox: {
              offersCompleted: 0,
              totalCurrencyPayout: 0
            }
          }
        };
      }
      await ensureDailyLoopSchemaOnce();
      await ensureOffersSchemaOnce();

      const latestRows = await db
        .select()
        .from(offerPayouts)
        .where(eq(offerPayouts.reversed, false))
        .orderBy(desc(offerPayouts.createdAt))
        .limit(10);

      const contestRows = await db
        .select()
        .from(offerPayouts)
        .where(
          and(
            eq(offerPayouts.reversed, false),
            gte(offerPayouts.createdAt, period.start),
            lt(offerPayouts.createdAt, period.end)
          )
        );

      let contestTotalEarned = 0;
      const rankingMap = new Map<
        string,
        {
          userId: string;
          playerName: string;
          avatarUrl: string | null;
          country: string;
          offersCompleted: number;
          currencyEarned: number;
        }
      >();

      for (const row of contestRows) {
        const amt = round4(row.currency);
        contestTotalEarned = round4(contestTotalEarned + amt);
        const existing = rankingMap.get(row.userId);
        if (!existing) {
          rankingMap.set(row.userId, {
            userId: row.userId,
            playerName: row.playerName || 'Manager',
            avatarUrl: row.avatarUrl || null,
            country: row.country || 'ID',
            offersCompleted: 1,
            currencyEarned: amt
          });
        } else {
          existing.offersCompleted += 1;
          existing.currencyEarned = round4(existing.currencyEarned + amt);
          if (row.playerName) existing.playerName = row.playerName;
          if (row.avatarUrl) existing.avatarUrl = row.avatarUrl;
          if (row.country) existing.country = row.country;
        }
      }

      const ranking = Array.from(rankingMap.values()).sort(
        (a, b) => b.currencyEarned - a.currencyEarned || b.offersCompleted - a.offersCompleted
      );

      let myTheoremReachStats = {
        offersCompleted: 0,
        totalCurrencyPayout: 0
      };
      let myBitLabsStats = {
        offersCompleted: 0,
        totalCurrencyPayout: 0
      };
      let myToroxStats = {
        offersCompleted: 0,
        totalCurrencyPayout: 0
      };

      if (authUser?.uid) {
        const myRows = await db
          .select({
            network: offerPayouts.network,
            currency: offerPayouts.currency
          })
          .from(offerPayouts)
          .where(
            and(
              eq(offerPayouts.userId, authUser.uid),
              inArray(offerPayouts.network, ['TheoremReach', 'BitLabs', 'Torox']),
              eq(offerPayouts.reversed, false)
            )
          );
        const trRows = myRows.filter((r) => r.network === 'TheoremReach');
        const blRows = myRows.filter((r) => r.network === 'BitLabs');
        const txRows = myRows.filter((r) => r.network === 'Torox');
        myTheoremReachStats = {
          offersCompleted: trRows.length,
          totalCurrencyPayout: round4(trRows.reduce((sum, r) => sum + Number(r.currency || 0), 0))
        };
        myBitLabsStats = {
          offersCompleted: blRows.length,
          totalCurrencyPayout: round4(blRows.reduce((sum, r) => sum + Number(r.currency || 0), 0))
        };
        myToroxStats = {
          offersCompleted: txRows.length,
          totalCurrencyPayout: round4(txRows.reduce((sum, r) => sum + Number(r.currency || 0), 0))
        };
      }

      return {
        latestPayouts: latestRows.map((r) => ({
          id: r.id,
          txId: r.txId,
          userId: r.userId,
          playerName: r.playerName,
          avatarUrl: r.avatarUrl || null,
          country: r.country || 'ID',
          network: r.network,
          currency: round4(r.currency),
          offerName: r.offerName,
          status: r.status,
          reversed: Boolean(r.reversed),
          createdAt: r.createdAt.toISOString()
        })),
        contest: {
          periodKey: period.periodKey,
          periodStart: period.start.toISOString(),
          periodEnd: period.displayEnd.toISOString(),
          totalEarned: contestTotalEarned,
          offersCompleted: contestRows.length,
          ranking
        },
        myStats: {
          TheoremReach: myTheoremReachStats,
          BitLabs: myBitLabsStats,
          Torox: myToroxStats
        }
      };
    } catch (err) {
      sanitizeDbError(err, 'getOfferPayoutsSummary');
    }
  }

  async function syncOfferPlayerMeta(authUser: AuthUser, body: Record<string, unknown>) {
    try {
      await ensureDailyLoopSchemaOnce();
      await ensureOffersSchemaOnce();
      const rawName = String(body.playerName || '').trim().slice(0, 64);
      const rawCountry = String(body.country || 'ID').trim().toUpperCase().slice(0, 8) || 'ID';
      const rawAvatar = typeof body.avatarUrl === 'string' ? body.avatarUrl.trim().slice(0, 500) : '';
      const safeAvatar = /^https:\/\//i.test(rawAvatar) ? rawAvatar : null;

      if (!rawName) {
        return { updated: 0 };
      }

      const updatedRows = await db
        .update(offerPayouts)
        .set({
          playerName: rawName,
          country: rawCountry,
          ...(safeAvatar ? { avatarUrl: safeAvatar } : {})
        })
        .where(eq(offerPayouts.userId, authUser.uid))
        .returning({ id: offerPayouts.id });

      return { updated: updatedRows.length };
    } catch (err) {
      sanitizeDbError(err, 'syncOfferPlayerMeta');
    }
  }

  async function checkDeviceAvailability(rawDeviceId: string) {
    const cleanId = String(rawDeviceId || '').trim().slice(0, 128);
    if (!cleanId || !isDatabaseConfigured()) {
      return { exists: false, ownerUid: null as string | null, teamName: null as string | null };
    }
    try {
      const allRows = await db
        .select({ uid: profiles.uid, email: profiles.email, security: profiles.security })
        .from(profiles);
      for (const row of allRows) {
        const sec = normalizeSecurity(row.security);
        if (
          sec.primaryDeviceId === cleanId ||
          sec.lastDeviceId === cleanId ||
          sec.knownDevices.includes(cleanId)
        ) {
          const fallbackName = row.email && !row.email.endsWith('@firebase.local')
            ? row.email.split('@')[0]
            : row.uid.slice(0, 10);
          return {
            exists: true,
            ownerUid: row.uid,
            teamName: sec.teamName || fallbackName || 'Akun Terdaftar'
          };
        }
      }
      return { exists: false, ownerUid: null as string | null, teamName: null as string | null };
    } catch {
      return { exists: false, ownerUid: null as string | null, teamName: null as string | null };
    }
  }

  async function syncDeviceAuthState(
    authUser: AuthUser,
    body: Record<string, unknown> = {},
    reqMeta: RequestMetaInput = {}
  ) {
    const meta = normalizeRequestMeta({
      ...reqMeta,
      deviceId: String(body?.deviceId || reqMeta?.deviceId || '').trim()
    });
    const mode = String(body?.mode || 'login').toLowerCase() === 'register' ? 'register' : 'login';
    const teamName = String(body?.teamName || '').trim().slice(0, 80) || null;
    const accountLabel =
      String(body?.accountName || '').trim().slice(0, 80) ||
      (authUser.email ? authUser.email.split('@')[0] : authUser.uid.slice(0, 10));

    if (!isDatabaseConfigured()) {
      return {
        ip: meta.ip || 'unknown',
        deviceId: meta.deviceId || null,
        isBlocked: false,
        isTestAccount: false,
        multiAccountWarning: null as string | null
      };
    }

    try {
      await ensureReferralSchemaOnce();
      await ensureDailyLoopSchemaOnce();
      const cfg = loadConfig();
      const nowMs = nowFn();
      const nowDt = new Date(nowMs);

      return await db.transaction(async (tx) => {
        const row = await getOrCreateProfileTx(tx, authUser, cfg);
        const sec = normalizeSecurity(row.security);

        if (sec.isBlocked) {
          throw createHttpError(
            403,
            'Akun Anda telah diblokir oleh Admin. Hubungi Admin jika butuh bantuan.',
            'ACCOUNT_BLOCKED'
          );
        }

        let conflictOwner: { uid: string; teamName: string } | null = null;
        if (meta.deviceId) {
          const otherRows = await tx
            .select({ uid: profiles.uid, email: profiles.email, security: profiles.security })
            .from(profiles)
            .where(ne(profiles.uid, authUser.uid));

          for (const other of otherRows) {
            const otherSec = normalizeSecurity(other.security);
            if (
              otherSec.primaryDeviceId === meta.deviceId ||
              otherSec.lastDeviceId === meta.deviceId ||
              otherSec.knownDevices.includes(meta.deviceId)
            ) {
              const otherLabel =
                otherSec.teamName ||
                (other.email && !other.email.endsWith('@firebase.local') ? other.email.split('@')[0] : other.uid.slice(0, 10));
              conflictOwner = { uid: other.uid, teamName: otherLabel };
              break;
            }
          }
        }

        if (mode === 'register' && conflictOwner) {
          throw createHttpError(
            409,
            `1 Device = 1 Akun. Device ini sudah punya akun: ${conflictOwner.teamName}. Silahkan Login dengan akun tersebut. Jika kamu adalah admin / untuk testing, hubungi Admin.`,
            'DEVICE_ALREADY_REGISTERED'
          );
        }

        recordContextIntoSecurity(sec, meta);
        if (mode === 'register' && meta.deviceId && !sec.primaryDeviceId) {
          sec.primaryDeviceId = meta.deviceId;
        } else if (!sec.primaryDeviceId && meta.deviceId && !conflictOwner) {
          sec.primaryDeviceId = meta.deviceId;
        }
        if (teamName) {
          sec.teamName = teamName;
        }

        let multiAccountWarning: string | null = null;
        if (mode === 'login' && conflictOwner && meta.deviceId) {
          multiAccountWarning = `Akun ${accountLabel} login dari Device yang sudah punya Akun ${conflictOwner.teamName}`;
          await insertSecurityEventTx(tx, {
            user_id: authUser.uid,
            akun: authUser.email || accountLabel,
            eventType: 'MULTI_ACCOUNT_DEVICE_LOGIN',
            severity: 'high',
            ip: meta.ip,
            deviceId: meta.deviceId,
            detail: multiAccountWarning,
            meta: {
              existingUid: conflictOwner.uid,
              existingTeamName: conflictOwner.teamName,
              accountName: accountLabel
            }
          });
        }

        await tx
          .update(profiles)
          .set({
            security: sec,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid));

        return {
          ip: meta.ip || 'unknown',
          deviceId: meta.deviceId || null,
          isBlocked: false,
          isTestAccount: Boolean(sec.isTestAccount),
          multiAccountWarning
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'syncDeviceAuthState');
    }
  }

  async function adminSetAccountStatus(authUser: AuthUser, body: Record<string, unknown> = {}) {
    assertAdmin(authUser, 'Hanya Admin yang dapat mengubah status akun.');
    const targetUid = String(body?.targetUid || '').trim().slice(0, 128);
    if (!targetUid) {
      throw createHttpError(400, 'targetUid wajib diisi.', 'MISSING_TARGET_UID');
    }
    if (!isDatabaseConfigured()) {
      return { updated: false, targetUid };
    }
    try {
      const nowDt = new Date(nowFn());
      const [row] = await db.select().from(profiles).where(eq(profiles.uid, targetUid)).limit(1);
      if (!row) {
        return { updated: false, targetUid };
      }
      const sec = normalizeSecurity(row.security);
      if (typeof body.isBlocked === 'boolean') {
        sec.isBlocked = body.isBlocked;
        sec.blockedReason = body.isBlocked
          ? String(body.blockedReason || 'Diblokir oleh Admin (Akun Ganda)').trim().slice(0, 200)
          : null;
      }
      if (typeof body.isTestAccount === 'boolean') {
        sec.isTestAccount = body.isTestAccount;
      }
      await db
        .update(profiles)
        .set({ security: sec, updatedAt: nowDt })
        .where(eq(profiles.uid, targetUid));
      return {
        updated: true,
        targetUid,
        isBlocked: sec.isBlocked,
        isTestAccount: sec.isTestAccount
      };
    } catch (err) {
      sanitizeDbError(err, 'adminSetAccountStatus');
    }
  }

  async function claimMatchBonusX2(
    authUser: AuthUser,
    body: Record<string, unknown> = {},
    reqMeta: RequestMetaInput = {}
  ) {
    const rawMatchId = body?.matchId ?? body?.match_id ?? '';
    const matchId = typeof rawMatchId === 'string' ? rawMatchId.trim().slice(0, 128) : '';
    if (!matchId) {
      throw createHttpError(400, 'Match ID wajib diisi untuk Bonus x2.', 'MISSING_MATCH_ID');
    }
    try {
      const cfg = loadConfig();
      const meta = normalizeRequestMeta(reqMeta);
      const nowMs = nowFn();
      const serverDt = new Date(nowMs);
      const londonInfo = getLondonTimeInfo(nowMs);

      return await db.transaction(async (tx) => {
        const rawRow = await getOrCreateProfileTx(tx, authUser, cfg);
        const sec = normalizeSecurity(rawRow.security);
        if (sec.isBlocked) {
          throw createHttpError(403, 'Akun Anda diblokir oleh Admin.', 'ACCOUNT_BLOCKED');
        }

        const [matchRow] = await tx
          .select()
          .from(matches)
          .where(and(eq(matches.id, matchId), eq(matches.userId, authUser.uid)))
          .limit(1);

        if (!matchRow) {
          throw createHttpError(404, 'Data pertandingan tidak ditemukan untuk akun Anda.', 'MATCH_NOT_FOUND');
        }

        const bonusList = Array.isArray(sec.bonusX2MatchIds) ? sec.bonusX2MatchIds : [];
        const [existingBonusLedger] = await tx
          .select({ id: ledger.id })
          .from(ledger)
          .where(
            and(
              eq(ledger.userId, authUser.uid),
              eq(ledger.kategori, 'match_bonus_x2'),
              eq(ledger.refId, matchId)
            )
          )
          .limit(1);

        if (bonusList.includes(matchId) || existingBonusLedger) {
          throw createHttpError(409, 'Bonus x2 untuk pertandingan ini sudah pernah diklaim.', 'BONUS_X2_ALREADY_CLAIMED');
        }

        const bonusCurrency = round4(
          Number(matchRow.rewardCurrency || 0) > 0
            ? Number(matchRow.rewardCurrency)
            : Number(cfg.matchReward.perMatchCurrency || 1000)
        );
        const matchResultNorm: 'win' | 'draw' | 'lose' =
          matchRow.result === 'win' || matchRow.result === 'draw' ? matchRow.result : 'lose';
        const bonusPoints = computeMatchScorePoints(matchResultNorm, matchRow.homeScore, matchRow.awayScore);

        bonusList.push(matchId);
        sec.bonusX2MatchIds = bonusList.slice(-50);
        if (typeof body?.teamName === 'string' && body.teamName.trim()) {
          sec.teamName = body.teamName.trim().slice(0, 80);
        }
        const updatedLeaderboard = applyMatchPointsToSecurity(sec, bonusPoints, londonInfo, `${matchId}:X2`);
        recordContextIntoSecurity(sec, meta);

        const beforeCurrency = round4(rawRow.currency);
        const [updatedRow] = await tx
          .update(profiles)
          .set({
            currency: sql`ROUND((COALESCE(${profiles.currency}, 0) + ${bonusCurrency})::numeric, 4)::double precision`,
            security: sec,
            updatedAt: serverDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        const afterCurrency = round4(updatedRow.currency);
        const ledgerEntry = await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: updatedRow.email,
          jenis_transaksi: 'masuk',
          kategori: 'match_bonus_x2',
          mata_uang: 'currency',
          jumlah: bonusCurrency,
          fee: 0,
          saldo_sebelum: beforeCurrency,
          saldo_sesudah: afterCurrency,
          ref_id: matchId,
          keterangan: `Bonus x2 Reward Pertandingan (Match ${matchId} vs ${matchRow.opponent})`
        });

        return {
          matchId,
          bonusCurrency,
          bonusPoints,
          leaderboard: updatedLeaderboard,
          wallet: profileToWallet(updatedRow),
          ledgerEntry
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'claimMatchBonusX2');
    }
  }

  async function getLiveLeaderboard(authUser: AuthUser, periodInput = 'daily') {
    const periodRaw = String(periodInput || 'daily').trim().toLowerCase();
    const period: 'daily' | 'weekly' | 'all_time' =
      periodRaw === 'weekly' ? 'weekly' : periodRaw === 'all_time' || periodRaw === 'alltime' ? 'all_time' : 'daily';

    const nowMs = nowFn();
    const londonInfo = getLondonTimeInfo(nowMs);
    const todayStr = londonInfo.londonDate;
    const weekKey = londonInfo.londonWeekKey;

    if (!isDatabaseConfigured()) {
      return {
        period,
        todayStr,
        weekKey,
        serverNowMs: nowMs,
        myRank: 1,
        myEntry: null,
        totalRanked: 0,
        top5: []
      };
    }

    try {
      const rows = await db
        .select({
          uid: profiles.uid,
          email: profiles.email,
          totalMatches: profiles.totalMatches,
          security: profiles.security
        })
        .from(profiles);

      const entries = rows
        .map((r) => {
          const sec = normalizeSecurity(r.security);
          const lb = sec.leaderboard;
          const dailyScore = lb && lb.dailyKey === todayStr ? Number(lb.dailyScore || 0) : 0;
          const weeklyScore = lb && lb.weeklyKey === weekKey ? Number(lb.weeklyScore || 0) : 0;
          const allTimeScore = lb ? Number(lb.allTimeScore || 0) : Math.max(0, Number(r.totalMatches || 0) * 60);
          const score =
            period === 'daily' ? dailyScore : period === 'weekly' ? weeklyScore : allTimeScore;
          const fallbackName =
            r.email && !r.email.endsWith('@firebase.local') ? r.email.split('@')[0] : r.uid.slice(0, 10);
          return {
            uid: r.uid,
            teamName: sec.teamName || `${fallbackName} FC`,
            username: fallbackName,
            score: Math.round(score),
            dailyScore: Math.round(dailyScore),
            weeklyScore: Math.round(weeklyScore),
            allTimeScore: Math.round(allTimeScore),
            totalMatches: Number(r.totalMatches || 0),
            updatedAt: lb?.updatedAt || null
          };
        })
        .filter((e) => e.score > 0 || e.uid === authUser.uid);

      entries.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.allTimeScore !== a.allTimeScore) return b.allTimeScore - a.allTimeScore;
        if (b.totalMatches !== a.totalMatches) return b.totalMatches - a.totalMatches;
        return a.uid.localeCompare(b.uid);
      });

      const ranked = entries.map((e, idx) => ({
        ...e,
        rank: idx + 1,
        isMe: e.uid === authUser.uid
      }));

      const myEntry = ranked.find((e) => e.uid === authUser.uid) || null;
      return {
        period,
        todayStr,
        weekKey,
        serverNowMs: nowMs,
        myRank: myEntry ? myEntry.rank : ranked.length + 1,
        myEntry,
        totalRanked: ranked.length,
        top5: ranked.slice(0, 5)
      };
    } catch (err) {
      sanitizeDbError(err, 'getLiveLeaderboard');
    }
  }

  async function buildSolitaireLeaderboard(
    authUser: AuthUser,
    periodInput = 'daily',
    dbOrTx: Pick<typeof db, 'select'> = db
  ) {
    const periodRaw = String(periodInput || 'daily').trim().toLowerCase();
    const period: 'daily' | 'weekly' | 'all_time' =
      periodRaw === 'weekly' ? 'weekly' : periodRaw === 'all_time' || periodRaw === 'alltime' ? 'all_time' : 'daily';

    const nowMs = nowFn();
    const londonInfo = getLondonTimeInfo(nowMs);
    const todayStr = londonInfo.londonDate;
    const weekKey = londonInfo.londonWeekKey;

    if (!isDatabaseConfigured()) {
      return {
        period,
        todayStr,
        weekKey,
        serverNowMs: nowMs,
        myRank: 0,
        myEntry: null,
        totalRanked: 0,
        top10: []
      };
    }

    const rows = await dbOrTx
      .select({
        uid: profiles.uid,
        email: profiles.email,
        security: profiles.security
      })
      .from(profiles);

    const entries = rows
      .map((r) => {
        const sec = normalizeSecurity(r.security);
        const lb = sec.minigames?.solitaireLeaderboard;
        const dailyScore = lb && lb.dailyKey === todayStr ? Number(lb.dailyBestScore || 0) : 0;
        const dailyTimeSec = lb && lb.dailyKey === todayStr ? Number(lb.dailyBestTimeSec || 0) : 0;
        const weeklyScore = lb && lb.weeklyKey === weekKey ? Number(lb.weeklyBestScore || 0) : 0;
        const weeklyTimeSec = lb && lb.weeklyKey === weekKey ? Number(lb.weeklyBestTimeSec || 0) : 0;
        const allTimeScore = lb ? Number(lb.allTimeBestScore || 0) : 0;
        const allTimeTimeSec = lb ? Number(lb.allTimeBestTimeSec || 0) : 0;

        const score = period === 'daily' ? dailyScore : period === 'weekly' ? weeklyScore : allTimeScore;
        const timeSec = period === 'daily' ? dailyTimeSec : period === 'weekly' ? weeklyTimeSec : allTimeTimeSec;
        const fallbackName =
          r.email && !r.email.endsWith('@firebase.local') ? r.email.split('@')[0] : r.uid.slice(0, 10);

        return {
          uid: r.uid,
          teamName: sec.teamName || `${fallbackName} FC`,
          username: fallbackName,
          score: Math.round(score),
          timeSec: Math.round(timeSec),
          updatedAt: lb?.updatedAt || null
        };
      })
      .filter((e) => e.score > 0);

    entries.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.timeSec !== b.timeSec) return a.timeSec - b.timeSec;
      return a.uid.localeCompare(b.uid);
    });

    const ranked = entries.map((e, idx) => ({
      ...e,
      rank: idx + 1,
      isMe: e.uid === authUser.uid
    }));

    const myEntry = ranked.find((e) => e.uid === authUser.uid) || null;
    return {
      period,
      todayStr,
      weekKey,
      serverNowMs: nowMs,
      myRank: myEntry ? myEntry.rank : 0,
      myEntry,
      totalRanked: ranked.length,
      top10: ranked.slice(0, 10)
    };
  }

  function buildPendingSolitaireClaims(mg: ReturnType<typeof normalizeMinigamesState>) {
    const claimedSet = new Set(mg.solitaireClaimedSessionIds || []);
    return (mg.solitaireSessions || [])
      .filter((s) => s && s.won && !s.energyClaimed && !s.leaderboardOnly && !claimedSet.has(s.sessionId))
      .sort((a, b) => Number(b.completedAtMs || b.startedAtMs || 0) - Number(a.completedAtMs || a.startedAtMs || 0))
      .map((s) => ({
        sessionId: s.sessionId,
        gameId: 'solitaire',
        gameName: 'Solitaire Nusantara',
        score: Math.max(0, Math.round(Number(s.score || 0))),
        elapsedSec: Math.max(0, Math.round(Number(s.elapsedSec || 0))),
        completedAtMs: s.completedAtMs || s.startedAtMs || null,
        energyReward: SOLITAIRE_ENERGY_REWARD
      }));
  }

  async function getMinigamesState(authUser: AuthUser) {
    if (!isDatabaseConfigured()) {
      throw createHttpError(503, 'Database belum terhubung.', 'DB_NOT_CONFIGURED');
    }
    await ensureDailyLoopSchemaOnce();
    const cfg = loadConfig();
    const dl = getDailyLoopSettings(cfg);
    const nowMs = nowFn();
    const londonInfo = getLondonTimeInfo(nowMs);
    try {
      return await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const { row } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        const mg = normalizeMinigamesState(sec.minigames);
        const claimsToday = getSolitaireClaimsTodayCount(mg, londonInfo.londonDate);
        const maxEnergy = Math.max(10, Math.min(100, Number(row.maxEnergy || dl.energyMax || 100)));
        const pendingClaims = buildPendingSolitaireClaims(mg);
        return {
          energy: round2(Number(row.energy ?? maxEnergy)),
          maxEnergy,
          claimsToday,
          maxClaimsPerDay: null,
          energyReward: SOLITAIRE_ENERGY_REWARD,
          pendingClaims,
          todayStr: londonInfo.londonDate,
          weekKey: londonInfo.londonWeekKey,
          serverNowMs: nowMs
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'getMinigamesState');
    }
  }

  let minigamesSchemaPromise: Promise<void> | null = null;
  async function ensureMinigamesSchemaOnce() {
    if (!isDatabaseConfigured()) return;
    if (!minigamesSchemaPromise) {
      minigamesSchemaPromise = (async () => {
        try {
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS minigame_monthly_plays (
              month_key text NOT NULL,
              game_id text NOT NULL,
              play_count integer NOT NULL DEFAULT 0,
              updated_at timestamptz NOT NULL DEFAULT now(),
              PRIMARY KEY (month_key, game_id)
            );
          `);
        } catch (err) {
          minigamesSchemaPromise = null;
          throw err;
        }
      })();
    }
    await minigamesSchemaPromise;
  }

  function getLondonMonthKey(nowMs = nowFn()): string {
    return getLondonTimeInfo(nowMs).londonDate.slice(0, 7);
  }

  async function incrementMiniGamePlayTx(
    tx: Pick<typeof db, 'execute'>,
    gameId: string,
    monthKey: string
  ) {
    await tx.execute(sql`
      INSERT INTO minigame_monthly_plays (month_key, game_id, play_count, updated_at)
      VALUES (${monthKey}, ${gameId}, 1, now())
      ON CONFLICT (month_key, game_id)
      DO UPDATE SET
        play_count = minigame_monthly_plays.play_count + 1,
        updated_at = now();
    `);
  }

  async function getMinigamesCatalog() {
    const nowMs = nowFn();
    const monthKey = getLondonMonthKey(nowMs);
    const playsMap: Record<string, number> = {};

    if (isDatabaseConfigured()) {
      try {
        await ensureMinigamesSchemaOnce();
        const res = await db.execute(sql`
          SELECT game_id, play_count
          FROM minigame_monthly_plays
          WHERE month_key = ${monthKey}
        `);
        const rawRows = Array.isArray(res)
          ? res
          : Array.isArray((res as { rows?: unknown[] })?.rows)
            ? (res as { rows: unknown[] }).rows
            : [];
        for (const r of rawRows) {
          const rec = r as { game_id?: string; play_count?: number | string };
          if (rec.game_id) {
            playsMap[String(rec.game_id)] = Math.max(0, Math.floor(Number(rec.play_count || 0)));
          }
        }
      } catch (err) {
        console.warn('[MiniGames] Could not read monthly plays:', (err as Error)?.message || err);
      }
    }

    return buildDashboardMiniGameSlots(playsMap, monthKey);
  }

  async function recordMiniGamePlay(authUser: AuthUser, body: { gameId?: string }) {
    const gameId = String(body?.gameId || '').trim().toLowerCase();
    const game = getMiniGameById(gameId);
    if (!game || game.status !== 'released') {
      throw createHttpError(404, 'Game belum dirilis atau tidak ditemukan.', 'GAME_NOT_AVAILABLE');
    }
    const nowMs = nowFn();
    const monthKey = getLondonMonthKey(nowMs);
    if (!isDatabaseConfigured()) {
      return { gameId: game.id, monthKey, monthlyPlays: 0, uid: authUser.uid };
    }
    try {
      await ensureMinigamesSchemaOnce();
      const updated = await db.execute(sql`
        INSERT INTO minigame_monthly_plays (month_key, game_id, play_count, updated_at)
        VALUES (${monthKey}, ${game.id}, 1, now())
        ON CONFLICT (month_key, game_id)
        DO UPDATE SET
          play_count = minigame_monthly_plays.play_count + 1,
          updated_at = now()
        RETURNING play_count;
      `);
      const rows = Array.isArray(updated)
        ? updated
        : Array.isArray((updated as { rows?: unknown[] })?.rows)
          ? (updated as { rows: unknown[] }).rows
          : [];
      const first = (rows[0] || {}) as { play_count?: number | string };
      return {
        gameId: game.id,
        monthKey,
        monthlyPlays: Math.max(0, Math.floor(Number(first.play_count || 1)))
      };
    } catch (err) {
      sanitizeDbError(err, 'recordMiniGamePlay');
    }
  }

  async function getMiniGameLeaderboardById(authUser: AuthUser, gameIdInput: string, periodInput = 'daily') {
    const gameId = String(gameIdInput || '').trim().toLowerCase();
    if (gameId === 'solitaire') {
      return getSolitaireLeaderboard(authUser, periodInput);
    }
    const game = getMiniGameById(gameId);
    if (!game) {
      throw createHttpError(404, 'Mini game tidak ditemukan.', 'GAME_NOT_FOUND');
    }
    const periodRaw = String(periodInput || 'daily').trim().toLowerCase();
    const period: 'daily' | 'weekly' | 'all_time' =
      periodRaw === 'weekly' ? 'weekly' : periodRaw === 'all_time' || periodRaw === 'alltime' ? 'all_time' : 'daily';
    const nowMs = nowFn();
    const londonInfo = getLondonTimeInfo(nowMs);
    return {
      gameId: game.id,
      period,
      todayStr: londonInfo.londonDate,
      weekKey: londonInfo.londonWeekKey,
      serverNowMs: nowMs,
      myRank: 0,
      myEntry: null,
      totalRanked: 0,
      top10: []
    };
  }

  async function createSolitaireSession(authUser: AuthUser, metaInput: RequestMetaInput) {
    if (!isDatabaseConfigured()) {
      throw createHttpError(503, 'Database belum terhubung.', 'DB_NOT_CONFIGURED');
    }
    await ensureDailyLoopSchemaOnce();
    await ensureMinigamesSchemaOnce();
    const cfg = loadConfig();
    const dl = getDailyLoopSettings(cfg);
    const meta = normalizeRequestMeta(metaInput);
    const nowMs = nowFn();
    const nowDt = new Date(nowMs);
    const londonInfo = getLondonTimeInfo(nowMs);
    const monthKey = londonInfo.londonDate.slice(0, 7);
    try {
      return await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const { row } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        const mg = normalizeMinigamesState(sec.minigames);

        if (mg.solitaireClaimsDate !== londonInfo.londonDate) {
          mg.solitaireClaimsDate = londonInfo.londonDate;
          mg.solitaireClaimsToday = 0;
        }

        const sessionId = `SOL-${nowMs}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
        mg.solitaireSessions.push({
          sessionId,
          startedAtMs: nowMs,
          completedAtMs: null,
          won: false,
          score: 0,
          elapsedSec: 0,
          energyClaimed: false
        });
        const claimedSet = new Set(mg.solitaireClaimedSessionIds || []);
        const pendingSessions = mg.solitaireSessions.filter(
          (s) => s.won && !s.energyClaimed && !s.leaderboardOnly && !claimedSet.has(s.sessionId)
        );
        const otherSessions = mg.solitaireSessions.filter(
          (s) => !(s.won && !s.energyClaimed && !s.leaderboardOnly && !claimedSet.has(s.sessionId))
        );
        mg.solitaireSessions = [...pendingSessions.slice(-20), ...otherSessions.slice(-20)];
        sec.minigames = mg;
        recordContextIntoSecurity(sec, meta);

        await tx
          .update(profiles)
          .set({ security: sec, updatedAt: nowDt })
          .where(eq(profiles.uid, authUser.uid));

        await incrementMiniGamePlayTx(tx, 'solitaire', monthKey);

        const maxEnergy = Math.max(10, Math.min(100, Number(row.maxEnergy || dl.energyMax || 100)));
        return {
          sessionId,
          startedAtMs: nowMs,
          energy: round2(Number(row.energy ?? maxEnergy)),
          maxEnergy,
          claimsToday: mg.solitaireClaimsToday,
          maxClaimsPerDay: SOLITAIRE_MAX_CLAIMS_PER_DAY,
          cooldownSec: SOLITAIRE_CLAIM_COOLDOWN_SEC,
          isAdmin: isAllowedAdminEmail(authUser.email, cfg)
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'createSolitaireSession');
    }
  }

  async function finishSolitaireSession(
    authUser: AuthUser,
    body: { sessionId?: string; score?: number; timeSeconds?: number; teamName?: string },
    metaInput: RequestMetaInput
  ) {
    if (!isDatabaseConfigured()) {
      throw createHttpError(503, 'Database belum terhubung.', 'DB_NOT_CONFIGURED');
    }
    const sessionId = String(body?.sessionId || '').trim();
    if (!sessionId || !/^SOL-\d+-[A-F0-9]+$/i.test(sessionId)) {
      throw createHttpError(400, 'ID sesi Solitaire tidak valid.', 'INVALID_SESSION_ID');
    }

    await ensureDailyLoopSchemaOnce();
    const cfg = loadConfig();
    const dl = getDailyLoopSettings(cfg);
    const meta = normalizeRequestMeta(metaInput);
    const nowMs = nowFn();
    const nowDt = new Date(nowMs);
    const londonInfo = getLondonTimeInfo(nowMs);
    try {
      return await db.transaction(async (tx) => {
        const rawRow = await lockAndEnsureProfileTx(tx, authUser, cfg);
        const { row } = await syncPlayerDailyStateTx(tx, rawRow, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        const mg = normalizeMinigamesState(sec.minigames);
        if (mg.solitaireClaimsDate !== londonInfo.londonDate) {
          mg.solitaireClaimsDate = londonInfo.londonDate;
          mg.solitaireClaimsToday = 0;
        }

        const session = mg.solitaireSessions.find((s) => s.sessionId === sessionId);
        if (!session) {
          throw createHttpError(404, 'Sesi Solitaire tidak ditemukan untuk akun Anda.', 'SESSION_NOT_FOUND');
        }

        let savedScore = Number(session.score || 0);
        let elapsedSec = Number(session.elapsedSec || 0);

        if (!session.won) {
          const rawElapsed = Math.floor((nowMs - Number(session.startedAtMs || nowMs)) / 1000);
          if (rawElapsed < SOLITAIRE_MIN_ELAPSED_SEC) {
            throw createHttpError(400, 'Waktu permainan terlalu singkat untuk divalidasi.', 'GAME_TOO_FAST');
          }

          const hasClientTime = body?.timeSeconds !== undefined && Number.isFinite(Number(body.timeSeconds));
          elapsedSec = hasClientTime
            ? Math.max(1, Math.min(86400, Math.round(Number(body.timeSeconds))))
            : Math.max(SOLITAIRE_MIN_ELAPSED_SEC, Math.min(86400, rawElapsed));

          const hasClientScore = body?.score !== undefined && Number.isFinite(Number(body.score));
          if (hasClientScore) {
            savedScore = Math.max(0, Math.min(50000, Math.round(Number(body.score))));
          } else {
            const timeBonus = Math.max(0, SOLITAIRE_PAR_SECONDS - Math.min(SOLITAIRE_PAR_SECONDS, elapsedSec));
            savedScore = SOLITAIRE_BASE_WIN_SCORE + timeBonus;
          }

          session.won = true;
          session.completedAtMs = nowMs;
          session.elapsedSec = elapsedSec;
          session.score = savedScore;

          const prevLb = mg.solitaireLeaderboard || {
            dailyKey: londonInfo.londonDate,
            dailyBestScore: 0,
            dailyBestTimeSec: 0,
            weeklyKey: londonInfo.londonWeekKey,
            weeklyBestScore: 0,
            weeklyBestTimeSec: 0,
            allTimeBestScore: 0,
            allTimeBestTimeSec: 0,
            updatedAt: null
          };

          const curDailyScore = prevLb.dailyKey === londonInfo.londonDate ? prevLb.dailyBestScore : 0;
          const curDailyTime = prevLb.dailyKey === londonInfo.londonDate ? prevLb.dailyBestTimeSec : 0;
          const curWeeklyScore = prevLb.weeklyKey === londonInfo.londonWeekKey ? prevLb.weeklyBestScore : 0;
          const curWeeklyTime = prevLb.weeklyKey === londonInfo.londonWeekKey ? prevLb.weeklyBestTimeSec : 0;

          const nextLb = {
            dailyKey: londonInfo.londonDate,
            dailyBestScore: isBetterSolitaireRecord(savedScore, elapsedSec, curDailyScore, curDailyTime)
              ? savedScore
              : curDailyScore,
            dailyBestTimeSec: isBetterSolitaireRecord(savedScore, elapsedSec, curDailyScore, curDailyTime)
              ? elapsedSec
              : curDailyTime,
            weeklyKey: londonInfo.londonWeekKey,
            weeklyBestScore: isBetterSolitaireRecord(savedScore, elapsedSec, curWeeklyScore, curWeeklyTime)
              ? savedScore
              : curWeeklyScore,
            weeklyBestTimeSec: isBetterSolitaireRecord(savedScore, elapsedSec, curWeeklyScore, curWeeklyTime)
              ? elapsedSec
              : curWeeklyTime,
            allTimeBestScore: isBetterSolitaireRecord(savedScore, elapsedSec, prevLb.allTimeBestScore, prevLb.allTimeBestTimeSec)
              ? savedScore
              : prevLb.allTimeBestScore,
            allTimeBestTimeSec: isBetterSolitaireRecord(savedScore, elapsedSec, prevLb.allTimeBestScore, prevLb.allTimeBestTimeSec)
              ? elapsedSec
              : prevLb.allTimeBestTimeSec,
            updatedAt: nowDt.toISOString()
          };
          mg.solitaireLeaderboard = nextLb;
        }

        if (typeof body?.teamName === 'string' && body.teamName.trim()) {
          sec.teamName = body.teamName.trim().slice(0, 80);
        }
        sec.minigames = mg;
        recordContextIntoSecurity(sec, meta);

        await tx
          .update(profiles)
          .set({ security: sec, updatedAt: nowDt })
          .where(eq(profiles.uid, authUser.uid));

        const leaderboard = await buildSolitaireLeaderboard(authUser, 'daily', tx);
        const maxEnergy = Math.max(10, Number(row.maxEnergy || dl.energyMax));
        const energyClaimed =
          Boolean(session.energyClaimed) || mg.solitaireClaimedSessionIds.includes(sessionId);

        return {
          sessionId,
          savedScore,
          elapsedSec,
          energyClaimed,
          leaderboard,
          energy: round2(Number(row.energy ?? maxEnergy)),
          maxEnergy,
          claimsToday: mg.solitaireClaimsToday,
          maxClaimsPerDay: null
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'finishSolitaireSession');
    }
  }

  async function claimSolitaireWin(
    authUser: AuthUser,
    body: {
      sessionId?: string;
      score?: number;
      timeSeconds?: number;
      teamName?: string;
      matchId?: string;
      recordOnly?: boolean;
    },
    metaInput: RequestMetaInput
  ) {
    if (!isDatabaseConfigured()) {
      throw createHttpError(503, 'Database belum terhubung.', 'DB_NOT_CONFIGURED');
    }
    const sessionId = String(body?.sessionId || '').trim();
    if (!sessionId || !/^SOL-\d+-[A-F0-9]+$/i.test(sessionId)) {
      throw createHttpError(400, 'ID sesi Solitaire tidak valid.', 'INVALID_SESSION_ID');
    }

    const rawMatchId = typeof body?.matchId === 'string' ? body.matchId.trim() : '';
    if (rawMatchId && !SOLITAIRE_MATCH_ID_RE.test(rawMatchId)) {
      throw createHttpError(400, 'matchId Solitaire tidak valid.', 'INVALID_MATCH_ID');
    }
    const isLeaderboardOnlyMatch = Boolean(rawMatchId && body?.recordOnly === true);

    const rawScore = Number(body?.score);
    const rawTime = Number(body?.timeSeconds);
    if (!Number.isFinite(rawScore) || !Number.isFinite(rawTime)) {
      throw createHttpError(400, 'Data score dan timeSeconds wajib berupa angka.', 'INVALID_SCORE_DATA');
    }
    const savedScore = Math.max(0, Math.min(50000, Math.round(rawScore)));
    const elapsedSec = Math.max(1, Math.min(86400, Math.round(rawTime)));

    await ensureDailyLoopSchemaOnce();
    const cfg = loadConfig();
    const dl = getDailyLoopSettings(cfg);
    const meta = normalizeRequestMeta(metaInput);
    const nowMs = nowFn();
    const nowDt = new Date(nowMs);
    const londonInfo = getLondonTimeInfo(nowMs);

    try {
      return await db.transaction(async (tx) => {
        await getOrCreateProfileTx(tx, authUser, cfg);
        const [lockedProfile] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.uid, authUser.uid))
          .limit(1)
          .for('update');
        if (!lockedProfile) {
          throw createHttpError(404, 'Akun player tidak ditemukan.', 'USER_NOT_FOUND');
        }

        const { row } = await syncPlayerDailyStateTx(tx, lockedProfile, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        const mg = normalizeMinigamesState(sec.minigames);
        if (mg.solitaireClaimsDate !== londonInfo.londonDate) {
          mg.solitaireClaimsDate = londonInfo.londonDate;
          mg.solitaireClaimsToday = 0;
        }

        const recordedMatchIds = mg.solitaireRecordedWinMatchIds || [];
        if (rawMatchId && recordedMatchIds.includes(rawMatchId)) {
          throw createHttpError(409, 'Skor untuk matchId ini sudah tersimpan di Leaderboard.', 'MATCH_ALREADY_RECORDED');
        }

        const session = mg.solitaireSessions.find((s) => s.sessionId === sessionId);
        if (!session) {
          throw createHttpError(404, 'Sesi main Solitaire tidak ditemukan.', 'SESSION_NOT_FOUND');
        }

        const [existingLedger] = await tx
          .select({ id: ledger.id })
          .from(ledger)
          .where(
            and(
              eq(ledger.userId, authUser.uid),
              eq(ledger.kategori, 'minigame_energy_reward'),
              eq(ledger.refId, sessionId)
            )
          )
          .limit(1);

        if (
          session.energyClaimed ||
          mg.solitaireClaimedSessionIds.includes(sessionId) ||
          Boolean(existingLedger)
        ) {
          throw createHttpError(409, 'Kemenangan untuk sesi ini sudah pernah diklaim.', 'SESSION_ALREADY_CLAIMED');
        }

        const isAdminReq = isAllowedAdminEmail(authUser.email, cfg);
        if (!session.won) {
          const rawElapsed = Math.floor((nowMs - Number(session.startedAtMs || nowMs)) / 1000);
          if (!isAdminReq) {
            if (isLeaderboardOnlyMatch) {
              if (elapsedSec < SOLITAIRE_MIN_ELAPSED_SEC) {
                throw createHttpError(400, 'Waktu permainan terlalu singkat untuk divalidasi.', 'GAME_TOO_FAST');
              }
            } else if (rawElapsed < SOLITAIRE_MIN_ELAPSED_SEC) {
              throw createHttpError(400, 'Waktu permainan terlalu singkat untuk divalidasi.', 'GAME_TOO_FAST');
            }
          }

          session.won = true;
          session.energyClaimed = false;
          session.leaderboardOnly = isLeaderboardOnlyMatch;
          session.matchId = rawMatchId || null;
          session.completedAtMs = nowMs;
          session.score = savedScore;
          session.elapsedSec = elapsedSec;

          if (rawMatchId) {
            recordedMatchIds.push(rawMatchId);
            mg.solitaireRecordedWinMatchIds = recordedMatchIds.slice(-200);
          }

          const prevLb = mg.solitaireLeaderboard || {
            dailyKey: londonInfo.londonDate,
            dailyBestScore: 0,
            dailyBestTimeSec: 0,
            weeklyKey: londonInfo.londonWeekKey,
            weeklyBestScore: 0,
            weeklyBestTimeSec: 0,
            allTimeBestScore: 0,
            allTimeBestTimeSec: 0,
            updatedAt: null
          };

          const curDailyScore = prevLb.dailyKey === londonInfo.londonDate ? prevLb.dailyBestScore : 0;
          const curDailyTime = prevLb.dailyKey === londonInfo.londonDate ? prevLb.dailyBestTimeSec : 0;
          const curWeeklyScore = prevLb.weeklyKey === londonInfo.londonWeekKey ? prevLb.weeklyBestScore : 0;
          const curWeeklyTime = prevLb.weeklyKey === londonInfo.londonWeekKey ? prevLb.weeklyBestTimeSec : 0;

          mg.solitaireLeaderboard = {
            dailyKey: londonInfo.londonDate,
            dailyBestScore: isBetterSolitaireRecord(savedScore, elapsedSec, curDailyScore, curDailyTime)
              ? savedScore
              : curDailyScore,
            dailyBestTimeSec: isBetterSolitaireRecord(savedScore, elapsedSec, curDailyScore, curDailyTime)
              ? elapsedSec
              : curDailyTime,
            weeklyKey: londonInfo.londonWeekKey,
            weeklyBestScore: isBetterSolitaireRecord(savedScore, elapsedSec, curWeeklyScore, curWeeklyTime)
              ? savedScore
              : curWeeklyScore,
            weeklyBestTimeSec: isBetterSolitaireRecord(savedScore, elapsedSec, curWeeklyScore, curWeeklyTime)
              ? elapsedSec
              : curWeeklyTime,
            allTimeBestScore: isBetterSolitaireRecord(savedScore, elapsedSec, prevLb.allTimeBestScore, prevLb.allTimeBestTimeSec)
              ? savedScore
              : prevLb.allTimeBestScore,
            allTimeBestTimeSec: isBetterSolitaireRecord(savedScore, elapsedSec, prevLb.allTimeBestScore, prevLb.allTimeBestTimeSec)
              ? elapsedSec
              : prevLb.allTimeBestTimeSec,
            updatedAt: nowDt.toISOString()
          };
        }

        if (typeof body?.teamName === 'string' && body.teamName.trim()) {
          sec.teamName = body.teamName.trim().slice(0, 80);
        }

        const maxEnergy = Math.max(10, Math.min(100, Number(row.maxEnergy || dl.energyMax || 100)));
        const currentEnergy = round2(Number(row.energy ?? maxEnergy));

        // Jangan tambah energi di sini — energi diklaim lewat /claim-energy.
        sec.minigames = mg;
        recordContextIntoSecurity(sec, meta);

        await tx
          .update(profiles)
          .set({
            security: sec,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid));

        const leaderboard = await buildSolitaireLeaderboard(authUser, 'daily', tx);
        const pendingClaims = buildPendingSolitaireClaims(mg);

        return {
          sessionId,
          matchId: rawMatchId || null,
          energyAdded: 0,
          energyClaimed: false,
          energyReward: SOLITAIRE_ENERGY_REWARD,
          energy: currentEnergy,
          maxEnergy,
          savedScore: Number(session.score ?? savedScore),
          elapsedSec: Number(session.elapsedSec ?? elapsedSec),
          claimsToday: mg.solitaireClaimsToday,
          maxClaimsPerDay: SOLITAIRE_MAX_CLAIMS_PER_DAY,
          pendingClaims,
          leaderboard
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'claimSolitaireWin');
    }
  }

  async function getSolitaireLeaderboard(authUser: AuthUser, periodInput = 'daily') {
    try {
      return await buildSolitaireLeaderboard(authUser, periodInput, db);
    } catch (err) {
      sanitizeDbError(err, 'getSolitaireLeaderboard');
    }
  }

  async function claimSolitaireEnergy(
    authUser: AuthUser,
    body: { sessionId?: string; matchId?: string; format?: string; adCompleted?: boolean },
    metaInput: RequestMetaInput
  ) {
    if (!isDatabaseConfigured()) {
      throw createHttpError(503, 'Database belum terhubung.', 'DB_NOT_CONFIGURED');
    }

    const matchId = typeof body?.matchId === 'string' ? body.matchId.trim() : '';
    const isMatchClaim = matchId.length > 0;
    let format: 'rewarded' | 'banner' = 'rewarded';
    let sessionId = '';

    if (isMatchClaim) {
      if (!SOLITAIRE_MATCH_ID_RE.test(matchId)) {
        throw createHttpError(400, 'matchId Solitaire tidak valid.', 'INVALID_MATCH_ID');
      }
      const rawFormat = String(body?.format || '').trim().toLowerCase();
      if (rawFormat !== 'rewarded' && rawFormat !== 'banner') {
        throw createHttpError(400, 'Format iklan harus rewarded atau banner.', 'INVALID_AD_FORMAT');
      }
      format = rawFormat;
      if (format === 'rewarded' && body?.adCompleted !== true) {
        throw createHttpError(400, 'Iklan rewarded belum selesai ditonton.', 'AD_NOT_COMPLETED');
      }
    } else {
      sessionId = String(body?.sessionId || '').trim();
      if (!sessionId || !/^SOL-\d+-[A-F0-9]+$/i.test(sessionId)) {
        throw createHttpError(400, 'ID sesi Solitaire tidak valid.', 'INVALID_SESSION_ID');
      }
      if (body?.adCompleted !== true) {
        throw createHttpError(400, 'Iklan rewarded belum selesai ditonton.', 'AD_NOT_COMPLETED');
      }
    }

    await ensureDailyLoopSchemaOnce();
    const cfg = loadConfig();
    const dl = getDailyLoopSettings(cfg);
    const meta = normalizeRequestMeta(metaInput);
    const nowMs = nowFn();
    const nowDt = new Date(nowMs);
    const londonInfo = getLondonTimeInfo(nowMs);

    try {
      return await db.transaction(async (tx) => {
        await getOrCreateProfileTx(tx, authUser, cfg);
        const [lockedProfile] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.uid, authUser.uid))
          .limit(1)
          .for('update');
        if (!lockedProfile) {
          throw createHttpError(404, 'Akun player tidak ditemukan.', 'USER_NOT_FOUND');
        }

        const { row } = await syncPlayerDailyStateTx(tx, lockedProfile, cfg, nowMs);
        const sec = normalizeSecurity(row.security);
        const mg = normalizeMinigamesState(sec.minigames);

        if (mg.solitaireClaimsDate !== londonInfo.londonDate) {
          mg.solitaireClaimsDate = londonInfo.londonDate;
          mg.solitaireClaimsToday = 0;
        }

        if (mg.solitaireClaimsToday >= SOLITAIRE_MAX_CLAIMS_PER_DAY) {
          throw createHttpError(
            429,
            `Batas klaim harian tercapai (${SOLITAIRE_MAX_CLAIMS_PER_DAY} klaim/hari). Coba lagi besok.`,
            'DAILY_CLAIM_LIMIT_REACHED',
            { claimsToday: mg.solitaireClaimsToday, maxClaimsPerDay: SOLITAIRE_MAX_CLAIMS_PER_DAY }
          );
        }

        const lastClaimAtMs = Number(mg.solitaireLastClaimAtMs || 0);
        if (lastClaimAtMs > 0) {
          const elapsedMs = nowMs - lastClaimAtMs;
          const cooldownMs = SOLITAIRE_CLAIM_COOLDOWN_SEC * 1000;
          if (elapsedMs < cooldownMs) {
            const waitSec = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
            throw createHttpError(
              429,
              `Tunggu ${waitSec} detik sebelum klaim energi berikutnya.`,
              'CLAIM_COOLDOWN',
              { waitSec, cooldownSec: SOLITAIRE_CLAIM_COOLDOWN_SEC }
            );
          }
        }

        const refId = isMatchClaim ? matchId : sessionId;
        let rewardAmount = SOLITAIRE_ENERGY_REWARD; // Klaim tertunda lama tetap +2%
        let targetSession: (typeof mg.solitaireSessions)[number] | null = null;

        if (isMatchClaim) {
          const claimedMatchIds = mg.solitaireClaimedMatchIds || [];
          const [existingLedger] = await tx
            .select({ id: ledger.id })
            .from(ledger)
            .where(
              and(
                eq(ledger.userId, authUser.uid),
                eq(ledger.kategori, 'minigame_energy_reward'),
                eq(ledger.refId, refId)
              )
            )
            .limit(1);

          if (
            claimedMatchIds.includes(refId) ||
            mg.solitaireClaimedSessionIds.includes(refId) ||
            existingLedger
          ) {
            throw createHttpError(409, 'Hadiah energi untuk matchId ini sudah pernah diklaim.', 'MATCH_ALREADY_CLAIMED');
          }

          rewardAmount = format === 'rewarded'
            ? SOLITAIRE_REWARDED_ENERGY_REWARD
            : SOLITAIRE_BANNER_ENERGY_REWARD;
        } else {
          targetSession = mg.solitaireSessions.find((s) => s.sessionId === sessionId) || null;
          if (!targetSession || !targetSession.won) {
            throw createHttpError(404, 'Sesi kemenangan Solitaire tidak ditemukan.', 'SESSION_NOT_COMPLETED');
          }
          if (targetSession.leaderboardOnly) {
            throw createHttpError(409, 'Sesi ini khusus pencatatan Leaderboard.', 'SESSION_LEADERBOARD_ONLY');
          }

          const [existingLedger] = await tx
            .select({ id: ledger.id })
            .from(ledger)
            .where(
              and(
                eq(ledger.userId, authUser.uid),
                eq(ledger.kategori, 'minigame_energy_reward'),
                eq(ledger.refId, refId)
              )
            )
            .limit(1);

          if (
            targetSession.energyClaimed ||
            mg.solitaireClaimedSessionIds.includes(refId) ||
            existingLedger
          ) {
            throw createHttpError(409, 'Hadiah energi untuk sesi ini sudah pernah diklaim.', 'SESSION_ALREADY_CLAIMED');
          }
        }

        const maxEnergy = Math.max(10, Math.min(100, Number(row.maxEnergy || dl.energyMax || 100)));
        const beforeEnergy = round2(Number(row.energy ?? maxEnergy));
        if (beforeEnergy >= maxEnergy) {
          throw createHttpError(400, 'Energi kamu sudah penuh.', 'ENERGY_FULL');
        }

        const afterEnergy = Math.min(maxEnergy, round2(beforeEnergy + rewardAmount));
        const energyAdded = round2(afterEnergy - beforeEnergy);

        if (isMatchClaim) {
          const claimedMatchIds = mg.solitaireClaimedMatchIds || [];
          claimedMatchIds.push(refId);
          mg.solitaireClaimedMatchIds = claimedMatchIds.slice(-200);
        } else if (targetSession) {
          targetSession.energyClaimed = true;
          mg.solitaireClaimedSessionIds.push(refId);
          mg.solitaireClaimedSessionIds = mg.solitaireClaimedSessionIds.slice(-200);
        }
        mg.solitaireClaimsToday += 1;
        mg.solitaireClaimsDate = londonInfo.londonDate;
        mg.solitaireLastClaimAtMs = nowMs;
        sec.minigames = mg;
        recordContextIntoSecurity(sec, meta);

        const curCurrency = round4(row.currency);
        const [updatedRow] = await tx
          .update(profiles)
          .set({
            energy: afterEnergy,
            security: sec,
            updatedAt: nowDt
          })
          .where(eq(profiles.uid, authUser.uid))
          .returning();

        await insertImmutableLedgerTx(tx, {
          user_id: authUser.uid,
          akun: updatedRow.email,
          jenis_transaksi: 'masuk',
          kategori: 'minigame_energy_reward',
          mata_uang: 'currency',
          jumlah: 0,
          fee: 0,
          saldo_sebelum: curCurrency,
          saldo_sesudah: curCurrency,
          ref_id: refId,
          keterangan: isMatchClaim
            ? `+${energyAdded}% Energi Mini Game Solitaire Nusantara (${format}, matchId: ${refId}) (${beforeEnergy}% -> ${afterEnergy}/${maxEnergy}%)`
            : `+${energyAdded}% Energi Mini Game Solitaire Nusantara (${beforeEnergy}% -> ${afterEnergy}/${maxEnergy}%)`
        });

        const pendingClaims = buildPendingSolitaireClaims(mg);

        return {
          sessionId: isMatchClaim ? null : sessionId,
          matchId: isMatchClaim ? matchId : null,
          format: isMatchClaim ? format : 'rewarded',
          energyAdded,
          energy: afterEnergy,
          maxEnergy,
          claimsToday: mg.solitaireClaimsToday,
          maxClaimsPerDay: SOLITAIRE_MAX_CLAIMS_PER_DAY,
          cooldownSec: SOLITAIRE_CLAIM_COOLDOWN_SEC,
          pendingClaims,
          wallet: profileToWallet(updatedRow)
        };
      });
    } catch (err) {
      sanitizeDbError(err, 'claimSolitaireEnergy');
    }
  }

  return {
    verifyFirebaseIdToken,
    getWallet,
    getLedger,
    getWithdrawStatus,
    submitKyc,
    adminVerifyKyc,
    adminCompleteWithdraw,
    adminApproveWithdraw,
    adminRejectWithdraw,
    adminClearSecurityFlag,
    getAdminEconomyDashboard,
    startMatch,
    claimMatchReward,
    executeConversion,
    settleWeeklySink,
    getMedicalConfig,
    payMedicalSink,
    getDailyState,
    buyShopItem,
    useInventoryItem,
    executeTraining,
    acknowledgeSkillDelta,
    checkTacticsLock,
    runHourlyCronTick,
    getReferralConfig,
    bindReferral,
    getReferralSummary,
    extendReferralLock,
    getReferralAuctions,
    placeReferralBid,
    requestWithdraw,
    spendOrTrade,
    adminResetWallet,
    getTopupConfig,
    getSolanaQrSvg,
    submitTopupRequest,
    getMyTopupRequests,
    getAdminTopupQueue,
    adminApproveTopup,
    adminRejectTopup,
    getTheoremReachPublicConfig,
    handleTheoremReachPostback,
    getOfferPayoutsSummary,
    syncOfferPlayerMeta,
    checkDeviceAvailability,
    syncDeviceAuthState,
    adminSetAccountStatus,
    claimMatchBonusX2,
    getLiveLeaderboard,
    getMinigamesState,
    getMinigamesCatalog,
    recordMiniGamePlay,
    getMiniGameLeaderboardById,
    createSolitaireSession,
    finishSolitaireSession,
    claimSolitaireWin,
    getSolitaireLeaderboard,
    claimSolitaireEnergy,
    getAllowedAdminEmails,
    isAllowedAdminEmail,
    recordUnauthorizedAdminAttempt
  };
}

export type EconomyPgService = ReturnType<typeof createEconomyPgService>;

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

export function mountEconomyRoutes(app: Express, service: EconomyPgService) {
  function extractRequestMeta(req: Request): RequestMetaInput {
    const headerFwd = req.headers['x-forwarded-for'];
    const headerDev = req.headers['x-device-id'];
    const headerUa = req.headers['user-agent'];
    return {
      ip: req.ip || req.socket?.remoteAddress || '',
      forwardedFor: Array.isArray(headerFwd) ? headerFwd.join(',') : headerFwd || '',
      deviceId: String(Array.isArray(headerDev) ? headerDev[0] : headerDev || req.body?.deviceId || ''),
      userAgent: String(Array.isArray(headerUa) ? headerUa[0] : headerUa || '')
    };
  }

  async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const authHeader = req.headers.authorization || '';
      const match = authHeader.match(/^Bearer\s+(.+)$/i);
      const token = match ? match[1].trim() : '';
      const authUser = await service.verifyFirebaseIdToken(token);
      req.authUser = authUser;
      next();
    } catch (err) {
      const httpErr = err as Partial<HttpError>;
      return res.status(httpErr.status || 401).json({
        success: false,
        code: httpErr.code || 'AUTH_FAILED',
        error: httpErr.message || 'Autentikasi gagal.'
      });
    }
  }

  async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const authUser = req.authUser;
      const email = String(authUser?.email || '').trim().toLowerCase();
      if (!authUser || !email || !service.isAllowedAdminEmail(email)) {
        await service.recordUnauthorizedAdminAttempt(authUser || null, extractRequestMeta(req), {
          method: req.method,
          path: req.originalUrl || req.path,
          reason: !email ? 'EMAIL_MISSING_ON_TOKEN' : 'EMAIL_NOT_IN_ADMIN_ALLOWLIST'
        });
        return res.status(403).json({
          success: false,
          code: 'ADMIN_FORBIDDEN',
          error: 'Akses ditolak (403 Forbidden). Email Anda tidak terdaftar dalam daftar Admin resmi.'
        });
      }
      return next();
    } catch (err) {
      return handleRouteError(res, err);
    }
  }

  // Middleware otorisasi berlapis untuk SEMUA endpoint /api/admin/* dan /api/economy/admin/*
  app.use('/api/admin', requireAuth, requireAdmin);
  app.use('/api/economy/admin', requireAuth, requireAdmin);

  function handleRouteError(res: Response, err: unknown) {
    const httpErr = err as Partial<HttpError>;
    const status = httpErr.status || 500;
    const body: Record<string, unknown> = {
      success: false,
      code: httpErr.code || 'SERVER_ERROR',
      error: httpErr.message || 'Terjadi kesalahan pada server.'
    };
    if (httpErr.details) body.details = httpErr.details;
    return res.status(status).json(body);
  }

  app.get('/api/economy/wallet', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.getWallet(req.authUser!, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/economy/ledger', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const entries = await service.getLedger(req.authUser!, { limit: req.query.limit });
      return res.json({ success: true, immutable: true, entries });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  const handleGetWithdrawStatus = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.getWithdrawStatus(req.authUser!);
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.get('/api/economy/withdraw-status', requireAuth, handleGetWithdrawStatus);
  app.get('/api/economy/withdraw/status', requireAuth, handleGetWithdrawStatus);
  app.get('/api/withdraw/status', requireAuth, handleGetWithdrawStatus);
  app.get('/api/withdraw-status', requireAuth, handleGetWithdrawStatus);

  app.post('/api/economy/kyc/submit', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.submitKyc(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  const handlePostAdminKycApprove = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.adminVerifyKyc(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/admin/kyc/approve', requireAuth, requireAdmin, handlePostAdminKycApprove);
  app.post('/api/admin/kyc/approve', requireAuth, requireAdmin, handlePostAdminKycApprove);

  const handleGetAdminDashboard = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.getAdminEconomyDashboard(req.authUser!);
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.get('/api/economy/admin/dashboard', requireAuth, requireAdmin, handleGetAdminDashboard);
  app.get('/api/admin/dashboard', requireAuth, requireAdmin, handleGetAdminDashboard);

  const handlePostAdminSecurityUnflag = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.adminClearSecurityFlag(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/admin/security/unflag', requireAuth, requireAdmin, handlePostAdminSecurityUnflag);
  app.post('/api/admin/security/unflag', requireAuth, requireAdmin, handlePostAdminSecurityUnflag);

  const handlePostAdminWithdrawApprove = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.adminApproveWithdraw(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/admin/withdraw/approve', requireAuth, requireAdmin, handlePostAdminWithdrawApprove);
  app.post('/api/admin/withdraw/approve', requireAuth, requireAdmin, handlePostAdminWithdrawApprove);

  const handlePostAdminWithdrawReject = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.adminRejectWithdraw(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/admin/withdraw/reject', requireAuth, requireAdmin, handlePostAdminWithdrawReject);
  app.post('/api/admin/withdraw/reject', requireAuth, requireAdmin, handlePostAdminWithdrawReject);

  const handlePostAdminWithdrawComplete = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.adminCompleteWithdraw(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/admin/withdraw/complete', requireAuth, requireAdmin, handlePostAdminWithdrawComplete);
  app.post('/api/admin/withdraw/complete', requireAuth, requireAdmin, handlePostAdminWithdrawComplete);

  app.all('/api/economy/ledger*', (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET') return next();
    return res.status(403).json({
      success: false,
      code: 'LEDGER_IMMUTABLE',
      error: 'Ledger bersifat permanen (append-only) dan tidak boleh diedit atau dihapus oleh player.'
    });
  });

  const handlePostMatchStart = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.startMatch(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/match/start', requireAuth, handlePostMatchStart);
  app.post('/api/economy/match/start', requireAuth, handlePostMatchStart);

  const handlePostMatchReward = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.claimMatchReward(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/match-reward', requireAuth, handlePostMatchReward);
  app.post('/api/match/reward', requireAuth, handlePostMatchReward);

  const handlePostConvert = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.executeConversion(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/convert', requireAuth, handlePostConvert);
  app.post('/api/convert', requireAuth, handlePostConvert);

  app.post('/api/economy/weekly-sink', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.settleWeeklySink(req.authUser!, req.body || {});
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/economy/medical/config', (_req: Request, res: Response) => {
    try {
      const data = service.getMedicalConfig();
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  const handlePostMedicalSink = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.payMedicalSink(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/medical-sink', requireAuth, handlePostMedicalSink);
  app.post('/api/economy/medical/treat', requireAuth, handlePostMedicalSink);

  app.get('/api/economy/referral/config', (_req: Request, res: Response) => {
    try {
      const data = service.getReferralConfig();
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/economy/referral/bind', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.bindReferral(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/economy/referral/summary', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.getReferralSummary(req.authUser!);
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/economy/referral/extend', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.extendReferralLock(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/economy/referral/auctions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.getReferralAuctions(req.authUser!);
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/economy/referral/auctions/bid', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.placeReferralBid(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/economy/withdraw-request', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.requestWithdraw(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/economy/spend', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.spendOrTrade(req.authUser!, req.body || {});
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  const handlePostAdminReset = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.adminResetWallet(req.authUser!);
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.post('/api/economy/admin/reset', requireAuth, requireAdmin, handlePostAdminReset);
  app.post('/api/admin/reset', requireAuth, requireAdmin, handlePostAdminReset);

  app.get('/api/economy/topup/config', (_req: Request, res: Response) => {
    try {
      const data = service.getTopupConfig();
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/economy/topup/solana-qr.svg', async (_req: Request, res: Response) => {
    try {
      const svg = await service.getSolanaQrSvg();
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(svg);
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/economy/topup/my-requests', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.getMyTopupRequests(req.authUser!);
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/economy/topup/request', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.submitTopupRequest(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  const handleGetAdminTopupQueue = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.getAdminTopupQueue(req.authUser!, { status: req.query?.status });
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };

  const handlePostAdminTopupApprove = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.adminApproveTopup(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };

  const handlePostAdminTopupReject = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.adminRejectTopup(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };

  app.get('/api/economy/admin/topup/queue', requireAuth, requireAdmin, handleGetAdminTopupQueue);
  app.get('/api/economy/admin/topup-queue', requireAuth, requireAdmin, handleGetAdminTopupQueue);
  app.get('/api/admin/topup/queue', requireAuth, requireAdmin, handleGetAdminTopupQueue);
  app.get('/api/admin/topup-queue', requireAuth, requireAdmin, handleGetAdminTopupQueue);

  app.post('/api/economy/admin/topup/approve', requireAuth, requireAdmin, handlePostAdminTopupApprove);
  app.post('/api/admin/topup/approve', requireAuth, requireAdmin, handlePostAdminTopupApprove);

  app.post('/api/economy/admin/topup/reject', requireAuth, requireAdmin, handlePostAdminTopupReject);
  app.post('/api/admin/topup/reject', requireAuth, requireAdmin, handlePostAdminTopupReject);

  const handleGetDailyState = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.getDailyState(req.authUser!, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.get('/api/daily/state', requireAuth, handleGetDailyState);
  app.post('/api/daily/sync', requireAuth, handleGetDailyState);

  app.post('/api/shop/buy', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.buyShopItem(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/inventory/use', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.useInventoryItem(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/training/execute', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.executeTraining(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/daily/skill-ack', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.acknowledgeSkillDelta(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/tactics/check-lock', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.checkTacticsLock(req.authUser!);
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  const handleHourlyCron = async (req: Request, res: Response) => {
    try {
      const expectedSecret = String(process.env.CRON_SECRET || '').trim();
      const authHeader = String(req.headers.authorization || '').trim();
      let authorized = false;

      if (expectedSecret) {
        if (authHeader === `Bearer ${expectedSecret}`) {
          authorized = true;
        }
      } else if (process.env.VERCEL && req.headers['x-vercel-cron']) {
        authorized = true;
      }

      if (!authorized && authHeader.toLowerCase().startsWith('bearer ')) {
        try {
          const token = authHeader.slice(7).trim();
          const authUser = await service.verifyFirebaseIdToken(token);
          if (authUser && service.isAllowedAdminEmail(authUser.email)) {
            authorized = true;
          }
        } catch {
          authorized = false;
        }
      }

      if (!authorized) {
        return res.status(401).json({
          success: false,
          code: 'CRON_UNAUTHORIZED',
          error: 'Cron authorization failed. Set CRON_SECRET or authenticate as Admin.'
        });
      }

      const result = await service.runHourlyCronTick();
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.get('/api/cron/hourly-tick', handleHourlyCron);
  app.post('/api/cron/hourly-tick', handleHourlyCron);

  app.post('/api/economy/match-bonus-x2', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.claimMatchBonusX2(req.authUser!, req.body || {}, extractRequestMeta(req));
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/leaderboard/live', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const period = String(req.query?.period || 'daily');
      const result = await service.getLiveLeaderboard(req.authUser!, period);
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/minigames/state', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.getMinigamesState(req.authUser!);
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/minigames/solitaire/session', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.createSolitaireSession(req.authUser!, extractRequestMeta(req));
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/minigames/solitaire/win', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.claimSolitaireWin(
        req.authUser!,
        req.body || {},
        extractRequestMeta(req)
      );
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  const handleGetMinigamesCatalog = async (_req: Request, res: Response) => {
    try {
      const result = await service.getMinigamesCatalog();
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  };
  app.get('/api/minigames/catalog', handleGetMinigamesCatalog);
  app.get('/api/minigames/dashboard', handleGetMinigamesCatalog);

  app.post('/api/minigames/play', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.recordMiniGamePlay(req.authUser!, req.body || {});
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/minigames/solitaire/leaderboard', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const period = String(req.query?.period || 'daily');
      const result = await service.getSolitaireLeaderboard(req.authUser!, period);
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/minigames/:gameId/leaderboard', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const period = String(req.query?.period || 'daily');
      const gameId = String(req.params?.gameId || '');
      const result = await service.getMiniGameLeaderboardById(req.authUser!, gameId, period);
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/minigames/solitaire/claim-energy', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await service.claimSolitaireEnergy(
        req.authUser!,
        req.body || {},
        extractRequestMeta(req)
      );
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/client-ip', (req: Request, res: Response) => {
    const meta = normalizeRequestMeta(extractRequestMeta(req));
    return res.json({ success: true, ip: meta.ip || 'unknown' });
  });

  app.get('/api/auth/check-device', async (req: Request, res: Response) => {
    try {
      const deviceId = String(req.query.deviceId || '').trim();
      const data = await service.checkDeviceAvailability(deviceId);
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/auth/device-sync', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.syncDeviceAuthState(
        req.authUser!,
        req.body || {},
        extractRequestMeta(req)
      );
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/economy/admin/account-status', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.adminSetAccountStatus(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/offers/config', (_req: Request, res: Response) => {
    try {
      const data = service.getTheoremReachPublicConfig();
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.get('/api/offers/payouts', async (req: Request, res: Response) => {
    try {
      let optionalUser: AuthUser | null = null;
      const authHeader = String(req.headers.authorization || '').trim();
      if (authHeader.toLowerCase().startsWith('bearer ')) {
        try {
          optionalUser = await service.verifyFirebaseIdToken(authHeader.slice(7).trim());
        } catch {
          optionalUser = null;
        }
      }
      const data = await service.getOfferPayoutsSummary(optionalUser);
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  app.post('/api/offers/sync-player', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await service.syncOfferPlayerMeta(req.authUser!, req.body || {});
      return res.json({ success: true, ...data });
    } catch (err) {
      return handleRouteError(res, err);
    }
  });

  const handleTheoremReachCallback = async (req: Request, res: Response) => {
    try {
      const mergedParams: Record<string, unknown> = {
        ...(req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}),
        ...(req.query && typeof req.query === 'object' ? (req.query as Record<string, unknown>) : {})
      };
      const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0]
        .trim();
      const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();

      await service.handleTheoremReachPostback(mergedParams, {
        protocol: protoHeader,
        host: hostHeader,
        originalUrl: req.originalUrl || req.url || ''
      });
      return res.status(200).type('text/plain').send('OK');
    } catch (err) {
      const httpErr = err as Partial<HttpError>;
      const status = httpErr.status || 500;
      return res.status(status).type('text/plain').send(httpErr.message || 'ERROR');
    }
  };

  app.all(['/api/postback/theoremreach', '/api/offers/postback/theoremreach'], handleTheoremReachCallback);

  const handleBitlabsCallback = async (req: Request, res: Response) => {
    try {
      const secretKey = String(process.env.BITLABS_SECRET_KEY || '').trim();
      if (!secretKey) {
        return res.status(503).type('text/plain').send('BITLABS_SECRET_KEY belum dikonfigurasi di environment server.');
      }

      const rawParams: Record<string, unknown> = {
        ...(req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}),
        ...(req.query && typeof req.query === 'object' ? (req.query as Record<string, unknown>) : {})
      };
      const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0]
        .trim();
      const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();

      const providedHash = String(rawParams.hash ?? '').trim();
      const userId = String(rawParams.user_id || rawParams.uid || '').trim().slice(0, 128);
      const txId = String(rawParams.transaction_id || rawParams.tx_id || rawParams.tx || '').trim().slice(0, 180);
      const rawRewardVal = rawParams.reward ?? rawParams.val ?? rawParams.amount;
      const reward = Number.isFinite(Number(rawRewardVal)) ? Math.round(Number(rawRewardVal) * 10000) / 10000 : NaN;
      const amountNum = Number.isFinite(Number(rawParams.amount)) ? Math.round(Number(rawParams.amount) * 10000) / 10000 : reward;
      const payoutNum = Number.isFinite(Number(rawParams.payout)) ? Math.round(Number(rawParams.payout) * 10000) / 10000 : 0;
      const offerId = rawParams.offer_id != null ? String(rawParams.offer_id).trim().slice(0, 128) : null;
      const offerName = String(rawParams.offer_name || 'Survey BitLabs').trim().slice(0, 160) || 'Survey BitLabs';
      const placementId = rawParams.placement_id != null ? String(rawParams.placement_id).trim().slice(0, 128) : null;
      const country = String(rawParams.country || 'ID').trim().toUpperCase().slice(0, 8) || 'ID';
      const typeNorm = String(rawParams.type || rawParams.status || '').trim().toLowerCase();
      const reversalNorm = String(rawParams.reversal ?? '').trim().toLowerCase();
      const isReversal =
        reversalNorm === '1' ||
        reversalNorm === 'true' ||
        reversalNorm === 'yes' ||
        typeNorm === 'reconciliation' ||
        typeNorm === 'reversal' ||
        typeNorm === 'reversed' ||
        typeNorm === 'chargeback';
      const isComplete =
        !isReversal &&
        (typeNorm === '' ||
          typeNorm === 'complete' ||
          typeNorm === 'completed' ||
          typeNorm === '1' ||
          typeNorm === 'true' ||
          typeNorm === 'success' ||
          typeNorm === 'approved');

      const originalUrl = req.originalUrl || req.url || '';
      const qIdx = originalUrl.indexOf('?');
      const cleanedOriginalUrl =
        qIdx === -1
          ? originalUrl
          : (() => {
              const base = originalUrl.slice(0, qIdx);
              const kept = originalUrl
                .slice(qIdx + 1)
                .split('&')
                .filter((part) => part && part.split('=')[0].toLowerCase() !== 'hash');
              return kept.length > 0 ? `${base}?${kept.join('&')}` : base;
            })();
      const urlCandidates: string[] = [];
      if (hostHeader) {
        for (const p of new Set(['https', 'http', protoHeader.toLowerCase()])) {
          urlCandidates.push(`${p}://${hostHeader}${cleanedOriginalUrl}`);
        }
      }
      if (cleanedOriginalUrl) urlCandidates.push(cleanedOriginalUrl);

      const canonicalPayloads = txId && userId ? [`${txId}:${userId}:${rawRewardVal ?? ''}`, `${userId}:${txId}:${rawRewardVal ?? ''}`] : [];
      const cleanProvided = providedHash.trim();
      const providedVariants = [...new Set([cleanProvided, cleanProvided.replace(/ /g, '+')])].filter(Boolean);
      let sigOk = false;
      if (providedVariants.length > 0) {
        for (const payload of new Set([...urlCandidates, ...canonicalPayloads].filter(Boolean))) {
          for (const algo of ['sha1', 'sha256'] as const) {
            const rawDigest = crypto.createHmac(algo, secretKey).update(payload, 'utf8').digest();
            const b64 = rawDigest.toString('base64');
            const b64NoPad = b64.replace(/=+$/g, '');
            const b64Url = b64NoPad.replace(/\+/g, '-').replace(/\//g, '_');
            const hex = rawDigest.toString('hex');
            for (const candidateHash of providedVariants) {
              if (
                [b64, b64NoPad, b64Url].some(
                  (target) =>
                    candidateHash.length === target.length &&
                    crypto.timingSafeEqual(Buffer.from(candidateHash, 'utf8'), Buffer.from(target, 'utf8'))
                ) ||
                (candidateHash.length === hex.length &&
                  crypto.timingSafeEqual(Buffer.from(candidateHash.toLowerCase(), 'utf8'), Buffer.from(hex.toLowerCase(), 'utf8')))
              ) {
                sigOk = true;
                break;
              }
            }
            if (sigOk) break;
          }
          if (sigOk) break;
        }
      }
      if (!sigOk) {
        return res.status(403).type('text/plain').send('Invalid BitLabs signature hash.');
      }
      if (!userId || !txId) {
        return res.status(400).type('text/plain').send('Parameter user_id dan transaction_id wajib diisi.');
      }
      if (!isReversal && !isComplete) {
        return res.status(200).type('text/plain').send('OK');
      }
      if (!Number.isFinite(reward) || reward <= 0) {
        return res.status(400).type('text/plain').send('Parameter reward tidak valid.');
      }
      if (!isDatabaseConfigured()) {
        return res.status(503).type('text/plain').send('DATABASE_URL belum dikonfigurasi di environment server.');
      }

      const nowMs = Date.now();
      const nowDt = new Date(nowMs);
      await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(offerPayouts).where(eq(offerPayouts.txId, txId)).for('update');
        if (!isReversal) {
          if (existing) return;
          const refCode = `ESB-${crypto.createHash('sha256').update(`ESB:${userId}`).digest('hex').slice(0, 6).toUpperCase()}`;
          await tx
            .insert(profiles)
            .values({ uid: userId, email: userId, diamond: 0, gold: 100, currency: 10000, referralCode: refCode, createdAt: nowDt, updatedAt: nowDt })
            .onConflictDoNothing({ target: profiles.uid });
          const [profile] = await tx.select().from(profiles).where(eq(profiles.uid, userId)).for('update');
          if (!profile) throw new Error('Gagal memuat profil player.');
          const prevCurrency = Math.round(Number(profile.currency || 0) * 10000) / 10000;
          const nextCurrency = Math.round((prevCurrency + reward) * 10000) / 10000;
          await tx.update(profiles).set({ currency: nextCurrency, updatedAt: nowDt }).where(eq(profiles.uid, userId));
          const ledgerId = `LDG-${nowMs}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
          await tx.insert(ledger).values({
            id: ledgerId,
            waktu: nowDt,
            userId,
            akun: profile.email || userId,
            jenisTransaksi: 'masuk',
            kategori: 'offer_reward',
            mataUang: 'currency',
            jumlah: reward,
            fee: 0,
            saldoSebelum: prevCurrency,
            saldoSesudah: nextCurrency,
            refId: txId,
            keterangan: `BitLabs Offer: ${offerName}`
          });
          const rawEmail = String(profile.email || '').trim();
          const playerName =
            rawEmail && rawEmail !== userId && !rawEmail.endsWith('@firebase.local')
              ? rawEmail.split('@')[0].slice(0, 64)
              : `Manager-${userId.slice(0, 6)}`;
          const payoutRecordId = `OFF-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          await tx.insert(offerPayouts).values({
            id: payoutRecordId,
            txId,
            userId,
            playerName,
            avatarUrl: null,
            country,
            network: 'BitLabs',
            currency: reward,
            offerId,
            offerName,
            placementId,
            amount: Number.isFinite(amountNum) ? amountNum : reward,
            payout: payoutNum,
            status: 'complete',
            reversed: false,
            createdAt: nowDt,
            reversedAt: null
          });
          return;
        }

        if (existing && existing.reversed) return;
        const [profile] = await tx.select().from(profiles).where(eq(profiles.uid, userId)).for('update');
        if (!profile) return;
        const deductAmount = existing ? Math.round(Number(existing.currency || 0) * 10000) / 10000 : reward;
        const prevCurrency = Math.round(Number(profile.currency || 0) * 10000) / 10000;
        const nextCurrency = Math.round(Math.max(0, prevCurrency - deductAmount) * 10000) / 10000;
        const actualDeducted = Math.round((prevCurrency - nextCurrency) * 10000) / 10000;
        await tx.update(profiles).set({ currency: nextCurrency, updatedAt: nowDt }).where(eq(profiles.uid, userId));
        if (actualDeducted > 0) {
          const ledgerId = `LDG-${nowMs}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
          await tx.insert(ledger).values({
            id: ledgerId,
            waktu: nowDt,
            userId,
            akun: profile.email || userId,
            jenisTransaksi: 'keluar',
            kategori: 'offer_reversal',
            mataUang: 'currency',
            jumlah: actualDeducted,
            fee: 0,
            saldoSebelum: prevCurrency,
            saldoSesudah: nextCurrency,
            refId: txId,
            keterangan: `BitLabs Reversal: ${offerName}`
          });
        }
        if (existing) {
          await tx.update(offerPayouts).set({ reversed: true, status: 'reversed', reversedAt: nowDt }).where(eq(offerPayouts.txId, txId));
        } else {
          const payoutRecordId = `OFF-REV-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          await tx.insert(offerPayouts).values({
            id: payoutRecordId,
            txId,
            userId,
            playerName: `Manager-${userId.slice(0, 6)}`,
            avatarUrl: null,
            country,
            network: 'BitLabs',
            currency: deductAmount,
            offerId,
            offerName,
            placementId,
            amount: Number.isFinite(amountNum) ? amountNum : deductAmount,
            payout: payoutNum,
            status: 'reversed',
            reversed: true,
            createdAt: nowDt,
            reversedAt: nowDt
          });
        }
      });

      return res.status(200).type('text/plain').send('OK');
    } catch (err) {
      const status = Number((err as Partial<HttpError>)?.status) || 500;
      const msg = err instanceof Error ? err.message : 'ERROR';
      return res.status(status).type('text/plain').send(msg);
    }
  };

  app.all(['/api/bitlabs-postback', '/api/postback/bitlabs', '/api/offers/postback/bitlabs'], handleBitlabsCallback);

  app.post('/api/torox-wall', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await createToroxWallSessionForRequest(req, req.authUser!.uid);
      return res.status(200).json({
        success: true,
        ...result
      });
    } catch (err) {
      const httpErr = err as Partial<HttpError> & { status?: number };
      const status = Number(httpErr?.status) || 500;
      const publicError =
        typeof httpErr?.message === 'string' && httpErr.message.trim()
          ? httpErr.message.trim()
          : 'Misi belum bisa dibuka, coba lagi nanti';
      return res.status(status).json({
        success: false,
        error: publicError
      });
    }
  });

  const handleToroxCallback = async (req: Request, res: Response) => {
    try {
      const mergedParams: Record<string, unknown> = {
        ...(req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}),
        ...(req.query && typeof req.query === 'object' ? (req.query as Record<string, unknown>) : {})
      };
      const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0]
        .trim();
      const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();

      await processToroxPostback(
        mergedParams,
        {
          protocol: protoHeader,
          host: hostHeader,
          originalUrl: req.originalUrl || req.url || ''
        },
        req.headers as Record<string, unknown>
      );
      return res.status(200).type('text/plain').send('OK');
    } catch (err) {
      const httpErr = err as Partial<HttpError> & { status?: number };
      const status = Number(httpErr?.status) || 500;
      const msg = err instanceof Error ? err.message : 'ERROR';
      return res.status(status).type('text/plain').send(msg);
    }
  };

  app.all(['/api/torox-postback', '/api/postback/torox', '/api/offers/postback/torox'], handleToroxCallback);
}
