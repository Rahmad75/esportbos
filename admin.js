import { sendEmailVerification, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  auth,
  db,
  getCurrentUserOnce,
  handleFirestoreError,
  OperationType
} from './firebase-config.js';
import {
  getAllowedAdminEmails,
  loadEconomyConfig
} from './economy-config.js?v=20261129a';
import {
  adminResetServerWallet,
  adminSetServerAccountStatus,
  approveAdminTopup,
  approveAdminWithdraw,
  clearAdminSecurityFlag,
  fetchAdminEconomyDashboard,
  fetchAdminTopupQueue,
  rejectAdminTopup,
  rejectAdminWithdraw
} from './economy-client.js?v=20261125c';

let allowedAdminEmails = [];

let currentUser = null;
let economyDashboardData = null;
let topupQueueData = [];
let cachedProfiles = [];
let cachedTeams = [];
let cachedDeviceLocks = [];
let cachedMultiAccountLogs = [];
let selectedEconomyPeriod = 'allTime';
let selectedTopupFilter = 'ALL';
let pendingInlineAction = null; // { id, type: 'approve' | 'reject' }
let pendingTopupInlineAction = null; // { id, type: 'approve' | 'reject' }

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(val, maxFrac = 2) {
  return Number(val || 0).toLocaleString('id-ID', { maximumFractionDigits: maxFrac });
}

async function handleLogout() {
  await signOut(auth);
  window.location.href = 'index.html';
}

function renderUserTable(profiles, teams) {
  const tbody = document.getElementById('userTableBody');
  if (!tbody) return;

  if (!profiles.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#222222;">Belum ada user terdaftar.</td></tr>';
    return;
  }

  tbody.innerHTML = profiles.map(p => {
    const userTeam = teams.find(t => t.user_id === p.id);
    const isAdmin = p.id === currentUser.uid && allowedAdminEmails.includes((currentUser.email || '').trim().toLowerCase());
    const roleLabel = isAdmin ? 'ADMIN' : 'USER';
    const isBlocked = p.is_blocked === true;
    const isTest = p.is_test === true;
    const safeUid = escapeHtml(p.id);
    const badges = [
      isBlocked ? '<span class="econ-badge econ-badge-rejected" style="margin-left:6px;">DIBLOKIR</span>' : '',
      isTest ? '<span class="econ-badge econ-badge-hold" style="margin-left:6px;">TEST</span>' : ''
    ].join('');

    const blockBtn = isAdmin
      ? '<span style="color:#222222;font-weight:700;">Owner</span>'
      : isBlocked
        ? `<button type="button" class="btn-approve" style="padding:5px 10px;font-size:12px;" onclick="toggleBlockAccount('${safeUid}', false)">Buka Blokir</button>`
        : `<button type="button" class="btn-reject" style="padding:5px 10px;font-size:12px;" onclick="toggleBlockAccount('${safeUid}', true)">Blokir</button>`;

    const testBtn = isTest
      ? `<button type="button" class="btn-neutral" style="padding:5px 10px;font-size:12px;" onclick="toggleTestAccount('${safeUid}', false)">Hapus Test</button>`
      : `<button type="button" class="btn-neutral" style="padding:5px 10px;font-size:12px;" onclick="toggleTestAccount('${safeUid}', true)">Set Test</button>`;

    return `
      <tr>
        <td><strong>${escapeHtml(p.username || 'Manager')}</strong>${badges}</td>
        <td>${escapeHtml(String(p.id || '').slice(0, 12))}...</td>
        <td><span class="role-badge ${isAdmin ? 'admin' : 'user'}">${roleLabel}</span></td>
        <td>${escapeHtml(userTeam ? userTeam.team_name : (p.club_name || '-'))}</td>
        <td>${fmtNum(p.gold || 0, 2)} G</td>
        <td><div class="econ-action-group">${blockBtn} ${testBtn}</div></td>
      </tr>
    `;
  }).join('');
}

function showAkunGandaFeedback(msg, isError = false) {
  const box = document.getElementById('adminAkunGandaFeedback');
  if (!box) return;
  box.textContent = msg;
  box.className = `econ-feedback ${isError ? 'error' : 'success'}`;
}

