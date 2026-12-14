export const PLAYGAMA_PUBLISHER_ID = 'p_e9714611-5504-47e9-87d5-f547e2713698';
const PLAYGAMA_BRIDGE_CDN = 'https://bridge.playgama.com/v2/stable/playgama-bridge.js';
const PLAYGAMA_LOAD_TIMEOUT_MS = 3000;
const PLAYGAMA_UNAVAILABLE_MSG = 'Iklan belum tersedia, coba lagi nanti';

if (typeof window !== 'undefined') {
  window.PLAYGAMA_PUBLISHER_ID = PLAYGAMA_PUBLISHER_ID;
}

let sdkLoadPromise = null;
let bridgeInitPromise = null;
let activeRewardedPromise = null;
let activeInterstitialPromise = null;
let toastHideTimer = null;

function isPlaygamaInjectedNode(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node.id === 'playgamaAdStatusToast') return false;
  const idStr = String(node.id || '').toLowerCase();
  const classStr = typeof node.className === 'string' ? node.className.toLowerCase() : '';
  const srcStr = String(node.getAttribute?.('src') || '').toLowerCase();
  if (
    idStr.includes('playgama') ||
    classStr.includes('playgama') ||
    idStr.includes('pg-ad') ||
    classStr.includes('pg-ad') ||
    srcStr.includes('playgama') ||
    node.hasAttribute?.('data-playgama') ||
    node.id === 'adGateOverlay'
  ) {
    return true;
  }
  return false;
}

function cleanupStuckPlaygamaDom(preExistingBodyNodes = null) {
  if (typeof document === 'undefined') return;

  try {
    const knownNodes = document.querySelectorAll(
      '[id*="playgama" i], [class*="playgama" i], [data-playgama], iframe[src*="playgama" i], [id*="pg-ad" i], [class*="pg-ad" i], #adGateOverlay'
    );
    knownNodes.forEach((el) => {
      if (el.id === 'playgamaAdStatusToast' || el.closest?.('#playgamaAdStatusToast')) return;
      el.remove();
    });

    if (preExistingBodyNodes && document.body) {
      Array.from(document.body.children).forEach((child) => {
        if (preExistingBodyNodes.has(child)) return;
        if (child.id === 'playgamaAdStatusToast') return;
        const tag = String(child.tagName || '').toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'link') return;

        const cs = window.getComputedStyle(child);
        const rect = child.getBoundingClientRect();
        const isFullscreenOverlay =
          cs.position === 'fixed' &&
          rect.width >= window.innerWidth * 0.7 &&
          rect.height >= window.innerHeight * 0.7;

        if (isFullscreenOverlay || isPlaygamaInjectedNode(child)) {
          child.remove();
        }
      });
    }

    if (document.body) {
      if (document.body.style.overflow === 'hidden') document.body.style.overflow = '';
      if (document.body.style.pointerEvents === 'none') document.body.style.pointerEvents = '';
    }
    if (document.documentElement) {
      if (document.documentElement.style.overflow === 'hidden') document.documentElement.style.overflow = '';
      if (document.documentElement.style.pointerEvents === 'none') document.documentElement.style.pointerEvents = '';
    }
  } catch (_) {}
}

function schedulePlaygamaCleanup(preExistingBodyNodes = null) {
  cleanupStuckPlaygamaDom(preExistingBodyNodes);
  setTimeout(() => cleanupStuckPlaygamaDom(preExistingBodyNodes), 120);
  setTimeout(() => cleanupStuckPlaygamaDom(preExistingBodyNodes), 400);
}

function hidePlaygamaStatusToast() {
  if (toastHideTimer) {
    clearTimeout(toastHideTimer);
    toastHideTimer = null;
  }
  if (typeof document === 'undefined') return;
  const el = document.getElementById('playgamaAdStatusToast');
  if (el) el.remove();
}

function showPlaygamaStatusToast(message, variant = 'loading', autoCloseMs = 0) {
  if (typeof document === 'undefined' || !document.body) return;
  hidePlaygamaStatusToast();

  const wrap = document.createElement('div');
  wrap.id = 'playgamaAdStatusToast';
  wrap.setAttribute('role', 'status');
  wrap.setAttribute('aria-live', 'polite');
  // Non-blocking floating notice: dashboard & halaman tetap 100% bisa diklik
  wrap.style.cssText = [
    'position:fixed',
    'right:20px',
    'bottom:20px',
    'z-index:2147483000',
    'pointer-events:none',
    'max-width:340px'
  ].join(';');

  const isWarn = variant === 'warn' || variant === 'error';
  const card = document.createElement('div');
  card.style.cssText = [
    'pointer-events:auto',
    'display:flex',
    'align-items:center',
    'gap:10px',
    'padding:12px 16px',
    'border-radius:10px',
    'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
    'font-size:13px',
    'font-weight:700',
    'line-height:1.4',
    'box-shadow:0 10px 28px rgba(15,23,42,0.22)',
    isWarn
      ? 'background:#fef2f2;color:#991b1b;border:1px solid #fca5a5'
      : 'background:#0f172a;color:#f8fafc;border:1px solid #334155'
  ].join(';');

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  card.appendChild(textSpan);

  if (isWarn) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Tutup pesan');
    closeBtn.style.cssText =
      'margin-left:auto;background:transparent;border:none;color:#991b1b;font-size:18px;font-weight:800;cursor:pointer;line-height:1;padding:0 2px;';
    closeBtn.addEventListener('click', hidePlaygamaStatusToast);
    card.appendChild(closeBtn);
  }

  wrap.appendChild(card);
  document.body.appendChild(wrap);

  if (autoCloseMs > 0) {
    toastHideTimer = setTimeout(hidePlaygamaStatusToast, autoCloseMs);
  }
}

