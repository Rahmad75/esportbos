import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  deleteUser,
  updateProfile,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  auth,
  db,
  ensureFirestoreReady,
  fetchClientIp,
  getOrCreateDeviceId,
  getOrCreateProfile,
  getOrCreateTeam,
  isFirestoreOfflineError,
  withFirestoreRetry
} from './firebase-config.js';
import { apiFetch } from './api-config.js';

const TURNSTILE_ALLOWED_HOSTS = new Set(['esportbos.com', 'www.esportbos.com']);
const REGISTER_CONSENT_ERROR_MSG = 'Harap centang persetujuan Terms dan Privacy Policy dulu';
let turnstileScriptPromise = null;
let turnstileWidgetId = null;

function isRegisterConsentChecked() {
  const checkbox = document.getElementById('registerAgreeTerms');
  return Boolean(checkbox && checkbox.checked);
}

function hideRegisterConsentError() {
  const errEl = document.getElementById('registerConsentError');
  if (errEl) {
    errEl.style.display = 'none';
    errEl.textContent = '';
  }
}

function showRegisterConsentError() {
  const errEl = document.getElementById('registerConsentError');
  if (errEl) {
    errEl.textContent = REGISTER_CONSENT_ERROR_MSG;
    errEl.style.display = 'block';
  }
  const checkbox = document.getElementById('registerAgreeTerms');
  if (checkbox) {
    checkbox.focus();
  }
  alert(REGISTER_CONSENT_ERROR_MSG);
}

function showRegisterDeviceNotice(message) {
  const box = document.getElementById('registerDeviceNotice');
  if (box) {
    box.textContent = message;
    box.style.display = 'block';
  }
}

function hideRegisterDeviceNotice() {
  const box = document.getElementById('registerDeviceNotice');
  if (box) {
    box.textContent = '';
    box.style.display = 'none';
  }
}

function showLoginReasonBanner(message, isWarning = false) {
  const box = document.getElementById('loginReasonBanner');
  if (!box) return;
  box.textContent = message;
  box.style.display = 'block';
  if (isWarning) {
    box.style.background = '#fffbeb';
    box.style.borderColor = '#f59e0b';
    box.style.color = '#92400e';
  } else {
    box.style.background = '#fef2f2';
    box.style.borderColor = '#fca5a5';
    box.style.color = '#991b1b';
  }
}

function hideLoginReasonBanner() {
  const box = document.getElementById('loginReasonBanner');
  if (box) {
    box.textContent = '';
    box.style.display = 'none';
  }
}

function appendBoundedUnique(existingList, newItem, maxItems = 20) {
  const list = Array.isArray(existingList) ? existingList.map((v) => String(v || '').trim()).filter(Boolean) : [];
  const clean = String(newItem || '').trim();
  if (!clean || clean === 'unknown') return list.slice(-maxItems);
  if (!list.includes(clean)) {
    list.push(clean);
  }
  return list.length > maxItems ? list.slice(-maxItems) : list;
}

