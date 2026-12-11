import { signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  auth,
  db,
  FALLBACK_AVATAR_URL,
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam,
  getSafeUserAvatarUrl,
  withFirestoreRetry
} from './firebase-config.js';
import { apiFetch } from './api-config.js';

let THEOREMREACH_APP_ID = '';
let currentFirebaseUser = null;
let currentUid = '';
let isTestAccount = false;
let isBlockedAccount = false;
const TEST_ACCOUNT_OFFERWALL_MSG = 'Akun Test tidak bisa mengerjakan Offerwall.';

function handleLogout() {
  signOut(auth).then(() => {
    window.location.href = 'index.html';
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumber(val) {
  return Math.round(Number(val || 0)).toLocaleString('en-US');
}

function showNotice(message, type = 'warn') {
  const el = document.getElementById('offersNotice');
  if (!el) return;
  el.textContent = message;
  el.className = `offers-inline-notice show ${type}`;
}

function countryToFlag(countryCode) {
  const raw = String(countryCode || '').trim();
  if (!raw) return '';
  if (!/^[a-zA-Z]{2}$/.test(raw)) return raw.slice(0, 4);
  const code = raw.toUpperCase();
  return String.fromCodePoint(...code.split('').map((ch) => 127397 + ch.charCodeAt(0)));
}

function toTimestampMs(val) {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  const ms = new Date(val).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function formatRelativeTime(ms) {
  if (!ms) return '-';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function buildTheoremReachUrl(appId, uid) {
  const cleanAppId = String(appId || '').trim();
  const cleanUid = String(uid || '').trim();
  if (!cleanAppId || !cleanUid) return '';
  return `https://theoremreach.com/respondent_entry/direct?api_key=${encodeURIComponent(cleanAppId)}&user_id=${encodeURIComponent(cleanUid)}`;
}

function configureTheoremReachButton() {
  const btn = document.getElementById('openTheoremReachBtn');
  const cpxBtn = document.getElementById('openCpxResearchBtn');
  const toroxBtn = document.getElementById('openToroxWallBtn');
  if (isTestAccount || isBlockedAccount) {
    if (btn) {
      btn.setAttribute('href', '#');
      btn.classList.add('is-disabled');
    }
    if (cpxBtn) {
      cpxBtn.classList.add('is-disabled');
    }
    if (toroxBtn) {
      toroxBtn.classList.add('is-disabled');
    }
    return;
  }
  if (toroxBtn) {
    toroxBtn.classList.remove('is-disabled');
  }
  if (!btn) return;

  const surveyUrl = buildTheoremReachUrl(THEOREMREACH_APP_ID, currentUid);
  if (surveyUrl) {
    btn.setAttribute('href', surveyUrl);
    btn.classList.remove('is-disabled');
  } else {
    btn.setAttribute('href', '#');
    btn.classList.add('is-disabled');
  }
}

async function fetchOffersConfig() {
  try {
    const res = await apiFetch('/api/offers/config', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    THEOREMREACH_APP_ID = String(data?.THEOREMREACH_APP_ID || '').trim();
    configureTheoremReachButton();
  } catch (err) {
    console.warn('Unable to load offers config:', err);
  }
}

async function fetchFirestorePayouts() {
  try {
    const q = query(
      collection(db, 'offer_payouts'),
      orderBy('createdAt', 'desc'),
      limit(10)
    );
    const snap = await withFirestoreRetry(() => getDocs(q), 2, 700);
    return snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        txId: String(data.txId || d.id),
        userId: String(data.userId || ''),
        playerName: String(data.playerName || 'Manager'),
        avatarUrl: data.avatarUrl || null,
        country: String(data.country || ''),
        network: String(data.network || 'TheoremReach'),
        currency: Number(data.currency || 0),
        reversed: Boolean(data.reversed),
        createdAtMs: toTimestampMs(data.createdAt)
      };
    });
  } catch (err) {
    console.warn('Firestore offer_payouts read skipped/fallback:', err?.message || err);
    return [];
  }
}

async function fetchBackendPayouts(user) {
  try {
    const headers = {};
    if (user && typeof user.getIdToken === 'function') {
      const token = await user.getIdToken().catch(() => '');
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const res = await apiFetch('/api/offers/payouts', {
      method: 'GET',
      headers,
      cache: 'no-store'
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.warn('Backend /api/offers/payouts read failed:', err?.message || err);
    return null;
  }
}

function mergePayoutRows(firestoreRows, backendRows) {
  const byTx = new Map();
  for (const row of [...(firestoreRows || []), ...(backendRows || [])]) {
    if (!row || row.reversed) continue;
    const key = String(row.txId || row.id || '').trim();
    if (!key) continue;
    const createdAtMs = row.createdAtMs || toTimestampMs(row.createdAt);
    const existing = byTx.get(key);
    if (!existing) {
      byTx.set(key, {
        ...row,
        txId: key,
        createdAtMs
      });
    } else {
      byTx.set(key, {
        ...existing,
        ...row,
        playerName: row.playerName || existing.playerName,
        avatarUrl: row.avatarUrl || existing.avatarUrl,
        country: row.country || existing.country,
        createdAtMs: createdAtMs || existing.createdAtMs
      });
    }
  }
  return Array.from(byTx.values())
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 10);
}

function renderLatestPayouts(rows) {
  const tbody = document.getElementById('latestPayoutsBody');
  if (!tbody) return;

  if (!rows || rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="offers-empty-state">No payouts yet.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map((row) => {
    const name = row.playerName || 'Manager';
    const avatarSrc = getSafeUserAvatarUrl(
      { id: row.userId || name, avatar_url: row.avatarUrl || null },
      name
    );
    const flag = countryToFlag(row.country);
    const flagHtml = flag ? `<span class="offers-flag" title="${escapeHtml(row.country)}">${escapeHtml(flag)}</span>` : '';

    return `
      <tr>
        <td>
          <div class="offers-player-cell">
            <img
              src="${escapeHtml(avatarSrc)}"
              alt="${escapeHtml(name)}"
              class="offers-player-avatar"
              onerror="this.onerror=null;this.src='${escapeHtml(FALLBACK_AVATAR_URL)}';"
            >
            ${flagHtml}
            <span class="offers-player-name">${escapeHtml(name)}</span>
          </div>
        </td>
        <td>${escapeHtml(row.network || 'TheoremReach')}</td>
        <td class="offers-num-col">+${formatNumber(row.currency)} Currency</td>
        <td style="text-align:right;color:#222222;">${escapeHtml(formatRelativeTime(row.createdAtMs))}</td>
      </tr>
    `;
  }).join('');
}

async function syncPlayerMeta(user, profile) {
  if (!user || !profile) return;
  try {
    const token = await user.getIdToken();
    const playerName = profile.username || (user.email ? user.email.split('@')[0] : 'Manager');
    const avatarUrl = getSafeUserAvatarUrl(profile, playerName);
    await apiFetch('/api/offers/sync-player', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        playerName,
        avatarUrl,
        country: profile.country || 'ID'
      })
    });
  } catch (_) {
    // Non-blocking metadata sync
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const openBtn = document.getElementById('openTheoremReachBtn');
  if (openBtn) {
    openBtn.addEventListener('click', (e) => {
      if (isTestAccount) {
        e.preventDefault();
        showNotice(TEST_ACCOUNT_OFFERWALL_MSG, 'error');
        return;
      }
      if (isBlockedAccount) {
        e.preventDefault();
        showNotice('Akun Anda telah diblokir oleh Admin.', 'error');
        return;
      }
      if (!currentUid) {
        e.preventDefault();
        showNotice('Please log in at index.html first to open TheoremReach surveys.', 'warn');
        return;
      }
      if (!THEOREMREACH_APP_ID) {
        e.preventDefault();
        showNotice('TheoremReach surveys are being configured. Please check back shortly.', 'warn');
      }
    });
  }

  const toroxBtn = document.getElementById('openToroxWallBtn');
  if (toroxBtn) {
    toroxBtn.addEventListener('click', async () => {
      if (isTestAccount) {
        showNotice(TEST_ACCOUNT_OFFERWALL_MSG, 'error');
        return;
      }
      if (isBlockedAccount) {
        showNotice('Akun Anda telah diblokir oleh Admin.', 'error');
        return;
      }

      let activeUser = currentFirebaseUser || auth.currentUser;
      if (!activeUser) {
        activeUser = await getCurrentUserOnce().catch(() => null);
        if (activeUser) {
          currentFirebaseUser = activeUser;
          currentUid = activeUser.uid;
        }
      }
      if (!activeUser) {
        showNotice('Silakan login terlebih dahulu sebelum membuka Misi / Earn Currency.', 'warn');
        const noticeEl = document.getElementById('offersNotice');
        if (noticeEl) noticeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
      }

      const originalText = toroxBtn.textContent;
      toroxBtn.disabled = true;
      toroxBtn.textContent = 'Memuat Misi...';

      try {
        const token = await activeUser.getIdToken();
        const res = await apiFetch('/api/torox-wall', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({})
        });

        let data = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }

        const wallUrl = typeof data?.wall_url === 'string' ? data.wall_url.trim() : '';
        let safeUrl = '';
        if (res.ok && data?.success && wallUrl) {
          try {
            const parsed = new URL(wallUrl);
            if (parsed.protocol === 'https:') {
              safeUrl = parsed.toString();
            }
          } catch {
            safeUrl = '';
          }
        }

        if (!safeUrl) {
          const errMsg =
            typeof data?.error === 'string' && data.error.trim()
              ? data.error.trim()
              : 'Misi belum bisa dibuka, coba lagi nanti';
          showNotice(errMsg, 'error');
          document.getElementById('offersNotice')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          return;
        }

        const section = document.getElementById('toroxIframeSection');
        const container = document.getElementById('toroxIframeContainer');
        const newTabLink = document.getElementById('toroxNewTabLink');
        if (newTabLink) {
          newTabLink.setAttribute('href', safeUrl);
        }

        if (section && container) {
          const iframe = document.createElement('iframe');
          iframe.setAttribute('width', '100%');
          iframe.setAttribute('frameBorder', '0');
          iframe.setAttribute('height', '800px');
          iframe.title = 'Torox - Misi / Earn Currency';
          iframe.style.width = '100%';
          iframe.style.height = '800px';
          iframe.style.border = '0';
          iframe.style.display = 'block';
          iframe.src = safeUrl;

          container.innerHTML = '';
          container.appendChild(iframe);
          section.style.display = 'block';
          section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } catch {
        showNotice('Misi belum bisa dibuka, coba lagi nanti', 'error');
        document.getElementById('offersNotice')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } finally {
        toroxBtn.disabled = false;
        toroxBtn.textContent = originalText || 'Misi / Earn Currency';
      }
    });
  }

  const closeToroxBtn = document.getElementById('closeToroxIframeBtn');
  if (closeToroxBtn) {
    closeToroxBtn.addEventListener('click', () => {
      const section = document.getElementById('toroxIframeSection');
      const container = document.getElementById('toroxIframeContainer');
      if (container) container.innerHTML = '';
      if (section) section.style.display = 'none';
    });
  }

  try {
    const [user] = await Promise.all([
      getCurrentUserOnce(),
      fetchOffersConfig()
    ]);

    let profile = null;
    if (user) {
      currentFirebaseUser = user;
      currentUid = user.uid;
      configureTheoremReachButton();

      profile = await getOrCreateProfile(user);
      isTestAccount = profile?.is_test === true;
      isBlockedAccount = profile?.is_blocked === true;
      window.__ESPORTBOS_IS_TEST_ACCOUNT__ = isTestAccount;
      window.__ESPORTBOS_IS_BLOCKED_ACCOUNT__ = isBlockedAccount;
      configureTheoremReachButton();
      if (isTestAccount) {
        showNotice(TEST_ACCOUNT_OFFERWALL_MSG, 'error');
      } else if (isBlockedAccount) {
        showNotice('Akun Anda telah diblokir oleh Admin.', 'error');
      }
      if (profile) {
        const username = profile.username || user.email?.split('@')[0] || 'Manager';
        const userNameEl = document.getElementById('userName');
        if (userNameEl) userNameEl.textContent = username;

        const navAvatar = document.getElementById('navAvatar');
        if (navAvatar) {
          navAvatar.onerror = () => {
            navAvatar.onerror = null;
            navAvatar.src = FALLBACK_AVATAR_URL;
          };
          navAvatar.src = getSafeUserAvatarUrl(profile, username);
        }

        const dEl = document.getElementById('diamondBalance');
        const gEl = document.getElementById('goldBalance');
        const cEl = document.getElementById('currencyBalance');
        if (dEl) dEl.textContent = formatNumber(profile.diamonds || 0);
        if (gEl) gEl.textContent = formatNumber(profile.gold || 0);
        if (cEl) cEl.textContent = formatNumber(profile.currency || 0);
      }

      const team = await getOrCreateTeam(user, profile?.club_name);
      if (team) {
        const clubNameEl = document.getElementById('clubName');
        const clubRankEl = document.getElementById('clubRank');
        const popTextEl = document.getElementById('popularityText');
        const popBarEl = document.getElementById('popularityBar');
        const moralTextEl = document.getElementById('moralText');
        const moralBarEl = document.getElementById('moralBar');

        if (clubNameEl) clubNameEl.textContent = team.team_name || 'My Club';
        if (clubRankEl) clubRankEl.textContent = `${team.wins || 0}W-${team.draws || 0}D-${team.losses || 0}L`;
        if (popTextEl) popTextEl.textContent = `Popularitas Klub: ${team.popularity || 0}%`;
        if (popBarEl) popBarEl.style.width = `${team.popularity || 0}%`;
        if (moralTextEl) moralTextEl.textContent = `Moral Tim: ${team.moral || 0}%`;
        if (moralBarEl) moralBarEl.style.width = `${team.moral || 0}%`;
      }

      await syncPlayerMeta(user, profile);
    } else {
      const userNameEl = document.getElementById('userName');
      if (userNameEl) userNameEl.textContent = 'Guest';
      configureTheoremReachButton();
    }

    const [fsRows, backendData] = await Promise.all([
      user ? fetchFirestorePayouts() : Promise.resolve([]),
      fetchBackendPayouts(user)
    ]);

    const myStats = backendData?.myStats?.TheoremReach;
    const countEl = document.getElementById('theoremReachOffersCount');
    const payoutEl = document.getElementById('theoremReachTotalPayout');
    if (myStats) {
      if (countEl) countEl.textContent = formatNumber(myStats.offersCompleted || 0);
      if (payoutEl) payoutEl.textContent = formatNumber(myStats.totalCurrencyPayout || 0);
    }

    const myToroxStats = backendData?.myStats?.Torox;
    const toroxCountEl = document.getElementById('toroxOffersCount');
    const toroxPayoutEl = document.getElementById('toroxTotalPayout');
    if (myToroxStats) {
      if (toroxCountEl) toroxCountEl.textContent = formatNumber(myToroxStats.offersCompleted || 0);
      if (toroxPayoutEl) toroxPayoutEl.textContent = formatNumber(myToroxStats.totalCurrencyPayout || 0);
    }

    const mergedRows = mergePayoutRows(fsRows, backendData?.latestPayouts || []);
    renderLatestPayouts(mergedRows);
  } catch (err) {
    console.error('Offers page init error:', err);
    renderLatestPayouts([]);
  }
});

window.handleLogout = handleLogout;
