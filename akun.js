import {
  signOut,
  updatePassword
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  doc,
  updateDoc
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  ref,
  uploadBytes,
  getDownloadURL
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js';
import {
  auth,
  db,
  FALLBACK_AVATAR_URL,
  storage,
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam,
  getSafeUserAvatarUrl,
  handleFirestoreError,
  OperationType
} from './firebase-config.js';

import {
  applyServerWalletToDOM,
  bindServerReferral,
  extendServerReferralLock,
  fetchReferralSummary
} from './economy-client.js';

let currentUserId = null;
let currentTeamId = null;
let referralSummaryData = null;
let pendingExtendDownlineUid = null;

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function handleLogout() {
  signOut(auth).then(() => { window.location.href = 'index.html'; });
}

function switchAkunTab(tabName, btnElement) {
  document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
  const target = document.getElementById('tab-' + tabName);
  if (target) target.style.display = 'block';
  if (btnElement) btnElement.classList.add('active');
}

function showReferralFeedback(msg, isError = false) {
  const el1 = document.getElementById('referralCopyFeedback');
  const el2 = document.getElementById('referralTabFeedback');
  [el1, el2].forEach((el) => {
    if (!el) return;
    el.textContent = msg;
    el.style.color = isError ? '#f87171' : '#4ade80';
  });
}

function renderReferralSection(data) {
  referralSummaryData = data;
  if (!data) return;

  const cfg = data.config || {};
  const stats = data.stats || {};
  const totalComm = Number(stats.totalCommissionCurrency || 0);
  const inviteUrl = data.inviteUrl || `${window.location.origin}/?ref=${encodeURIComponent(data.referralCode || '')}`;

  const inlineCommEl = document.getElementById('profileTotalReferralCommission');
  const inlineBoundEl = document.getElementById('profileBoundDownlinesCount');
  const inlineCodeEl = document.getElementById('profileReferralCodeInline');
  if (inlineCommEl) inlineCommEl.textContent = `${totalComm.toLocaleString('id-ID')} Currency`;
  if (inlineBoundEl) inlineBoundEl.textContent = String(stats.boundDownlines || 0);
  if (inlineCodeEl) inlineCodeEl.textContent = data.referralCode || '-';

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('refInitialDaysLabel', `${cfg.initialTenureDays || 90} hari`);
  setTxt('refPercentLabel', `${cfg.commissionPercent || 5}%`);
  setTxt('refMaxMatchLabel', `${cfg.maxCommissionMatches || 100} match`);
  setTxt('refLockCostLabel', `${cfg.lockCostGold || 20} Gold`);
  setTxt('refLockDaysLabel', `${cfg.lockExtendDays || 30} hari`);

  setTxt('refStatTotalCommission', `${totalComm.toLocaleString('id-ID')} C`);
  setTxt('refStatBoundCount', String(stats.boundDownlines || 0));
  setTxt('refStatFreeCount', String(stats.freeDownlines || 0));
  setTxt('refStatTxCount', `${stats.totalCommissionCount || 0}x`);

  const codeInput = document.getElementById('referralCodeDisplay');
  const linkInput = document.getElementById('referralInviteLinkInput');
  if (codeInput) codeInput.value = data.referralCode || '-';
  if (linkInput) linkInput.value = inviteUrl;

  const manualBox = document.getElementById('manualBindReferralBox');
  if (manualBox) {
    const walletMatches = Number(data.wallet?.totalMatches || 0);
    manualBox.style.display = data.myStatus === 'NONE' && walletMatches === 0 ? 'block' : 'none';
  }

  if (data.wallet) {
    applyServerWalletToDOM(data.wallet);
  }

  const downlineListEl = document.getElementById('referralDownlineList');
  if (downlineListEl) {
    const downlines = Array.isArray(data.downlines) ? data.downlines : [];
    if (downlines.length === 0) {
      downlineListEl.innerHTML = '<div style="padding:18px;background:#0f172a;border-radius:8px;text-align:center;color:#e2e8f0;">Belum ada downline. Bagikan link referral Anda untuk mulai mendapatkan komisi 5%!</div>';
    } else {
      const lockCost = Number(cfg.lockCostGold || 20);
      const lockDays = Number(cfg.lockExtendDays || 30);
      downlineListEl.innerHTML = `
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;background:#ffffff;color:#111111;">
            <thead>
              <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;color:#111111;text-align:left;">
                <th style="padding:10px;">Downline</th>
                <th style="padding:10px;">Status</th>
                <th style="padding:10px;">Masa Bakti</th>
                <th style="padding:10px;">Match Komisi</th>
                <th style="padding:10px;">Total Komisi</th>
                <th style="padding:10px;">Kunci / Perpanjang</th>
              </tr>
            </thead>
            <tbody>
              ${downlines.map((d) => {
                const isBound = d.isCurrentlyBoundToMe && d.status === 'BOUND';
                const statusBadge = isBound
                  ? '<span style="background:#dcfce7;color:#166534;padding:3px 8px;border-radius:6px;font-weight:700;font-size:11px;">TERIKAT</span>'
                  : '<span style="background:#fef3c7;color:#92400e;padding:3px 8px;border-radius:6px;font-weight:700;font-size:11px;">FREE (LELANG)</span>';
                const expText = isBound && d.expiresAt
                  ? `${d.daysRemaining} hari lagi (${new Date(d.expiresAt).toLocaleDateString('id-ID')})`
                  : 'Masa bakti berakhir';
                const safeUid = escapeHtml(d.uid);
                const isConfirming = pendingExtendDownlineUid === d.uid;
                const actionHtml = isBound
                  ? (isConfirming
                      ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                           <span style="font-size:11px;color:#b45309;font-weight:700;">Bayar ${lockCost} Gold (+${lockDays} hari)?</span>
                           <button type="button" onclick="confirmExtendReferralLock('${safeUid}')" style="padding:6px 10px;background:#16a34a;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer;font-size:12px;">Ya, Bayar</button>
                           <button type="button" onclick="cancelExtendReferralLock()" style="padding:6px 10px;background:#475569;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Batal</button>
                         </div>`
                      : `<button type="button" onclick="requestExtendReferralLock('${safeUid}')" style="padding:7px 12px;background:#f59e0b;color:#111111;border:none;border-radius:6px;font-weight:800;cursor:pointer;font-size:12px;">🔒 +${lockDays} Hari (${lockCost} Gold)</button>`)
                  : `<a href="lelang-referral.html" style="color:#6d28d9;font-weight:700;text-decoration:none;font-size:12px;">🔨 Lihat di Lelang</a>`;

                return `
                  <tr style="background:#ffffff;border-bottom:1px solid #e2e8f0;color:#111111;">
                    <td style="padding:10px;color:#111111;font-weight:600;">${escapeHtml(d.akun)}</td>
                    <td style="padding:10px;">${statusBadge}</td>
                    <td style="padding:10px;color:#222222;">${escapeHtml(expText)}</td>
                    <td style="padding:10px;color:#0f4c81;font-weight:600;">${Number(d.commissionMatches || 0)} / ${Number(d.maxCommissionMatches || 100)}</td>
                    <td style="padding:10px;color:#15803d;font-weight:700;">+${Number(d.totalEarnedCurrency || 0).toLocaleString('id-ID')} C</td>
                    <td style="padding:10px;">${actionHtml}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  const earningsEl = document.getElementById('referralEarningsList');
  if (earningsEl) {
    const earnings = Array.isArray(data.earnings) ? data.earnings : [];
    if (earnings.length === 0) {
      earningsEl.innerHTML = '<div style="padding:16px;background:#0f172a;border-radius:8px;text-align:center;color:#e2e8f0;">Belum ada riwayat komisi match dari downline.</div>';
    } else {
      earningsEl.innerHTML = `
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;background:#ffffff;color:#111111;">
            <thead>
              <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;color:#111111;text-align:left;">
                <th style="padding:8px;">Waktu</th>
                <th style="padding:8px;">Downline</th>
                <th style="padding:8px;">Match ID</th>
                <th style="padding:8px;">Reward Match</th>
                <th style="padding:8px;">Komisi (${Number(cfg.commissionPercent || 5)}%)</th>
              </tr>
            </thead>
            <tbody>
              ${earnings.slice(0, 30).map((e) => `
                <tr style="background:#ffffff;border-bottom:1px solid #e2e8f0;color:#111111;">
                  <td style="padding:8px;color:#222222;">${escapeHtml(new Date(e.waktu).toLocaleString('id-ID'))}</td>
                  <td style="padding:8px;color:#111111;font-weight:600;">${escapeHtml(e.downlineAkun)} (#${Number(e.downlineMatchNumber || 1)})</td>
                  <td style="padding:8px;font-family:monospace;color:#0f4c81;">${escapeHtml(e.matchId)}</td>
                  <td style="padding:8px;color:#222222;">${Number(e.matchRewardCurrency || 0).toLocaleString('id-ID')} C</td>
                  <td style="padding:8px;color:#15803d;font-weight:700;">+${Number(e.commissionAmount || 0).toLocaleString('id-ID')} C</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  }
}

async function refreshReferralSummary(firestoreProfile = null) {
  try {
    let summary = await fetchReferralSummary();
    if (
      firestoreProfile?.referred_by &&
      summary.myStatus === 'NONE' &&
      Number(summary.wallet?.totalMatches || 0) === 0
    ) {
      try {
        await bindServerReferral(firestoreProfile.referred_by);
        summary = await fetchReferralSummary();
      } catch (_) {
        // Ignore if referral code invalid or already bound
      }
    }
    renderReferralSection(summary);
  } catch (err) {
    console.warn('Gagal memuat ringkasan referral:', err?.message || err);
  }
}

async function copyReferralInviteLink() {
  const link = document.getElementById('referralInviteLinkInput')?.value || referralSummaryData?.inviteUrl;
  if (!link || link === '-') return;
  try {
    await navigator.clipboard.writeText(link);
    showReferralFeedback('✅ Link referral berhasil disalin: ' + link);
  } catch (_) {
    showReferralFeedback('🔗 Link referral Anda: ' + link);
  }
}

function requestExtendReferralLock(downlineUid) {
  pendingExtendDownlineUid = downlineUid;
  renderReferralSection(referralSummaryData);
}

function cancelExtendReferralLock() {
  pendingExtendDownlineUid = null;
  renderReferralSection(referralSummaryData);
}

async function confirmExtendReferralLock(downlineUid) {
  try {
    pendingExtendDownlineUid = null;
    showReferralFeedback('⏳ Memproses perpanjangan masa bakti (Gold SINK)...');
    const res = await extendServerReferralLock(downlineUid, 1);
    showReferralFeedback('✅ ' + (res.message || 'Masa bakti berhasil diperpanjang!'));
    await refreshReferralSummary();
  } catch (err) {
    showReferralFeedback('❌ ' + (err?.message || 'Gagal memperpanjang masa bakti.'), true);
  }
}

async function submitManualReferralBind() {
  const code = document.getElementById('manualReferralCodeInput')?.value?.trim();
  if (!code) {
    showReferralFeedback('❌ Masukkan kode referral upline terlebih dahulu.', true);
    return;
  }
  try {
    const res = await bindServerReferral(code);
    showReferralFeedback('✅ ' + (res.message || 'Berhasil terikat ke upline!'));
    await refreshReferralSummary();
  } catch (err) {
    showReferralFeedback('❌ ' + (err?.message || 'Kode referral tidak valid.'), true);
  }
}

// Upload Foto ke Firebase Storage (terjadi hanya saat user memilih file / klik upload)
async function uploadAvatar(input) {
  const file = input.files[0];
  const statusEl = document.getElementById('uploadStatus');

  if (!file) return;

  if (file.size > 2 * 1024 * 1024) {
    alert('Ukuran file terlalu besar! Maksimal 2MB.');
    input.value = '';
    return;
  }

  if (!file.type.startsWith('image/')) {
    alert('File harus berupa gambar!');
    input.value = '';
    return;
  }

  try {
    statusEl.textContent = '⏳ Mengupload foto...';
    statusEl.style.color = '#b45309';

    const fileExt = file.name.split('.').pop() || 'png';
    const storageRef = ref(storage, `avatars/${currentUserId}/avatar_${Date.now()}.${fileExt}`);
    await uploadBytes(storageRef, file);
    const avatarUrl = await getDownloadURL(storageRef);

    await updateDoc(doc(db, 'profiles', currentUserId), {
      avatar_url: avatarUrl,
      updated_at: new Date().toISOString()
    });

    document.getElementById('profileAvatar').src = avatarUrl;
    document.getElementById('navAvatar').src = avatarUrl;

    statusEl.textContent = '✅ Upload berhasil!';
    statusEl.style.color = '#15803d';
  } catch (err) {
    console.error('Error upload avatar:', err);
    statusEl.textContent = '❌ Gagal upload. Pastikan Firebase Storage aktif.';
    statusEl.style.color = '#b91c1c';
    alert('Gagal upload foto: ' + err.message);
  }

  input.value = '';
}

async function removeAvatar() {
  if (!confirm('Yakin ingin menghapus foto profil?')) return;

  try {
    await updateDoc(doc(db, 'profiles', currentUserId), {
      avatar_url: null,
      updated_at: new Date().toISOString()
    });

    const username = document.getElementById('usernameInput').value || 'default';
    const defaultAvatar = getSafeUserAvatarUrl({ id: currentUserId }, username);

    const profileImg = document.getElementById('profileAvatar');
    const navImg = document.getElementById('navAvatar');
    if (profileImg) {
      profileImg.onerror = () => { profileImg.onerror = null; profileImg.src = FALLBACK_AVATAR_URL; };
      profileImg.src = defaultAvatar;
    }
    if (navImg) {
      navImg.onerror = () => { navImg.onerror = null; navImg.src = FALLBACK_AVATAR_URL; };
      navImg.src = defaultAvatar;
    }

    alert('Foto profil dihapus.');
  } catch (err) {
    alert('Gagal menghapus foto.');
  }
}

async function updateProfile() {
  const username = document.getElementById('usernameInput').value.trim();
  const clubName = document.getElementById('clubNameInput').value.trim();
  const bio = document.getElementById('bioInput').value.trim();
  const country = document.getElementById('countryInput').value;
  const city = document.getElementById('cityInput').value.trim();

  if (!username || !clubName) {
    alert('Username dan Nama Klub wajib diisi!');
    return;
  }

  try {
    await updateDoc(doc(db, 'profiles', currentUserId), {
      username: username,
      club_name: clubName,
      bio: bio,
      country: country,
      city: city,
      updated_at: new Date().toISOString()
    });

    if (currentTeamId) {
      await updateDoc(doc(db, 'teams', currentTeamId), {
        team_name: clubName,
        updated_at: new Date().toISOString()
      });
    }

    document.getElementById('userName').textContent = username;
    document.getElementById('clubName').textContent = clubName;

    alert('✅ Profil berhasil diupdate! Silakan refresh halaman untuk memastikan sinkronisasi penuh.');
  } catch (err) {
    console.error('Error update profile:', err);
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${currentUserId}`);
  }
}

async function changePassword() {
  const newPass = document.getElementById('newPassword').value;
  const confirmPass = document.getElementById('confirmPassword').value;

  if (newPass !== confirmPass) {
    alert('Password baru dan konfirmasi tidak cocok!');
    return;
  }

  if (newPass.length < 6) {
    alert('Password minimal 6 karakter!');
    return;
  }

  try {
    if (!auth.currentUser) throw new Error('User belum login.');
    await updatePassword(auth.currentUser, newPass);
    alert('✅ Password berhasil diubah!');
    document.getElementById('passwordForm').reset();
  } catch (err) {
    alert('Gagal ubah password: ' + err.message + ' (Jika diminta, silakan login ulang terlebih dahulu).');
  }
}

function enable2FA() {
  alert('🔐 Fitur 2FA dikelola melalui Firebase Authentication Console (Multi-Factor Authentication).');
}

async function logoutAllDevices() {
  if (!confirm('Yakin ingin logout dari sesi ini?')) return;
  await signOut(auth);
  window.location.href = 'index.html';
}

document.addEventListener('DOMContentLoaded', async function() {
  try {
    const user = await getCurrentUserOnce();
    if (!user) { window.location.href = 'index.html'; return; }
    currentUserId = user.uid;

    const profile = await getOrCreateProfile(user);
    if (profile) {
      const username = profile.username || user.email.split('@')[0];
      document.getElementById('userName').textContent = username;
      document.getElementById('usernameInput').value = username;
      document.getElementById('emailInput').value = user.email || '';
      document.getElementById('clubNameInput').value = profile.club_name || '';
      document.getElementById('bioInput').value = profile.bio || '';
      document.getElementById('countryInput').value = profile.country || 'ID';
      document.getElementById('cityInput').value = profile.city || '';

      const avatarUrl = getSafeUserAvatarUrl(profile, username);
      const profileImg = document.getElementById('profileAvatar');
      const navImg = document.getElementById('navAvatar');
      if (profileImg) {
        profileImg.onerror = () => { profileImg.onerror = null; profileImg.src = FALLBACK_AVATAR_URL; };
        profileImg.src = avatarUrl;
      }
      if (navImg) {
        navImg.onerror = () => { navImg.onerror = null; navImg.src = FALLBACK_AVATAR_URL; };
        navImg.src = avatarUrl;
      }

      document.getElementById('diamondBalance').textContent = (profile.diamonds || 0).toLocaleString('id-ID');
      document.getElementById('goldBalance').textContent = (profile.gold || 0).toLocaleString('id-ID');
      document.getElementById('currencyBalance').textContent = (profile.currency || 0).toLocaleString('id-ID');
    }

    const team = await getOrCreateTeam(user, profile?.club_name);
    if (team) {
      currentTeamId = team.id;
      document.getElementById('clubName').textContent = team.team_name || 'My Club';
      if (!document.getElementById('clubNameInput').value) {
        document.getElementById('clubNameInput').value = team.team_name || '';
      }
      document.getElementById('clubRank').textContent = (team.wins || 0) + 'W-' + (team.draws || 0) + 'D-' + (team.losses || 0) + 'L';
      document.getElementById('popularityText').textContent = 'Popularitas Klub: ' + (team.popularity || 0) + '%';
      document.getElementById('popularityBar').style.width = (team.popularity || 0) + '%';
      document.getElementById('moralText').textContent = 'Moral Tim: ' + (team.moral || 0) + '%';
      document.getElementById('moralBar').style.width = (team.moral || 0) + '%';
    }

    await refreshReferralSummary(profile);
  } catch (error) {
    console.error('Akun error:', error);
  }
});

window.handleLogout = handleLogout;
window.switchAkunTab = switchAkunTab;
window.uploadAvatar = uploadAvatar;
window.removeAvatar = removeAvatar;
window.updateProfile = updateProfile;
window.changePassword = changePassword;
window.enable2FA = enable2FA;
window.logoutAllDevices = logoutAllDevices;
window.copyReferralInviteLink = copyReferralInviteLink;
window.requestExtendReferralLock = requestExtendReferralLock;
window.cancelExtendReferralLock = cancelExtendReferralLock;
window.confirmExtendReferralLock = confirmExtendReferralLock;
window.submitManualReferralBind = submitManualReferralBind;
