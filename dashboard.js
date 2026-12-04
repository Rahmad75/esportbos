import { signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection,
  getDocs,
  query,
  where
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  auth,
  db,
  FALLBACK_AVATAR_URL,
  getCurrentUserOnce,
  getOrCreateProfile,
  getOrCreateTeam,
  getSafeUserAvatarUrl,
  handleFirestoreError,
  OperationType
} from './firebase-config.js';

function handleLogout() {
  signOut(auth).then(() => {
    window.location.href = 'index.html';
  });
}

function switchDashboardTab(tabName, btnElement) {
  document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
  const target = document.getElementById('tab-' + tabName);
  if (target) target.style.display = 'block';
  if (btnElement) btnElement.classList.add('active');
}

async function loadTransferData() {
  try {
    const completedQuery = query(collection(db, 'transfers'), where('status', '==', 'completed'));
    const completedSnap = await getDocs(completedQuery);
    const transfers = completedSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(t => t.transfer_type === 'transfer')
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);

    const tTable = document.getElementById('latestTransfersTable');
    if (!transfers || transfers.length === 0) {
      tTable.innerHTML = '<div class="table-header"><span>Pos</span><span>Dari</span><span>Ke</span><span>Nilai Bid</span></div><div class="table-row" style="justify-content:center;color:#222222;padding:15px;">Belum ada transfer</div>';
    } else {
      tTable.innerHTML = '<div class="table-header"><span>Pos</span><span>Dari</span><span>Ke</span><span>Nilai Bid</span></div>' + transfers.map(t => {
        const posCode = t.player_position?.substring(0, 2).toUpperCase() || 'P';
        return '<div class="table-row"><span class="pos" style="background:#28a745;color:white;padding:2px 8px;border-radius:4px;font-size:12px;">' + posCode + '</span><span>' + (t.player_name || '-') + '</span><span>' + (t.to_team_name || '-') + '</span><span class="bid" style="color:#15803d;font-weight:600;">💰 ' + parseFloat(t.bid_amount || 0).toFixed(2) + '</span></div>';
      }).join('');
    }

    const pendingQuery = query(collection(db, 'transfers'), where('status', '==', 'pending'));
    const pendingSnap = await getDocs(pendingQuery);
    const bids = pendingSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(b => b.transfer_type === 'bid')
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);

    const bTable = document.getElementById('latestBidsTable');
    if (!bids || bids.length === 0) {
      bTable.innerHTML = '<div class="table-header"><span>Pos</span><span>Oleh Tim</span><span>Nilai Bid</span><span>Waktu Lalu</span></div><div class="table-row" style="justify-content:center;color:#222222;padding:15px;">Belum ada bid</div>';
    } else {
      bTable.innerHTML = '<div class="table-header"><span>Pos</span><span>Oleh Tim</span><span>Nilai Bid</span><span>Waktu Lalu</span></div>' + bids.map(b => {
        const mins = Math.floor((new Date() - new Date(b.created_at)) / (1000 * 60));
        const timeText = mins < 60 ? mins + ' Menit' : Math.floor(mins / 60) + ' Jam';
        const posCode = b.player_position?.substring(0, 2).toUpperCase() || 'P';
        return '<div class="table-row"><span class="pos" style="background:#3498db;color:white;padding:2px 8px;border-radius:4px;font-size:12px;">' + posCode + '</span><span>' + (b.to_team_name || '-') + '</span><span class="bid" style="color:#15803d;font-weight:600;">💰 ' + parseFloat(b.bid_amount || 0).toFixed(2) + '</span><span style="color:#222222;font-size:12px;">' + timeText + '</span></div>';
      }).join('');
    }
  } catch (err) {
    console.error('Error loading transfers:', err);
  }
}

