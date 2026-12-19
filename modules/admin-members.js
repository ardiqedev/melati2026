(() => {
  const el = id => document.getElementById(id);
  const page = el('kelola-peserta'), list = el('people'), message = el('list-message');
  const query = el('find-person'), unit = el('unit-filter'), dialog = el('person'), info = el('person-info');
  const labels = {ALL:'Total peserta', TERKIRIM:'Terkirim', DRAF:'Draf', BELUM:'Belum mengisi'};
  let records = [], permissions = {}, status = 'ALL', generation = 0, detailId = 0;

  function node(tag, text) {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  }

  function render() {
    const search = query.value.trim().toLowerCase();
    const matches = records.filter(r => (!unit.value || unit.value === r.delegation) &&
      [r.name,r.username].some(v => v?.toLowerCase().includes(search)));
    const selected = matches.filter(r => status === 'ALL' || r.status === status);
    el('counts').replaceChildren();
    if (browserSessionIsAdmin) {
      for (const [key,label] of Object.entries(labels)) {
        const button = node('button', label);
        button.prepend(node('strong', key === 'ALL' ? matches.length : matches.filter(r => r.status === key).length));
        button.setAttribute('aria-pressed', String(status === key));
        button.onclick = () => { status = key; render(); };
        el('counts').append(button);
      }
    }
    message.textContent = selected.length ? selected.length + ' dari ' + records.length + ' peserta' : 'Tidak ada peserta yang cocok.';
    list.replaceChildren();
    for (const r of selected) {
      const row = document.createElement('li'), identity = document.createElement('div');
      identity.append(node('strong', r.name || r.username), node('small', r.delegation || 'Utusan belum diisi'));
      row.append(identity);
      if (browserSessionIsAdmin) {
        const badge = node('span', labels[r.status] + ' · ' + r.progress + '%');
        badge.className = r.status;
        const button = node('button','Detail');
        button.className = 'button';
        button.onclick = () => detail(r, false);
        row.append(badge,button);
      }
      list.append(row);
    }
  }

  function action(text,style='') {
    const button = node('button',text);
    button.type = 'button';
    button.className = 'button '+style;
    return button;
  }

  function resetPanel(p,id) {
    const panel = document.createElement('details');
    panel.className = 'person-reset';
    panel.append(node('summary','Reset kata sandi'));
    const form = document.createElement('form');
    const label = node('label','Ketik nama pengguna untuk konfirmasi');
    const input = document.createElement('input');
    input.autocomplete = 'off';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.required = true;
    input.placeholder = p.username;
    label.append(input);
    const confirm = action('Buat kata sandi sementara');
    confirm.type = 'submit';
    confirm.disabled = true;
    input.oninput = ()=>{ confirm.disabled = input.value.trim() !== p.username; };
    const alert = node('p','');
    alert.setAttribute('role','status');
    form.append(node('p','Verifikasi identitas peserta terlebih dahulu. Reset akan mengakhiri semua sesi peserta. Kata sandi sementara berlaku 24 jam dan wajib diganti saat masuk.'),label,confirm,alert);
    panel.append(form);
    form.onsubmit = async event=>{
      event.preventDefault();
      if (confirm.disabled || input.value.trim()!==p.username || id!==detailId) return;
      confirm.disabled = input.disabled = true;
      alert.textContent = 'Memproses reset…';
      const close = dialog.querySelector('header button');
      close.disabled = true;

      try {
        const password = Array.from(crypto.getRandomValues(new Uint8Array(12)),
          byte=>byte.toString(16).padStart(2,'0')).join('');
        const result = await requestApi('admin.members.resetTemporaryPassword',{
          token:browserSessionToken,accountId:p.accountId,memberId:p.memberId,username:p.username,password
        });
        if (id!==detailId || !dialog.open) return;
        if (!result.ok) {
          alert.textContent = result.error==='FORBIDDEN'?'Izin reset tidak tersedia.':
            result.error==='AUTH_BUSY'?'Server sibuk. Coba lagi.':'Reset gagal. Muat ulang daftar dan periksa akun.';
          return;
        }
        const until = new Date(result.expiresAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'});
        const code = node('code',password);
        const done = action('Selesai dan tutup');
        done.onclick = closeDetail;
        panel.open = true;
        form.replaceChildren(node('strong','Kata sandi sementara untuk '+p.username),code,
          node('p','Berlaku hingga '+until+' WIB. Sampaikan secara pribadi. Kata sandi ini tidak bisa dilihat kembali setelah detail ditutup.'),done);
        done.focus();
      } catch {
        if (id===detailId) alert.textContent = 'Reset belum terkonfirmasi. Jika peserta gagal masuk, ulangi reset setelah koneksi pulih.';
      } finally {
        if (id===detailId) {
          input.disabled = confirm.disabled = close.disabled = false;

        }
      }
    };
    return panel;
  }

  function showPerson(p,answers,id) {
    const identity = node('div','');
    identity.className = 'person-id';
    const initials = (p.name || p.username).split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
    const title = node('div','');
    title.append(node('h3',p.name || p.username),node('p',p.delegation || 'Utusan belum diisi'));
    identity.append(node('span',initials),title);
    const account = node('div','');
    account.className = 'person-account';
    account.append(node('span','@'+p.username),node('strong',p.active?'Aktif':'Tidak aktif'));
    account.classList.toggle('inactive',!p.active);
    const panel = node('div','');
    panel.className = 'person-progress';
    const heading = node('div','');
    heading.append(node('strong','DRH · '+labels[p.status]),node('strong',p.progress+'%'));
    const bar = document.createElement('progress');
    bar.max = 100;
    bar.value = p.progress;
    bar.setAttribute('aria-label','Kelengkapan DRH');
    const sent = p.submitted ? 'Dikirim '+new Date(p.submitted).toLocaleString('id-ID',{
      timeZone:'Asia/Jakarta',dateStyle:'long',timeStyle:'short'})+' WIB' : 'Belum dikirim';
    panel.append(heading,bar,node('small',sent));
    info.replaceChildren(identity,account,panel);
    if (permissions.pdf && p.status==='TERKIRIM') {
      const button = action('Ekspor PDF peserta','person-pdf');
      const feedback = node('p','');
      feedback.setAttribute('role','status');
      button.onclick = async ()=>{
        button.disabled = true;
        feedback.textContent = 'Menyiapkan 56 jawaban…';
        let printing = false;
        try {
          const result = await requestApi('admin.members.individualPdf',{
            token:browserSessionToken,accountId:p.accountId,memberId:p.memberId
          });
          if (id!==detailId || !dialog.open) return;
          if (!result.ok) {
            const errors = {
              INVALID_REQUEST:'Backend menolak permintaan PDF individu. Periksa versi deployment Web App dan URL /exec di config.js.',
              FORBIDDEN:'Periksa izin LIHAT dan PDF, status Terkirim, serta baris peserta di tab DRH.',
              MEMBER_NOT_FOUND:'Akun dan ID peserta tidak cocok. Muat ulang daftar peserta.',
              AUTH_BUSY:'Server sibuk. Tunggu sebentar lalu coba lagi.',
              AUTH_UNAVAILABLE:'Backend gagal membaca data. Periksa tab AKUN, PESERTA, UTUSAN dan DRH.'
            };
            feedback.textContent = errors[result.error] || 'Permintaan PDF ditolak. Periksa deployment Web App.';
            return;
          }
          if (typeof printIndividualDrh!=='function') {
            feedback.textContent = 'Modul cetak belum dimuat. Perbarui frontend lalu tekan Ctrl + F5.';
            return;
          }
          if (!Array.isArray(result.labels) || result.labels.length!==56 ||
              !Array.isArray(result.values) || result.values.length!==56 ||
              !result.values.every(v=>typeof v==='string')) {
            feedback.textContent = 'Format jawaban PDF tidak cocok. Periksa versi frontend dan backend.';
            return;
          }
          printing = true;
          feedback.textContent = 'Pilih Simpan sebagai PDF, kertas A4 potret.';
          printIndividualDrh(result);
        } catch (error) {
          if (id!==detailId) return;
          feedback.textContent = printing ? 'Browser gagal membuka dialog cetak. Coba buka aplikasi di Chrome.' :
            error.name==='TimeoutError' ? 'Server belum merespons dalam 45 detik. Coba lagi.' :
            'Koneksi ke Web App gagal. Periksa koneksi, akses deployment dan URL /exec.';
        } finally { button.disabled = false; }
      };
      info.append(button,feedback);
    }
    if (answers) {
      const dl = document.createElement('dl');
      for (const answer of answers) dl.append(node('dt',answer.label),node('dd',answer.value || '—'));
      const back = action('Kembali ke detail');
      back.onclick = ()=>detail(p,false);
      info.append(back,dl);
    } else {
      if (permissions.review && p.status==='TERKIRIM') {
        const button = action('Baca DRH terkirim');
        button.onclick = ()=>detail(p,true);
        info.append(button);
      }
      if (permissions.reset && p.active) info.append(resetPanel(p,id));
    }
    dialog.scrollTop = 0;
  }

  async function detail(r, review) {
    const id = ++detailId;
    info.textContent = 'Memuat…';
    if (!dialog.open) dialog.showModal();
    try {
      const result = await requestApi(review ? 'admin.members.answers' : 'admin.members.detail',
        {token:browserSessionToken, accountId:r.accountId, memberId:r.memberId});
      if (id !== detailId || !dialog.open) return;
      if (!result.ok) throw new Error();
      showPerson(result.record,review ? result.answers : null,id);
    } catch {
      if (id === detailId) info.textContent = 'Detail tidak tersedia. Periksa akses atau muat ulang daftar.';
    }
  }

  function clearDetail() {
    detailId++;

    dialog.querySelector('header button').disabled = false;
    info.replaceChildren();
  }
  function closeDetail() {
    clearDetail();
    dialog.close();
  }
  dialog.querySelector('header form').onsubmit = event=>{
    event.preventDefault();
    closeDetail();
  };
  dialog.addEventListener('cancel',event=>{
    event.preventDefault();
    if (!dialog.querySelector('header button').disabled) closeDetail();
  });
  dialog.onclose = ()=>{if (!dialog.open) clearDetail();};
  window.addEventListener('pagehide',()=>{dialog.close();clearDetail();});

  async function load() {
    const id = ++generation;
    dialog.close();
    clearDetail();
    records = [];
    permissions = {};
    status = 'ALL';
    list.replaceChildren();
    query.value = '';
    unit.replaceChildren(new Option('Semua utusan',''));
    el('counts').replaceChildren();
    el('matrix-open').hidden = el('open-recap').hidden = el('rekap').hidden = true;
    message.textContent = '';
    if (page.hidden || !browserSessionReady) return;
    const admin = browserSessionIsAdmin;
    query.placeholder = admin ? 'Cari nama atau nama pengguna' : 'Cari nama peserta';
    query.disabled = unit.disabled = true;
    message.textContent = 'Memuat peserta…';
    try {
      const result = await requestApi(admin ? 'admin.members.list' : 'participants.directory', {token:browserSessionToken});
      if (id !== generation) return;
      if (!admin && result.error === 'FORBIDDEN') {
        message.textContent = 'Direktori peserta belum dibuka oleh panitia.';
        return;
      }
      if (!result.ok) throw new Error();
      records = result.records;
      permissions = result.permissions || {};
      for (const name of [...new Set(records.map(r => r.delegation).filter(Boolean))].sort()) unit.add(new Option(name,name));
      query.disabled = unit.disabled = false;
      el('open-recap').hidden = !admin || location.hash === '#rekap-drh';
      el('rekap').hidden = !admin || location.hash !== '#rekap-drh';
      el('rekap').querySelector('h2').textContent = location.hash === '#rekap-drh' ? 'Status pengiriman' : 'Rekap DRH';
      el('matrix-open').hidden = !permissions.table;
      render();
    } catch {
      if (id === generation) message.textContent = 'Daftar gagal dimuat. Silakan muat ulang.';
    }
  }

  query.oninput = unit.onchange = render;
  el('reload-list').onclick = load;
  window.addEventListener('melati-session-change',load);
  window.addEventListener('hashchange',load);
  load();
})();
