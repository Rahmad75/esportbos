import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

const DEFAULT_FALLBACK_CURRENCY = 10000;
const TOROX_PLACEMENT_ID = 'T7240';

function readCleanDatabaseUrl() {
  const candidates = ['DATABASE_URL', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL', 'SUPABASE_DB_URL'];
  for (const name of candidates) {
    const val = process.env[name];
    if (typeof val === 'string' && val.trim()) {
      return val.trim().replace(/^["']|["']$/g, '');
    }
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (candidates.includes(k.trim().toUpperCase()) && typeof v === 'string' && v.trim()) {
      return v.trim().replace(/^["']|["']$/g, '');
    }
  }
  return '';
}

function parseSupabaseConnection(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
    for (const param of ['sslmode', 'pgbouncer', 'connection_limit', 'pool_timeout', 'connect_timeout', 'schema', 'supa']) {
      parsed.searchParams.delete(param);
    }
    const useSsl = !isLocal && sslMode !== 'disable';
    return {
      connectionString: parsed.toString(),
      ssl: useSsl ? { rejectUnauthorized: false } : false
    };
  } catch {
    const isLocal = rawUrl.includes('localhost') || rawUrl.includes('127.0.0.1');
    return {
      connectionString: rawUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false }
    };
  }
}

function getSqlClient() {
  const cleanUrl = readCleanDatabaseUrl();
  if (!cleanUrl) return null;
  if (!globalThis._toroxPgSql || globalThis._toroxPgSqlUrl !== cleanUrl) {
    const { connectionString, ssl } = parseSupabaseConnection(cleanUrl);
    globalThis._toroxPgSql = postgres(connectionString, {
      prepare: false,
      ssl,
      max: process.env.VERCEL ? 1 : 5,
      idle_timeout: process.env.VERCEL ? 5 : 20,
      connect_timeout: process.env.VERCEL ? 7 : 15
    });
    globalThis._toroxPgSqlUrl = cleanUrl;
  }
  return globalThis._toroxPgSql;
}

function loadStarterBalance() {
  try {
    const cfgPath = path.join(process.cwd(), 'economy.config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const starter = raw?.starterBalance || {};
    return {
      diamonds: Number(starter.diamonds ?? 0),
      gold: Number(starter.gold ?? 100),
      currency: Number(starter.currency ?? DEFAULT_FALLBACK_CURRENCY)
    };
  } catch {
    return { diamonds: 0, gold: 100, currency: DEFAULT_FALLBACK_CURRENCY };
  }
}

function round4(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 10000) / 10000;
}

function timingSafeStringMatch(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function stripSigParamsFromUrl(rawUrl) {
  const qIdx = rawUrl.indexOf('?');
  if (qIdx === -1) return rawUrl;
  const base = rawUrl.slice(0, qIdx);
  const query = rawUrl.slice(qIdx + 1);
  const kept = query.split('&').filter((part) => {
    if (!part) return false;
    const eqIdx = part.indexOf('=');
    const key = (eqIdx === -1 ? part : part.slice(0, eqIdx)).toLowerCase();
    return key !== 'sig' && key !== 'signature' && key !== 'o_sig' && key !== 'hash';
  });
  return kept.length > 0 ? `${base}?${kept.join('&')}` : base;
}

function verifyToroxSignature({ providedSig, providedSecret, secrets, urlCandidates, canonicalStrings, rawPayloads }) {
  const cleanSecret = String(providedSecret || '').trim();
  if (cleanSecret) {
    for (const secret of secrets) {
      if (timingSafeStringMatch(cleanSecret, secret)) {
        return true;
      }
    }
  }

  const cleanProvided = String(providedSig || '').trim();
  if (!cleanProvided) return false;

  const providedVariants = [...new Set([cleanProvided, cleanProvided.replace(/ /g, '+')])];

  for (const secret of secrets) {
    for (const inputStr of canonicalStrings) {
      for (const algo of ['md5', 'sha1', 'sha256']) {
        const digestHex = crypto.createHash(algo).update(inputStr.replace('__SECRET__', secret), 'utf8').digest('hex');
        for (const candidate of providedVariants) {
          if (timingSafeStringMatch(candidate.toLowerCase(), digestHex.toLowerCase())) {
            return true;
          }
        }
      }
    }

    const hmacInputs = [...new Set([...urlCandidates, ...rawPayloads].filter(Boolean))];
    for (const payload of hmacInputs) {
      for (const algo of ['sha1', 'sha256']) {
        const rawDigest = crypto.createHmac(algo, secret).update(payload, 'utf8').digest();
        const b64 = rawDigest.toString('base64');
        const b64NoPad = b64.replace(/=+$/g, '');
        const b64Url = b64NoPad.replace(/\+/g, '-').replace(/\//g, '_');
        const hex = rawDigest.toString('hex');
        for (const candidate of providedVariants) {
          if (
            timingSafeStringMatch(candidate, b64) ||
            timingSafeStringMatch(candidate, b64NoPad) ||
            timingSafeStringMatch(candidate, b64Url) ||
            timingSafeStringMatch(candidate.toLowerCase(), hex.toLowerCase())
          ) {
            return true;
          }
        }
      }
    }
  }

  return false;
}

function generateReferralCodeForUid(uid) {
  const hash = crypto.createHash('sha256').update(`ESB:${uid}`).digest('hex').slice(0, 6).toUpperCase();
  return `ESB-${hash}`;
}

async function ensureOffersTable(sql) {
  await sql`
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
  `;
}

export async function processToroxPostback(rawParams, urlInfo = {}, headers = {}) {
  const toroxSecret = String(process.env.TOROX_SECRET_KEY || process.env.TOROX_POSTBACK_SECRET || '').trim();
  const toroxAppToken = String(process.env.TOROX_APP_TOKEN || '').trim();
  const secrets = [...new Set([toroxSecret, toroxAppToken].filter(Boolean))];

  if (secrets.length === 0) {
    const err = new Error('TOROX_APP_TOKEN belum dikonfigurasi di environment server.');
    err.status = 503;
    throw err;
  }

  const sql = getSqlClient();
  if (!sql) {
    const err = new Error('DATABASE_URL belum dikonfigurasi di environment server.');
    err.status = 503;
    throw err;
  }

  const userId = String(rawParams.user_id || rawParams.uid || rawParams.subid || rawParams.userId || '')
    .trim()
    .slice(0, 128);
  const txId = String(
    rawParams.transaction_id ||
      rawParams.tx_id ||
      rawParams.trans_id ||
      rawParams.oid ||
      rawParams.id ||
      rawParams.tx ||
      ''
  )
    .trim()
    .slice(0, 180);

  const rawAmountVal =
    rawParams.amount ?? rawParams.currency_amount ?? rawParams.reward ?? rawParams.payout_currency;
  // Rate 30000 Currency = 1 USD dan pembagian 70/30 sudah dihitung Torox; amount langsung dipakai utuh.
  const amount = Number.isFinite(Number(rawAmountVal)) ? round4(Number(rawAmountVal)) : NaN;
  const payoutUsd = Number.isFinite(Number(rawParams.payout)) ? round4(Number(rawParams.payout)) : 0;
  const offerId = rawParams.offer_id != null ? String(rawParams.offer_id).trim().slice(0, 128) : null;
  const offerName = String(rawParams.offer_name || 'Misi Torox').trim().slice(0, 160) || 'Misi Torox';
  const placementId = String(rawParams.placement_id || TOROX_PLACEMENT_ID).trim().slice(0, 128) || TOROX_PLACEMENT_ID;
  const country = String(rawParams.country || 'ID').trim().toUpperCase().slice(0, 8) || 'ID';

  const statusNorm = String(rawParams.status ?? rawParams.type ?? '').trim().toLowerCase();
  const reversalNorm = String(rawParams.reversal ?? '').trim().toLowerCase();
  const isReversal =
    reversalNorm === '1' ||
    reversalNorm === 'true' ||
    reversalNorm === 'yes' ||
    statusNorm === '-1' ||
    statusNorm === '0' ||
    statusNorm === 'reversal' ||
    statusNorm === 'reversed' ||
    statusNorm === 'reconciliation' ||
    statusNorm === 'chargeback' ||
    statusNorm === 'rejected';
  const isComplete =
    !isReversal &&
    (statusNorm === '' ||
      statusNorm === '1' ||
      statusNorm === 'true' ||
      statusNorm === 'complete' ||
      statusNorm === 'completed' ||
      statusNorm === 'approved' ||
      statusNorm === 'success');

  const providedSig =
    rawParams.sig ??
    rawParams.signature ??
    rawParams.o_sig ??
    rawParams.hash ??
    headers['x-torox-signature'] ??
    headers['x-signature'] ??
    '';

  const authHeader = String(headers.authorization || '').trim();
  const bearerSecret = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const providedSecret =
    rawParams.secret ??
    rawParams.token ??
    headers['x-torox-secret'] ??
    bearerSecret ??
    '';

  const cleanedOriginalUrl = stripSigParamsFromUrl(String(urlInfo?.originalUrl || ''));
  const cleanHost = String(urlInfo?.host || '').trim();
  const protoSet = new Set(['https', 'http', String(urlInfo?.protocol || 'https').toLowerCase()]);
  const urlCandidates = [];
  if (cleanHost) {
    for (const p of protoSet) {
      urlCandidates.push(`${p}://${cleanHost}${cleanedOriginalUrl}`);
    }
  }
  if (cleanedOriginalUrl) {
    urlCandidates.push(cleanedOriginalUrl);
  }

  const rawAmountStr = rawAmountVal != null ? String(rawAmountVal) : '';
  const canonicalStrings =
    txId && userId
      ? [
          `${txId}-${userId}-__SECRET__`,
          `${userId}-${txId}-__SECRET__`,
          `${txId}${userId}__SECRET__`,
          `${userId}${txId}__SECRET__`,
          `${txId}:${userId}:__SECRET__`,
          `${userId}:${txId}:__SECRET__`,
          `${txId}:${userId}:${rawAmountStr}:__SECRET__`,
          `${userId}:${txId}:${rawAmountStr}:__SECRET__`,
          `${oidOrTx(rawParams, txId)}-${userId}-__SECRET__`
        ]
      : [];

  const rawPayloads =
    txId && userId
      ? [
          `${txId}:${userId}:${rawAmountStr}`,
          `${userId}:${txId}:${rawAmountStr}`,
          `${txId}-${userId}`,
          `${userId}-${txId}`
        ]
      : [];

  const sigOk = verifyToroxSignature({
    providedSig,
    providedSecret,
    secrets,
    urlCandidates,
    canonicalStrings,
    rawPayloads
  });
  if (!sigOk) {
    const err = new Error('Invalid Torox signature.');
    err.status = 403;
    throw err;
  }

  if (!userId || !/^[a-zA-Z0-9_-]{1,128}$/.test(userId) || !txId) {
    const err = new Error('Parameter user_id dan transaction_id wajib diisi.');
    err.status = 400;
    throw err;
  }

  if (!isReversal && !isComplete) {
    return { status: 'ignored', txId, userId, amount: 0 };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    const err = new Error('Parameter amount tidak valid.');
    err.status = 400;
    throw err;
  }

  await ensureOffersTable(sql);

  const starter = loadStarterBalance();
  const nowMs = Date.now();
  const nowDt = new Date(nowMs);
  const referralCode = generateReferralCodeForUid(userId);
  const toroxTxKey = `TOROX:${txId}`;

  return sql.begin(async (tx) => {
    const existingRows = await tx`
      SELECT id, tx_id, user_id, currency, reversed
      FROM offer_payouts
      WHERE tx_id = ${toroxTxKey} OR tx_id = ${txId}
      FOR UPDATE
    `;
    const existing = existingRows[0] || null;

    if (!isReversal) {
      if (existing) {
        return { status: 'duplicate', txId, userId, amount: round4(existing.currency) };
      }

      await tx`
        INSERT INTO profiles (uid, email, diamond, gold, currency, referral_code, created_at, updated_at)
        VALUES (${userId}, ${userId}, ${starter.diamonds}, ${starter.gold}, ${starter.currency}, ${referralCode}, ${nowDt}, ${nowDt})
        ON CONFLICT (uid) DO NOTHING
      `;

      const profileRows = await tx`
        SELECT uid, email, currency, security
        FROM profiles
        WHERE uid = ${userId}
        FOR UPDATE
      `;
      const profile = profileRows[0];
      if (!profile) {
        const err = new Error('Gagal memuat profil player.');
        err.status = 500;
        throw err;
      }

      const secObj = profile.security && typeof profile.security === 'object' ? profile.security : {};
      if (secObj.isTestAccount || secObj.isBlocked) {
        return { status: 'ignored_test_or_blocked', txId, userId, amount: 0 };
      }

      const prevCurrency = round4(profile.currency);
      const nextCurrency = round4(prevCurrency + amount);

      await tx`
        UPDATE profiles
        SET currency = ${nextCurrency}, updated_at = ${nowDt}
        WHERE uid = ${userId}
      `;

      const ledgerId = `LDG-${nowMs}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const keterangan = `Torox Misi: ${offerName} (${placementId})`;
      await tx`
        INSERT INTO ledger (
          id, waktu, user_id, akun, jenis_transaksi, kategori, mata_uang,
          jumlah, fee, saldo_sebelum, saldo_sesudah, ref_id, keterangan
        ) VALUES (
          ${ledgerId}, ${nowDt}, ${userId}, ${profile.email || userId}, 'masuk', 'offer_reward', 'currency',
          ${amount}, 0, ${prevCurrency}, ${nextCurrency}, ${toroxTxKey}, ${keterangan}
        )
      `;

      const rawEmail = String(profile.email || '').trim();
      const playerName =
        rawEmail && rawEmail !== userId && !rawEmail.endsWith('@firebase.local')
          ? rawEmail.split('@')[0].slice(0, 64)
          : `Manager-${userId.slice(0, 6)}`;

      const payoutRecordId = `OFF-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      await tx`
        INSERT INTO offer_payouts (
          id, tx_id, user_id, player_name, avatar_url, country, network,
          currency, offer_id, offer_name, placement_id, amount, payout,
          status, reversed, created_at, reversed_at
        ) VALUES (
          ${payoutRecordId}, ${toroxTxKey}, ${userId}, ${playerName}, ${null}, ${country}, 'Torox',
          ${amount}, ${offerId}, ${offerName}, ${placementId}, ${amount}, ${payoutUsd},
          'complete', false, ${nowDt}, ${null}
        )
      `;

      return { status: 'credited', txId, userId, amount, nextCurrency };
    }

    if (existing && existing.reversed) {
      return { status: 'already_reversed', txId, userId, amount: round4(existing.currency) };
    }

    const profileRows = await tx`
      SELECT uid, email, currency
      FROM profiles
      WHERE uid = ${userId}
      FOR UPDATE
    `;
    const profile = profileRows[0];
    if (!profile) {
      return { status: 'ignored', txId, userId, amount: 0 };
    }

    const deductAmount = existing ? round4(existing.currency) : amount;
    const prevCurrency = round4(profile.currency);
    const nextCurrency = round4(Math.max(0, prevCurrency - deductAmount));
    const actualDeducted = round4(prevCurrency - nextCurrency);

    await tx`
      UPDATE profiles
      SET currency = ${nextCurrency}, updated_at = ${nowDt}
      WHERE uid = ${userId}
    `;

    if (actualDeducted > 0) {
      const ledgerId = `LDG-${nowMs}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const keterangan = `Torox Reversal: ${offerName} (${placementId})`;
      await tx`
        INSERT INTO ledger (
          id, waktu, user_id, akun, jenis_transaksi, kategori, mata_uang,
          jumlah, fee, saldo_sebelum, saldo_sesudah, ref_id, keterangan
        ) VALUES (
          ${ledgerId}, ${nowDt}, ${userId}, ${profile.email || userId}, 'keluar', 'offer_reversal', 'currency',
          ${actualDeducted}, 0, ${prevCurrency}, ${nextCurrency}, ${toroxTxKey}, ${keterangan}
        )
      `;
    }

    if (existing) {
      await tx`
        UPDATE offer_payouts
        SET reversed = true, status = 'reversed', reversed_at = ${nowDt}
        WHERE tx_id = ${existing.tx_id}
      `;
    } else {
      const payoutRecordId = `OFF-REV-${nowMs}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      await tx`
        INSERT INTO offer_payouts (
          id, tx_id, user_id, player_name, avatar_url, country, network,
          currency, offer_id, offer_name, placement_id, amount, payout,
          status, reversed, created_at, reversed_at
        ) VALUES (
          ${payoutRecordId}, ${toroxTxKey}, ${userId}, ${`Manager-${userId.slice(0, 6)}`}, ${null}, ${country}, 'Torox',
          ${deductAmount}, ${offerId}, ${offerName}, ${placementId}, ${deductAmount}, ${payoutUsd},
          'reversed', true, ${nowDt}, ${nowDt}
        )
      `;
    }

    return { status: 'reversed', txId, userId, amount: actualDeducted, nextCurrency };
  });
}

function oidOrTx(rawParams, txId) {
  return rawParams.oid != null ? String(rawParams.oid).trim() : txId;
}

export default async function handler(req, res) {
  try {
    const mergedParams = {
      ...(req.body && typeof req.body === 'object' ? req.body : {}),
      ...(req.query && typeof req.query === 'object' ? req.query : {})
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
      req.headers || {}
    );

    res.status(200);
    if (typeof res.type === 'function') res.type('text/plain');
    else res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.send('OK');
  } catch (err) {
    const status = Number(err?.status) || 500;
    res.status(status);
    if (typeof res.type === 'function') res.type('text/plain');
    else res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.send(err?.message || 'ERROR');
  }
}
