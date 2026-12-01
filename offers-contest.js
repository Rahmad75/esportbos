import { signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection,
  getDocs,
  query,
  Timestamp,
  where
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

function getCurrentContestPeriod(nowMs = Date.now()) {
  const dt = new Date(nowMs);
  const year = dt.getUTCFullYear();
  const month = dt.getUTCMonth();
  const day = dt.getUTCDate();

  if (day <= 14) {
    const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 15, 0, 0, 0, 0));
    const displayEnd = new Date(end.getTime() - 1);
    return { start, end, displayEnd };
  }

  const start = new Date(Date.UTC(year, month, 15, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0));
  const displayEnd = new Date(end.getTime() - 1);
  return { start, end, displayEnd };
}

function formatPeriodDate(dt) {
  return dt.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

async function fetchFirestoreContestRows(period) {
  try {
    const q = query(
      collection(db, 'offer_payouts'),
      where('createdAt', '>=', Timestamp.fromDate(period.start)),
      where('createdAt', '<', Timestamp.fromDate(period.end))
    );
    const snap = await withFirestoreRetry(() => getDocs(q), 2, 700);
    return snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        txId: String(data.txId || d.id),
        userId: String(data.userId || ''),
        playerName: String(data.playerName || 'Manager'),
        avatarUrl: data.avatarUrl || null,
        country: String(data.country || ''),
        currency: Number(data.currency || 0),
        reversed: Boolean(data.reversed),
        createdAtMs: toTimestampMs(data.createdAt)
      };
    });
  } catch (err) {
    console.warn('Firestore contest offer_payouts read skipped/fallback:', err?.message || err);
    return [];
  }
}

async function fetchBackendContestSummary(user) {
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

function buildContestSummary(firestoreRows, backendContest) {
  const byUser = new Map();
  let totalEarned = 0;
  let offersCompleted = 0;

  if (backendContest && Array.isArray(backendContest.ranking)) {
    for (const item of backendContest.ranking) {
      if (!item?.userId) continue;
      const earned = Number(item.currencyEarned || 0);
      const count = Number(item.offersCompleted || 0);
      byUser.set(item.userId, {
        userId: item.userId,
        playerName: item.playerName || 'Manager',
        avatarUrl: item.avatarUrl || null,
        country: item.country || 'ID',
        offersCompleted: count,
        currencyEarned: earned
      });
      totalEarned += earned;
      offersCompleted += count;
    }
  }

  for (const row of firestoreRows || []) {
    if (!row || row.reversed || !row.userId) continue;
    const existing = byUser.get(row.userId);
    const amt = Number(row.currency || 0);
    if (!existing) {
      byUser.set(row.userId, {
        userId: row.userId,
        playerName: row.playerName || 'Manager',
        avatarUrl: row.avatarUrl || null,
        country: row.country || 'ID',
        offersCompleted: 1,
        currencyEarned: amt
      });
      totalEarned += amt;
      offersCompleted += 1;
    } else if (amt > existing.currencyEarned && existing.offersCompleted === 0) {
      existing.offersCompleted += 1;
      existing.currencyEarned += amt;
      totalEarned += amt;
      offersCompleted += 1;
    }
  }

  const ranking = Array.from(byUser.values()).sort(
    (a, b) => b.currencyEarned - a.currencyEarned || b.offersCompleted - a.offersCompleted
  );

  return {
    totalEarned,
    offersCompleted,
    ranking
  };
}

function renderContestStatsAndRanking(summary, period) {
  const periodEl = document.getElementById('contestPeriodLabel');
  if (periodEl) {
    periodEl.textContent = `Current Contest Period (UTC): ${formatPeriodDate(period.start)} – ${formatPeriodDate(period.displayEnd)}`;
  }

  const totalEl = document.getElementById('contestTotalEarned');
  const countEl = document.getElementById('contestOffersCompleted');
  if (totalEl) totalEl.textContent = `${formatNumber(summary.totalEarned)} Currency`;
  if (countEl) countEl.textContent = formatNumber(summary.offersCompleted);

  const tbody = document.getElementById('contestRankingBody');
  if (!tbody) return;

  if (!summary.ranking || summary.ranking.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="offers-empty-state">No participants yet.</td></tr>';
    return;
  }

  tbody.innerHTML = summary.ranking.map((entry, idx) => {
    const rank = idx + 1;
    const rankClass = rank <= 3 ? ` rank-${rank}` : '';
    const name = entry.playerName || 'Manager';
    const avatarSrc = getSafeUserAvatarUrl(
      { id: entry.userId || name, avatar_url: entry.avatarUrl || null },
      name
    );
    const flag = countryToFlag(entry.country);
    const flagHtml = flag ? `<span class="offers-flag" title="${escapeHtml(entry.country)}">${escapeHtml(flag)}</span>` : '';

    return `
      <tr>
        <td><span class="offers-rank-badge${rankClass}">${rank}</span></td>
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
        <td class="offers-num-col">${formatNumber(entry.offersCompleted)}</td>
        <td class="offers-num-col">${formatNumber(entry.currencyEarned)} Currency</td>
      </tr>
    `;
  }).join('');
}

document.addEventListener('DOMContentLoaded', async () => {
  const period = getCurrentContestPeriod(Date.now());
  try {
    const user = await getCurrentUserOnce();

    if (user) {
      const profile = await getOrCreateProfile(user);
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
    } else {
      const userNameEl = document.getElementById('userName');
      if (userNameEl) userNameEl.textContent = 'Guest';
    }

    const [fsRows, backendData] = await Promise.all([
      user ? fetchFirestoreContestRows(period) : Promise.resolve([]),
      fetchBackendContestSummary(user)
    ]);

    const effectivePeriod = backendData?.contest?.periodStart && backendData?.contest?.periodEnd
      ? {
          start: new Date(backendData.contest.periodStart),
          end: new Date(new Date(backendData.contest.periodEnd).getTime() + 1),
          displayEnd: new Date(backendData.contest.periodEnd)
        }
      : period;

    const summary = buildContestSummary(fsRows, backendData?.contest);
    renderContestStatsAndRanking(summary, effectivePeriod);
  } catch (err) {
    console.error('Offers Contest init error:', err);
    renderContestStatsAndRanking({ totalEarned: 0, offersCompleted: 0, ranking: [] }, period);
  }
});

window.handleLogout = handleLogout;
