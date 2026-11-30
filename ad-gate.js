const DEFAULT_AD_GATE_SECONDS = 10;
const ADSTERRA_SOCIAL_BAR_SRC = 'https://pl31224049.profitableratecpmnetwork.com/e4/13/8f/e4138fe2b379adb70789402622bf9a37.js';

let activeGatePromise = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureSocialBarLoaded() {
  if (typeof document === 'undefined') return;
  const alreadyLoaded = Array.from(document.querySelectorAll('script[src]')).some((s) =>
    String(s.getAttribute('src') || '').includes('e4138fe2b379adb70789402622bf9a37')
  );
  if (alreadyLoaded) return;
  const script = document.createElement('script');
  script.src = ADSTERRA_SOCIAL_BAR_SRC;
  script.async = true;
  document.body.appendChild(script);
}

/**
 * Interceptor gerbang iklan Adsterra Social Bar sebelum aktivitas utama (Match / Latihan).
 * Mengembalikan Promise<boolean>: true jika player selesai menunggu 10 detik dan klik Lanjut,
 * false jika player membatalkan.
 */
export function requireAdGate({
  actionLabel = 'Memulai Aktivitas',
  actionIcon = '📺',
  durationSeconds = DEFAULT_AD_GATE_SECONDS
} = {}) {
  if (activeGatePromise) return activeGatePromise;

  ensureSocialBarLoaded();

  activeGatePromise = new Promise((resolve) => {
    const existing = document.getElementById('adGateOverlay');
    if (existing) existing.remove();

    const total = Math.max(1, Math.floor(Number(durationSeconds || DEFAULT_AD_GATE_SECONDS)));
    let remaining = total;

    const overlay = document.createElement('div');
    overlay.id = 'adGateOverlay';
    overlay.className = 'ad-gate-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'adGateTitle');

    overlay.innerHTML = `
      <div class="ad-gate-modal">
        <div class="ad-gate-head">
          <h3 id="adGateTitle" class="ad-gate-title">${escapeHtml(actionIcon)} Gerbang Sponsor Wajib</h3>
          <span class="status-chip warn tabular-nums" id="adGateStatusChip">IKLAN ${total} DETIK</span>
        </div>
        <div class="ad-gate-body">
          <p class="ad-gate-message">Tonton iklan sebentar untuk memulai</p>
          <p class="ad-gate-sub">
            Aktivitas: <strong style="color:#f8fafc;">${escapeHtml(actionLabel)}</strong>.<br>
            Lihat Social Bar / iklan Adsterra di halaman ini selama <strong>${total} detik</strong> sebelum melanjutkan ke server.
          </p>
          <div class="ad-gate-timer-box">
            <div id="adGateCountdown" class="ad-gate-countdown tabular-nums">${remaining}</div>
            <div id="adGateTimerLabel" style="font-size:12px;color:#94a3b8;">Menunggu penayangan iklan...</div>
            <div class="ad-gate-progress-track">
              <div id="adGateProgressFill" class="ad-gate-progress-fill" style="width:0%;"></div>
            </div>
          </div>
          <div class="ad-gate-actions">
            <button type="button" id="adGateCancelBtn" class="ad-gate-btn-cancel">Batal</button>
            <button type="button" id="adGateProceedBtn" class="ad-gate-btn-proceed" disabled>
              ⏳ Tunggu ${remaining} detik...
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const countdownEl = document.getElementById('adGateCountdown');
    const timerLabelEl = document.getElementById('adGateTimerLabel');
    const progressEl = document.getElementById('adGateProgressFill');
    const statusChipEl = document.getElementById('adGateStatusChip');
    const cancelBtn = document.getElementById('adGateCancelBtn');
    const proceedBtn = document.getElementById('adGateProceedBtn');

    let timerId = null;

    const cleanup = (accepted) => {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      overlay.remove();
      activeGatePromise = null;
      resolve(accepted);
    };

    const updateUI = () => {
      const elapsed = total - remaining;
      const pct = Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));

      if (progressEl) {
        progressEl.style.width = `${pct}%`;
      }

      if (remaining > 0) {
        if (countdownEl) countdownEl.textContent = String(remaining);
        if (proceedBtn) {
          proceedBtn.disabled = true;
          proceedBtn.textContent = `⏳ Tunggu ${remaining} detik...`;
        }
      } else {
        if (countdownEl) {
          countdownEl.textContent = '✓';
          countdownEl.classList.add('ready');
        }
        if (timerLabelEl) {
          timerLabelEl.textContent = 'Waktu tunggu selesai! Silakan klik Lanjut.';
          timerLabelEl.style.color = '#4ade80';
        }
        if (progressEl) {
          progressEl.style.width = '100%';
          progressEl.classList.add('ready');
        }
        if (statusChipEl) {
          statusChipEl.textContent = 'SIAP LANJUT';
          statusChipEl.className = 'status-chip ok tabular-nums';
        }
        if (proceedBtn) {
          proceedBtn.disabled = false;
          proceedBtn.classList.add('ready');
          proceedBtn.textContent = `▶ Lanjut ${actionLabel}`;
        }
      }
    };

    updateUI();

    timerId = setInterval(() => {
      remaining = Math.max(0, remaining - 1);
      updateUI();
      if (remaining <= 0 && timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    }, 1000);

    cancelBtn?.addEventListener('click', () => cleanup(false));
    proceedBtn?.addEventListener('click', () => {
      if (remaining > 0 || proceedBtn.disabled) return;
      cleanup(true);
    });
  });

  return activeGatePromise;
}