async function checkExistingDeviceOwner(deviceId) {
  if (!deviceId || deviceId === 'DEV-BROWSER-ANON') {
    return { exists: false, ownerUid: null, teamName: null };
  }

  try {
    await ensureFirestoreReady(2, 600);
    const lockRef = doc(db, 'device_locks', deviceId);
    const snap = await withFirestoreRetry(() => getDoc(lockRef), 2, 600);
    if (snap.exists()) {
      const data = snap.data() || {};
      return {
        exists: true,
        ownerUid: String(data.owner_uid || ''),
        teamName: String(data.team_name || 'Akun Terdaftar')
      };
    }
  } catch (err) {
    console.warn('Firestore device_locks check fallback:', err?.message || err);
  }

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;
    try {
      const res = await apiFetch(`/api/auth/check-device?deviceId=${encodeURIComponent(deviceId)}`, {
        method: 'GET',
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {})
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.exists) {
          return {
            exists: true,
            ownerUid: String(data.ownerUid || ''),
            teamName: String(data.teamName || 'Akun Terdaftar')
          };
        }
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch (err) {
    console.warn('Backend check-device fallback:', err?.message || err);
  }

  return { exists: false, ownerUid: null, teamName: null };
}

function syncRegisterConsentState() {
  const checkbox = document.getElementById('registerAgreeTerms');
  const submitBtn = document.getElementById('registerSubmitBtn') || document.querySelector('#registerForm button[type="submit"]');
  const agreed = Boolean(checkbox && checkbox.checked);

  if (submitBtn) {
    submitBtn.classList.toggle('btn-register-locked', !agreed);
    submitBtn.setAttribute('aria-disabled', agreed ? 'false' : 'true');
  }

  if (agreed) {
    hideRegisterConsentError();
  }
}

function initRegisterConsentControls() {
  try {
    getOrCreateDeviceId();
  } catch (_) {}

  const reasonParam = new URLSearchParams(window.location.search).get('reason');
  if (reasonParam === 'blocked_account') {
    showLoginReasonBanner('🚫 Akun Anda telah diblokir oleh Admin karena indikasi akun ganda.', false);
  } else if (reasonParam === 'admin_forbidden') {
    showLoginReasonBanner('🚫 Akses ditolak. Halaman Admin hanya untuk Owner resmi.', false);
  } else if (reasonParam === 'login_required') {
    showLoginReasonBanner('Silakan login terlebih dahulu untuk melanjutkan.', true);
  }

  const checkbox = document.getElementById('registerAgreeTerms');
  const submitBtn = document.getElementById('registerSubmitBtn') || document.querySelector('#registerForm button[type="submit"]');
  const registerForm = document.getElementById('registerForm');

  if (!checkbox || checkbox.dataset.consentBound === 'true') {
    syncRegisterConsentState();
    return;
  }

  checkbox.dataset.consentBound = 'true';
  checkbox.checked = false;
  syncRegisterConsentState();

  checkbox.addEventListener('change', () => {
    syncRegisterConsentState();
  });

  document.querySelectorAll('.register-consent-label a').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.stopPropagation();
    });
  });

  if (submitBtn) {
    submitBtn.addEventListener('click', (event) => {
      if (!isRegisterConsentChecked()) {
        event.preventDefault();
        event.stopPropagation();
        showRegisterConsentError();
      }
    });
  }

  if (registerForm) {
    registerForm.addEventListener('submit', (event) => {
      if (!isRegisterConsentChecked()) {
        event.preventDefault();
        event.stopPropagation();
        showRegisterConsentError();
      }
    }, true);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initRegisterConsentControls);
} else {
  initRegisterConsentControls();
}

function isTurnstileEnabledHost() {
  return TURNSTILE_ALLOWED_HOSTS.has(window.location.hostname.toLowerCase());
}

function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => reject(new Error('Gagal memuat widget Turnstile'));
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

async function initTurnstileWidget() {
  const container = document.getElementById('turnstileContainer');
  if (!container) return;

  if (!isTurnstileEnabledHost()) {
    container.textContent = '🔒 Verifikasi Turnstile aktif otomatis di esportbos.com';
    container.style.cssText = 'font-size:12px;color:#222222;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;';
    return;
  }

  try {
    const turnstile = await loadTurnstileScript();
    if (!turnstile) return;

    if (turnstileWidgetId !== null) {
      turnstile.reset(turnstileWidgetId);
      return;
    }

    const sitekey = container.dataset.sitekey || '0x4AAAAAAEsqpET_2vCL9a-h';
    turnstileWidgetId = turnstile.render(container, {
      sitekey,
      'error-callback': () => true
    });
  } catch (err) {
    console.warn('Turnstile widget unavailable:', err.message);
  }
}

function showRegister() {
  const loginEl = document.getElementById('login');
  const regEl = document.getElementById('register');
  if (loginEl) loginEl.style.display = 'none';
  if (regEl) regEl.style.display = 'block';
  const checkbox = document.getElementById('registerAgreeTerms');
  if (checkbox) checkbox.checked = false;
  hideRegisterConsentError();
  hideRegisterDeviceNotice();
  syncRegisterConsentState();
  initTurnstileWidget();
}

function showLogin() {
  const regEl = document.getElementById('register');
  const loginEl = document.getElementById('login');
  if (regEl) regEl.style.display = 'none';
  if (loginEl) loginEl.style.display = 'block';
  const checkbox = document.getElementById('registerAgreeTerms');
  if (checkbox) checkbox.checked = false;
  hideRegisterConsentError();
  hideRegisterDeviceNotice();
  syncRegisterConsentState();
}