function withTimeout(promise, timeoutMs, fallbackValue = null) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(fallbackValue);
    }, timeoutMs);

    Promise.resolve(promise)
      .then((val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(fallbackValue);
      });
  });
}

export function loadPlaygamaBridgeScript(timeoutMs = PLAYGAMA_LOAD_TIMEOUT_MS) {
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
    let scriptEl = null;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      if (!val) {
        sdkLoadPromise = null;
        if (scriptEl && !window.bridge) {
          try { scriptEl.remove(); } catch (_) {}
        }
      }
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

    scriptEl = document.createElement('script');
    scriptEl.src = PLAYGAMA_BRIDGE_CDN;
    scriptEl.async = true;
    scriptEl.dataset.publisherId = PLAYGAMA_PUBLISHER_ID;
    scriptEl.onload = () => {
      clearTimeout(timer);
      finish(window.bridge || null);
    };
    scriptEl.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    document.head.appendChild(scriptEl);
  });

  return sdkLoadPromise;
}

export async function initPlaygamaAds(timeoutMs = PLAYGAMA_LOAD_TIMEOUT_MS) {
  if (typeof window === 'undefined') return null;
  if (window.bridge && window.bridge.__esportbosInitialized) {
    return window.bridge;
  }
  if (bridgeInitPromise) return bridgeInitPromise;

  const deadline = Date.now() + timeoutMs;

  bridgeInitPromise = (async () => {
    try {
      if (window.pgAds && typeof window.pgAds.init === 'function') {
        try {
          await withTimeout(window.pgAds.init(PLAYGAMA_PUBLISHER_ID), Math.max(500, deadline - Date.now()), null);
          if (typeof window.pgAds.updateTargeting === 'function') {
            window.pgAds.updateTargeting({
              gameId: 'esportbos-web',
              publisherId: PLAYGAMA_PUBLISHER_ID
            });
          }
        } catch (_) {}
      }

      const remainingForScript = Math.max(300, deadline - Date.now());
      const bridge = await loadPlaygamaBridgeScript(remainingForScript);
      if (!bridge) {
        bridgeInitPromise = null;
        return null;
      }

      if (typeof bridge.initialize === 'function' && !bridge.__esportbosInitialized) {
        const remainingForInit = Math.max(300, deadline - Date.now());
        const initOk = await withTimeout(
          bridge.initialize({ publisherId: PLAYGAMA_PUBLISHER_ID }).then(() => true),
          remainingForInit,
          false
        );
        if (!initOk) {
          bridgeInitPromise = null;
          return null;
        }
        bridge.__esportbosInitialized = true;
      }

      window.__PLAYGAMA_BRIDGE_READY__ = Boolean(bridge.__esportbosInitialized);
      return bridge;
    } catch (err) {
      console.warn('[Playgama] Init warning:', err?.message || err);
      bridgeInitPromise = null;
      return null;
    }
  })();

  const result = await bridgeInitPromise;
  if (!result) {
    bridgeInitPromise = null;
  }
  return result;
}

function isPlaygamaRewardedSupported(bridge) {
  if (!bridge || !bridge.advertisement) return false;
  const pid = String(bridge.platform?.id || '').toLowerCase();
  if (pid === 'unsupported') return false;
  return Boolean(bridge.advertisement.isRewardedSupported);
}

function isPlaygamaInterstitialSupported(bridge) {
  if (!bridge || !bridge.advertisement) return false;
  const pid = String(bridge.platform?.id || '').toLowerCase();
  if (pid === 'unsupported') return false;
  return Boolean(bridge.advertisement.isInterstitialSupported);
}

