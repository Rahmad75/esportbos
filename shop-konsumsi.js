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
  buyShopConsumable,
  useInventoryConsumable
} from './economy-client.js';
import {
  getLatestDailyState,
  refreshDailyHud
} from './daily-hud.js';

let currentFilter = 'all';
let currentState = null;

function handleLogout() {
  signOut(auth).then(() => { window.location.href = 'index.html'; });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showFeedback(message, type = 'success') {
  const el = document.getElementById('shopFeedback');
  if (!el) return;
  el.textContent = message;
  el.className = `econ-feedback ${type}`;
  clearTimeout(showFeedback._timer);
  showFeedback._timer = setTimeout(() => {
    el.className = 'econ-feedback';
    el.textContent = '';
  }, 6000);
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}j ${String(m).padStart(2, '0')}m` : `${m}m ${s % 60}d`;
}

function renderSummary(data) {
  if (!data?.daily) return;
  const { daily, wallet } = data;
  const energy = Number(daily.energy ?? 100);
  const maxEnergy = Number(daily.maxEnergy ?? 100);
  const pct = Math.max(0, Math.min(100, (energy / Math.max(1, maxEnergy)) * 100));

  const energyChip = document.getElementById('shopEnergyChip');
  const energyBar = document.getElementById('shopEnergyBar');
  const drainEl = document.getElementById('shopDrainRate');
  const currEl = document.getElementById('shopCurrencyDisplay');
  const buffChip = document.getElementById('shopBuffChip');
  const buffsList = document.getElementById('shopActiveBuffsList');
  const trainEl = document.getElementById('shopTrainingStatus');
  const matchEl = document.getElementById('shopMatchStatus');

  if (energyChip) {
    energyChip.textContent = `${energy}/${maxEnergy}%`;
    energyChip.className = `status-chip tabular-nums ${pct <= 25 ? 'danger' : pct <= 55 ? 'warn' : 'ok'}`;
  }
  if (energyBar) {
    energyBar.style.width = `${pct}%`;
    energyBar.className = `daily-energy-fill ${pct <= 25 ? 'danger' : pct <= 55 ? 'warn' : ''}`;
  }
  if (drainEl) {
    drainEl.textContent = daily.protectedFromDrain
      ? '0% / jam (Dilindungi Buff)'
      : `-${daily.energyDrainPerHour}% / jam`;
  }
  if (currEl) {
    currEl.textContent = `${Number(wallet?.currency || 0).toLocaleString('id-ID')} Currency`;
  }

  const activeBuffs = daily.activeBuffs || [];
  if (buffChip && buffsList) {
    if (activeBuffs.length > 0) {
      buffChip.textContent = `AKTIF (${activeBuffs.length})`;
      buffChip.className = 'status-chip ok';
      buffsList.innerHTML = activeBuffs.map((b) => `
        <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #1e293b;">
          <span>🛡️ ${escapeHtml(b.name)}</span>
          <strong class="tabular-nums" style="color:#4ade80;">Sisa ${formatDuration(b.remainingSeconds)}</strong>
        </div>
      `).join('');
    } else {
      buffChip.textContent = 'TIDAK ADA BUFF';
      buffChip.className = 'status-chip neutral';
      buffsList.innerHTML = '<span style="color:#94a3b8;">Belum ada buff aktif. Gunakan Softdrink (6j) atau Item Berat (12j) untuk menahan drain energi.</span>';
    }
  }

  if (trainEl) {
    trainEl.textContent = daily.training?.completedToday ? 'Selesai (1/1)' : 'Belum (0/1)';
    trainEl.style.color = daily.training?.completedToday ? '#4ade80' : '#fbbf24';
  }
  if (matchEl) {
    const played = Number(daily.match?.matchesPlayedToday || 0);
    const maxM = Number(daily.match?.maxMatchesPerDay || 1);
    matchEl.textContent = `${played}/${maxM} Match`;
    matchEl.style.color = played >= maxM ? '#4ade80' : '#38bdf8';
  }
}

function renderMealSlots(data) {
  const grid = document.getElementById('shopMealGrid');
  if (!grid || !data?.daily) return;
  const slots = data.daily.mealSlots || [];

  const statusMeta = {
    FED: { label: 'TERPENUHI', chip: 'ok', card: 'fed-slot' },
    ACTIVE_WINDOW: { label: 'WAKTUNYA MAKAN', chip: 'warn', card: 'active-slot' },
    WARNING_T1H: { label: 'PENGINGAT T-1 JAM', chip: 'warn', card: 'active-slot' },
    MISSED: { label: 'TERLEWAT (-15% E)', chip: 'danger', card: 'missed-slot' },
    UPCOMING: { label: 'MENUNGGU', chip: 'neutral', card: '' }
  };

  grid.innerHTML = slots.map((slot) => {
    const meta = statusMeta[slot.status] || statusMeta.UPCOMING;
    const canFeed = (slot.status === 'ACTIVE_WINDOW' || slot.status === 'WARNING_T1H') && Number(slot.stockCount || 0) > 0;
    const actionHtml = slot.status === 'FED'
      ? '<span style="font-size:11px;color:#4ade80;font-weight:700;">✓ Sudah diberi makan</span>'
      : canFeed
      ? `<button type="button" class="btn-shop-use" data-use-item="${escapeHtml(slot.itemId)}">🍽️ Beri Makan (Stok: ${slot.stockCount})</button>`
      : `<button type="button" class="btn-shop-buy" data-quick-buy="${escapeHtml(slot.itemId)}">🛒 Beli Paket (150 C) • Stok: ${slot.stockCount}</button>`;

    return `
      <div class="meal-slot-card ${meta.card}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <strong style="font-size:13px;color:#f8fafc;">${escapeHtml(slot.label)}</strong>
          <span class="status-chip ${meta.chip}">${meta.label}</span>
        </div>
        <div style="font-size:11px;color:#94a3b8;">
          ${slot.status === 'ACTIVE_WINDOW' ? `Batas: ${formatDuration(slot.secondsUntilDeadline)}` : slot.status === 'UPCOMING' || slot.status === 'WARNING_T1H' ? `Mulai: ${formatDuration(slot.secondsUntilStart)}` : `Tanggal: ${escapeHtml(slot.targetLondonDate)}`}
        </div>
        ${actionHtml}
      </div>
    `;
  }).join('');

  grid.querySelectorAll('[data-use-item]').forEach((btn) => {
    btn.addEventListener('click', () => handleUseItem(btn.getAttribute('data-use-item'), btn));
  });
  grid.querySelectorAll('[data-quick-buy]').forEach((btn) => {
    btn.addEventListener('click', () => handleBuyItem(btn.getAttribute('data-quick-buy'), 1, btn));
  });
}

function renderCatalog(data) {
  const grid = document.getElementById('shopCatalogGrid');
  if (!grid || !data?.daily) return;
  const items = (data.daily.consumableShop || []).filter((it) => {
    if (currentFilter === 'all') return true;
    return it.category === currentFilter;
  });

  if (items.length === 0) {
    grid.innerHTML = '<div style="color:#94a3b8;font-size:13px;">Tidak ada item pada kategori ini.</div>';
    return;
  }

  grid.innerHTML = items.map((item) => {
    const icon = item.category === 'energy_buff'
      ? (item.buffDurationHours >= 12 ? '🍱' : '🥤')
      : '🍽️';
    const badge = item.category === 'energy_buff'
      ? `<span class="status-chip ok">BUFF ${item.buffDurationHours} JAM</span>`
      : `<span class="status-chip neutral">JADWAL ${String(item.slotHour).padStart(2, '0')}:00</span>`;
    const stock = Number(item.stock || 0);

    return `
      <div class="catalog-card">
        <div>
          <div class="catalog-card-top">
            <h4 class="catalog-card-title">${icon} ${escapeHtml(item.name)}</h4>
            ${badge}
          </div>
          <p class="catalog-card-desc">${escapeHtml(item.description)}</p>
        </div>
        <div>
          <div class="catalog-card-meta">
            <span>Harga: <strong style="color:#38bdf8;" class="tabular-nums">${Number(item.priceCurrency).toLocaleString('id-ID')} C</strong></span>
            <span>Stok Anda: <strong style="color:${stock > 0 ? '#4ade80' : '#94a3b8'};" class="tabular-nums">${stock}</strong></span>
          </div>
          <div class="catalog-actions" style="margin-top:10px;">
            <input type="number" min="1" max="20" value="1" class="catalog-qty-input" id="qty-${escapeHtml(item.id)}" aria-label="Jumlah beli ${escapeHtml(item.name)}">
            <button type="button" class="btn-shop-buy" data-buy-id="${escapeHtml(item.id)}">Beli</button>
            <button type="button" class="btn-shop-use" data-use-id="${escapeHtml(item.id)}" ${stock < 1 ? 'disabled' : ''}>Pakai</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('[data-buy-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-buy-id');
      const qtyInput = document.getElementById(`qty-${id}`);
      const qty = Math.max(1, Math.min(20, Math.floor(Number(qtyInput?.value || 1))));
      handleBuyItem(id, qty, btn);
    });
  });

  grid.querySelectorAll('[data-use-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-use-id');
      handleUseItem(id, btn);
    });
  });
}

