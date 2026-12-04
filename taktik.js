import { signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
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
import { checkServerTacticsLock } from './economy-client.js';
import { getLatestDailyState } from './daily-hud.js';

let currentUserId = null;
let currentTeamId = null;
let currentFormation = { top: null, jungle: null, mid: null, adc: null, support: null };
let myPlayers = [];
let tacticsLockState = { locked: false, secondsUntilUnlock: 0, secondsUntilLock: 0, dailyMatchScheduleHour: 20 };
let lockCountdownTimer = null;

function formatHms(sec) {
  const s = Math.max(0, Math.floor(Number(sec || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function applyTacticsLockUI(tl) {
  if (!tl) return;
  tacticsLockState = { ...tacticsLockState, ...tl };
  const locked = Boolean(tacticsLockState.locked);
  const banner = document.getElementById('tacticsLockBanner');
  const titleEl = document.getElementById('tacticsLockTitle');
  const descEl = document.getElementById('tacticsLockDesc');
  const countEl = document.getElementById('tacticsLockCountdown');
  const saveBtn = document.getElementById('saveTacticsBtn');
  const tempoEl = document.getElementById('tempoSlider');
  const aggrEl = document.getElementById('aggressionSlider');
  const fieldEl = document.querySelector('.formation-container');

  if (banner) {
    banner.classList.remove('locked', 'upcoming');
    if (locked) banner.classList.add('locked');
    else if (Number(tacticsLockState.secondsUntilLock || 0) <= 3600) banner.classList.add('upcoming');
  }
  if (titleEl && descEl && countEl) {
    const matchHour = Number(tacticsLockState.dailyMatchScheduleHour || 20);
    const lockHour = matchHour - 1;
    if (locked) {
      titleEl.textContent = '🔒 TAKTIK & POSISI DIKUNCI (T-1 JAM SEBELUM MATCH)';
      descEl.textContent = `Formasi dan strategi tidak dapat diubah dari ${lockHour}:00 hingga ${matchHour}:00 London.`;
      countEl.textContent = `Buka dalam ${formatHms(tacticsLockState.secondsUntilUnlock)}`;
    } else {
      titleEl.textContent = '🔓 Taktik Terbuka';
      descEl.textContent = `Atur formasi & strategi sebelum penguncian otomatis pukul ${lockHour}:00 London (Match ${matchHour}:00 London).`;
      countEl.textContent = `Kunci dlm ${formatHms(tacticsLockState.secondsUntilLock)}`;
    }
  }
  if (tempoEl) tempoEl.disabled = locked;
  if (aggrEl) aggrEl.disabled = locked;
  if (saveBtn) {
    saveBtn.disabled = locked;
    saveBtn.textContent = locked ? '🔒 Terkunci (H-1 Jam Match)' : ' Simpan';
  }
  if (fieldEl) {
    fieldEl.classList.toggle('tactics-locked-area', locked);
  }
}

async function handleLogout() {
  await signOut(auth);
  window.location.href = 'index.html';
}

document.addEventListener('DOMContentLoaded', async function() {
  const user = await getCurrentUserOnce();
  if (!user) { window.location.href = 'index.html'; return; }
  currentUserId = user.uid;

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
    currentTeamId = team.id;
    document.getElementById('clubName').textContent = team.team_name;
    document.getElementById('infoTeamName').textContent = team.team_name;
    document.getElementById('clubRank').textContent = `${team.wins}W-${team.draws}D-${team.losses}L`;
    document.getElementById('popularityText').textContent = `Popularitas: ${team.popularity}%`;
    document.getElementById('popularityBar').style.width = `${team.popularity}%`;
    document.getElementById('moralText').textContent = `Moral: ${team.moral}%`;
    document.getElementById('moralBar').style.width = `${team.moral}%`;

    const q = query(collection(db, 'players'), where('owner_id', '==', currentUserId));
    const snap = await getDocs(q);
    myPlayers = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.team_id === team.id);
    await loadTacticsFromFirebase(team.id);
  }

  const latest = getLatestDailyState();
  if (latest?.daily?.tacticsLock) {
    applyTacticsLockUI(latest.daily.tacticsLock);
  }
  if (lockCountdownTimer) clearInterval(lockCountdownTimer);
  lockCountdownTimer = setInterval(() => {
    if (tacticsLockState.locked && tacticsLockState.secondsUntilUnlock > 0) {
      tacticsLockState.secondsUntilUnlock -= 1;
      applyTacticsLockUI(tacticsLockState);
    } else if (!tacticsLockState.locked && tacticsLockState.secondsUntilLock > 0) {
      tacticsLockState.secondsUntilLock -= 1;
      applyTacticsLockUI(tacticsLockState);
    }
  }, 1000);
});

window.addEventListener('esportbos:daily-state', (e) => {
  if (e.detail?.daily?.tacticsLock) {
    applyTacticsLockUI(e.detail.daily.tacticsLock);
  }
});

function switchTacticTab(tab) {
  document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
  document.getElementById(`tab-${tab}`).style.display = 'block';
  if (window.event && window.event.target) window.event.target.classList.add('active');
}

function updateSlider(type) {
  const val = document.getElementById(`${type}Slider`).value;
  const text = val < 40 ? 'Low' : val > 60 ? 'High' : 'Balanced';
  document.getElementById(`${type}Value`).textContent = `${text} (${val})`;
  calculateSynergy();
}

function openPositionPicker(pos) {
  if (tacticsLockState.locked) {
    alert('🔒 Taktik & posisi pemain sedang dikunci (1 jam sebelum pertandingan 20:00 London).');
    return;
  }
  const modal = document.getElementById('playerPickerModal');
  const list = document.getElementById('pickerList');
  document.getElementById('pickerTitle').textContent = `Pilih ${pos.toUpperCase()}`;

  if (myPlayers.length === 0) {
    list.innerHTML = '<p style="text-align:center;color:#222222;">Belum ada pemain</p>';
  } else {
    list.innerHTML = myPlayers.map(p => {
      const avatarUrl = getPlayerAvatarUrl(p);
      const safeName = String(p.name || 'Pemain').replace(/'/g, "\\'");
      const safeGender = String(p.gender || '').replace(/'/g, "\\'");
      return `
      <div onclick="assignPlayer('${pos}','${safeName}',${p.overall_rating},'${p.id}','${safeGender}')"
           style="display:flex;align-items:center;gap:14px;padding:12px;border-bottom:1px solid #e2e8f0;background:#f8fafc;cursor:pointer;">
        <img src="${avatarUrl}" alt="${p.name}" onerror="this.onerror=null;this.src='${FALLBACK_AVATAR_URL}';" style="width:96px;height:96px;border-radius:50%;object-fit:cover;border:3px solid #FFD700;box-shadow:0 4px 14px rgba(0,0,0,0.55);flex-shrink:0;">
        <div style="text-align:left;">
          <strong style="color:#111111;font-size:15px;">${p.name}</strong>
          <div style="color:#222222;font-size:12px;margin-top:4px;">${p.position} • Rating <span style="color:#b45309;font-weight:bold;">${p.overall_rating}</span></div>
        </div>
      </div>
    `;
    }).join('');
  }
  modal.style.display = 'flex';
  modal.style.position = 'fixed';
  modal.style.top = '0'; modal.style.left = '0';
  modal.style.width = '100%'; modal.style.height = '100%';
  modal.style.background = 'rgba(0,0,0,0.8)';
  modal.style.zIndex = '9999';
  modal.style.justifyContent = 'center';
  modal.style.alignItems = 'center';
}

function closePlayerPicker() {
  document.getElementById('playerPickerModal').style.display = 'none';
}

function renderSlotPlayer(pos, player) {
  const slotEl = document.getElementById(`slot-${pos}`);
  if (!slotEl || !player) return;
  const matched = myPlayers.find(p => p.id === player.id || p.name === player.name);
  const avatarUrl = getPlayerAvatarUrl(matched || player);
  slotEl.innerHTML = `<img src="${avatarUrl}" alt="${player.name || pos}" class="slot-avatar" onerror="this.onerror=null;this.src='${FALLBACK_AVATAR_URL}';" style="width:100%;height:100%;border-radius:50%;object-fit:cover;border:3px solid #FFD700;box-shadow:0 4px 12px rgba(0,0,0,0.55);">`;
  slotEl.classList.add('filled');
  slotEl.title = `${player.name} (${player.rating})`;
}

function assignPlayer(pos, name, rating, id = '', gender = '') {
  currentFormation[pos] = { id: id || undefined, name, rating, gender: gender || undefined };
  renderSlotPlayer(pos, currentFormation[pos]);
  closePlayerPicker();
  calculateSynergy();
}

function resetFormation() {
  if (tacticsLockState.locked) {
    alert('🔒 Taktik sedang dikunci 1 jam sebelum pertandingan!');
    return;
  }
  ['top', 'jungle', 'mid', 'adc', 'support'].forEach(pos => {
    currentFormation[pos] = null;
    const slotEl = document.getElementById(`slot-${pos}`);
    slotEl.innerHTML = '<span class="slot-icon">❓</span>';
    slotEl.classList.remove('filled');
    slotEl.style.background = 'transparent';
    slotEl.title = '';
  });
  calculateSynergy();
}

function calculateSynergy() {
  const filled = Object.values(currentFormation).filter(v => v !== null).length;
  const synergy = Math.min(100, (filled / 5) * 100);
  document.getElementById('synergyFill').style.width = `${synergy}%`;
  document.getElementById('synergyValue').textContent = `${synergy}%`;
}

function loadPreset(type) {
  if (tacticsLockState.locked) {
    alert('🔒 Preset taktik tidak dapat diubah saat fase kunci H-1 jam match!');
    return;
  }
  if (type === 'aggressive') {
    document.getElementById('tempoSlider').value = 20;
    document.getElementById('aggressionSlider').value = 80;
  } else if (type === 'balanced') {
    document.getElementById('tempoSlider').value = 50;
    document.getElementById('aggressionSlider').value = 50;
  } else if (type === 'defensive') {
    document.getElementById('tempoSlider').value = 80;
    document.getElementById('aggressionSlider').value = 20;
  }
  updateSlider('tempo');
  updateSlider('aggression');
  alert('Preset dimuat! Klik Simpan.');
}

async function loadTacticsFromFirebase(teamId) {
  if (!teamId) return;
  try {
    const snap = await getDoc(doc(db, 'team_tactics', teamId));
    if (snap.exists()) {
      const data = snap.data();
      if (data.formation) {
        currentFormation = data.formation;
        for (const [pos, player] of Object.entries(currentFormation)) {
          if (player) {
            renderSlotPlayer(pos, player);
          }
        }
      }
      if (data.tempo !== undefined) { document.getElementById('tempoSlider').value = data.tempo; updateSlider('tempo'); }
      if (data.aggression !== undefined) { document.getElementById('aggressionSlider').value = data.aggression; updateSlider('aggression'); }
      calculateSynergy();
    }
  } catch (err) {
    console.error('Error loading tactics:', err);
  }
}

async function saveTacticsToFirebase() {
  if (!currentTeamId) return alert('Tim tidak ditemukan');

  try {
    const lockRes = await checkServerTacticsLock();
    if (lockRes?.tacticsLock) {
      applyTacticsLockUI(lockRes.tacticsLock);
    }
  } catch (lockErr) {
    if (lockErr?.details?.tacticsLock) {
      applyTacticsLockUI(lockErr.details.tacticsLock);
    }
    alert(`🔒 ${lockErr.message || 'Taktik dikunci oleh server (1 jam sebelum match 20:00 London).'}`);
    return;
  }

  const tacticsData = {
    team_id: currentTeamId,
    user_id: currentUserId,
    formation: currentFormation,
    tempo: parseInt(document.getElementById('tempoSlider').value),
    aggression: parseInt(document.getElementById('aggressionSlider').value),
    updated_at: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'team_tactics', currentTeamId), tacticsData, { merge: true });
    alert('✅ Taktik tersimpan!');
  } catch (error) {
    alert('❌ Gagal: ' + error.message);
  }
}

window.handleLogout = handleLogout;
window.switchTacticTab = switchTacticTab;
window.updateSlider = updateSlider;
window.openPositionPicker = openPositionPicker;
window.closePlayerPicker = closePlayerPicker;
window.assignPlayer = assignPlayer;
window.resetFormation = resetFormation;
window.loadPreset = loadPreset;
window.saveTacticsToFirebase = saveTacticsToFirebase;
window.saveTacticsToSupabase = saveTacticsToFirebase;
