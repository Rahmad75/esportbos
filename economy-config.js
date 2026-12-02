let cachedConfigPromise = null;
let cachedConfig = null;

export async function loadEconomyConfig() {
  if (cachedConfig) return cachedConfig;
  if (!cachedConfigPromise) {
    cachedConfigPromise = (async () => {
      if (typeof process !== 'undefined' && process.versions && process.versions.node && typeof window === 'undefined') {
        const fs = await import('node:fs');
        const path = await import('node:path');
        const { fileURLToPath } = await import('node:url');
        const dir = path.dirname(fileURLToPath(import.meta.url));
        const raw = fs.readFileSync(path.join(dir, 'economy.config.json'), 'utf8');
        cachedConfig = JSON.parse(raw);
        return cachedConfig;
      }

      const res = await fetch('/economy.config.json', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Gagal memuat economy.config.json (HTTP ${res.status})`);
      }
      cachedConfig = await res.json();
      return cachedConfig;
    })();
  }
  return cachedConfigPromise;
}

export function getLoadedEconomyConfig() {
  return cachedConfig;
}

export function setEconomyConfigForTest(cfg) {
  cachedConfig = cfg;
  cachedConfigPromise = Promise.resolve(cfg);
}

export function getAllowedAdminEmails(cfg) {
  const list = Array.isArray(cfg?.admin?.allowedEmails) ? cfg.admin.allowedEmails : [];
  return list
    .map((email) => String(email || '').trim().toLowerCase())
    .filter(Boolean);
}

export function getMatchReward(cfg, result) {
  const mr = cfg?.matchReward || {};
  const base = Number(mr.perMatchCurrency);
  const eventBonus = Number(mr.eventBonusCurrency);
  let outcomeBonus = 0;
  if (result === 'win') outcomeBonus = Number(mr.winBonusCurrency);
  else if (result === 'draw') outcomeBonus = Number(mr.drawBonusCurrency);
  else if (result === 'lose') outcomeBonus = Number(mr.lossBonusCurrency);
  return base + outcomeBonus + eventBonus;
}

export function getWeeklySinkBreakdown(cfg) {
  const ws = cfg?.weeklySink || {};
  const playerSalaries = Number(ws.playerSalariesCurrency);
  const staffSalaries = Number(ws.staffSalariesCurrency);
  const stadiumMaintenance = Number(ws.stadiumMaintenanceCurrency);
  const youthAcademy = Number(ws.youthAcademyCurrency);
  const total = playerSalaries + staffSalaries + stadiumMaintenance + youthAcademy;
  return {
    playerSalaries,
    staffSalaries,
    stadiumMaintenance,
    youthAcademy,
    total
  };
}

export function convertCurrencyToGold(cfg, currencyAmount) {
  const amount = Number(currencyAmount);
  const feePercent = Number(cfg?.fees?.currencyToGoldFeePercent ?? 10);
  if (!Number.isFinite(amount) || amount <= 0) return { grossGold: 0, feeGold: 0, netGold: 0, feePercent };
  const rate = Number(cfg?.rates?.goldToCurrency ?? 1000);
  const grossGold = amount / rate;
  const feeGold = grossGold * (feePercent / 100);
  const netGold = grossGold - feeGold;
  return { grossGold, feeGold, netGold, feePercent };
}

export function convertGoldToDiamond(cfg, goldAmount) {
  const amount = Number(goldAmount);
  const feePercent = Number(cfg?.fees?.goldToDiamondFeePercent ?? 10);
  if (!Number.isFinite(amount) || amount <= 0) return { grossDiamond: 0, feeDiamond: 0, netDiamond: 0, feePercent };
  const rate = Number(cfg?.rates?.diamondToGold ?? 1000);
  const grossDiamond = amount / rate;
  const feeDiamond = grossDiamond * (feePercent / 100);
  const netDiamond = grossDiamond - feeDiamond;
  return { grossDiamond, feeDiamond, netDiamond, feePercent };
}

export function convertDiamondToGold(cfg, diamondAmount) {
  const amount = Number(diamondAmount);
  const feePercent = Number(cfg?.fees?.diamondToGoldFeePercent ?? 5);
  if (!Number.isFinite(amount) || amount <= 0) return { grossGold: 0, feeGold: 0, netGold: 0, feePercent };
  const rate = Number(cfg?.rates?.diamondToGold ?? 1000);
  const grossGold = amount * rate;
  const feeGold = grossGold * (feePercent / 100);
  const netGold = grossGold - feeGold;
  return { grossGold, feeGold, netGold, feePercent };
}

export function convertGoldToCurrency(cfg, goldAmount) {
  const amount = Number(goldAmount);
  const feePercent = Number(cfg?.fees?.goldToCurrencyFeePercent ?? 5);
  if (!Number.isFinite(amount) || amount <= 0) return { grossCurrency: 0, feeCurrency: 0, netCurrency: 0, feePercent };
  const rate = Number(cfg?.rates?.goldToCurrency ?? 1000);
  const grossCurrency = amount * rate;
  const feeCurrency = grossCurrency * (feePercent / 100);
  const netCurrency = grossCurrency - feeCurrency;
  return { grossCurrency, feeCurrency, netCurrency, feePercent };
}

export function getWithdrawSummary(cfg, diamondAmount) {
  const wd = cfg.withdraw;
  const rates = cfg.rates;
  const grossDiamond = Number(diamondAmount ?? wd.minDiamond);
  const feePercent = Number(wd.feePercent);
  const feeDiamond = grossDiamond * (feePercent / 100);
  const netDiamond = grossDiamond - feeDiamond;
  const netUsdt = netDiamond * Number(rates.diamondToUsdt);
  return {
    minDiamond: Number(wd.minDiamond),
    feePercent,
    grossDiamond,
    feeDiamond,
    netDiamond,
    netUsdt,
    cooldownDays: Number(wd.cooldownDays),
    minAccountAgeDays: Number(wd.minAccountAgeDays),
    maxActiveRequests: Number(wd.maxActiveRequestsPerAccount),
    requireKyc: Boolean(wd.requireKycBeforeFirstWithdraw),
    processingMode: wd.processingMode
  };
}

export function getDailyLoopConfig(cfg) {
  const dl = cfg?.dailyLoop || {};
  return {
    energyMax: Number(dl.energyMax ?? 100),
    energyDrainPerHour: Number(dl.energyDrainPerHour ?? 2),
    matchEnergyMin: Number(dl.matchEnergyMin ?? 10),
    matchEnergyMax: Number(dl.matchEnergyMax ?? 20),
    mealSlots: Array.isArray(dl.mealSlots) ? dl.mealSlots : [],
    mealWarningMinutesBefore: Number(dl.mealWarningMinutesBefore ?? 60),
    mealWindowDurationHours: Number(dl.mealWindowDurationHours ?? 2),
    missedMealEnergyPenalty: Number(dl.missedMealEnergyPenalty ?? 15),
    missedMealSkillPenalty: Number(dl.missedMealSkillPenalty ?? 1),
    trainingMaxPerDay: Number(dl.trainingMaxPerDay ?? 1),
    trainingSkillGain: Number(dl.trainingSkillGain ?? 1),
    missedTrainingSkillPenalty: Number(dl.missedTrainingSkillPenalty ?? 1),
    dailyMatchScheduleHour: Number(dl.dailyMatchScheduleHour ?? 20),
    tacticsLockMinutesBefore: Number(dl.tacticsLockMinutesBefore ?? 60),
    consumableShop: dl.consumableShop || {}
  };
}
