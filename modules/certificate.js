(() => {
  const el = id => document.getElementById(id);
  const page = el('sertifikat'), preview = el('cert-preview'), status = el('cert-status');
  const print = el('cert-print'), check = el('cert-check'), name = el('cert-name');
  let version = 0;
  function clear() {
    version++;
    preview.hidden = el('cert-help').hidden = print.disabled = true;
    status.textContent = name.textContent = el('cert-result').textContent = '';
  }
  async function load(printNow=false) {
    clear();
    if (page.hidden || !browserSessionReady || browserSessionIsAdmin) return;
    const current = version;
    check.disabled = true;
    status.textContent = 'Memeriksa kehadiran…';
    try {
      const result = await requestApi('attendance.certificate',{token:browserSessionToken});
      if (current!==version) return;
      if (!result.ok) throw new Error();
      const progress = result.count+' dari '+result.total+' sesi wajib ('+result.percent+'%)';
      if (!result.passed || !result.name) {
        status.textContent = result.total ? 'Kehadiran '+progress+'. Minimal 80% untuk mencetak sertifikat.' :
          'Belum ada sesi wajib. Sertifikat belum tersedia.';
        return;
      }
      name.textContent = result.name;
      name.closest('.cert-sheet').classList.toggle('long-name',result.name.length>18);
      name.style.fontSize = result.name.length>90?'1.95cqw':result.name.length>40?'2.8cqw':result.name.length>26?'3.9cqw':'5.4cqw';
      el('cert-result').textContent = 'Kehadiran '+progress;
      status.textContent = 'Lulus · '+progress+'. Periksa nama sebelum mencetak.';
      preview.hidden = el('cert-help').hidden = print.disabled = false;
      if (printNow) window.print();
    } catch {
      if (current===version) status.textContent = 'Kehadiran gagal diverifikasi. Periksa koneksi dan coba lagi.';
    } finally {
      if (current===version) check.disabled = false;
    }
  }
  print.onclick = ()=>load(true);
  check.onclick = ()=>load();
  window.addEventListener('hashchange',()=>load());
  window.addEventListener('melati-session-change',()=>load());
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',e=>{if(e.persisted) load();});
  load();
})();
