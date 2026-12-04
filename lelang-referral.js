import { signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  auth,
  FALLBACK_AVATAR_URL,
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam,
  getSafeUserAvatarUrl
} from './firebase-config.js';
import {
  applyServerWalletToDOM,
  bidServerReferralAuction,
  fetchReferralAuctions
} from './economy-client.js';

let auctionPayload = null;
let pendingBidConfirm = null; // { auctionId, bidGold }

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRemaining(ms) {
  const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}h ${hours}j ${mins}m`;
  if (hours > 0) return `${hours}j ${mins}m`;
  return `${mins} menit`;
}

function showAuctionFeedback(msg, isError = false) {
  const el = document.getElementById('auctionFeedback');
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? '#f87171' : '#4ade80';
}

function handleLogout() {
  signOut(auth).then(() => { window.location.href = 'index.html'; });
}

function renderAuctions(data) {
  auctionPayload = data;
  if (!data) return;

  const cfg = data.config || {};
  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };
  setTxt('aucInitialDays', `${cfg.initialTenureDays || 90} hari`);
  setTxt('aucDurationDays', `${cfg.auctionDurationDays || 7} hari`);
  setTxt('aucCommissionPct', `${cfg.commissionPercent || 5}%`);
  setTxt('aucWinTenureDays', `${cfg.auctionWonTenureDays || 90} hari`);

  if (data.wallet) {
    applyServerWalletToDOM(data.wallet);
  }

  const openList = Array.isArray(data.openAuctions) ? data.openAuctions : [];
  setTxt('openAuctionsCountBadge', `${openList.length} LELANG AKTIF`);

  const openContainer = document.getElementById('openAuctionsContainer');
  if (openContainer) {
    if (openList.length === 0) {
      openContainer.innerHTML = `
        <div style="padding:24px;background:#0f172a;border-radius:10px;text-align:center;color:#e2e8f0;">
          Belum ada downline berstatus <strong>FREE</strong> yang sedang dilelang saat ini. Downline otomatis masuk ke sini setelah masa bakti 90 hari berakhir tanpa perpanjangan Gold.
        </div>
      `;
    } else {
      openContainer.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px;">
          ${openList.map((a) => {
            const safeId = escapeHtml(a.id);
            const hasBid = Number(a.bidCount || 0) > 0;
            const currentBidText = hasBid
              ? `${Number(a.currentBidGold || 0).toLocaleString('id-ID')} Gold`
              : `Belum ada bid (Min ${Number(a.minBidGold || 20).toLocaleString('id-ID')} Gold)`;
            const nextMin = Number(a.nextMinBidGold || 20);
            const isConfirming = pendingBidConfirm && pendingBidConfirm.auctionId === a.id;

            let actionBlock = '';
            if (a.isSelf) {
              actionBlock = '<div style="font-size:12px;color:#cbd5e1;padding:8px 0;">Akun Anda sendiri tidak bisa ditawar.</div>';
            } else if (a.isHighestBidder) {
              actionBlock = '<div style="font-size:12px;color:#4ade80;font-weight:700;padding:8px 0;">✅ Anda sedang memimpin lelang ini!</div>';
            } else if (isConfirming) {
              actionBlock = `
                <div style="background:#16213e;padding:10px;border-radius:8px;border:1px solid rgba(250,204,21,0.4);">
                  <div style="font-size:12px;color:#fde047;margin-bottom:8px;">Konfirmasi bid <strong>${Number(pendingBidConfirm.bidGold).toLocaleString('id-ID')} Gold</strong> (SINK)?</div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" onclick="confirmAuctionBid('${safeId}', ${Number(pendingBidConfirm.bidGold)})" style="flex:1;padding:8px;background:#16a34a;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer;">Ya, Pasang Bid</button>
                    <button type="button" onclick="cancelAuctionBid()" style="padding:8px 12px;background:#475569;color:#fff;border:none;border-radius:6px;cursor:pointer;">Batal</button>
                  </div>
                </div>
              `;
            } else {
              actionBlock = `
                <div style="display:flex;gap:8px;align-items:center;margin-top:8px;">
                  <input type="number" id="bidInput-${safeId}" min="${nextMin}" step="1" value="${nextMin}" style="width:110px;padding:8px 10px;border-radius:6px;border:1px solid #334155;background:#0b132b;color:#fde047;font-weight:700;">
                  <button type="button" onclick="requestAuctionBid('${safeId}')" style="flex:1;padding:9px 12px;background:#f59e0b;color:#0f172a;border:none;border-radius:6px;font-weight:800;cursor:pointer;">🔨 Bid Gold</button>
                </div>
              `;
            }

            return `
              <div style="background:#0f172a;padding:16px;border-radius:12px;border:1px solid rgba(56,189,248,0.25);display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong style="color:#fff;font-size:15px;">👤 ${escapeHtml(a.downlineAkun)}</strong>
                  <span style="background:rgba(251,191,36,0.18);color:#fbbf24;padding:3px 8px;border-radius:6px;font-size:11px;font-weight:700;">FREE</span>
                </div>
                <div style="font-size:12px;color:#cbd5e1;">Total Match Dimainkan: <strong style="color:#38bdf8;">${Number(a.downlineTotalMatches || 0)}</strong> • Hak Menang: <strong style="color:#4ade80;">${Number(a.tenureDaysOnWin || 90)} hari</strong></div>
                <div style="font-size:13px;color:#e2e8f0;">Bid Saat Ini: <strong style="color:#fde047;">${escapeHtml(currentBidText)}</strong></div>
                <div style="font-size:12px;color:#cbd5e1;">Penawar Tertinggi: <strong>${escapeHtml(a.highestBidderAkun || '-')}</strong> (${Number(a.bidCount || 0)} bid)</div>
                <div style="font-size:12px;color:#38bdf8;">⏳ Sisa Waktu: <strong>${escapeHtml(formatRemaining(a.remainingMs))}</strong> (berakhir ${escapeHtml(new Date(a.endsAt).toLocaleString('id-ID'))})</div>
                ${actionBlock}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  const settledList = Array.isArray(data.settledAuctions) ? data.settledAuctions : [];
  const settledContainer = document.getElementById('settledAuctionsContainer');
  if (settledContainer) {
    if (settledList.length === 0) {
      settledContainer.innerHTML = '<div style="padding:16px;background:#0f172a;border-radius:8px;text-align:center;color:#e2e8f0;">Belum ada lelang referral yang selesai.</div>';
    } else {
      settledContainer.innerHTML = `
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;background:#ffffff;color:#111111;">
            <thead>
              <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;color:#111111;text-align:left;">
                <th style="padding:8px;">Waktu Selesai</th>
                <th style="padding:8px;">Downline</th>
                <th style="padding:8px;">Pemenang</th>
                <th style="padding:8px;">Bid Menang</th>
                <th style="padding:8px;">Masa Bakti Baru</th>
              </tr>
            </thead>
            <tbody>
              ${settledList.map((s) => `
                <tr style="background:#ffffff;border-bottom:1px solid #e2e8f0;color:#111111;">
                  <td style="padding:8px;color:#222222;">${escapeHtml(new Date(s.settledAt).toLocaleString('id-ID'))}</td>
                  <td style="padding:8px;color:#111111;font-weight:600;">${escapeHtml(s.downlineAkun)}</td>
                  <td style="padding:8px;color:${s.isWinner ? '#15803d' : '#0f4c81'};font-weight:700;">${escapeHtml(s.winnerAkun)} ${s.isWinner ? '(Anda)' : ''}</td>
                  <td style="padding:8px;color:#b45309;font-weight:700;">${Number(s.winningBidGold || 0).toLocaleString('id-ID')} Gold</td>
                  <td style="padding:8px;color:#15803d;font-weight:600;">${Number(s.tenureDaysOnWin || 90)} hari</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  }
}