function renderMultiAccountPanel(profiles, teams, deviceLocks, fsLogs, econData) {
  const duplicateBody = document.getElementById('duplicateDeviceTableBody');
  const sharedIpBody = document.getElementById('sharedIpTableBody');
  const logsBody = document.getElementById('multiAccountLogsTableBody');
  if (!duplicateBody || !sharedIpBody || !logsBody) return;

  const teamByUid = new Map();
  for (const t of teams || []) {
    if (t?.user_id && !teamByUid.has(t.user_id)) {
      teamByUid.set(t.user_id, t.team_name || '-');
    }
  }

  const accountsMap = new Map();
  const ensureAcc = (uid) => {
    if (!uid) return null;
    if (!accountsMap.has(uid)) {
      accountsMap.set(uid, {
        uid,
        username: uid.slice(0, 10),
        teamName: teamByUid.get(uid) || '-',
        devices: new Set(),
        ips: new Set(),
        isBlocked: false,
        isTest: false
      });
    }
    return accountsMap.get(uid);
  };

  for (const p of profiles || []) {
    const acc = ensureAcc(p.id);
    if (!acc) continue;
    if (p.username) acc.username = String(p.username);
    if (teamByUid.get(p.id)) acc.teamName = teamByUid.get(p.id);
    else if (p.club_name) acc.teamName = String(p.club_name);
    if (p.is_blocked === true) acc.isBlocked = true;
    if (p.is_test === true) acc.isTest = true;
    if (p.device_id) acc.devices.add(String(p.device_id).trim());
    if (Array.isArray(p.device_ids)) {
      p.device_ids.forEach((d) => {
        if (d) acc.devices.add(String(d).trim());
      });
    }
    if (p.last_ip) acc.ips.add(String(p.last_ip).trim());
    if (Array.isArray(p.known_ips)) {
      p.known_ips.forEach((ip) => {
        if (ip) acc.ips.add(String(ip).trim());
      });
    }
  }

  for (const lock of deviceLocks || []) {
    if (!lock?.owner_uid || !lock?.device_id) continue;
    const acc = ensureAcc(lock.owner_uid);
    if (!acc) continue;
    acc.devices.add(String(lock.device_id).trim());
    if ((!acc.teamName || acc.teamName === '-') && lock.team_name) {
      acc.teamName = String(lock.team_name);
    }
  }

  const walletAccounts = econData?.securitySummary?.walletAccounts || [];
  for (const w of walletAccounts) {
    const acc = ensureAcc(w.user_id);
    if (!acc) continue;
    if (w.akun && acc.username === w.user_id.slice(0, 10)) {
      acc.username = String(w.akun).split('@')[0];
    }
    if ((!acc.teamName || acc.teamName === '-') && w.teamName) acc.teamName = String(w.teamName);
    if (w.isBlocked) acc.isBlocked = true;
    if (w.isTestAccount) acc.isTest = true;
    if (w.primaryDeviceId) acc.devices.add(String(w.primaryDeviceId).trim());
    if (w.lastDeviceId) acc.devices.add(String(w.lastDeviceId).trim());
    if (Array.isArray(w.knownDevices)) {
      w.knownDevices.forEach((d) => {
        if (d) acc.devices.add(String(d).trim());
      });
    }
    if (w.lastIp) acc.ips.add(String(w.lastIp).trim());
    if (Array.isArray(w.knownIps)) {
      w.knownIps.forEach((ip) => {
        if (ip) acc.ips.add(String(ip).trim());
      });
    }
  }

  const byDevice = new Map();
  const byIp = new Map();
  let blockedCount = 0;

  for (const acc of accountsMap.values()) {
    if (acc.isBlocked) blockedCount += 1;
    for (const dev of acc.devices) {
      if (!dev || dev === 'DEV-BROWSER-ANON' || dev === 'unknown') continue;
      if (!byDevice.has(dev)) byDevice.set(dev, []);
      byDevice.get(dev).push(acc);
    }
    for (const ip of acc.ips) {
      if (!ip || ip === 'unknown') continue;
      if (!byIp.has(ip)) byIp.set(ip, []);
      byIp.get(ip).push(acc);
    }
  }

  const dupDevices = Array.from(byDevice.entries())
    .filter(([, list]) => list.length > 1)
    .sort((a, b) => b[1].length - a[1].length);

  const sharedIps = Array.from(byIp.entries())
    .filter(([, list]) => list.length > 3)
    .sort((a, b) => b[1].length - a[1].length);

  const pgSecLogs = (econData?.securitySummary?.recentEvents || [])
    .filter((ev) => ev.eventType === 'MULTI_ACCOUNT_DEVICE_LOGIN')
    .map((ev) => ({
      id: ev.id,
      account_uid: ev.userId,
      account_name: ev.meta?.accountName || ev.akun || ev.userId,
      existing_uid: ev.meta?.existingUid || '',
      existing_team_name: ev.meta?.existingTeamName || '-',
      device_id: ev.deviceId || '-',
      ip: ev.ip || '-',
      message: ev.detail || '-',
      created_at: ev.waktu || ''
    }));

  const combinedLogs = [...(fsLogs || []), ...pgSecLogs]
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

  const devCountEl = document.getElementById('multiDeviceCount');
  const ipCountEl = document.getElementById('sharedIpCount');
  const logCountEl = document.getElementById('multiLoginLogCount');
  const blockedEl = document.getElementById('blockedAccountsCount');
  const badgeEl = document.getElementById('multiAccountBadge');

  if (devCountEl) devCountEl.textContent = String(dupDevices.length);
  if (ipCountEl) ipCountEl.textContent = String(sharedIps.length);
  if (logCountEl) logCountEl.textContent = String(combinedLogs.length);
  if (blockedEl) blockedEl.textContent = String(blockedCount);
  if (badgeEl) {
    const alertTotal = dupDevices.length + sharedIps.length;
    badgeEl.textContent = `${dupDevices.length} DEVICE GANDA • ${sharedIps.length} IP > 3`;
    badgeEl.className = `econ-badge ${alertTotal > 0 ? 'econ-badge-hold' : 'econ-badge-approved'}`;
  }

  if (dupDevices.length === 0) {
    duplicateBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#e2e8f0;">Tidak ada Device ID dengan lebih dari 1 akun.</td></tr>';
  } else {
    duplicateBody.innerHTML = dupDevices.map(([devId, list]) => {
      const listHtml = list.map((acc) => {
        const safeUid = escapeHtml(acc.uid);
        const statusBadge = acc.isBlocked
          ? '<span class="econ-badge econ-badge-rejected">DIBLOKIR</span>'
          : '<span class="econ-badge econ-badge-approved">AKTIF</span>';
        const btnHtml = acc.uid === currentUser.uid
          ? '<span class="econ-subtext">(Owner)</span>'
          : acc.isBlocked
            ? `<button type="button" class="btn-approve" style="padding:4px 10px;font-size:12px;" onclick="toggleBlockAccount('${safeUid}', false)">Buka Blokir</button>`
            : `<button type="button" class="btn-reject" style="padding:4px 10px;font-size:12px;" onclick="toggleBlockAccount('${safeUid}', true)">Blokir</button>`;
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #334155;">
            <div>
              <strong>${escapeHtml(acc.username)}</strong> (${escapeHtml(acc.teamName)})
              <div class="econ-subtext">UID: ${escapeHtml(acc.uid.slice(0, 12))}...</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              ${statusBadge}
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');

      const anyBlocked = list.some((a) => a.isBlocked);
      return `
        <tr>
          <td><code style="font-size:12px;color:#93c5fd;font-weight:700;">${escapeHtml(devId)}</code></td>
          <td><strong>${list.length} Akun</strong></td>
          <td colspan="2">${listHtml}${anyBlocked ? '<div class="econ-subtext" style="margin-top:4px;">Ada akun terblokir pada device ini.</div>' : ''}</td>
        </tr>
      `;
    }).join('');
  }

  if (sharedIps.length === 0) {
    sharedIpBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#e2e8f0;">Tidak ada IP dengan lebih dari 3 akun.</td></tr>';
  } else {
    sharedIpBody.innerHTML = sharedIps.map(([ip, list]) => {
      const listHtml = list.map((acc) => {
        const safeUid = escapeHtml(acc.uid);
        const firstDev = Array.from(acc.devices)[0] || '-';
        const statusBadge = acc.isBlocked
          ? '<span class="econ-badge econ-badge-rejected">DIBLOKIR</span>'
          : '<span class="econ-badge econ-badge-approved">AKTIF</span>';
        const btnHtml = acc.uid === currentUser.uid
          ? '<span class="econ-subtext">(Owner)</span>'
          : acc.isBlocked
            ? `<button type="button" class="btn-approve" style="padding:4px 10px;font-size:12px;" onclick="toggleBlockAccount('${safeUid}', false)">Buka Blokir</button>`
            : `<button type="button" class="btn-reject" style="padding:4px 10px;font-size:12px;" onclick="toggleBlockAccount('${safeUid}', true)">Blokir</button>`;
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #334155;">
            <div>
              <strong>${escapeHtml(acc.username)}</strong> (${escapeHtml(acc.teamName)})
              <div class="econ-subtext">Device: ${escapeHtml(firstDev)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              ${statusBadge}
              ${btnHtml}
            </div>
          </div>
        `;
      }).join('');
      return `
        <tr>
          <td><code style="font-size:12px;color:#93c5fd;font-weight:700;">${escapeHtml(ip)}</code></td>
          <td><strong>${list.length} Akun</strong></td>
          <td colspan="2">${listHtml}</td>
        </tr>
      `;
    }).join('');
  }

  if (combinedLogs.length === 0) {
    logsBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#e2e8f0;">Belum ada log peringatan login multi-akun.</td></tr>';
  } else {
    logsBody.innerHTML = combinedLogs.slice(0, 50).map((log) => {
      const timeStr = log.created_at
        ? new Date(log.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : '-';
      const accUid = String(log.account_uid || '');
      const acc = accountsMap.get(accUid);
      const isBlocked = acc?.isBlocked === true;
      const safeUid = escapeHtml(accUid);
      const actionBtn = !accUid || accUid === currentUser.uid
        ? '<span class="econ-subtext">-</span>'
        : isBlocked
          ? `<button type="button" class="btn-approve" style="padding:5px 10px;font-size:12px;" onclick="toggleBlockAccount('${safeUid}', false)">Buka Blokir</button>`
          : `<button type="button" class="btn-reject" style="padding:5px 10px;font-size:12px;" onclick="toggleBlockAccount('${safeUid}', true)">Blokir</button>`;
      return `
        <tr>
          <td><span class="econ-subtext">${escapeHtml(timeStr)}</span></td>
          <td><strong>${escapeHtml(log.message || '-')}</strong></td>
          <td>
            <div class="econ-subtext">Dev: ${escapeHtml(log.device_id || '-')}</div>
            <div class="econ-subtext">IP: ${escapeHtml(log.ip || '-')}</div>
          </td>
          <td>${actionBtn}</td>
        </tr>
      `;
    }).join('');
  }
}

async function toggleBlockAccount(targetUid, shouldBlock) {
  if (!targetUid) return;
  if (targetUid === currentUser?.uid) {
    showAkunGandaFeedback('❌ Tidak dapat memblokir akun Owner yang sedang aktif.', true);
    return;
  }
  try {
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, 'profiles', targetUid), {
      is_blocked: Boolean(shouldBlock),
      blocked_reason: shouldBlock ? 'Diblokir oleh Admin (Akun Ganda)' : null,
      updated_at: nowIso
    });
    try {
      await adminSetServerAccountStatus(targetUid, {
        isBlocked: Boolean(shouldBlock),
        blockedReason: shouldBlock ? 'Diblokir oleh Admin (Akun Ganda)' : null
      });
    } catch (_) {
      // Non-blocking jika backend DB belum punya baris profile
    }
    showAkunGandaFeedback(
      shouldBlock
        ? `✅ Akun ${targetUid.slice(0, 10)}... berhasil DIBLOKIR.`
        : `✅ Blokir akun ${targetUid.slice(0, 10)}... berhasil DIBUKA.`,
      false
    );
    await loadAdminData();
  } catch (err) {
    console.error('Toggle block account error:', err);
    showAkunGandaFeedback(`❌ Gagal mengubah status blokir: ${err.message}`, true);
  }
}

async function toggleTestAccount(targetUid, shouldBeTest) {
  if (!targetUid) return;
  try {
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, 'profiles', targetUid), {
      is_test: Boolean(shouldBeTest),
      updated_at: nowIso
    });
    try {
      await adminSetServerAccountStatus(targetUid, {
        isTestAccount: Boolean(shouldBeTest)
      });
    } catch (_) {}
    showAkunGandaFeedback(
      shouldBeTest
        ? `✅ Akun ${targetUid.slice(0, 10)}... ditandai sebagai Akun Test (is_test = true).`
        : `✅ Status Akun Test pada ${targetUid.slice(0, 10)}... dihapus.`,
      false
    );
    await loadAdminData();
  } catch (err) {
    console.error('Toggle test account error:', err);
    showAkunGandaFeedback(`❌ Gagal mengubah status is_test: ${err.message}`, true);
  }
}

function renderSystemLogs(matches) {
  const container = document.getElementById('systemLogs');
  if (!container) return;

  if (!matches || matches.length === 0) {
    container.innerHTML = '<p style="color:#222222;">Belum ada aktivitas match.</p>';
    return;
  }

  const sorted = [...matches].sort((a, b) => new Date(b.match_date || 0) - new Date(a.match_date || 0));
  container.innerHTML = sorted.slice(0, 5).map(m => `
    <div class="log-item">
      <span class="log-time">${m.match_date ? new Date(m.match_date).toLocaleDateString('id-ID') : '-'}</span>
      <span class="log-action">${m.result === 'win' ? '✅ WIN' : (m.result === 'draw' ? '➖ DRAW' : '❌ LOSE')} ${escapeHtml(m.home_team_name || 'Home')} vs ${escapeHtml(m.away_team_name || 'Away')} (${Number(m.home_score ?? 0)}-${Number(m.away_score ?? 0)})</span>
    </div>
  `).join('');
}

function showWithdrawFeedback(msg, isError = false) {
  const box = document.getElementById('adminWithdrawFeedback');
  if (!box) return;
  box.textContent = msg;
  box.className = `econ-feedback ${isError ? 'error' : 'success'}`;
}

function renderEconomyMetricsAndLiability(data) {
  if (!data) return;
  const metrics = data.metrics?.[selectedEconomyPeriod] || data.metrics?.allTime;
  const liability = data.liability || {};
  if (!metrics) return;

  const faucetEl = document.getElementById('econTotalFaucet');
  const faucetSubEl = document.getElementById('econTotalFaucetSub');
  const sinkEl = document.getElementById('econTotalSink');
  const sinkSubEl = document.getElementById('econTotalSinkSub');
  const netEl = document.getElementById('econNetEmission');
  const netSubEl = document.getElementById('econNetEmissionSub');
  const covEl = document.getElementById('econSinkCoverage');
  const covSubEl = document.getElementById('econSinkCoverageSub');
  const liabEl = document.getElementById('econDiamondLiability');
  const liabSubEl = document.getElementById('econDiamondLiabilitySub');

  if (faucetEl) faucetEl.textContent = `${fmtNum(metrics.totalFaucetCurrency, 0)} C`;
  if (faucetSubEl) faucetSubEl.textContent = `Setara ${fmtNum(metrics.totalFaucetDiamond, 4)} D (${metrics.transactionCount || 0} transaksi)`;

  if (sinkEl) sinkEl.textContent = `${fmtNum(metrics.totalSinkCurrency, 0)} C`;
  if (sinkSubEl) {
    const sb = metrics.sinkBreakdownCurrency || {};
    sinkSubEl.textContent = `Setara ${fmtNum(metrics.totalSinkDiamond, 4)} D (Game: ${fmtNum(sb.gameplayAndWeekly || 0, 0)}, Fee: ${fmtNum((sb.conversionFees || 0) + (sb.marketFees || 0) + (sb.withdrawFees || 0), 0)})`;
  }

  if (netEl) {
    const netSign = metrics.netEmissionCurrency > 0 ? '+' : '';
    netEl.textContent = `${netSign}${fmtNum(metrics.netEmissionCurrency, 0)} C`;
    netEl.className = `stat-value ${metrics.netEmissionCurrency <= 0 ? 'econ-stat-value-green' : 'econ-stat-value-cyan'}`;
  }
  if (netSubEl) netSubEl.textContent = `Setara ${fmtNum(metrics.netEmissionDiamond, 4)} Diamond`;

  const covPct = Number(metrics.sinkCoveragePercent || 0);
  if (covEl) {
    covEl.textContent = `${fmtNum(covPct, 2)}%`;
    covEl.className = `stat-value ${covPct >= 80 ? 'econ-stat-value-green' : (covPct >= 30 ? 'econ-stat-value-amber' : 'econ-stat-value-red')}`;
  }
  if (covSubEl) {
    if (metrics.totalFaucetCurrency === 0 && metrics.totalSinkCurrency === 0) {
      covSubEl.textContent = 'Belum ada transaksi faucet/sink pada periode ini';
    } else if (covPct >= 100) {
      covSubEl.textContent = 'Deflasi / Sangat Sehat (Sink >= Faucet)';
    } else if (covPct >= 50) {
      covSubEl.textContent = 'Cukup Terkendali (Faucet > Sink)';
    } else {
      covSubEl.textContent = 'Perlu Pengawasan Inflasi (Sink rendah)';
    }
  }

  if (liabEl) liabEl.textContent = `${fmtNum(liability.totalDiamondLiability || 0, 4)} D`;
  if (liabSubEl) {
    liabSubEl.textContent = `≈ ${fmtNum(liability.totalUsdtLiability || 0, 2)} USDT (${fmtNum(liability.circulatingDiamonds || 0, 4)} D dompet + ${fmtNum(liability.queuedWithdrawDiamonds || 0, 4)} D antrean)`;
  }

  const refSummary = data.referralSummary || {};
  const refSinkEl = document.getElementById('econReferralGoldSink');
  const refSubEl = document.getElementById('econReferralSummarySub');
  if (refSinkEl) refSinkEl.textContent = `${fmtNum(refSummary.totalReferralGoldSink || 0, 2)} Gold`;
  if (refSubEl) {
    refSubEl.textContent = `Kas Platform: ${fmtNum(refSummary.totalPlatformCommissionCurrency || 0, 0)} C • Terikat: ${refSummary.boundUsersCount || 0} • FREE: ${refSummary.freeUsersCount || 0} • Lelang: ${refSummary.openAuctionsCount || 0}`;
  }

  const breakdownBody = document.getElementById('econCurrencyBreakdownBody');
  if (breakdownBody) {
    const bc = metrics.byCurrency || {};
    const rows = [
      { key: 'currency', label: 'Currency (C)', circ: liability.circulatingCurrency || 0, maxFrac: 0 },
      { key: 'gold', label: 'Gold (G)', circ: liability.circulatingGold || 0, maxFrac: 2 },
      { key: 'diamond', label: 'Diamond (D)', circ: liability.circulatingDiamonds || 0, maxFrac: 4 }
    ];
    breakdownBody.innerHTML = rows.map(r => {
      const item = bc[r.key] || { masuk: 0, keluar: 0, net: 0 };
      const netColor = item.net >= 0 ? '#4ade80' : '#f87171';
      return `
        <tr>
          <td><strong>${r.label}</strong></td>
          <td style="color:#4ade80;">+${fmtNum(item.masuk, r.maxFrac)}</td>
          <td style="color:#f87171;">-${fmtNum(item.keluar, r.maxFrac)}</td>
          <td style="color:${netColor}; font-weight:700;">${item.net > 0 ? '+' : ''}${fmtNum(item.net, r.maxFrac)}</td>
          <td style="color:#fbbf24; font-weight:700;">${fmtNum(r.circ, r.maxFrac)}</td>
        </tr>
      `;
    }).join('');
  }
}

function renderWithdrawQueueTable(queue = []) {
  const tbody = document.getElementById('withdrawQueueTableBody');
  const badge = document.getElementById('withdrawQueueBadge');
  if (!tbody) return;

  const activeCount = queue.filter(q => q.status === 'queued' || q.status === 'hold').length;
  const holdCount = queue.filter(q => q.status === 'hold').length;
  if (badge) {
    badge.textContent = holdCount > 0
      ? `${activeCount} ANTREAN (${holdCount} HOLD)`
      : `${activeCount} ANTREAN AKTIF`;
    badge.className = `econ-badge ${holdCount > 0 ? 'econ-badge-hold' : (activeCount > 0 ? 'econ-badge-queued' : 'econ-badge-approved')}`;
  }

  if (!queue.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#cbd5e1;">Belum ada permintaan withdraw di antrean server.</td></tr>';
    return;
  }

  tbody.innerHTML = queue.map(q => {
    const status = String(q.status || 'queued').toLowerCase();
    const isQueued = status === 'queued';
    const isHold = status === 'hold';
    const isActionable = isQueued || isHold;
    const createdStr = q.created_at
      ? new Date(q.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '-';
    const safeId = escapeHtml(q.id);
    const isConfirmingApprove = pendingInlineAction?.id === q.id && pendingInlineAction?.type === 'approve';
    const isConfirmingReject = pendingInlineAction?.id === q.id && pendingInlineAction?.type === 'reject';

    let actionHtml = '';
    if (isActionable) {
      actionHtml = `
        <div class="econ-action-group">
          <button type="button" class="btn-approve" onclick="openWithdrawConfirm('${safeId}', 'approve')">✅ Approve</button>
          <button type="button" class="btn-reject" onclick="openWithdrawConfirm('${safeId}', 'reject')">❌ Reject</button>
        </div>
      `;
      if (isConfirmingApprove) {
        actionHtml += `
          <div class="econ-inline-box">
            <span style="font-size:12px; color:#bbf7d0;">Kirim payout <strong>${fmtNum(q.netUsdt, 2)} USDT</strong> dan tandai Approved?</span>
            <input type="text" id="approveTxInput-${safeId}" class="econ-inline-input" placeholder="Opsional: TX Hash / Catatan transfer">
            <div class="econ-action-group">
              <button type="button" class="btn-approve" onclick="confirmApproveWithdraw('${safeId}')">Ya, Approve</button>
              <button type="button" class="btn-neutral" onclick="cancelWithdrawConfirm()">Batal</button>
            </div>
          </div>
        `;
      } else if (isConfirmingReject) {
        actionHtml += `
          <div class="econ-inline-box">
            <span style="font-size:12px; color:#fecaca;">Tolak &amp; refund <strong>${fmtNum(q.grossDiamond, 4)} Diamond</strong> ke akun player?</span>
            <input type="text" id="rejectReasonInput-${safeId}" class="econ-inline-input" placeholder="Alasan penolakan (contoh: Alamat wallet tidak valid)">
            <div class="econ-action-group">
              <button type="button" class="btn-reject" onclick="confirmRejectWithdraw('${safeId}')">Ya, Reject &amp; Refund</button>
              <button type="button" class="btn-neutral" onclick="cancelWithdrawConfirm()">Batal</button>
            </div>
          </div>
        `;
      }
    } else if (status === 'rejected') {
      actionHtml = `<span class="econ-subtext">Refund ${fmtNum(q.refundedDiamond ?? q.grossDiamond, 4)} D • ${escapeHtml(q.reject_reason || 'Ditolak Admin')}</span>`;
    } else {
      const refText = q.txHash ? `TX: ${escapeHtml(q.txHash)}` : `Oleh ${escapeHtml(q.approved_by || 'Owner')}`;
      actionHtml = `<span class="econ-subtext" style="color:#4ade80;">Selesai • ${refText}</span>`;
    }

    const holdNotice = isHold && Array.isArray(q.holdReasons) && q.holdReasons.length > 0
      ? `<div style="font-size:11px; color:#fb923c; margin-top:4px;">⚠️ HOLD: ${escapeHtml(q.holdReasons.join(' | '))}</div>`
      : '';
    const contextInfo = (q.requestIp || q.requestDeviceId)
      ? `<div class="econ-subtext">IP: ${escapeHtml(q.requestIp || '-')} • Dev: ${escapeHtml(String(q.requestDeviceId || '-').slice(0, 14))}</div>`
      : '';

    return `
      <tr>
        <td>
          <strong style="color:#38bdf8;">${safeId}</strong>
          <div class="econ-subtext">${createdStr}${isQueued ? ` • Antrean #${Number(q.queuePosition || 1)}` : (isHold ? ' • Ditangguhkan (HOLD)' : '')}</div>
        </td>
        <td>
          <strong>${escapeHtml(q.akun || q.user_id)}</strong>
          <div class="econ-subtext">Wallet: ${escapeHtml(q.destinationWallet || '-')}</div>
          ${contextInfo}
          ${holdNotice}
        </td>
        <td>
          <strong>${fmtNum(q.grossDiamond, 4)} Diamond</strong> → <strong style="color:#4ade80;">${fmtNum(q.netUsdt, 2)} USDT</strong>
          <div class="econ-subtext">Fee ${Number(q.feePercent || 0)}% (${fmtNum(q.feeDiamond, 4)} D)</div>
        </td>
        <td>
          <span class="econ-badge econ-badge-${escapeHtml(status)}">${escapeHtml(isHold ? 'HOLD (REVIEW)' : status.toUpperCase())}</span>
        </td>
        <td>${actionHtml}</td>
      </tr>
    `;
  }).join('');
}

function renderTop1PercentTable(top1) {
  const tbody = document.getElementById('top1PercentTableBody');
  const metaEl = document.getElementById('top1PercentMeta');
  if (!tbody) return;

  const users = top1?.users || [];
  const totalUsers = Number(top1?.totalUsers || 0);
  const topCount = Number(top1?.topCount || 0);

  if (metaEl) {
    metaEl.textContent = totalUsers > 0
      ? `Menampilkan ${topCount} akun Top 1% terkaya dari total ${totalUsers} dompet terdaftar (Total kekayaan sistem: ${fmtNum(top1?.totalSystemEquivDiamond || 0, 4)} D).`
      : 'Belum ada dompet pemain terdaftar di server.';
  }

  if (!users.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#cbd5e1;">Belum ada data dompet pemain.</td></tr>';
    return;
  }

  tbody.innerHTML = users.map(u => `
    <tr>
      <td><strong style="color:#fbbf24;">#${u.rank}</strong></td>
      <td>
        <strong>${escapeHtml(u.akun || u.user_id)}</strong>
        <div class="econ-subtext">UID: ${escapeHtml(String(u.user_id || '').slice(0, 12))}... • KYC: ${escapeHtml(u.kycStatus || 'unverified')}</div>
      </td>
      <td style="color:#38bdf8; font-weight:700;">${fmtNum(u.diamond, 4)} D</td>
      <td style="color:#fbbf24; font-weight:700;">${fmtNum(u.gold, 2)} G</td>
      <td>${fmtNum(u.currency, 0)} C</td>
      <td>
        <strong style="color:#4ade80;">${fmtNum(u.equivalentDiamond, 4)} D</strong>
        <div class="econ-subtext">≈ ${fmtNum(u.equivalentUsdt, 2)} USDT</div>
      </td>
      <td><strong>${fmtNum(u.sharePercent, 2)}%</strong></td>
    </tr>
  `).join('');
}

function renderSecurityMonitorTable(securitySummary = {}) {
  const tbody = document.getElementById('securityFlagTableBody');
  const badge = document.getElementById('securityFlagBadge');
  if (!tbody) return;

  const flaggedAccounts = securitySummary?.flaggedAccounts || [];
  const activeFlaggedCount = Number(securitySummary?.flaggedAccountsCount || 0);
  if (badge) {
    badge.textContent = `${activeFlaggedCount} AKUN DITANDAI`;
    badge.className = `econ-badge ${activeFlaggedCount > 0 ? 'econ-badge-rejected' : 'econ-badge-approved'}`;
  }

  if (!flaggedAccounts.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#cbd5e1;">Belum ada akun mencurigakan yang ditandai.</td></tr>';
    return;
  }

  tbody.innerHTML = flaggedAccounts.map(acc => {
    const safeUid = escapeHtml(acc.user_id);
    const latestReasons = (acc.flagReasons || []).slice(-2).map(r => escapeHtml(r)).join('<br>');
    return `
      <tr>
        <td>
          <strong>${escapeHtml(acc.akun || acc.user_id)}</strong>
          <div class="econ-subtext">Risk Score: <strong style="color:${acc.riskScore >= 50 ? '#f87171' : '#fbbf24'};">${Number(acc.riskScore || 0)}/100</strong></div>
        </td>
        <td>
          ${(acc.flags || []).map(f => `<span class="econ-badge econ-badge-hold" style="margin:2px;">${escapeHtml(f)}</span>`).join('') || '<span class="econ-subtext">-</span>'}
        </td>
        <td>
          <div class="econ-subtext">IP: ${escapeHtml(acc.lastIp || '-')}</div>
          <div class="econ-subtext">Dev: ${escapeHtml(acc.lastDeviceId || '-')}</div>
        </td>
        <td style="font-size:12px; max-width:280px;">${latestReasons || '-'}</td>
        <td>
          ${acc.flagged
            ? `<button type="button" class="btn-neutral" onclick="resetSecurityFlag('${safeUid}')">🧹 Reset Flag</button>`
            : '<span class="econ-subtext" style="color:#4ade80;">Bersih</span>'}
        </td>
      </tr>
    `;
  }).join('');
}

function renderEconomyDashboard(data) {
  economyDashboardData = data;
  renderEconomyMetricsAndLiability(data);
  renderWithdrawQueueTable(data?.withdrawQueue || []);
  renderTop1PercentTable(data?.top1Percent || {});
  renderSecurityMonitorTable(data?.securitySummary || {});
}

async function loadEconomyDashboard() {
  try {
    const data = await fetchAdminEconomyDashboard();
    renderEconomyDashboard(data);
    return data;
  } catch (err) {
    console.error('Gagal memuat dashboard ekonomi admin:', err);
    showWithdrawFeedback(`⚠️ Gagal memuat data ekonomi server: ${err.message}`, true);
    return null;
  }
}

function openWithdrawConfirm(withdrawId, type) {
  pendingInlineAction = { id: withdrawId, type };
  renderWithdrawQueueTable(economyDashboardData?.withdrawQueue || []);
}

function cancelWithdrawConfirm() {
  pendingInlineAction = null;
  renderWithdrawQueueTable(economyDashboardData?.withdrawQueue || []);
}

async function confirmApproveWithdraw(withdrawId) {
  const txInput = document.getElementById(`approveTxInput-${withdrawId}`);
  const txHash = txInput ? txInput.value.trim() : '';
  try {
    const res = await approveAdminWithdraw(withdrawId, txHash);
    pendingInlineAction = null;
    showWithdrawFeedback(`✅ ${res.message || `Withdraw ${withdrawId} berhasil di-Approve.`}`, false);
    await loadEconomyDashboard();
  } catch (err) {
    showWithdrawFeedback(`❌ Gagal Approve withdraw: ${err.message}`, true);
  }
}

async function confirmRejectWithdraw(withdrawId) {
  const reasonInput = document.getElementById(`rejectReasonInput-${withdrawId}`);
  const reason = reasonInput && reasonInput.value.trim()
    ? reasonInput.value.trim()
    : 'Ditolak oleh Admin';
  try {
    const res = await rejectAdminWithdraw(withdrawId, reason);
    pendingInlineAction = null;
    showWithdrawFeedback(`✅ ${res.message || `Withdraw ${withdrawId} ditolak & saldo dikembalikan.`}`, false);
    await loadEconomyDashboard();
  } catch (err) {
    showWithdrawFeedback(`❌ Gagal Reject withdraw: ${err.message}`, true);
  }
}

async function resetSecurityFlag(targetUid) {
  try {
    await clearAdminSecurityFlag(targetUid);
    showWithdrawFeedback(`✅ Flag keamanan akun ${targetUid} berhasil dibersihkan.`, false);
    await loadEconomyDashboard();
  } catch (err) {
    showWithdrawFeedback(`❌ Gagal membersihkan flag: ${err.message}`, true);
  }
}

function setEconomyPeriod(period, btnEl) {
  selectedEconomyPeriod = period;
  document.querySelectorAll('.econ-period-btn[data-period]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.period === period);
  });
  if (btnEl) btnEl.classList.add('active');
  if (economyDashboardData) {
    renderEconomyMetricsAndLiability(economyDashboardData);
  }
}

function showTopupFeedback(msg, isError = false) {
  const box = document.getElementById('adminTopupFeedback');
  if (!box) return;
  box.textContent = msg;
  box.className = `econ-feedback ${isError ? 'error' : 'success'}`;
}

function clearTopupFeedback() {
  const box = document.getElementById('adminTopupFeedback');
  if (!box) return;
  box.textContent = '';
  box.className = 'econ-feedback';
}

function renderTopupQueueTable(requests = []) {
  const tbody = document.getElementById('topupQueueTableBody');
  const badge = document.getElementById('topupQueueBadge');
  if (!tbody) return;

  const pendingCount = requests.filter(r => r.status === 'PENDING_VERIFICATION').length;
  if (badge) {
    badge.textContent = `${pendingCount} PENDING_VERIFICATION`;
    badge.className = `econ-badge ${pendingCount > 0 ? 'econ-badge-queued' : 'econ-badge-approved'}`;
  }

  const visibleRows = selectedTopupFilter === 'PENDING_VERIFICATION'
    ? requests.filter(r => r.status === 'PENDING_VERIFICATION')
    : requests;

  if (!visibleRows.length) {
    const emptyMsg = selectedTopupFilter === 'PENDING_VERIFICATION'
      ? 'Tidak ada permintaan top-up berstatus PENDING_VERIFICATION saat ini.'
      : 'Belum ada permintaan top-up manual di tabel topup_requests.';
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#cbd5e1;">${emptyMsg}</td></tr>`;
    return;
  }

  tbody.innerHTML = visibleRows.map(r => {
    const status = String(r.status || 'PENDING_VERIFICATION').toUpperCase();
    const isPending = status === 'PENDING_VERIFICATION';
    const safeId = escapeHtml(r.id);
    const createdStr = r.created_at
      ? new Date(r.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '-';
    const nominalStr = r.payment_method === 'usdt_solana'
      ? `${r.price_usdt} USDT`
      : `Rp ${fmtNum(r.price_idr, 0)}`;

    let proofHtml = '';
    if (r.txid) {
      proofHtml += `<div style="font-family:monospace; font-size:12px; color:#38bdf8; word-break:break-all;">TXID: ${escapeHtml(r.txid)}</div>`;
    }
    if (r.reference_number) {
      proofHtml += `<div style="font-size:12px; color:#fbbf24; word-break:break-all;">Ref: ${escapeHtml(r.reference_number)}</div>`;
    }
    if (r.receipt_image && /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(r.receipt_image)) {
      proofHtml += `
        <div style="margin-top:6px;">
          <button type="button" class="btn-neutral" onclick="toggleReceiptPreview('${safeId}')">🖼️ Lihat Foto Struk</button>
          <div id="receiptPreview-${safeId}" style="display:none; margin-top:8px;">
            <img src="${r.receipt_image}" alt="Struk ${safeId}" style="max-width:220px; max-height:180px; border-radius:8px; border:1px solid #475569;">
          </div>
        </div>
      `;
    }
    if (!proofHtml) {
      proofHtml = '<span class="econ-subtext">-</span>';
    }

    const badgeClass = status === 'APPROVED'
      ? 'econ-badge-approved'
      : (status === 'REJECTED' ? 'econ-badge-rejected' : 'econ-badge-queued');

    let actionHtml = '';
    if (isPending) {
      const isConfirmApprove = pendingTopupInlineAction?.id === r.id && pendingTopupInlineAction?.type === 'approve';
      const isConfirmReject = pendingTopupInlineAction?.id === r.id && pendingTopupInlineAction?.type === 'reject';
      actionHtml = `
        <div class="econ-action-group">
          <button type="button" class="btn-approve" onclick="openTopupConfirm('${safeId}', 'approve')">✅ Approve</button>
          <button type="button" class="btn-reject" onclick="openTopupConfirm('${safeId}', 'reject')">❌ Reject</button>
        </div>
      `;
      if (isConfirmApprove) {
        actionHtml += `
          <div class="econ-inline-box">
            <span style="font-size:12px; color:#bbf7d0;">Kreditkan <strong>+${fmtNum(r.diamonds, 0)} Diamond</strong> &amp; <strong>+${fmtNum(r.bonus_gold, 0)} Gold</strong> via Ledger?</span>
            <div class="econ-action-group">
              <button type="button" class="btn-approve" onclick="confirmApproveTopup('${safeId}')">Ya, Approve &amp; Tambah Saldo</button>
              <button type="button" class="btn-neutral" onclick="cancelTopupConfirm()">Batal</button>
            </div>
          </div>
        `;
      } else if (isConfirmReject) {
        actionHtml += `
          <div class="econ-inline-box">
            <span style="font-size:12px; color:#fecaca;">Tolak transaksi ini (saldo tidak akan bertambah)?</span>
            <input type="text" id="rejectTopupReason-${safeId}" class="econ-inline-input" placeholder="Alasan penolakan (mis: Bukti transfer tidak valid)">
            <div class="econ-action-group">
              <button type="button" class="btn-reject" onclick="confirmRejectTopup('${safeId}')">Ya, Reject</button>
              <button type="button" class="btn-neutral" onclick="cancelTopupConfirm()">Batal</button>
            </div>
          </div>
        `;
      }
    } else if (status === 'APPROVED') {
      actionHtml = `<span class="econ-subtext" style="color:#4ade80;">Disetujui oleh ${escapeHtml(r.approved_by || 'Admin')}</span>`;
    } else {
      actionHtml = `<span class="econ-subtext" style="color:#fca5a5;">Ditolak • ${escapeHtml(r.reject_reason || '-')}</span>`;
    }

    return `
      <tr>
        <td>
          <strong style="color:#38bdf8;">${safeId}</strong>
          <div class="econ-subtext">${escapeHtml(createdStr)}</div>
        </td>
        <td>
          <strong>${escapeHtml(r.akun || r.user_id)}</strong>
          <div class="econ-subtext">UID: ${escapeHtml(r.user_id)}</div>
        </td>
        <td>
          <strong>${escapeHtml(r.package_name || r.package_id)}</strong> (${escapeHtml(nominalStr)})
          <div class="econ-subtext" style="color:#4ade80;">💎 +${fmtNum(r.diamonds, 0)} D &amp; 🟡 +${fmtNum(r.bonus_gold, 0)} G</div>
        </td>
        <td>
          <div><strong>${escapeHtml(r.payment_method_label || r.payment_method)}</strong></div>
          ${proofHtml}
        </td>
        <td><span class="econ-badge ${badgeClass}">${escapeHtml(status)}</span></td>
        <td>${actionHtml}</td>
      </tr>
    `;
  }).join('');
}

function setTopupQueueFilter(filter, btnEl = null) {
  selectedTopupFilter = filter === 'PENDING_VERIFICATION' ? 'PENDING_VERIFICATION' : 'ALL';
  document.querySelectorAll('.econ-period-btn[data-topup-filter]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.topupFilter === selectedTopupFilter);
  });
  if (btnEl) btnEl.classList.add('active');
  renderTopupQueueTable(topupQueueData);
}

async function loadAdminTopupQueue() {
  const tbody = document.getElementById('topupQueueTableBody');
  try {
    const res = await fetchAdminTopupQueue();
    topupQueueData = res.requests || [];
    clearTopupFeedback();
    renderTopupQueueTable(topupQueueData);
    return res;
  } catch (err) {
    if (Array.isArray(economyDashboardData?.topupQueue)) {
      topupQueueData = economyDashboardData.topupQueue;
      clearTopupFeedback();
      renderTopupQueueTable(topupQueueData);
      return { requests: topupQueueData };
    }
    console.error('Gagal memuat antrean top-up:', err);
    showTopupFeedback(`⚠️ Gagal memuat antrean Top-Up: ${err.message}`, true);
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align:center;color:#fca5a5;padding:18px;">
            Gagal memuat antrean Top-Up (${escapeHtml(err.message)}).
            <button type="button" class="btn-neutral" style="margin-left:10px;" onclick="refreshTopupQueue()">🔄 Coba Lagi</button>
          </td>
        </tr>
      `;
    }
    return null;
  }
}

function toggleReceiptPreview(topupId) {
  const el = document.getElementById(`receiptPreview-${topupId}`);
  if (!el) return;
  el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

function openTopupConfirm(topupId, type) {
  pendingTopupInlineAction = { id: topupId, type };
  renderTopupQueueTable(topupQueueData);
}

function cancelTopupConfirm() {
  pendingTopupInlineAction = null;
  renderTopupQueueTable(topupQueueData);
}

async function confirmApproveTopup(topupId) {
  try {
    const res = await approveAdminTopup(topupId);
    pendingTopupInlineAction = null;
    showTopupFeedback(`✅ ${res.message || `Top-Up ${topupId} disetujui.`}`, false);
    await Promise.all([loadAdminTopupQueue(), loadEconomyDashboard()]);
  } catch (err) {
    showTopupFeedback(`❌ Gagal Approve Top-Up: ${err.message}`, true);
  }
}

async function confirmRejectTopup(topupId) {
  const input = document.getElementById(`rejectTopupReason-${topupId}`);
  const reason = input && input.value.trim()
    ? input.value.trim()
    : 'Bukti transfer tidak valid / tidak ditemukan';
  try {
    const res = await rejectAdminTopup(topupId, reason);
    pendingTopupInlineAction = null;
    showTopupFeedback(`✅ ${res.message || `Top-Up ${topupId} ditolak.`}`, false);
    await loadAdminTopupQueue();
  } catch (err) {
    showTopupFeedback(`❌ Gagal Reject Top-Up: ${err.message}`, true);
  }
}

async function loadAdminData() {
  let profiles = [];
  let teams = [];
  let matches = [];
  let deviceLocks = [];
  let multiLogs = [];

  const econPromise = loadEconomyDashboard();
  const topupPromise = loadAdminTopupQueue();

  try {
    const profileSnap = await getDocs(collection(db, 'profiles'));
    profiles = profileSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    try {
      const profileSnap = await getDocs(query(collection(db, 'profiles'), where('prediction_score', '>=', 0)));
      profiles = profileSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err2) {
      console.warn('Firestore profiles read warning:', err2.message || err.message);
    }
  }

  try {
    const matchSnap = await getDocs(query(collection(db, 'matches'), where('status', 'in', ['scheduled', 'finished'])));
    matches = matchSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('Firestore matches read warning:', err.message);
  }

  let firestoreAdminRestricted = false;
  try {
    const teamSnap = await getDocs(collection(db, 'teams'));
    teams = teamSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const noticeEl = document.getElementById('adminFirestoreNotice');
    if (noticeEl) noticeEl.style.display = 'none';
  } catch (err) {
    firestoreAdminRestricted = true;
    console.warn('Admin teams read restricted by Firestore rules until admin doc/verified email is configured:', err.message);
  }

  try {
    const [locksSnap, logsSnap] = await Promise.all([
      getDocs(collection(db, 'device_locks')),
      getDocs(collection(db, 'multi_account_logs'))
    ]);
    deviceLocks = locksSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    multiLogs = logsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('Firestore device_locks/multi_account_logs read skipped:', err.message);
  }

  if (firestoreAdminRestricted && currentUser) {
    renderAdminFirestoreNotice(currentUser);
  }

  const econData = await econPromise;
  await topupPromise;
  cachedProfiles = profiles;
  cachedTeams = teams;
  cachedDeviceLocks = deviceLocks;
  cachedMultiAccountLogs = multiLogs;

  const serverGold = econData?.liability?.circulatingGold;
  const firestoreGold = profiles.reduce((sum, p) => sum + Number(p.gold || 0), 0);
  const totalGold = Number.isFinite(serverGold) ? serverGold : firestoreGold;
  const totalUsersCount = Math.max(profiles.length, econData?.liability?.totalUsers || 0);

  document.getElementById('totalUsers').textContent = totalUsersCount;
  document.getElementById('totalGold').textContent = fmtNum(totalGold, 2);
  document.getElementById('totalMatches').textContent = matches.length;
  document.getElementById('totalTeams').textContent = teams.length || profiles.length;

  renderUserTable(profiles, teams);
  renderMultiAccountPanel(profiles, teams, deviceLocks, multiLogs, econData);
  renderSystemLogs(matches);
}

function switchAdminTab(tabName, triggerEl = null) {
  document.querySelectorAll('.tab-content').forEach(t => {
    t.style.display = 'none';
  });
  document.querySelectorAll('.sidebar-menu .menu-item').forEach(b => b.classList.remove('active'));
  const target = document.getElementById(`tab-${tabName}`);
  if (target) target.style.display = 'block';

  const activeEl = triggerEl || document.querySelector(`.sidebar-menu .menu-item[href="#${tabName}"]`);
  if (activeEl) activeEl.classList.add('active');

  if (tabName === 'ekonomi') {
    loadEconomyDashboard();
  } else if (tabName === 'topup') {
    loadAdminTopupQueue();
  } else if (tabName === 'akun-ganda') {
    renderMultiAccountPanel(cachedProfiles, cachedTeams, cachedDeviceLocks, cachedMultiAccountLogs, economyDashboardData);
  }
}

async function addPlayerToMarket() {
  const name = document.getElementById('newPlayerName').value.trim();
  const pos = document.getElementById('newPlayerPos').value;
  const price = parseInt(document.getElementById('newPlayerPrice').value, 10);

  if (!name || !price || price <= 0) {
    alert('❌ Mohon isi semua data dengan valid!');
    return;
  }

  try {
    await addDoc(collection(db, 'players'), {
      name: name.slice(0, 80),
      position: pos,
      overall_rating: 80,
      market_value: price,
      team_id: null,
      owner_id: currentUser.uid,
      nationality: 'ID'
    });
    alert(`✅ Pemain ${name} berhasil ditambahkan ke Market!`);
    document.getElementById('newPlayerName').value = '';
    document.getElementById('newPlayerPrice').value = '';
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'players');
  }
}

async function resetMarket() {
  if (!confirm('⚠️ Yakin ingin mereset semua isi market gratis milik Anda?')) return;
  try {
    const snap = await getDocs(query(collection(db, 'players'), where('team_id', '==', null)));
    for (const d of snap.docs) {
      const data = d.data();
      if (data.owner_id === currentUser.uid) {
        await deleteDoc(doc(db, 'players', d.id));
      }
    }
    alert('✅ Market berhasil direset!');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'players');
  }
}

async function clearData() {
  if (!confirm('⚠️ Yakin ingin menghapus data pertandingan Anda?')) return;
  try {
    const snap = await getDocs(query(collection(db, 'matches'), where('user_id', '==', currentUser.uid)));
    for (const d of snap.docs) {
      await deleteDoc(doc(db, 'matches', d.id));
    }
    alert('✅ Data pertandingan berhasil dihapus!');
    await loadAdminData();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'matches');
  }
}

async function resetEconomy() {
  const cfg = await loadEconomyConfig();
  const starter = cfg.starterBalance;
  if (!confirm(`⚠️ Yakin ingin mereset saldo keuangan ke saldo awal (${starter.diamonds} Diamond, ${starter.gold} Gold, ${starter.currency} Currency)?`)) return;
  try {
    await adminResetServerWallet();
    alert(`✅ Saldo server berhasil direset ke ${starter.diamonds} Diamond, ${starter.gold} Gold, ${starter.currency} Currency!`);
    await loadAdminData();
  } catch (err) {
    alert(`⚠️ ${err.message || 'Gagal reset saldo server.'}`);
  }
}

async function nukeServer() {
  const confirmText = prompt('⚠️ PERINGATAN KERAS! Ketik "HAPUS SEMUA" untuk melanjutkan reset data.');
  if (confirmText === 'HAPUS SEMUA') {
    await clearData();
    await resetMarket();
    alert('💣 Data berhasil dibersihkan. Anda akan di-logout.');
    await handleLogout();
  } else {
    alert('❌ Tindakan dibatalkan.');
  }
}

function denyAdminAndRedirect(reason = 'admin_forbidden') {
  const gateStatus = document.getElementById('adminAuthGateStatus');
  if (gateStatus) {
    gateStatus.textContent = '🚫 Akses ditolak. Mengalihkan ke halaman login...';
  }
  window.location.replace(`index.html?reason=${encodeURIComponent(reason)}`);
}

document.addEventListener('DOMContentLoaded', async function() {
  try {
    const [user, cfg] = await Promise.all([
      getCurrentUserOnce(),
      loadEconomyConfig()
    ]);

    allowedAdminEmails = getAllowedAdminEmails(cfg);
    if (!user) {
      denyAdminAndRedirect('login_required');
      return;
    }

    const email = String(user.email || '').trim().toLowerCase();
    if (!email || allowedAdminEmails.length === 0 || !allowedAdminEmails.includes(email)) {
      denyAdminAndRedirect('admin_forbidden');
      return;
    }

    currentUser = user;
    const gateEl = document.getElementById('adminAuthGate');
    const navEl = document.getElementById('adminNavbar');
    const shellEl = document.getElementById('adminShell');
    if (gateEl) gateEl.style.display = 'none';
    if (navEl) navEl.style.display = '';
    if (shellEl) shellEl.style.display = '';

    document.getElementById('userName').textContent = `👑 ${user.displayName || email.split('@')[0]}`;
    await loadAdminData();

    if (window.location.hash === '#ekonomi') {
      switchAdminTab('ekonomi');
    } else if (window.location.hash === '#topup') {
      switchAdminTab('topup');
    } else if (window.location.hash === '#akun-ganda') {
      switchAdminTab('akun-ganda');
    }
  } catch (err) {
    console.error('Admin auth error:', err);
    denyAdminAndRedirect('admin_forbidden');
  }
});

function renderAdminFirestoreNotice(user) {
  const noticeEl = document.getElementById('adminFirestoreNotice');
  if (!noticeEl || !user) return;
  const safeUid = escapeHtml(user.uid || '');
  const safeEmail = escapeHtml(user.email || '');
  const verifiedText = user.emailVerified ? 'Sudah Terverifikasi' : 'Belum Terverifikasi';
  noticeEl.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px;">
      <div>
        <strong>⚠️ Akses Baca Firestore Teams Masih Terbatas</strong><br>
        Akun Anda (<code>${safeEmail}</code> • UID: <code>${safeUid}</code> • Status Email: <strong>${verifiedText}</strong>) perlu salah satu dari:
        (1) <strong>Verifikasi Email</strong> agar <code>email_verified = true</code>, atau
        (2) dokumen KTP Admin di Firestore koleksi <code>admins/${safeUid}</code>.
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${!user.emailVerified ? '<button type="button" class="btn-approve" onclick="sendAdminEmailVerification()">📧 Kirim Link Verifikasi Email</button>' : ''}
        <button type="button" class="btn-neutral" onclick="copyAdminUid()">📋 Salin UID Saya</button>
      </div>
    </div>
    <div id="adminVerifyFeedback" style="margin-top:8px; font-size:12px; color:#bbf7d0;"></div>
  `;
  noticeEl.style.display = 'block';
}

async function sendAdminEmailVerification() {
  const fbEl = document.getElementById('adminVerifyFeedback');
  if (!currentUser) return;
  try {
    await sendEmailVerification(currentUser);
    if (fbEl) fbEl.textContent = `✅ Link verifikasi dikirim ke ${currentUser.email}. Klik link di inbox/spam, lalu logout & login ulang.`;
  } catch (err) {
    if (fbEl) fbEl.textContent = `⚠️ Gagal mengirim email verifikasi: ${err.message}`;
  }
}

async function copyAdminUid() {
  const fbEl = document.getElementById('adminVerifyFeedback');
  if (!currentUser?.uid) return;
  try {
    await navigator.clipboard.writeText(currentUser.uid);
    if (fbEl) fbEl.textContent = `✅ UID disalin: ${currentUser.uid}`;
  } catch (_) {
    if (fbEl) fbEl.textContent = `UID Anda: ${currentUser.uid}`;
  }
}

window.sendAdminEmailVerification = sendAdminEmailVerification;
window.copyAdminUid = copyAdminUid;

window.EsportBosAuth = { logout: handleLogout };
window.switchAdminTab = switchAdminTab;
window.setEconomyPeriod = setEconomyPeriod;
window.refreshEconomyDashboard = loadEconomyDashboard;
window.refreshTopupQueue = loadAdminTopupQueue;
window.setTopupQueueFilter = setTopupQueueFilter;
window.toggleReceiptPreview = toggleReceiptPreview;
window.openTopupConfirm = openTopupConfirm;
window.cancelTopupConfirm = cancelTopupConfirm;
window.confirmApproveTopup = confirmApproveTopup;
window.confirmRejectTopup = confirmRejectTopup;
window.openWithdrawConfirm = openWithdrawConfirm;
window.cancelWithdrawConfirm = cancelWithdrawConfirm;
window.confirmApproveWithdraw = confirmApproveWithdraw;
window.confirmRejectWithdraw = confirmRejectWithdraw;
window.resetSecurityFlag = resetSecurityFlag;
window.refreshMultiAccountCheck = loadAdminData;
window.toggleBlockAccount = toggleBlockAccount;
window.toggleTestAccount = toggleTestAccount;
window.addPlayerToMarket = addPlayerToMarket;
window.resetMarket = resetMarket;
window.clearData = clearData;
window.resetEconomy = resetEconomy;
window.nukeServer = nukeServer;