function runNativeBridgeRewarded(
  bridge,
  placement = 'start_match',
  loadTimeoutMs = PLAYGAMA_LOAD_TIMEOUT_MS,
  preExistingBodyNodes = null
) {
  return new Promise((resolve) => {
    const adv = bridge.advertisement;
    const eventName = bridge.EVENT_NAME?.REWARDED_STATE_CHANGED || 'rewarded_state_changed';
    let rewardedReached = false;
    let adOpened = false;
    let settled = false;

    const cleanup = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(loadTimer);
      clearTimeout(safetyTimer);
      try {
        if (typeof adv.off === 'function') {
          adv.off(eventName, onStateChanged);
        }
      } catch (_) {}

      if (!result.rewarded && result.reason === 'unavailable') {
        schedulePlaygamaCleanup(preExistingBodyNodes);
        showPlaygamaStatusToast(PLAYGAMA_UNAVAILABLE_MSG, 'warn', 4500);
      } else {
        hidePlaygamaStatusToast();
        schedulePlaygamaCleanup(preExistingBodyNodes);
      }
      resolve(result);
    };

    const failUnavailable = () => {
      cleanup({
        rewarded: false,
        completed: false,
        shown: false,
        reason: 'unavailable',
        message: PLAYGAMA_UNAVAILABLE_MSG,
        source: 'playgama-bridge',
        publisherId: PLAYGAMA_PUBLISHER_ID
      });
    };

    const onStateChanged = (state) => {
      const st = String(state || '').toLowerCase();
      if (st === 'opened') {
        adOpened = true;
        clearTimeout(loadTimer);
        hidePlaygamaStatusToast();
      } else if (st === 'rewarded') {
        adOpened = true;
        rewardedReached = true;
        clearTimeout(loadTimer);
        hidePlaygamaStatusToast();
      } else if (st === 'closed') {
        cleanup({
          rewarded: rewardedReached,
          completed: rewardedReached,
          shown: adOpened,
          reason: rewardedReached ? 'rewarded' : 'closed_early',
          source: 'playgama-bridge',
          publisherId: PLAYGAMA_PUBLISHER_ID
        });
      } else if (st === 'failed') {
        failUnavailable();
      }
    };

    // Kalau iklan gagal load atau tidak ada iklan dalam 3 detik, tutup loading & bersihkan layar hitam/logo
    const loadTimer = setTimeout(() => {
      if (!adOpened) {
        failUnavailable();
      }
    }, Math.max(300, loadTimeoutMs));

    const safetyTimer = setTimeout(() => {
      if (!adOpened) {
        failUnavailable();
      } else {
        cleanup({
          rewarded: rewardedReached,
          completed: rewardedReached,
          shown: true,
          reason: rewardedReached ? 'rewarded' : 'closed_early',
          source: 'playgama-bridge',
          publisherId: PLAYGAMA_PUBLISHER_ID
        });
      }
    }, 65000);

    try {
      if (typeof adv.on === 'function') {
        adv.on(eventName, onStateChanged);
      }
      const maybePromise = adv.showRewarded(placement);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          if (!adOpened) failUnavailable();
        });
      }
    } catch (_) {
      failUnavailable();
    }
  });
}

function runNativeBridgeInterstitial(
  bridge,
  placement = 'level_complete_every_3',
  loadTimeoutMs = PLAYGAMA_LOAD_TIMEOUT_MS,
  preExistingBodyNodes = null
) {
  return new Promise((resolve) => {
    const adv = bridge.advertisement;
    const eventName = bridge.EVENT_NAME?.INTERSTITIAL_STATE_CHANGED || 'interstitial_state_changed';
    let adOpened = false;
    let settled = false;

    const cleanup = (reason = 'closed') => {
      if (settled) return;
      settled = true;
      clearTimeout(loadTimer);
      clearTimeout(safetyTimer);
      try {
        if (typeof adv.off === 'function') {
          adv.off(eventName, onStateChanged);
        }
      } catch (_) {}

      const shown = reason !== 'failed' && reason !== 'unavailable';
      if (!shown) {
        schedulePlaygamaCleanup(preExistingBodyNodes);
        showPlaygamaStatusToast(PLAYGAMA_UNAVAILABLE_MSG, 'warn', 4500);
      } else {
        hidePlaygamaStatusToast();
        schedulePlaygamaCleanup(preExistingBodyNodes);
      }

      resolve({
        shown,
        reason,
        message: shown ? undefined : PLAYGAMA_UNAVAILABLE_MSG,
        source: 'playgama-bridge'
      });
    };

    const onStateChanged = (state) => {
      const st = String(state || '').toLowerCase();
      if (st === 'opened') {
        adOpened = true;
        clearTimeout(loadTimer);
        hidePlaygamaStatusToast();
      } else if (st === 'closed') {
        cleanup('closed');
      } else if (st === 'failed') {
        cleanup('unavailable');
      }
    };

    const loadTimer = setTimeout(() => {
      if (!adOpened) {
        cleanup('unavailable');
      }
    }, Math.max(300, loadTimeoutMs));

    const safetyTimer = setTimeout(() => {
      cleanup(adOpened ? 'timeout' : 'unavailable');
    }, 35000);

    try {
      if (typeof adv.on === 'function') {
        adv.on(eventName, onStateChanged);
      }
      const maybePromise = adv.showInterstitial(placement);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          if (!adOpened) cleanup('unavailable');
        });
      }
    } catch (_) {
      cleanup('unavailable');
    }
  });
}

