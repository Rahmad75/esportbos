export const PLAYGAMA_PUBLISHER_ID = 'p_e9714611-5504-47e9-87d5-f547e2713698';
const PLAYGAMA_BRIDGE_CDN = 'https://bridge.playgama.com/v2/stable/playgama-bridge.js';
const ADSTERRA_SOCIAL_BAR_SRC = 'https://pl31224049.profitableratecpmnetwork.com/e4/13/8f/e4138fe2b379adb70789402622bf9a37.js';

if (typeof window !== 'undefined') {
  window.PLAYGAMA_PUBLISHER_ID = PLAYGAMA_PUBLISHER_ID;
}

let sdkLoadPromise = null;
let bridgeInitPromise = null;
let activeRewardedPromise = null;
let activeInterstitialPromise = null;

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

export function loadPlaygamaBridgeScript(timeoutMs = 5000) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.bridge) {
    return Promise.resolve(window.bridge);
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const timer = setTimeout(() => finish(window.bridge || null), timeoutMs);

    const existing = Array.from(document.querySelectorAll('script[src]')).find((s) =>
      String(s.getAttribute('src') || '').includes('playgama-bridge.js')
    );
    if (existing) {
      if (window.bridge) {
        clearTimeout(timer);
        finish(window.bridge);
        return;
      }
      existing.addEventListener('load', () => {
        clearTimeout(timer);
        finish(window.bridge || null);
      }, { once: true });
      existing.addEventListener('error', () => {
        clearTimeout(timer);
        finish(null);
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = PLAYGAMA_BRIDGE_CDN;
    script.async = true;
    script.dataset.publisherId = PLAYGAMA_PUBLISHER_ID;
    script.onload = () => {
      clearTimeout(timer);
      finish(window.bridge || null);
    };
    script.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

export async function initPlaygamaAds() {
  if (typeof window === 'undefined') return null;
  if (bridgeInitPromise) return bridgeInitPromise;

  bridgeInitPromise = (async () => {
    try {
      if (window.pgAds && typeof window.pgAds.init === 'function') {
        try {
          await window.pgAds.init(PLAYGAMA_PUBLISHER_ID);
          if (typeof window.pgAds.updateTargeting === 'function') {
            window.pgAds.updateTargeting({
              gameId: 'esportbos-web',
              publisherId: PLAYGAMA_PUBLISHER_ID
            });
          }
        } catch (_) {}
      }

      const bridge = await loadPlaygamaBridgeScript();
      if (!bridge) return null;

      if (typeof bridge.initialize === 'function' && !bridge.__esportbosInitialized) {
        try {
          await bridge.initialize({
            publisherId: PLAYGAMA_PUBLISHER_ID
          });
          bridge.__esportbosInitialized = true;
        } catch (initErr) {
          console.warn('[Playgama] Bridge init fallback:', initErr?.message || initErr);
        }
      }

      window.__PLAYGAMA_BRIDGE_READY__ = Boolean(bridge.__esportbosInitialized);
      return bridge;
    } catch (err) {
      console.warn('[Playgama] Init warning:', err?.message || err);
      return null;
    }
  })();

  return bridgeInitPromise;
}

function isNativeBridgePlatform(bridge) {
  if (!bridge || !bridge.advertisement) return false;
  const pid = String(bridge.platform?.id || '').toLowerCase();
  // Pada platform 'mock' atau 'qa_tool' di browser standalone, gunakan modal Playgama web
  if (!pid || pid === 'mock' || pid === 'qa_tool' || pid === 'unsupported') {
    return false;
  }
  return true;
}

function runNativeBridgeRewarded(bridge, placement = 'start_match') {
  return new Promise((resolve) => {
    const adv = bridge.advertisement;
    const eventName = bridge.EVENT_NAME?.REWARDED_STATE_CHANGED || 'rewarded_state_changed';
    let rewardedReached = false;
    let settled = false;

    const cleanup = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      try {
        if (typeof adv.off === 'function') {
          adv.off(eventName, onStateChanged);
        }
      } catch (_) {}
      resolve(result);
    };

    const onStateChanged = (state) => {
      const st = String(state || '').toLowerCase();
      if (st === 'rewarded') {
        rewardedReached = true;
      } else if (st === 'closed') {
        cleanup({
          rewarded: rewardedReached,
          completed: rewardedReached,
          reason: rewardedReached ? 'rewarded' : 'closed_early',
          source: 'playgama-bridge',
          publisherId: PLAYGAMA_PUBLISHER_ID
        });
      } else if (st === 'failed') {
        cleanup({
          rewarded: false,
          completed: false,
          reason: 'failed',
          source: 'playgama-bridge',
          publisherId: PLAYGAMA_PUBLISHER_ID
        });
      }
    };

    const safetyTimer = setTimeout(() => {
      cleanup({
        rewarded: rewardedReached,
        completed: rewardedReached,
        reason: rewardedReached ? 'rewarded' : 'failed',
        source: 'playgama-bridge',
        publisherId: PLAYGAMA_PUBLISHER_ID
      });
    }, 65000);

    try {
      if (typeof adv.on === 'function') {
        adv.on(eventName, onStateChanged);
      }
      const maybePromise = adv.showRewarded(placement);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          cleanup({
            rewarded: false,
            completed: false,
            reason: 'failed',
            source: 'playgama-bridge',
            publisherId: PLAYGAMA_PUBLISHER_ID
          });
        });
      }
    } catch (_) {
      cleanup({
        rewarded: false,
        completed: false,
        reason: 'failed',
        source: 'playgama-bridge',
        publisherId: PLAYGAMA_PUBLISHER_ID
      });
    }
  });
}

