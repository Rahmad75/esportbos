import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  auth,
  ensureFirestoreReady,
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
    container.style.cssText = 'font-size:12px;color:#999;padding:8px 12px;border:1px solid #333;border-radius:6px;background:rgba(255,255,255,0.03);';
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
  syncRegisterConsentState();
}

async function handleLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const submitBtn = document.querySelector('#loginForm button[type="submit"]');
  const originalText = submitBtn ? submitBtn.textContent : 'Login';

  if (!email || !password) {
    alert('❌ Email dan password wajib diisi!');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Menghubungkan...';
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    await credential.user.getIdToken();
    await ensureFirestoreReady(3, 1000);
    await withFirestoreRetry(() => getOrCreateProfile(credential.user), 3, 1000);
    await withFirestoreRetry(() => getOrCreateTeam(credential.user), 3, 1000);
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
    await ensureFirestoreReady(3, 1000);
    await withFirestoreRetry(() => getOrCreateProfile(credential.user, {
      username,
      club_name: clubName,
      referred_by: referral || null
    }), 3, 1000);
    await withFirestoreRetry(() => getOrCreateTeam(credential.user, clubName), 3, 1000);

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
