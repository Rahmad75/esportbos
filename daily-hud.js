import {
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { auth, db, getCurrentUserOnce } from './firebase-config.js';
import {
  acknowledgeServerSkillDelta,
  applyServerWalletToDOM,
  buyShopConsumable,
  fetchDailyState,
  useInventoryConsumable
} from './economy-client.js?v=20261229';

let latestDailyPayload = null;
let dropdownOpen = false;
let skillSyncInFlight = false;
let countdownTimerId = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDurationShort(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}j ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}d`;
  return `${sec}d`;
}

function injectShopSidebarLink() {
  const menu = document.querySelector('.sidebar-menu');
  if (!menu) return;
  const existing = menu.querySelector('a[href="shop-konsumsi.html"]');
  const isShopPage = window.location.pathname.toLowerCase().endsWith('shop-konsumsi.html');
  if (existing) {
    if (isShopPage) existing.classList.add('active');
    return;
  }

  const link = document.createElement('a');
  link.href = 'shop-konsumsi.html';
  link.className = 'menu-item' + (isShopPage ? ' active' : '');
  link.textContent = '🛒 Shop Konsumsi';

  const latihanLink = menu.querySelector('a[href="latihan.html"]');
  if (latihanLink && latihanLink.nextSibling) {
    menu.insertBefore(link, latihanLink.nextSibling);
  } else {
    menu.appendChild(link);
  }
}

function injectMinigamesSidebarLink() {
  const menu = document.querySelector('.sidebar-menu');
  if (!menu) return;
  const existing = menu.querySelector('a[href="minigames.html"]');
  const isMinigamesPage = window.location.pathname.toLowerCase().endsWith('minigames.html');
  if (existing) {
    if (isMinigamesPage) existing.classList.add('active');
    return;
  }

  const link = document.createElement('a');
  link.href = 'minigames.html';
  link.className = 'menu-item' + (isMinigamesPage ? ' active' : '');
  link.textContent = '🎮 Mini Games';

  const shopLink = menu.querySelector('a[href="shop-konsumsi.html"]');
  const latihanLink = menu.querySelector('a[href="latihan.html"]');
  const anchor = shopLink || latihanLink;
  if (anchor && anchor.nextSibling) {
    menu.insertBefore(link, anchor.nextSibling);
  } else {
    menu.appendChild(link);
  }
}

function ensureSidebarEnergyWidget() {
  const stats = document.querySelector('.team-info-panel .team-stats');
  if (!stats) return null;
  let widget = document.getElementById('sidebarEnergyWidget');
  if (!widget) {
    widget = document.createElement('div');
    widget.id = 'sidebarEnergyWidget';
    widget.className = 'sidebar-energy-widget';
    widget.innerHTML = `
      <div class="sidebar-energy-head">
        <span>⚡ Energi Tim</span>
        <span class="sidebar-energy-right">
          <strong id="sidebarEnergyText" class="tabular-nums">--/100%</strong>
          <a href="dashboard.html#miniGamesDashboardSection" class="sidebar-energy-plus-btn" title="Main Mini Game Gratis +2% Energi" aria-label="Tambah energi lewat Mini Games">+</a>
        </span>
      </div>
      <div class="daily-energy-track" title="Batas minimal energi untuk main Match: 40%">
        <div class="daily-energy-fill" id="sidebarEnergyBar" style="width:100%;"></div>
        <span class="daily-energy-marker-40" aria-hidden="true"></span>
      </div>
      <div class="sidebar-energy-scale" aria-hidden="true">
        <span>0%</span>
        <span class="marker-40-label">Min 40%</span>
        <span>100%</span>
      </div>
      <div class="sidebar-buff-note" id="sidebarBuffNote" style="display:none;"></div>
    `;
    stats.appendChild(widget);
  }
  return widget;
}

function findNotificationTrigger() {
  const navRight = document.querySelector('.navbar-right');
  if (!navRight) return null;
  const candidates = Array.from(navRight.querySelectorAll('.stat-badge.notif'));
  return candidates.find((el) => /pembaruan/i.test(el.textContent || '')) || null;
}

function ensureNotificationDropdown() {
  const trigger = findNotificationTrigger();
  if (!trigger) return null;

  let anchor = trigger.closest('.daily-notif-anchor');
  if (!anchor) {
    anchor = document.createElement('div');
    anchor.className = 'daily-notif-anchor';
    trigger.parentNode.insertBefore(anchor, trigger);
    anchor.appendChild(trigger);
    trigger.classList.add('daily-notif-trigger');
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('aria-expanded', 'false');

    const dropdown = document.createElement('div');
    dropdown.id = 'dailyNotifDropdown';
    dropdown.className = 'daily-notif-dropdown';
    dropdown.innerHTML = `
      <div class="daily-dd-header">
        <span class="daily-dd-title">🔔 Pembaruan &amp; Jadwal Makan</span>
        <span class="daily-dd-clock tabular-nums" id="dailyDdClock">--:-- London</span>
      </div>
      <div class="daily-dd-body" id="dailyDdBody">
        <div style="font-size:12px;color:#94a3b8;">Memuat status harian server...</div>
      </div>
      <div class="daily-dd-footer">
        <a href="shop-konsumsi.html">🛒 Buka Shop Konsumsi Lengkap →</a>
        <span style="font-size:11px;color:#94a3b8;">Sinkron Server</span>
      </div>
    `;
    anchor.appendChild(dropdown);

    const toggle = (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropdownOpen = !dropdownOpen;
      dropdown.classList.toggle('open', dropdownOpen);
      trigger.setAttribute('aria-expanded', String(dropdownOpen));
      if (dropdownOpen && !latestDailyPayload) {
        refreshDailyHud().catch(() => {});
      }
    };
    trigger.addEventListener('click', toggle);
    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') toggle(e);
    });

    document.addEventListener('click', (e) => {
      if (dropdownOpen && !anchor.contains(e.target)) {
        dropdownOpen = false;
        dropdown.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
      }
    });
  }

  return {
    trigger,
    dropdown: document.getElementById('dailyNotifDropdown'),
    body: document.getElementById('dailyDdBody'),
    clock: document.getElementById('dailyDdClock')
  };
}

function renderSidebarEnergy(daily) {
  ensureSidebarEnergyWidget();
  const textEl = document.getElementById('sidebarEnergyText');
  const barEl = document.getElementById('sidebarEnergyBar');
  const buffEl = document.getElementById('sidebarBuffNote');
  if (!textEl || !barEl || !daily) return;

  const e = Number(daily.energy ?? 100);
  const maxE = Number(daily.maxEnergy ?? 100);
  const pct = Math.max(0, Math.min(100, (e / Math.max(1, maxE)) * 100));

  textEl.textContent = `${e}/${maxE}%`;
  barEl.style.width = `${pct}%`;
  barEl.classList.remove('warn', 'danger');
  if (pct <= 25) barEl.classList.add('danger');
  else if (pct <= 55) barEl.classList.add('warn');

  if (buffEl) {
    if (Array.isArray(daily.activeBuffs) && daily.activeBuffs.length > 0) {
      const topBuff = daily.activeBuffs[0];
      buffEl.style.display = 'block';
      buffEl.textContent = `🛡️ ${topBuff.name} (${formatDurationShort(topBuff.remainingSeconds)})`;
    } else {
      buffEl.style.display = 'none';
      buffEl.textContent = '';
    }
  }
}

function renderDropdownContent(payload) {
  const ui = ensureNotificationDropdown();
  if (!ui || !payload?.daily) return;

  const { daily } = payload;
  const trigger = ui.trigger;
  const warning = daily.upcomingMealWarning;
  const tacticsLocked = Boolean(daily.tacticsLock?.locked);
  const activeInv = (daily.inventory || []).filter((i) => Number(i.quantity || 0) > 0);
  const lowEnergy = Number(daily.energy || 0) < Number(daily.match?.energyMax || 20);

  let alertCount = 0;
  if (warning) alertCount += 1;
  if (tacticsLocked) alertCount += 1;
  if (lowEnergy) alertCount += 1;
  if (!daily.training?.completedToday) alertCount += 1;

  trigger.textContent = `🔔 Pembaruan (${alertCount})`;
  trigger.classList.toggle('has-alert', alertCount > 0);
  trigger.classList.toggle('has-urgent', Boolean(warning?.isUrgent || tacticsLocked || lowEnergy));

  if (ui.clock && daily.serverTime) {
    ui.clock.textContent = `${daily.serverTime.londonTime} ${daily.serverTime.londonZoneAbbr}`;
  }

  const maxE = Number(daily.maxEnergy || 100);
  const energyVal = Number(daily.energy ?? 100);
  const energyPct = Math.max(0, Math.min(100, (energyVal / Math.max(1, maxE)) * 100));
  const energyCls = energyPct <= 25 ? 'danger' : energyPct <= 55 ? 'warn' : '';

  let mealAlertHtml = '';
  if (warning) {
    const cls = warning.isUrgent ? 'urgent' : '';
    const countdownTxt = warning.status === 'ACTIVE_WINDOW'
      ? `Batas waktu: ${formatDurationShort(warning.secondsUntilDeadline)}`
      : `Jadwal dimulai dalam: ${formatDurationShort(warning.secondsUntilStart)}`;
    const hasStock = Number(warning.stockCount || 0) > 0;
    const actionBtn = hasStock
      ? `<button type="button" class="daily-dd-btn" data-hud-use="${escapeHtml(warning.itemId)}">🍽️ Beri Makan (Stok: ${warning.stockCount})</button>`
      : `<button type="button" class="daily-dd-btn buy" data-hud-buy="${escapeHtml(warning.itemId)}">🛒 Beli (${Number(warning.itemSpec?.priceCurrency || 150).toLocaleString('id-ID')} C)</button>`;

    mealAlertHtml = `
      <div class="daily-dd-alert ${cls}">
        <div style="font-weight:800;margin-bottom:4px;">${warning.isUrgent ? '⚠️ JADWAL MAKAN AKTIF!' : '⏰ Pengingat T-1 Jam Jadwal Makan'}</div>
        <div style="margin-bottom:8px;">${escapeHtml(warning.bannerText)}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="tabular-nums" style="font-size:11px;font-weight:700;">${countdownTxt}</span>
          ${actionBtn}
        </div>
      </div>
    `;
  } else {
    const fedCount = (daily.mealSlots || []).filter((m) => m.status === 'FED').length;
    mealAlertHtml = `
      <div class="daily-dd-alert ok">
        Jadwal makan terdekat aman (${fedCount}/4 slot hari ini selesai). Drain energi: -${daily.energyDrainPerHour}%/jam${daily.protectedFromDrain ? ' (Tertahan Buff)' : ''}.
      </div>
    `;
  }

  let invHtml = '';
  if (activeInv.length === 0) {
    invHtml = `
      <div class="daily-dd-inv-item">
        <div>
          <div class="daily-dd-inv-name">Inventory Konsumsi Kosong</div>
          <div class="daily-dd-inv-meta">Beli makanan jadwal (150 C) atau Softdrink/Item Berat dengan Currency.</div>
        </div>
        <a href="shop-konsumsi.html" class="daily-dd-btn buy" style="text-decoration:none;">Beli</a>
      </div>
    `;
  } else {
    invHtml = activeInv
      .map((item) => `
        <div class="daily-dd-inv-item">
          <div>
            <div class="daily-dd-inv-name">${escapeHtml(item.name)} <span style="color:#38bdf8;">(x${item.quantity})</span></div>
            <div class="daily-dd-inv-meta">+${item.energyRestore}% Energi${item.buffDurationHours ? ` • Buff ${item.buffDurationHours}j` : ''}</div>
          </div>
          <button type="button" class="daily-dd-btn" data-hud-use="${escapeHtml(item.itemId)}">Pakai</button>
        </div>
      `)
      .join('');
  }

  const tacticsText = tacticsLocked
    ? `🔒 Taktik DIKUNCI (${formatDurationShort(daily.tacticsLock.secondsUntilUnlock)} lagi)`
    : `🔓 Taktik terbuka (kunci ${String(daily.tacticsLock.dailyMatchScheduleHour - 1).padStart(2, '0')}:00 London)`;

  const trainingText = daily.training?.completedToday
    ? '✅ Latihan hari ini selesai (+1 Skill)'
    : '💪 Latihan harian belum dilakukan (risiko -1 skill jika lewat hari)';

  ui.body.innerHTML = `
    ${mealAlertHtml}
    <div>
      <div class="daily-dd-energy-row">
        <span style="font-weight:700;">⚡ Energi Klub</span>
        <span class="tabular-nums" style="font-weight:800;">${energyVal}/${maxE}%</span>
      </div>
      <div class="daily-energy-track">
        <div class="daily-energy-fill ${energyCls}" style="width:${energyPct}%;"></div>
      </div>
      <div style="margin-top:6px;font-size:11px;color:#94a3b8;display:flex;justify-content:space-between;gap:8px;">
        <span>${tacticsText}</span>
      </div>
      <div style="margin-top:3px;font-size:11px;color:#94a3b8;">${trainingText}</div>
    </div>
    <div>
      <div class="daily-dd-section-label">Isi Inventory Saat Ini</div>
      <div class="daily-dd-inv-list">${invHtml}</div>
    </div>
  `;

  ui.body.querySelectorAll('[data-hud-use]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const itemId = btn.getAttribute('data-hud-use');
      btn.disabled = true;
      const oldText = btn.textContent;
      btn.textContent = '...';
      try {
        const res = await useInventoryConsumable(itemId);
        applyPayload(res);
      } catch (err) {
        alert(`⚠️ ${err.message || 'Gagal menggunakan item.'}`);
        btn.disabled = false;
        btn.textContent = oldText;
      }
    });
  });

  ui.body.querySelectorAll('[data-hud-buy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const itemId = btn.getAttribute('data-hud-buy');
      btn.disabled = true;
      const oldText = btn.textContent;
      btn.textContent = '...';
      try {
        const res = await buyShopConsumable(itemId, 1);
        applyPayload(res);
      } catch (err) {
        alert(`⚠️ ${err.message || 'Gagal membeli item.'}`);
        btn.disabled = false;
        btn.textContent = oldText;
      }
    });
  });
}

export async function applyPendingSkillDeltaToPlayers(user, payload) {
  if (!user || skillSyncInFlight) return;
  const pendingDelta = Math.trunc(Number(payload?.daily?.pendingSkillDelta ?? payload?.wallet?.pendingSkillDelta ?? 0));
  if (pendingDelta === 0) return;

  skillSyncInFlight = true;
  try {
    const q = query(collection(db, 'players'), where('owner_id', '==', user.uid));
    const snap = await getDocs(q);
    const docs = snap.docs;
    if (docs.length > 0) {
      await Promise.all(
        docs.map((pDoc) => {
          const data = pDoc.data() || {};
          const cur = Number(data.overall_rating || 50);
          const next = Math.max(1, Math.min(99, cur + pendingDelta));
          if (next === cur) return Promise.resolve();
          return updateDoc(doc(db, 'players', pDoc.id), {
            overall_rating: next
          });
        })
      );
    }
    await acknowledgeServerSkillDelta(pendingDelta);
    if (latestDailyPayload?.daily) {
      latestDailyPayload.daily.pendingSkillDelta = 0;
    }
  } catch (err) {
    console.warn('[DailyHUD] Skill delta sync skipped/deferred:', err?.message || err);
  } finally {
    skillSyncInFlight = false;
  }
}

function applyPayload(payload) {
  if (!payload) return;
  latestDailyPayload = payload;
  if (payload.wallet) {
    applyServerWalletToDOM(payload.wallet);
  }
  if (payload.daily) {
    renderSidebarEnergy(payload.daily);
    renderDropdownContent(payload);
    window.dispatchEvent(new CustomEvent('esportbos:daily-state', { detail: payload }));
  }
}

export async function refreshDailyHud() {
  const user = auth.currentUser || await getCurrentUserOnce();
  if (!user) return null;
  const payload = await fetchDailyState();
  applyPayload(payload);
  await applyPendingSkillDeltaToPlayers(user, payload);
  return payload;
}

export function getLatestDailyState() {
  return latestDailyPayload;
}

document.addEventListener('DOMContentLoaded', () => {
  injectShopSidebarLink();
  injectMinigamesSidebarLink();
  ensureSidebarEnergyWidget();
  ensureNotificationDropdown();

  refreshDailyHud().catch((err) => {
    console.warn('[DailyHUD] Initial sync error:', err?.message || err);
  });

  if (countdownTimerId) clearInterval(countdownTimerId);
  countdownTimerId = setInterval(() => {
    if (!latestDailyPayload?.daily) return;
    if (latestDailyPayload.daily.upcomingMealWarning) {
      const w = latestDailyPayload.daily.upcomingMealWarning;
      if (w.secondsUntilStart > 0) w.secondsUntilStart -= 1;
      if (w.secondsUntilDeadline > 0) w.secondsUntilDeadline -= 1;
    }
    if (latestDailyPayload.daily.tacticsLock) {
      const tl = latestDailyPayload.daily.tacticsLock;
      if (tl.secondsUntilUnlock > 0) tl.secondsUntilUnlock -= 1;
      if (tl.secondsUntilLock > 0) tl.secondsUntilLock -= 1;
      if (tl.secondsUntilMatch > 0) tl.secondsUntilMatch -= 1;
    }
    if (Array.isArray(latestDailyPayload.daily.activeBuffs)) {
      latestDailyPayload.daily.activeBuffs.forEach((b) => {
        if (b.remainingSeconds > 0) b.remainingSeconds -= 1;
      });
    }
    renderSidebarEnergy(latestDailyPayload.daily);
    if (dropdownOpen) {
      renderDropdownContent(latestDailyPayload);
    }
  }, 1000);
});