function runNativeBridgeInterstitial(bridge, placement = 'level_complete_every_3') {
  return new Promise((resolve) => {
    const adv = bridge.advertisement;
    const eventName = bridge.EVENT_NAME?.INTERSTITIAL_STATE_CHANGED || 'interstitial_state_changed';
    let settled = false;

    const cleanup = (reason = 'closed') => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      try {
        if (typeof adv.off === 'function') {
          adv.off(eventName, onStateChanged);
        }
      } catch (_) {}
      resolve({ shown: reason !== 'failed', reason, source: 'playgama-bridge' });
    };

    const onStateChanged = (state) => {
      const st = String(state || '').toLowerCase();
      if (st === 'closed' || st === 'failed') {
        cleanup(st);
      }
    };

    const safetyTimer = setTimeout(() => cleanup('timeout'), 35000);

    try {
      if (typeof adv.on === 'function') {
        adv.on(eventName, onStateChanged);
      }
      const maybePromise = adv.showInterstitial(placement);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => cleanup('failed'));
      }
    } catch (_) {
      cleanup('failed');
    }
  });
}

function showStandaloneAdModal({
  mode = 'rewarded',
  actionLabel = 'Memulai Pertandingan',
  actionIcon = '📺',
  durationSeconds = 10,
  placement = 'start_match',
  levelNumber = null
} = {}) {
  ensureSocialBarLoaded();

  return new Promise((resolve) => {
    const existing = document.getElementById('adGateOverlay');
    if (existing) existing.remove();

    const isRewarded = mode === 'rewarded';
    const total = Math.max(1, Math.floor(Number(durationSeconds || (isRewarded ? 10 : 5))));
    let remaining = total;
    let settled = false;

    const overlay = document.createElement('div');
    overlay.id = 'adGateOverlay';
    overlay.className = 'ad-gate-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'adGateTitle');

    const titleText = isRewarded
      ? `${escapeHtml(actionIcon)} Playgama Rewarded Ad`
      : `📺 Playgama Interstitial (Level ${escapeHtml(String(levelNumber || ''))})`;

    const messageText = isRewarded
      ? 'Tonton iklan sampai selesai untuk mendapatkan reward & menjalankan match'
      : 'Jeda iklan singkat setiap 3 level selesai sebelum melanjutkan permainan';

    const subText = isRewarded
      ? `Aktivitas: <strong style="color:#f8fafc;">${escapeHtml(actionLabel)}</strong>.<br>Jika iklan ditutup di tengah jalan atau gagal, <strong>reward tidak diberikan dan match tidak berjalan</strong>.`
      : `Level ke-<strong>${escapeHtml(String(levelNumber || 3))}</strong> selesai! Tunggu <strong>${total} detik</strong> untuk lanjut.`;

    overlay.innerHTML = `
      <div class="ad-gate-modal">
        <div class="ad-gate-head">
          <h3 id="adGateTitle" class="ad-gate-title">${titleText}</h3>
          <span class="status-chip warn tabular-nums" id="adGateStatusChip">${isRewarded ? `REWARDED ${total}S` : `IKLAN ${total}S`}</span>
        </div>
        <div class="ad-gate-body">
          <p class="ad-gate-message">${messageText}</p>
          <p class="ad-gate-sub">${subText}</p>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:10px;">
            Playgama Ad Network • Publisher ID: <code style="color:#38bdf8;">${PLAYGAMA_PUBLISHER_ID}</code> • Placement: <code style="color:#cbd5e1;">${escapeHtml(placement)}</code>
          </div>
          <div class="ad-gate-timer-box">
            <div id="adGateCountdown" class="ad-gate-countdown tabular-nums">${remaining}</div>
            <div id="adGateTimerLabel" style="font-size:12px;color:#94a3b8;">Menayangkan iklan Playgama...</div>
            <div class="ad-gate-progress-track">
              <div id="adGateProgressFill" class="ad-gate-progress-fill" style="width:0%;"></div>
            </div>
          </div>
          <div class="ad-gate-actions">
            ${isRewarded
              ? '<button type="button" id="adGateCancelBtn" class="ad-gate-btn-cancel">Tutup Iklan (Tanpa Reward)</button>'
              : ''}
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

    const cleanup = (accepted, reason) => {
      if (settled) return;
      settled = true;
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
      resolve({
        rewarded: accepted,
        completed: accepted,
        shown: true,
        reason,
        source: 'playgama-web',
        publisherId: PLAYGAMA_PUBLISHER_ID
      });
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isRewarded) {
        cleanup(false, 'closed_early');
      }
    };
    document.addEventListener('keydown', onKeyDown);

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
          timerLabelEl.textContent = isRewarded
            ? 'Iklan selesai ditonton! Klik tombol di bawah untuk klaim reward.'
            : 'Iklan selesai! Silakan lanjutkan permainan.';
          timerLabelEl.style.color = '#4ade80';
        }
        if (progressEl) {
          progressEl.style.width = '100%';
          progressEl.classList.add('ready');
        }
        if (statusChipEl) {
          statusChipEl.textContent = isRewarded ? 'REWARD SIAP' : 'SELESAI';
          statusChipEl.className = 'status-chip ok tabular-nums';
        }
        if (proceedBtn) {
          proceedBtn.disabled = false;
          proceedBtn.classList.add('ready');
          proceedBtn.textContent = isRewarded ? `▶ Klaim & ${actionLabel}` : '▶ Lanjut Sekarang';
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

    cancelBtn?.addEventListener('click', () => cleanup(false, 'closed_early'));
    proceedBtn?.addEventListener('click', () => {
      if (remaining > 0 || proceedBtn.disabled) return;
      cleanup(true, isRewarded ? 'rewarded' : 'closed');
    });
  });
}

/**
 * Tampilkan iklan Playgama Rewarded.
 * HANYA mengembalikan `{ rewarded: true }` jika iklan selesai ditonton sampai habis.
 * Jika iklan gagal dimuat atau ditutup di tengah jalan -> `{ rewarded: false }`.
 */
export async function showPlaygamaRewarded({
  placement = 'start_match',
  actionLabel = 'Lanjutkan',
  actionIcon = '📺',
  durationSeconds = 10
} = {}) {
  if (activeRewardedPromise) return activeRewardedPromise;

  activeRewardedPromise = (async () => {
    try {
      const bridge = await initPlaygamaAds();
      if (isNativeBridgePlatform(bridge) && bridge.advertisement.isRewardedSupported) {
        return await runNativeBridgeRewarded(bridge, placement);
      }
      return await showStandaloneAdModal({
        mode: 'rewarded',
        actionLabel,
        actionIcon,
        durationSeconds,
        placement
      });
    } catch (_) {
      return {
        rewarded: false,
        completed: false,
        reason: 'failed',
        source: 'playgama-error',
        publisherId: PLAYGAMA_PUBLISHER_ID
      };
    } finally {
      activeRewardedPromise = null;
    }
  })();

  return activeRewardedPromise;
}

/**
 * Tampilkan iklan Playgama Interstitial (dipakai tiap 3 level selesai).
 */
export async function showPlaygamaInterstitial({
  placement = 'level_complete_every_3',
  levelNumber = 3,
  durationSeconds = 5
} = {}) {
  if (activeInterstitialPromise) return activeInterstitialPromise;

  activeInterstitialPromise = (async () => {
    try {
      const bridge = await initPlaygamaAds();
      if (isNativeBridgePlatform(bridge) && bridge.advertisement.isInterstitialSupported) {
        return await runNativeBridgeInterstitial(bridge, placement);
      }
      return await showStandaloneAdModal({
        mode: 'interstitial',
        actionLabel: 'Lanjut',
        actionIcon: '📺',
        durationSeconds,
        placement,
        levelNumber
      });
    } catch (_) {
      return { shown: false, reason: 'failed', source: 'playgama-error' };
    } finally {
      activeInterstitialPromise = null;
    }
  })();

  return activeInterstitialPromise;
}

export function detectSharePlatform() {
  if (typeof window === 'undefined') return 'web';
  const bridgePlatform = String(window.bridge?.platform?.id || '').toLowerCase();
  if (window.FBInstant || bridgePlatform === 'facebook') return 'facebook';
  if (window.Telegram?.WebApp || bridgePlatform === 'telegram') return 'telegram';
  return 'web';
}

export function buildSolokSharePayload({
  teamName = 'My Club',
  score = 0,
  rank = 1,
  matchScoreText = '',
  resultText = 'MENANG',
  periodLabel = 'Harian',
  referralCode = ''
} = {}) {
  const baseUrl = 'https://esportbos.com';
  const shareUrl = referralCode ? `${baseUrl}/?ref=${encodeURIComponent(referralCode)}` : baseUrl;
  const telegramBotUrl = referralCode
    ? `https://t.me/EsportBosBot?start=${encodeURIComponent(referralCode)}`
    : 'https://t.me/EsportBosBot';

  const scoreFmt = Number(score || 0).toLocaleString('id-ID');
  const text = `🏆 [${teamName}] baru ${resultText}${matchScoreText ? ` (${matchScoreText})` : ''} di EsportBos! Skor ${periodLabel}: ${scoreFmt} Poin (Rank #${rank}). Berani kalahkan timku? Main sekarang:`;

  return {
    text,
    shareUrl,
    telegramBotUrl,
    whatsappHref: `https://wa.me/?text=${encodeURIComponent(`${text} ${shareUrl}`)}`,
    facebookFeedHref: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(text)}`,
    facebookInboxHref: `https://www.facebook.com/dialog/send?app_id=966242223397117&link=${encodeURIComponent(shareUrl)}&redirect_uri=${encodeURIComponent(shareUrl)}`,
    telegramShareHref: `https://t.me/share/url?url=${encodeURIComponent(telegramBotUrl)}&text=${encodeURIComponent(text)}`
  };
}

export async function triggerNativePlatformShare(payload) {
  const platform = detectSharePlatform();
  const bridge = window.bridge;

  if (platform === 'facebook') {
    if (window.FBInstant && typeof window.FBInstant.shareAsync === 'function') {
      try {
        await window.FBInstant.shareAsync({
          intent: 'SHARE',
          text: payload.text,
          data: { url: payload.shareUrl }
        });
        return { shared: true, platform: 'facebook', method: 'fbinstant' };
      } catch (_) {}
    }
    if (bridge?.social?.isShareSupported && typeof bridge.social.share === 'function') {
      try {
        await bridge.social.share('solok_share_score');
        return { shared: true, platform: 'facebook', method: 'bridge' };
      } catch (_) {}
    }
    return { shared: false, platform: 'facebook', method: 'links' };
  }

  if (platform === 'telegram') {
    if (window.Telegram?.WebApp && typeof window.Telegram.WebApp.openTelegramLink === 'function') {
      try {
        window.Telegram.WebApp.openTelegramLink(payload.telegramShareHref);
        return { shared: true, platform: 'telegram', method: 'tg_webapp' };
      } catch (_) {}
    }
    if (bridge?.social?.isShareSupported && typeof bridge.social.share === 'function') {
      try {
        await bridge.social.share('solok_share_score');
        return { shared: true, platform: 'telegram', method: 'bridge' };
      } catch (_) {}
    }
    return { shared: false, platform: 'telegram', method: 'links' };
  }

  return { shared: false, platform: 'web', method: 'links' };
}

if (typeof window !== 'undefined') {
  window.EsportBosPlaygama = {
    publisherId: PLAYGAMA_PUBLISHER_ID,
    init: initPlaygamaAds,
    showRewarded: showPlaygamaRewarded,
    showInterstitial: showPlaygamaInterstitial,
    detectSharePlatform,
    buildSharePayload: buildSolokSharePayload
  };
}