document.addEventListener('DOMContentLoaded', async function() {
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
      document.getElementById('diamondBalance').textContent = (profile.diamonds || 0).toLocaleString('id-ID');
      document.getElementById('goldBalance').textContent = (profile.gold || 0).toLocaleString('id-ID');
      document.getElementById('currencyBalance').textContent = (profile.currency || 0).toLocaleString('id-ID');
    }

    const team = await getOrCreateTeam(user, profile?.club_name);
    if (team) {
      document.getElementById('clubName').textContent = team.team_name || 'My Club';
      document.getElementById('clubRank').textContent = (team.wins || 0) + 'W-' + (team.draws || 0) + 'D-' + (team.losses || 0) + 'L';
      document.getElementById('popularityText').textContent = 'Popularitas Klub: ' + (team.popularity || 0) + '%';
      document.getElementById('popularityBar').style.width = (team.popularity || 0) + '%';
      document.getElementById('moralText').textContent = 'Moral Tim: ' + (team.moral || 0) + '%';
      document.getElementById('moralBar').style.width = (team.moral || 0) + '%';

      let allMatches = [];
      try {
        const matchesQuery = query(collection(db, 'matches'), where('status', 'in', ['scheduled', 'finished']));
        const matchesSnap = await getDocs(matchesQuery);
        allMatches = matchesSnap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(m => m.home_team_id === team.id || m.away_team_id === team.id)
          .sort((a, b) => new Date(b.match_date) - new Date(a.match_date));
      } catch (matchErr) {
        handleFirestoreError(matchErr, OperationType.LIST, 'matches');
      }

      if (allMatches) {
        const finishedMatches = allMatches.filter(m => m.status === 'finished');
        const scheduledMatches = allMatches.filter(m => m.status === 'scheduled').reverse();

        if (finishedMatches.length > 0) {
          const last = finishedMatches[0];
          const homeName = last.home_team?.team_name || last.home_team_name || (last.home_team_id === team.id ? team.team_name : '-');
          const awayName = last.away_team?.team_name || last.away_team_name || '-';
          document.getElementById('lastMatchHome').textContent = homeName;
          document.getElementById('lastMatchHomeScore').textContent = last.home_score ?? '-';
          document.getElementById('lastMatchAwayScore').textContent = last.away_score ?? '-';
          document.getElementById('lastMatchAway').textContent = awayName;
          document.getElementById('lastMatchInfo').textContent = (last.competition || 'Friendly') + ' - ' + new Date(last.match_date).toLocaleDateString('id-ID');
        }

        if (scheduledMatches.length > 0) {
          const next = scheduledMatches[0];
          const isHome = next.home_team_id === team.id;
          const homeName = next.home_team?.team_name || next.home_team_name || (isHome ? team.team_name : '-');
          const awayName = next.away_team?.team_name || next.away_team_name || '-';
          document.getElementById('nextMatchHome').textContent = homeName;
          document.getElementById('nextMatchAway').textContent = awayName;
          document.getElementById('nextMatchInfo').textContent = (next.competition || 'Friendly') + ' - ' + new Date(next.match_date).toLocaleDateString('id-ID');
          document.getElementById('infoNextMatch').textContent = (isHome ? awayName : homeName) + ' (' + (isHome ? 'K' : 'T') + ')';
        }

        const upcomingTable = document.getElementById('upcomingMatchesTable');
        const topUpcoming = scheduledMatches.slice(0, 4);
        const upcomingHtml = topUpcoming.map(m => {
          const date = new Date(m.match_date);
          const diffHours = Math.ceil((date - new Date()) / (1000 * 60 * 60));
          const timeText = diffHours > 0 ? 'dalam ' + diffHours + ' Jam' : date.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
          const homeName = m.home_team?.team_name || m.home_team_name || 'TBD';
          const awayName = m.away_team?.team_name || m.away_team_name || 'TBD';
          return '<div class="table-row"><span>🏠 ' + homeName + '</span><span>✈️ ' + awayName + '</span><span style="color:#0f4c81;font-weight:600;">' + timeText + '</span></div>';
        }).join('');
        upcomingTable.innerHTML = '<div class="table-header"><span>Kandang</span><span>Tandang</span><span>Waktu</span></div>' + (upcomingHtml || '<div class="table-row" style="justify-content:center;color:#222222;padding:20px;">Belum ada pertandingan yang dijadwalkan.</div>');

        const calendarTable = document.getElementById('calendarMatchesTable');
        const calendarMatches = [...allMatches].sort((a, b) => new Date(a.match_date) - new Date(b.match_date));
        const calendarHtml = calendarMatches.map(m => {
          const timeText = new Date(m.match_date).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
          const badge = m.status === 'finished' ? '<span style="background:#28a745;color:white;padding:2px 8px;border-radius:4px;font-size:12px;">Selesai</span>' : '<span style="background:#ffc107;color:black;padding:2px 8px;border-radius:4px;font-size:12px;">Akan Datang</span>';
          const homeName = m.home_team?.team_name || m.home_team_name || (m.home_team_id === team.id ? team.team_name : 'TBD');
          const awayName = m.away_team?.team_name || m.away_team_name || 'TBD';
          return '<div class="table-row"><span>🏠 ' + homeName + '</span><span>✈️ ' + awayName + '</span><span>' + timeText + '</span><span>' + badge + '</span></div>';
        }).join('');
        calendarTable.innerHTML = '<div class="table-header"><span>Kandang</span><span>Tandang</span><span>Waktu</span><span>Status</span></div>' + (calendarHtml || '<div class="table-row" style="justify-content:center;color:#222222;padding:20px;">Belum ada jadwal pertandingan.</div>');
      }
    }

    const forumList = document.getElementById('forumList');
    forumList.innerHTML = [
      { topic: " Selamat datang di EsportBos Manager!", time: "Baru saja" },
      { topic: "Tips mendapatkan Currency dengan cepat", time: "1 Jam lalu" },
      { topic: "Strategi taktik 4-3-3 untuk pemula", time: "3 Jam lalu" }
    ].map(post => '<div class="forum-item"><span class="forum-topic">' + post.topic + '</span><span class="forum-time">' + post.time + '</span></div>').join('');

    await loadTransferData();
  } catch (error) {
    console.error('Dashboard error:', error);
  }
});

window.handleLogout = handleLogout;
window.switchDashboardTab = switchDashboardTab;
