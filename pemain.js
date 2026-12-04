import { signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection,
  getDocs,
  query,
  where
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  auth,
  db,
  FALLBACK_AVATAR_URL,
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam,
  getPlayerAvatarUrl,
  getSafeUserAvatarUrl
} from './firebase-config.js';
import { loadEconomyConfig } from './economy-config.js';
import { payServerMedicalSink } from './economy-client.js';

let cachedMedicalConfig = null;
function escapeHtmlText(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function handleLogout() {
  await signOut(auth);
  window.location.href = 'index.html';
}

document.addEventListener('DOMContentLoaded', async function() {
  try {
    const user = await getCurrentUserOnce();
    if (!user) {
      window.location.href = 'index.html';
      return;
    }

    const profile = await getOrCreateProfile(user);
    const team = await getOrCreateTeam(user, profile?.club_name);

    if (profile) {
      const username = profile.username || user.email.split('@')[0];
      document.getElementById('userName').textContent = username;
      const navAvatar = document.getElementById('navAvatar');
      if (navAvatar) {
        navAvatar.onerror = () => { navAvatar.onerror = null; navAvatar.src = FALLBACK_AVATAR_URL; };
        navAvatar.src = getSafeUserAvatarUrl(profile, username);
      }
      document.getElementById('diamondBalance').textContent = (profile.diamonds || 0).toLocaleString('id-ID');
      document.getElementById('goldBalance').textContent = (profile.gold || 0).toLocaleString('id-ID');
      document.getElementById('currencyBalance').textContent = (profile.currency || 0).toLocaleString('id-ID');
    }

    if (team) {
      document.getElementById('clubName').textContent = team.team_name;
      document.getElementById('infoTeamName').textContent = team.team_name;
      document.getElementById('clubRank').textContent = `${team.wins}W - ${team.draws}D - ${team.losses}L`;

      document.getElementById('popularityText').textContent = `Popularitas Klub: ${team.popularity}%`;
      document.getElementById('popularityBar').style.width = `${team.popularity}%`;

      document.getElementById('moralText').textContent = `Moral Tim: ${team.moral}%`;
      document.getElementById('moralBar').style.width = `${team.moral}%`;
    }

    const teamId = team ? team.id : null;
    let players = [];
    if (teamId) {
      const q = query(collection(db, 'players'), where('owner_id', '==', user.uid));
      const snap = await getDocs(q);
      players = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(p => p.team_id === teamId)
        .sort((a, b) => (b.overall_rating || 0) - (a.overall_rating || 0));
    }

    const rosterGrid = document.getElementById('rosterGrid');
    const totalPlayersEl = document.getElementById('totalPlayers');

    if (players && players.length > 0) {
      totalPlayersEl.textContent = players.length;
      rosterGrid.innerHTML = players.map(player => {
        const avatarUrl = getPlayerAvatarUrl(player);
        const safeName = String(player.name || 'Pemain').replace(/'/g, "\\'");
        const safeGender = String(player.gender || '').replace(/'/g, "\\'");
        return `
        <div class="player-card" onclick="showPlayerDetail('${player.id}', '${safeName}', '${player.position}', ${player.overall_rating}, ${player.market_value || 0}, '${safeGender}')" style="cursor: pointer; background: #1a1a2e; border-radius: 10px; padding: 15px; color: white; text-align: center; border: 1px solid #333; transition: transform 0.2s;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="background: #00d4ff; color: #000; padding: 2px 8px; border-radius: 4px; font-weight: bold; font-size: 12px;">${player.position}</span>
            <span style="background: #ffd700; color: #000; padding: 2px 8px; border-radius: 4px; font-weight: bold; font-size: 14px;">${player.overall_rating}</span>
          </div>
          <img src="${avatarUrl}" alt="${player.name}" onerror="this.onerror=null;this.src='${FALLBACK_AVATAR_URL}';" style="width: 96px; height: 96px; border-radius: 50%; object-fit: cover; border: 3px solid #FFD700; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55); margin-bottom: 10px;">
          <h4 style="margin: 5px 0; color: #fff;">${player.name}</h4>
          <p style="font-size: 12px; color: #cbd5e1; margin: 0;">${player.nationality || 'ID'} • ${player.age || 18} Thn</p>
          <div style="margin-top: 10px; color: #28a745; font-weight: bold;">
            💰 ${(player.market_value || 0).toLocaleString('id-ID')}
          </div>
        </div>
      `;
      }).join('');
    } else {
      totalPlayersEl.textContent = '0';
      rosterGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; background: #16213e; border-radius: 10px; border: 1px dashed #00d4ff;">
          <div style="font-size: 64px; margin-bottom: 15px;">👥</div>
          <h3 style="color: #fff; margin-bottom: 10px;">Belum Ada Pemain</h3>
          <p style="color: #cbd5e1; margin-bottom: 20px;">Tim Anda masih kosong. Segera rekrut pemain di menu Transfer!</p>
          <button class="btn-futuristic" onclick="window.location.href='transfer.html'" style="padding: 10px 20px; background: #00d4ff; color: #000; border: none; border-radius: 5px; font-weight: bold; cursor: pointer;">Rekrut Pemain</button>
        </div>
      `;
    }
  } catch (error) {
    console.error('Error loading pemain:', error);
    alert('Gagal memuat data. Silakan refresh halaman.');
  }
});

function showPlayerDetail(id, name, position, rating, value, gender = '') {
  const modal = document.getElementById('playerModal');
  const body = document.getElementById('modalBody');
  const avatarUrl = getPlayerAvatarUrl({ id, name, gender });
  const safeNameHtml = escapeHtmlText(name);
  const safePosHtml = escapeHtmlText(position);
  const safeIdAttr = escapeHtmlText(id);
  const basicCost = Number(cachedMedicalConfig?.tiers?.basic?.costCurrency || 2500);
  const intensiveCost = Number(cachedMedicalConfig?.tiers?.intensive?.costCurrency || 6000);

  body.innerHTML = `
    <div style="text-align: center; padding: 20px;">
      <img src="${avatarUrl}" alt="${safeNameHtml}" onerror="this.onerror=null;this.src='${FALLBACK_AVATAR_URL}';" style="width: 96px; height: 96px; border-radius: 50%; object-fit: cover; border: 3px solid #FFD700; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55); margin-bottom: 15px;">
      <h2 style="color: #0f4c81; margin: 0;">${safeNameHtml}</h2>
      <p style="color: #222222; margin-top: 5px;">${safePosHtml} • Rating: <strong style="color: #b45309;">${Number(rating || 0)}</strong></p>
      <hr style="border-color: #cbd5e1; margin: 20px 0;">
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; text-align: left;">
        <div style="background: #1a1a2e; padding: 10px; border-radius: 8px;">
          <div style="font-size: 12px; color: #cbd5e1;">Nilai Pasar</div>
          <div style="font-size: 18px; color: #28a745; font-weight: bold;">💰 ${Number(value || 0).toLocaleString('id-ID')}</div>
        </div>
        <div style="background: #1a1a2e; padding: 10px; border-radius: 8px;">
          <div style="font-size: 12px; color: #cbd5e1;">Status</div>
          <div style="font-size: 18px; color: #fff; font-weight: bold;">Aktif</div>
        </div>
      </div>
      <div style="margin-top: 16px; background: #16213e; border: 1px solid #2b3f6b; border-radius: 8px; padding: 12px; text-align: left;">
        <div style="font-size: 13px; color: #38bdf8; font-weight: bold; margin-bottom: 8px;">🏥 Klinik Medis Klub (Currency SINK)</div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button type="button" data-med-tier="basic" style="flex:1; min-width: 150px; padding: 8px 10px; background: #0ea5e9; color: #000; border: none; border-radius: 5px; font-weight: bold; cursor: pointer;">
            Fisioterapi (${basicCost.toLocaleString('id-ID')} C)
          </button>
          <button type="button" data-med-tier="intensive" style="flex:1; min-width: 150px; padding: 8px 10px; background: #f59e0b; color: #000; border: none; border-radius: 5px; font-weight: bold; cursor: pointer;">
            Terapi Intensif (${intensiveCost.toLocaleString('id-ID')} C)
          </button>
        </div>
        <div id="medicalFeedback" style="margin-top: 8px; font-size: 12px; color: #cbd5e1;"></div>
      </div>
      <button onclick="closeModal()" style="margin-top: 20px; padding: 10px 30px; background: #ff6b6b; color: white; border: none; border-radius: 5px; cursor: pointer; font-weight: bold;">Tutup</button>
    </div>
  `;

  body.querySelectorAll('button[data-med-tier]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tier = btn.getAttribute('data-med-tier');
      await treatPlayerMedical(safeIdAttr, String(name || ''), tier, btn);
    });
  });

  if (!cachedMedicalConfig) {
    loadEconomyConfig()
      .then((cfg) => {
        if (cfg?.medicalSink) cachedMedicalConfig = cfg.medicalSink;
      })
      .catch(() => {});
  }

  modal.style.display = 'flex';
  modal.style.position = 'fixed';
  modal.style.top = '0';
  modal.style.left = '0';
  modal.style.width = '100%';
  modal.style.height = '100%';
  modal.style.background = 'rgba(0,0,0,0.8)';
  modal.style.zIndex = '9999';
  modal.style.justifyContent = 'center';
  modal.style.alignItems = 'center';
}

async function treatPlayerMedical(playerId, playerName, tier, btnEl) {
  const fb = document.getElementById('medicalFeedback');
  if (btnEl) btnEl.disabled = true;
  if (fb) {
    fb.style.color = '#93c5fd';
    fb.textContent = 'Memproses perawatan medis di server...';
  }
  try {
    const res = await payServerMedicalSink({ tier, playerId, playerName });
    if (res?.wallet) {
      const curEl = document.getElementById('currencyBalance');
      if (curEl) curEl.textContent = Number(res.wallet.currency || 0).toLocaleString('id-ID');
    }
    if (fb) {
      fb.style.color = '#4ade80';
      fb.textContent = `✅ ${res?.message || 'Perawatan medis berhasil dicatat ke Ledger (sink).'}`;
    }
  } catch (err) {
    if (fb) {
      fb.style.color = '#f87171';
      fb.textContent = `❌ ${err?.message || 'Gagal memproses biaya medis.'}`;
    }
  } finally {
    if (btnEl) btnEl.disabled = false;
  }
}

function closeModal() {
  document.getElementById('playerModal').style.display = 'none';
}

window.handleLogout = handleLogout;
window.showPlayerDetail = showPlayerDetail;
window.treatPlayerMedical = treatPlayerMedical;
window.closeModal = closeModal;
