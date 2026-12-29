// Pasang di halaman esportbos yang memuat game:
// <iframe id="soliter" src="/soliter-klasik.html"></iframe>
// initSoliter(document.getElementById('soliter'), { showAd, giveEnergy })
//   showAd(format)  -> Promise<boolean>  format: 'rewarded' | 'banner'
//                      true hanya jika iklan benar-benar ditonton sampai selesai
//   giveEnergy({ matchId, format }) -> panggil backend Anda, jangan tambah energi di browser
export function initSoliter(frame, { showAd, giveEnergy, mode = 'biasa' }) {
  const gameOrigin = new URL(frame.src, location.href).origin;
  const reply = (data) => frame.contentWindow.postMessage({ source: 'esportbos', ...data }, gameOrigin);

  async function onMessage(e) {
    if (e.source !== frame.contentWindow || e.origin !== gameOrigin) return;
    const d = e.data;
    if (d?.source !== 'soliter') return;
    if (d.type === 'ready') reply({ type: 'init', mode });
    if (d.type === 'ad_request') {
      let ok = false;
      try { ok = await showAd(d.format); } catch (err) { console.error(err); }
      reply({ type: 'ad_result', matchId: d.matchId, format: d.format, ok });
    }
    if (d.type === 'claim') giveEnergy({ matchId: d.matchId, format: d.format });
  }

  addEventListener('message', onMessage);
  reply({ type: 'init', mode }); // kalau game sudah siap lebih dulu
  return () => removeEventListener('message', onMessage);
}
