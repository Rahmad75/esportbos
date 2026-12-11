import fs from 'node:fs';
import path from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import postgres from 'postgres';

export const TOROX_PLACEMENT_ID = 'T7240';
export const TOROX_SESSION_API_URL = 'https://api.wall.torox.io/partner/session';
const GENERIC_WALL_ERROR = 'Misi belum bisa dibuka, coba lagi nanti';

const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
);

let cachedJwks = null;
let cachedFirebaseProjectId = null;

function getFirebaseProjectId() {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (typeof raw?.projectId === 'string' && raw.projectId.trim()) {
      cachedFirebaseProjectId = raw.projectId.trim();
      return cachedFirebaseProjectId;
    }
  } catch {
    // fallback below
  }
  return '';
}

function getFirebaseJwks() {
  if (!cachedJwks) {
    cachedJwks = createRemoteJWKSet(FIREBASE_JWKS_URL);
  }
  return cachedJwks;
}

async function verifyBearerFirebaseUid(req) {
  const authHeader = String(req.headers?.authorization || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    const err = new Error('Silakan login terlebih dahulu.');
    err.status = 401;
    throw err;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    const err = new Error('Silakan login terlebih dahulu.');
    err.status = 401;
    throw err;
  }

  const projectId = getFirebaseProjectId();
  if (!projectId) {
    const err = new Error(GENERIC_WALL_ERROR);
    err.status = 500;
    throw err;
  }

  try {
    const { payload } = await jwtVerify(idToken, getFirebaseJwks(), {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId
    });
    const uid = typeof payload?.sub === 'string' ? payload.sub.trim() : '';
    if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
      const err = new Error('Sesi login tidak valid.');
      err.status = 401;
      throw err;
    }
    return uid;
  } catch (err) {
    if (err?.status) throw err;
    const authErr = new Error('Sesi login kedaluwarsa. Silakan login ulang.');
    authErr.status = 401;
    throw authErr;
  }
}

function readCleanDatabaseUrl() {
  const candidates = ['DATABASE_URL', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL', 'SUPABASE_DB_URL'];
  for (const name of candidates) {
    const val = process.env[name];
    if (typeof val === 'string' && val.trim()) {
      return val.trim().replace(/^["']|["']$/g, '');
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

async function assertUserAllowedForOfferwall(uid) {
  const sql = getSqlClient();
  if (!sql) return;
  try {
    const rows = await sql`
      SELECT security
      FROM profiles
      WHERE uid = ${uid}
      LIMIT 1
    `;
    const sec = rows[0]?.security && typeof rows[0].security === 'object' ? rows[0].security : {};
    if (sec.isBlocked) {
      const err = new Error('Akun Anda telah diblokir oleh Admin.');
      err.status = 403;
      throw err;
    }
    if (sec.isTestAccount) {
      const err = new Error('Akun Test tidak bisa mengerjakan Offerwall.');
      err.status = 403;
      throw err;
    }
  } catch (err) {
    if (err?.status) throw err;
    // Non-blocking if profiles table is not yet initialized
  }
}

function extractSafeWallUrl(payload) {
  const raw =
    payload?.wall_url ||
    payload?.wallUrl ||
    payload?.data?.wall_url ||
    payload?.data?.wallUrl ||
    payload?.url ||
    '';
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function sanitizeToroxErrorText(rawText, toroxToken) {
  let msg = String(rawText || '').trim();
  if (!msg) return '';
  if (toroxToken) {
    msg = msg.split(toroxToken).join('[REDACTED]');
    const encodedToken = encodeURIComponent(toroxToken);
    if (encodedToken && encodedToken !== toroxToken) {
      msg = msg.split(encodedToken).join('[REDACTED]');
    }
  }
  msg = msg.replace(/([?&]token=)[^&\s"']+/gi, '$1[REDACTED]');
  return msg.slice(0, 400);
}

function extractUpstreamErrorMessage(rawText, parsedJson, toroxToken) {
  const candidate =
    parsedJson?.message ||
    parsedJson?.error ||
    parsedJson?.detail ||
    parsedJson?.msg ||
    (Array.isArray(parsedJson?.errors) ? parsedJson.errors.map((e) => e?.message || e).join('; ') : '') ||
    rawText ||
    '';
  return sanitizeToroxErrorText(candidate, toroxToken);
}

async function requestToroxSession(uid, toroxToken) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  const targetUrl = new URL(TOROX_SESSION_API_URL);
  targetUrl.searchParams.set('placement_id', TOROX_PLACEMENT_ID);
  targetUrl.searchParams.set('token', toroxToken);

  try {
    const res = await fetch(targetUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ uid }),
      signal: controller.signal
    });

    const rawBody = await res.text();
    let data = null;
    try {
      data = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      data = null;
    }

    if (!res.ok) {
      const upstreamMsg = extractUpstreamErrorMessage(rawBody, data, toroxToken) || res.statusText || 'Request ditolak Torox';
      console.error(`[Torox] Upstream HTTP ${res.status}: ${upstreamMsg}`);
      const err = new Error(`Torox Error (${res.status}): ${upstreamMsg}`);
      err.status = 502;
      throw err;
    }

    const wallUrl = extractSafeWallUrl(data);
    if (!wallUrl) {
      const upstreamMsg = extractUpstreamErrorMessage(rawBody, data, toroxToken) || 'wall_url tidak ditemukan di respons Torox';
      console.error(`[Torox] Invalid response (${res.status}): ${upstreamMsg}`);
      const err = new Error(`Torox Error (${res.status}): ${upstreamMsg}`);
      err.status = 502;
      throw err;
    }

    return wallUrl;
  } catch (err) {
    if (err?.status) throw err;
    const rawMsg = err?.name === 'AbortError' ? 'Koneksi ke Torox timeout (10 detik)' : (err?.message || 'Gagal menghubungi server Torox');
    const safeMsg = sanitizeToroxErrorText(rawMsg, toroxToken) || 'Gagal menghubungi server Torox';
    console.error(`[Torox] Session fetch error: ${safeMsg}`);
    const wrapped = new Error(`Torox Error: ${safeMsg}`);
    wrapped.status = 502;
    throw wrapped;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function createToroxWallSessionForRequest(req, verifiedUid = '') {
  const uid = verifiedUid && /^[a-zA-Z0-9_-]{1,128}$/.test(verifiedUid)
    ? verifiedUid
    : await verifyBearerFirebaseUid(req);

  await assertUserAllowedForOfferwall(uid);

  const toroxToken = String(process.env.TOROX_APP_TOKEN || '').trim();
  if (!toroxToken) {
    console.error('[Torox] TOROX_APP_TOKEN belum terpasang di Environment Variables Vercel');
    const err = new Error('Token Torox belum terpasang di Vercel');
    err.status = 503;
    throw err;
  }

  const wallUrl = await requestToroxSession(uid, toroxToken);

  return {
    placement_id: TOROX_PLACEMENT_ID,
    wall_url: wallUrl
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: GENERIC_WALL_ERROR
    });
  }

  try {
    const result = await createToroxWallSessionForRequest(req);
    return res.status(200).json({
      success: true,
      ...result
    });
  } catch (err) {
    const status = Number(err?.status) || 500;
    const publicError =
      typeof err?.message === 'string' && err.message.trim()
        ? err.message.trim()
        : GENERIC_WALL_ERROR;
    return res.status(status).json({
      success: false,
      error: publicError
    });
  }
}