function renderLogs(data) {
  const tbody = document.getElementById('shopLogsBody');
  if (!tbody || !data?.daily) return;
  const logs = data.daily.recentLogs || [];
  if (logs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="color:#94a3b8;padding:16px;text-align:center;">Belum ada catatan aktivitas harian.</td></tr>';
    return;
  }

  tbody.innerHTML = logs.map((l) => {
    const dtStr = new Date(l.createdAt).toLocaleString('en-GB', {
      timeZone: 'Europe/London',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    const eDelta = Number(l.energyDelta || 0);
    const sDelta = Number(l.skillDelta || 0);
    const eText = eDelta === 0 ? '0%' : `${eDelta > 0 ? '+' : ''}${eDelta}%`;
    const sText = sDelta === 0 ? '0' : `${sDelta > 0 ? '+' : ''}${sDelta}`;
    const desc = l.meta?.itemName
      ? `${l.meta.itemName}${l.meta.quantity ? ` (x${l.meta.quantity})` : ''}`
      : l.meta?.reason || l.meta?.opponent || '-';

    return `
      <tr style="border-bottom:1px solid #1e293b;">
        <td style="text-align:left;font-size:12px;" class="tabular-nums">${escapeHtml(dtStr)}</td>
        <td style="text-align:left;font-size:12px;font-weight:700;color:#cbd5e1;">${escapeHtml(l.eventType)}</td>
        <td class="tabular-nums" style="color:${eDelta > 0 ? '#4ade80' : eDelta < 0 ? '#f87171' : '#94a3b8'};font-weight:700;">${eText}</td>
        <td class="tabular-nums" style="color:${sDelta > 0 ? '#4ade80' : sDelta < 0 ? '#f87171' : '#94a3b8'};font-weight:700;">${sText}</td>
        <td style="text-align:left;font-size:12px;color:#94a3b8;">${escapeHtml(desc)}</td>
      </tr>
    `;
  }).join('');
}

function renderAll(data) {
  currentState = data;
  if (data?.wallet) applyServerWalletToDOM(data.wallet);
  renderSummary(data);
  renderMealSlots(data);
  renderCatalog(data);
  renderLogs(data);
}

async function handleBuyItem(itemId, quantity, btn) {
  if (!itemId) return;
  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Memproses...';
  try {
    const res = await buyShopConsumable(itemId, quantity);
    renderAll(res);
    showFeedback(res.message || 'Pembelian berhasil!', 'success');
    window.dispatchEvent(new CustomEvent('esportbos:daily-state', { detail: res }));
  } catch (err) {
    showFeedback(err.message || 'Gagal membeli item.', 'error');
    btn.disabled = false;
    btn.textContent = oldText;
  }
}

async function handleUseItem(itemId, btn) {
  if (!itemId) return;
  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Memakai...';
  try {
    const res = await useInventoryConsumable(itemId);
    renderAll(res);
    showFeedback(res.message || 'Item berhasil digunakan!', 'success');
    window.dispatchEvent(new CustomEvent('esportbos:daily-state', { detail: res }));
  } catch (err) {
    showFeedback(err.message || 'Gagal menggunakan item.', 'error');
    btn.disabled = false;
    btn.textContent = oldText;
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
      const navAvatar = document.getElementById('navAvatar');
      if (navAvatar) {
        navAvatar.onerror = () => { navAvatar.onerror = null; navAvatar.src = FALLBACK_AVATAR_URL; };
        navAvatar.src = getSafeUserAvatarUrl(profile, username);
      }
    }

    const team = await getOrCreateTeam(user, profile?.club_name);
    if (team) {
      document.getElementById('clubName').textContent = team.team_name || 'My Club';
      document.getElementById('clubRank').textContent = `${team.wins || 0}W-${team.draws || 0}D-${team.losses || 0}L`;
      document.getElementById('popularityText').textContent = `Popularitas Klub: ${team.popularity || 0}%`;
      document.getElementById('popularityBar').style.width = `${team.popularity || 0}%`;
      document.getElementById('moralText').textContent = `Moral Tim: ${team.moral || 0}%`;
      document.getElementById('moralBar').style.width = `${team.moral || 0}%`;
    }

    document.querySelectorAll('#shopFilterBar [data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentFilter = btn.getAttribute('data-filter') || 'all';
        document.querySelectorAll('#shopFilterBar [data-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (currentState) renderCatalog(currentState);
      });
    });

    const refreshBtn = document.getElementById('btnRefreshShop');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        refreshBtn.disabled = true;
        try {
          const payload = await refreshDailyHud();
          if (payload) renderAll(payload);
        } catch (err) {
          showFeedback(err.message || 'Gagal sinkron server.', 'error');
        } finally {
          refreshBtn.disabled = false;
        }
      });
    }

    window.addEventListener('esportbos:daily-state', (e) => {
      if (e.detail) renderAll(e.detail);
    });

    const existing = getLatestDailyState();
    if (existing) {
      renderAll(existing);
    } else {
      const payload = await refreshDailyHud();
      if (payload) renderAll(payload);
    }
  } catch (err) {
    console.error('Shop Konsumsi init error:', err);
    showFeedback(err.message || 'Gagal memuat Shop Konsumsi.', 'error');
  }
});

window.handleLogout = handleLogout;