function requestAuctionBid(auctionId) {
  const input = document.getElementById(`bidInput-${auctionId}`);
  const bidGold = Number(input?.value || 0);
  if (!Number.isFinite(bidGold) || bidGold <= 0) {
    showAuctionFeedback('❌ Masukkan jumlah Gold yang valid untuk menawar.', true);
    return;
  }
  pendingBidConfirm = { auctionId, bidGold };
  renderAuctions(auctionPayload);
}

function cancelAuctionBid() {
  pendingBidConfirm = null;
  renderAuctions(auctionPayload);
}

async function confirmAuctionBid(auctionId, bidGold) {
  try {
    pendingBidConfirm = null;
    showAuctionFeedback('⏳ Memasang bid Gold dan mencatat ke Ledger...');
    const res = await bidServerReferralAuction(auctionId, bidGold);
    showAuctionFeedback('✅ ' + (res.message || 'Bid berhasil dipasang!'));
    await reloadAuctions();
  } catch (err) {
    showAuctionFeedback('❌ ' + (err?.message || 'Gagal memasang bid.'), true);
    await reloadAuctions();
  }
}

async function reloadAuctions() {
  try {
    const data = await fetchReferralAuctions();
    renderAuctions(data);
  } catch (err) {
    showAuctionFeedback('❌ ' + (err?.message || 'Gagal memuat daftar lelang referral.'), true);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const user = await getCurrentUserOnce();
    if (!user) {
      window.location.href = 'index.html';
      return;
    }

    const profile = await getOrCreateProfile(user);
    if (profile) {
      const username = profile.username || user.email.split('@')[0];
      document.getElementById('userName').textContent = username;
      const navImg = document.getElementById('navAvatar');
      if (navImg) {
        navImg.onerror = () => { navImg.onerror = null; navImg.src = FALLBACK_AVATAR_URL; };
        navImg.src = getSafeUserAvatarUrl(profile, username);
      }
      document.getElementById('diamondBalance').textContent = (profile.diamonds || 0).toLocaleString('id-ID');
      document.getElementById('goldBalance').textContent = (profile.gold || 0).toLocaleString('id-ID');
      document.getElementById('currencyBalance').textContent = (profile.currency || 0).toLocaleString('id-ID');
    }

    const team = await getOrCreateTeam(user, profile?.club_name);
    if (team) {
      document.getElementById('clubName').textContent = team.team_name || 'My Club';
      document.getElementById('clubRank').textContent = (team.wins || 0) + 'W-' + (team.draws || 0) + 'D-' + (team.losses || 0) + 'L';
      document.getElementById('popularityText').textContent = 'Popularitas Klub: ' + (team.popularity || 0) + '%';
      document.getElementById('popularityBar').style.width = (team.popularity || 0) + '%';
      document.getElementById('moralText').textContent = 'Moral Tim: ' + (team.moral || 0) + '%';
      document.getElementById('moralBar').style.width = (team.moral || 0) + '%';
    }

    await reloadAuctions();
  } catch (err) {
    console.error('Lelang referral error:', err);
  }
});

window.handleLogout = handleLogout;
window.reloadAuctions = reloadAuctions;
window.requestAuctionBid = requestAuctionBid;
window.cancelAuctionBid = cancelAuctionBid;
window.confirmAuctionBid = confirmAuctionBid;