async function handleLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const submitBtn = document.querySelector('#loginForm button[type="submit"]');
  const originalText = submitBtn ? submitBtn.textContent : 'Login';

  hideLoginReasonBanner();

  if (!email || !password) {
    alert('❌ Email dan password wajib diisi!');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Menghubungkan...';
  }

  try {
    const deviceId = getOrCreateDeviceId();
    const credential = await signInWithEmailAndPassword(auth, email, password);
    const idToken = await credential.user.getIdToken();
    const [clientIp] = await Promise.all([
      fetchClientIp(),
      ensureFirestoreReady(3, 1000)
    ]);

    const profile = await withFirestoreRetry(
      () => getOrCreateProfile(credential.user, { device_id: deviceId, last_ip: clientIp }),
      3,
      1000
    );
    const team = await withFirestoreRetry(
      () => getOrCreateTeam(credential.user, profile?.club_name),
      3,
      1000
    );

    if (profile?.is_blocked === true) {
      await signOut(auth).catch(() => {});
      const blockedMsg = '🚫 Akun Anda telah diblokir oleh Admin karena pelanggaran 1 Device = 1 Akun. Hubungi Admin jika butuh bantuan.';
      showLoginReasonBanner(blockedMsg, false);
      alert(blockedMsg);
      return;
    }

    const nowIso = new Date().toISOString();
    const accName = String(
      profile?.username ||
      credential.user.displayName ||
      profile?.club_name ||
      email.split('@')[0] ||
      'Manager'
    ).trim().slice(0, 80);
    const myTeamName = String(team?.team_name || profile?.club_name || `${accName} FC`).trim().slice(0, 80);

    let multiAccountWarning = null;
    if (deviceId && deviceId !== 'DEV-BROWSER-ANON') {
      try {
        const lockRef = doc(db, 'device_locks', deviceId);
        const lockSnap = await withFirestoreRetry(() => getDoc(lockRef), 2, 600);
        if (!lockSnap.exists()) {
          await withFirestoreRetry(() => setDoc(lockRef, {
            device_id: deviceId,
            owner_uid: credential.user.uid,
            team_name: myTeamName,
            created_at: nowIso,
            updated_at: nowIso
          }), 2, 600);
        } else {
          const lockData = lockSnap.data() || {};
          if (lockData.owner_uid && lockData.owner_uid !== credential.user.uid) {
            const existingTeam = String(lockData.team_name || lockData.owner_uid).trim().slice(0, 80);
            multiAccountWarning = `Akun ${accName} login dari Device yang sudah punya Akun ${existingTeam}`.slice(0, 300);

            const logId = `MAL-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
            await withFirestoreRetry(() => setDoc(doc(db, 'multi_account_logs', logId), {
              account_uid: credential.user.uid,
              account_name: accName,
              existing_uid: String(lockData.owner_uid).slice(0, 128),
              existing_team_name: existingTeam,
              device_id: deviceId,
              ip: clientIp && clientIp !== 'unknown' ? clientIp : null,
              message: multiAccountWarning,
              created_at: nowIso
            }), 2, 600).catch((logErr) => {
              console.warn('Multi-account log write skipped:', logErr?.message || logErr);
            });
          }
        }
      } catch (lockErr) {
        console.warn('Device lock login check warning:', lockErr?.message || lockErr);
      }
    }

    try {
      const nextDevices = appendBoundedUnique(profile?.device_ids, deviceId, 20);
      const nextIps = appendBoundedUnique(profile?.known_ips, clientIp, 20);
      const profileUpdatePayload = {
        device_id: deviceId,
        device_ids: nextDevices,
        last_login_at: nowIso,
        updated_at: nowIso
      };
      if (clientIp && clientIp !== 'unknown') {
        profileUpdatePayload.last_ip = clientIp;
        profileUpdatePayload.known_ips = nextIps;
      }
      if (multiAccountWarning) {
        profileUpdatePayload.multi_account_warning = multiAccountWarning;
      }
      await withFirestoreRetry(() => updateDoc(doc(db, 'profiles', credential.user.uid), profileUpdatePayload), 2, 600);
    } catch (profErr) {
      console.warn('Profile device/IP update skipped:', profErr?.message || profErr);
    }

    try {
      const syncRes = await apiFetch('/api/auth/device-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Device-Id': deviceId
        },
        body: JSON.stringify({
          mode: 'login',
          deviceId,
          teamName: myTeamName,
          accountName: accName
        })
      });
      if (syncRes.status === 403) {
        const errData = await syncRes.json().catch(() => ({}));
        await signOut(auth).catch(() => {});
        const msg = errData?.error || '🚫 Akun Anda telah diblokir oleh Admin.';
        showLoginReasonBanner(msg, false);
        alert(msg);
        return;
      }
      if (syncRes.ok) {
        const syncData = await syncRes.json().catch(() => ({}));
        if (!multiAccountWarning && syncData?.multiAccountWarning) {
          multiAccountWarning = syncData.multiAccountWarning;
        }
      }
    } catch (syncErr) {
      console.warn('Backend device-sync login warning:', syncErr?.message || syncErr);
    }

    if (multiAccountWarning) {
      alert(`⚠️ Peringatan Keamanan: ${multiAccountWarning}. Aktivitas login ini dicatat untuk Admin.`);
    }

    window.location.href = 'dashboard.html';
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      alert('❌ Gagal terhubung ke server, cek koneksi / buka di tab baru');
    } else {
      alert('❌ Login gagal: ' + (err.message || err.code));
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  }
}

async function handleRegister() {
  if (!isRegisterConsentChecked()) {
    showRegisterConsentError();
    return;
  }

  hideRegisterDeviceNotice();

  const username = document.getElementById('registerUsername').value.trim();
  const email = document.getElementById('registerEmail').value.trim();
  const password = document.getElementById('registerPassword').value;
  const clubName = document.getElementById('registerClubName').value.trim();
  const referral = document.getElementById('registerReferral').value.trim();
  const submitBtn = document.getElementById('registerSubmitBtn') || document.querySelector('#registerForm button[type="submit"]');
  const originalText = submitBtn ? submitBtn.textContent : 'Buat Akun';

  if (!username || !email || !password || !clubName) {
    alert('❌ Semua field wajib diisi!');
    return;
  }

  if (password.length < 6) {
    alert('❌ Password minimal 6 karakter!');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memproses...';
  }

  try {
    const deviceId = getOrCreateDeviceId();
    const [clientIp, existingDevice] = await Promise.all([
      fetchClientIp(),
      checkExistingDeviceOwner(deviceId)
    ]);

    if (existingDevice.exists) {
      const rejectMsg = `1 Device = 1 Akun. Device ini sudah punya akun: ${existingDevice.teamName || 'Akun Terdaftar'}. Silahkan Login dengan akun tersebut. Jika kamu adalah admin / untuk testing, hubungi Admin.`;
      showRegisterDeviceNotice(rejectMsg);
      alert(rejectMsg);
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const isTestMode = urlParams.get('test') === 'true';

    if (!isTestMode && isTurnstileEnabledHost()) {
      const token = (window.turnstile && turnstileWidgetId !== null)
        ? window.turnstile.getResponse(turnstileWidgetId)
        : (document.querySelector('[name="cf-turnstile-response"]')?.value || '');

      if (!token) {
        alert('❌ Silakan selesaikan verifikasi captcha terlebih dahulu.');
        return;
      }

      const captchaResponse = await apiFetch('/api/verify-captcha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      const captchaData = await captchaResponse.json();
      if (!captchaResponse.ok || !captchaData.success) {
        alert('❌ Verifikasi captcha gagal. Coba lagi.');
        if (window.turnstile && turnstileWidgetId !== null) {
          window.turnstile.reset(turnstileWidgetId);
        }
        return;
      }
    }

    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(credential.user, { displayName: username });
    const idToken = await credential.user.getIdToken();
    const nowIso = new Date().toISOString();

    try {
      const syncRes = await apiFetch('/api/auth/device-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Device-Id': deviceId
        },
        body: JSON.stringify({
          mode: 'register',
          deviceId,
          teamName: clubName.slice(0, 80),
          accountName: username.slice(0, 80)
        })
      });
      if (syncRes.status === 409) {
        const errData = await syncRes.json().catch(() => ({}));
        const rejectMsg = errData?.error || '1 Device = 1 Akun. Device ini sudah punya akun terdaftar.';
        await deleteUser(credential.user).catch(() => {});
        await signOut(auth).catch(() => {});
        showRegisterDeviceNotice(rejectMsg);
        alert(rejectMsg);
        return;
      }
    } catch (syncErr) {
      console.warn('Backend register device-sync fallback:', syncErr?.message || syncErr);
    }

    await ensureFirestoreReady(3, 1000);
    await withFirestoreRetry(() => getOrCreateProfile(credential.user, {
      username,
      club_name: clubName,
      referred_by: referral || null,
      device_id: deviceId,
      last_ip: clientIp
    }), 3, 1000);
    await withFirestoreRetry(() => getOrCreateTeam(credential.user, clubName), 3, 1000);

    if (deviceId && deviceId !== 'DEV-BROWSER-ANON') {
      try {
        await withFirestoreRetry(() => setDoc(doc(db, 'device_locks', deviceId), {
          device_id: deviceId,
          owner_uid: credential.user.uid,
          team_name: clubName.slice(0, 80),
          created_at: nowIso,
          updated_at: nowIso
        }), 2, 600);
      } catch (lockErr) {
        console.warn('Device lock save skipped:', lockErr?.message || lockErr);
      }
    }

    try {
      const bindRes = await apiFetch('/api/economy/referral/bind', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ referralCode: referral || '' })
      });
      if (!bindRes.ok && referral) {
        console.warn('Referral bind skipped/rejected:', await bindRes.text());
      }
    } catch (bindErr) {
      console.warn('Referral bind error:', bindErr?.message || bindErr);
    }

    await signOut(auth);

    alert('✅ Registrasi berhasil! Silakan login.');
    showLogin();
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      alert('❌ Gagal terhubung ke server, cek koneksi / buka di tab baru');
    } else {
      alert('❌ Registrasi gagal: ' + (err.message || err.code));
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
    syncRegisterConsentState();
  }
}

window.showRegister = showRegister;
window.showLogin = showLogin;
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
