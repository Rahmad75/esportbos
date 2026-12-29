export type MiniGameStatus = 'released' | 'coming_soon';

export interface MiniGameCatalogItem {
  id: string;
  name: string;
  image: string;
  status: MiniGameStatus;
  releaseDate: string; // YYYY-MM-DD
  iframeUrl: string | null;
  iframeOrigin: string | null;
  winMessageType: string | null;
  rewardEnergy: number; // +2% Energi
  description: string;
  artTheme: 'solitaire' | 'maze' | 'worm' | 'chess' | 'quiz' | 'soccer' | 'puzzle' | 'card' | 'arcade' | 'generic';
  hasLeaderboard: boolean;
}

/**
 * Katalog terpusat Mini Games EsportBos.
 * Mudah ditambah sampai 10+ game: cukup tambahkan objek baru di array ini
 * atau ubah status dari 'coming_soon' menjadi 'released'.
 */
export const MINIGAMES_CATALOG: MiniGameCatalogItem[] = [
  {
    id: 'solitaire',
    name: 'Solitaire Nusantara',
    image: '',
    status: 'released',
    releaseDate: '2026-12-28',
    iframeUrl: 'https://solitaire-nusantara.vercel.app/',
    iframeOrigin: 'https://solitaire-nusantara.vercel.app',
    winMessageType: 'SOLITAIRE_WIN',
    rewardEnergy: 2,
    description: 'Klondike Solitaire klasik bernuansa Nusantara. Menangkan ronde, pecahkan rekor Leaderboard, dan klaim +2% Energi.',
    artTheme: 'solitaire',
    hasLeaderboard: true
  },
  {
    id: 'solok-maze',
    name: 'Solok Maze',
    image: '',
    status: 'coming_soon',
    releaseDate: '2027-01-15',
    iframeUrl: null,
    iframeOrigin: null,
    winMessageType: null,
    rewardEnergy: 2,
    description: 'Tantangan labirin cepat untuk menguji fokus, arah, dan ketepatan strategi manager.',
    artTheme: 'maze',
    hasLeaderboard: true
  },
  {
    id: 'cacing-solok',
    name: 'Cacing Solok',
    image: '',
    status: 'coming_soon',
    releaseDate: '2027-02-01',
    iframeUrl: null,
    iframeOrigin: null,
    winMessageType: null,
    rewardEnergy: 2,
    description: 'Kumpulkan poin sepanjang arena Nusantara dan pecahkan rekor panjang terbaik.',
    artTheme: 'worm',
    hasLeaderboard: true
  },
  {
    id: 'catur-kilat',
    name: 'Catur Kilat',
    image: '',
    status: 'coming_soon',
    releaseDate: '2027-02-20',
    iframeUrl: null,
    iframeOrigin: null,
    winMessageType: null,
    rewardEnergy: 2,
    description: 'Teka-teki catur cepat melawan waktu untuk mengasah insting taktik tim.',
    artTheme: 'chess',
    hasLeaderboard: true
  },
  {
    id: 'kuis-esports',
    name: 'Kuis Esports',
    image: '',
    status: 'coming_soon',
    releaseDate: '2027-03-10',
    iframeUrl: null,
    iframeOrigin: null,
    winMessageType: null,
    rewardEnergy: 2,
    description: 'Uji wawasan dunia esports, strategi tim, dan sejarah turnamen dalam kuis kilat.',
    artTheme: 'quiz',
    hasLeaderboard: true
  },
  {
    id: 'adu-penalti',
    name: 'Adu Penalti',
    image: '',
    status: 'coming_soon',
    releaseDate: '2027-04-01',
    iframeUrl: null,
    iframeOrigin: null,
    winMessageType: null,
    rewardEnergy: 2,
    description: 'Tebak arah kiper dan cetak gol penentuan untuk meraih bonus energi tim.',
    artTheme: 'soccer',
    hasLeaderboard: true
  }
];

export interface MiniGameWithStats extends MiniGameCatalogItem {
  monthlyPlays: number;
}

export interface DashboardMiniGameSlots {
  monthKey: string;
  top4: MiniGameWithStats[];
  newRelease: MiniGameWithStats | null;
  comingSoon: MiniGameWithStats | null;
  allGames: MiniGameWithStats[];
}

export function getMiniGameById(gameId: string): MiniGameCatalogItem | undefined {
  const norm = String(gameId || '').trim().toLowerCase();
  return MINIGAMES_CATALOG.find((g) => g.id === norm);
}

/**
 * Menyusun 6 slot kartu dashboard tanpa duplikasi:
 * - top4: 4 game dengan jumlah main bulan ini terbanyak (urut #1-#4)
 * - newRelease: game rilis terbaru yang belum masuk top4
 * - comingSoon: 1 game akan rilis yang belum tampil di slot lain
 */
export function buildDashboardMiniGameSlots(
  playsMap: Record<string, number>,
  monthKey: string
): DashboardMiniGameSlots {
  const allGames: MiniGameWithStats[] = MINIGAMES_CATALOG.map((g) => ({
    ...g,
    monthlyPlays: Math.max(0, Math.floor(Number(playsMap[g.id] || 0)))
  }));

  const sortedByPlays = [...allGames].sort((a, b) => {
    if (b.monthlyPlays !== a.monthlyPlays) return b.monthlyPlays - a.monthlyPlays;
    if (a.status !== b.status) return a.status === 'released' ? -1 : 1;
    return b.releaseDate.localeCompare(a.releaseDate);
  });

  const top4 = sortedByPlays.slice(0, 4);
  const top4Ids = new Set(top4.map((g) => g.id));

  const releasedByNewest = allGames
    .filter((g) => g.status === 'released')
    .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));

  const newRelease = releasedByNewest.find((g) => !top4Ids.has(g.id)) || null;
  const usedIds = new Set(top4Ids);
  if (newRelease) usedIds.add(newRelease.id);

  const comingSoonCandidates = allGames
    .filter((g) => g.status === 'coming_soon' && !usedIds.has(g.id))
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));

  const comingSoon =
    comingSoonCandidates[0] ||
    allGames.find((g) => g.status === 'coming_soon') ||
    null;

  return {
    monthKey,
    top4,
    newRelease,
    comingSoon,
    allGames
  };
}
