import { showPlaygamaRewarded } from './playgama-ads.js';

const DEFAULT_AD_GATE_SECONDS = 10;

/**
 * Interceptor gerbang iklan Playgama Rewarded sebelum aktivitas utama (Match / Latihan).
 * Mengembalikan Promise<boolean>: true HANYA jika iklan selesai ditonton sampai habis,
 * false jika iklan gagal atau ditutup di tengah jalan.
 */
export async function requireAdGate({
  actionLabel = 'Memulai Aktivitas',
  actionIcon = '📺',
  durationSeconds = DEFAULT_AD_GATE_SECONDS,
  placement = 'start_match'
} = {}) {
  const result = await showPlaygamaRewarded({
    placement,
    actionLabel,
    actionIcon,
    durationSeconds
  });
  return Boolean(result && result.rewarded === true && result.completed === true);
}