/**
 * Tampilkan iklan Playgama Rewarded HANYA saat pemain klik tombol.
 * - Loading non-blocking (tidak memblokir dashboard / halaman).
 * - Jika iklan gagal load atau tidak ada iklan dalam 3 detik, otomatis tutup & tampilkan
 *   "Iklan belum tersedia, coba lagi nanti".
 */
export async function showPlaygamaRewarded({
  placement = 'start_match'
} = {}) {
  if (activeRewardedPromise) return activeRewardedPromise;

  activeRewardedPromise = (async () => {
    const preExistingBodyNodes =
      typeof document !== 'undefined' && document.body
        ? new Set(Array.from(document.body.children))
        : null;
    const startedAt = Date.now();

    try {
      showPlaygamaStatusToast('Memuat iklan Playgama...', 'loading');
      const bridge = await initPlaygamaAds(PLAYGAMA_LOAD_TIMEOUT_MS);

      if (!isPlaygamaRewardedSupported(bridge)) {
        const elapsed = Date.now() - startedAt;
        const remainingWait = Math.max(0, PLAYGAMA_LOAD_TIMEOUT_MS - elapsed);
        if (remainingWait > 0) {
          await new Promise((r) => setTimeout(r, remainingWait));
        }
        schedulePlaygamaCleanup(preExistingBodyNodes);
        showPlaygamaStatusToast(PLAYGAMA_UNAVAILABLE_MSG, 'warn', 4500);
        return {
          rewarded: false,
          completed: false,
          shown: false,
          reason: 'unavailable',
          message: PLAYGAMA_UNAVAILABLE_MSG,
          source: 'playgama-bridge',
          publisherId: PLAYGAMA_PUBLISHER_ID
        };
      }

      const remainingLoadBudget = Math.max(500, PLAYGAMA_LOAD_TIMEOUT_MS - (Date.now() - startedAt));
      return await runNativeBridgeRewarded(bridge, placement, remainingLoadBudget, preExistingBodyNodes);
    } catch (_) {
      schedulePlaygamaCleanup(preExistingBodyNodes);
      showPlaygamaStatusToast(PLAYGAMA_UNAVAILABLE_MSG, 'warn', 4500);
      return {
        rewarded: false,
        completed: false,
        shown: false,
        reason: 'unavailable',
        message: PLAYGAMA_UNAVAILABLE_MSG,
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
 * Tampilkan iklan Playgama Interstitial secara manual (hanya jika dipanggil eksplisit).
 */
export async function showPlaygamaInterstitial({
  placement = 'level_complete_every_3'
} = {}) {
  if (activeInterstitialPromise) return activeInterstitialPromise;

  activeInterstitialPromise = (async () => {
    const preExistingBodyNodes =
      typeof document !== 'undefined' && document.body
        ? new Set(Array.from(document.body.children))
        : null;
    const startedAt = Date.now();

    try {
      showPlaygamaStatusToast('Memuat iklan Playgama...', 'loading');
      const bridge = await initPlaygamaAds(PLAYGAMA_LOAD_TIMEOUT_MS);

      if (!isPlaygamaInterstitialSupported(bridge)) {
        const elapsed = Date.now() - startedAt;
        const remainingWait = Math.max(0, PLAYGAMA_LOAD_TIMEOUT_MS - elapsed);
        if (remainingWait > 0) {
          await new Promise((r) => setTimeout(r, remainingWait));
        }
        schedulePlaygamaCleanup(preExistingBodyNodes);
        showPlaygamaStatusToast(PLAYGAMA_UNAVAILABLE_MSG, 'warn', 4500);
        return {
          shown: false,
          reason: 'unavailable',
          message: PLAYGAMA_UNAVAILABLE_MSG,
          source: 'playgama-bridge'
        };
      }

      const remainingLoadBudget = Math.max(500, PLAYGAMA_LOAD_TIMEOUT_MS - (Date.now() - startedAt));
      return await runNativeBridgeInterstitial(bridge, placement, remainingLoadBudget, preExistingBodyNodes);
    } catch (_) {
      schedulePlaygamaCleanup(preExistingBodyNodes);
      showPlaygamaStatusToast(PLAYGAMA_UNAVAILABLE_MSG, 'warn', 4500);
      return {
        shown: false,
        reason: 'unavailable',
        message: PLAYGAMA_UNAVAILABLE_MSG,
        source: 'playgama-error'
      };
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
