const printIndividualDrh = (() => {
  const page = document.getElementById('cetak-drh');
  const paper = document.getElementById('drh-paper');
  const status = document.getElementById('drh-print-status');
  const print = document.getElementById('drh-print');
  const sections = [
    [1,'A. Data Pribadi Peserta'],[26,'B. Motivasi Mengikuti BAM'],
    [31,'C. Data Orang Tua'],[41,'D. Asesmen Diri'],
    [52,'E. Asesmen Keagamaan dan Kemasyarakatan']
  ];
  let version = 0;
  function node(tag,text='') {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }

  function answer(field,data) {
    if (data.values) return data.values[field.n-1] || '—';
    const a = data.answers;
    let value = a[field.key];
    if (field.n===2) value = data.delegations.find(d=>d.id===value)?.name || value;
    if (field.n===5) {
      const date = a.tanggal_lahir && new Date(a.tanggal_lahir+'T12:00:00').toLocaleDateString('id-ID',
        {day:'numeric',month:'long',year:'numeric'});
      value = [a.tempat_lahir,date].filter(Boolean).join(', ');
    }
    if (Array.isArray(value)) value = value.join(' • ');
    if (field.other && a[field.other]) value = [value,a[field.other]].filter(Boolean).join(' — ');
    return value || '—';
  }

  function build(data,photo,target=paper) {
    const header = node('header'), title = node('div');
    title.append(node('small','BAITUL ARQAM MADYA (BAM)'),node('h2','Daftar Riwayat Hidup'),
      node('strong','PW Pemuda Muhammadiyah Jawa Tengah'),node('p','Melati Madya · Wonosobo'));
    header.append(title);
    if (photo) header.append(photo);
    const fragment = document.createDocumentFragment();
    fragment.append(header);
    const fields = new Map();
    for (const field of data.fields) if (!fields.has(field.n)) fields.set(field.n,field);
    let tbody;
    for (let n=1;n<=56;n++) {
      const field = fields.get(n);
      const section = sections.find(([first])=>first===n);
      if (section) {
        const table = node('table');
        const widths = node('colgroup');
        for (const width of ['8%','40%','52%']) {
          const column = node('col');
          column.style.width = width;
          widths.append(column);
        }
        table.append(widths);
        const head = table.createTHead();
        const heading = node('th',section[1]);
        heading.colSpan = 3;
        head.insertRow().append(heading);
        const labels = head.insertRow();
        for (const label of ['No.','Pertanyaan / data','Jawaban peserta']) labels.append(node('th',label));
        tbody = table.createTBody();
        fragment.append(table);
      }
      const row = tbody.insertRow();
      row.append(node('td',n),node('td',n===5?'Tempat, tanggal lahir':field.label),node('td',answer(field,data)));
    }
    target.replaceChildren(fragment);
  }

  function clear() {
    version++;
    paper.replaceChildren();
    status.textContent = '';
    print.disabled = true;
  }
  async function load() {
    clear();
    if (page.hidden || !browserSessionReady || browserSessionIsAdmin) return;
    const current = version, token = browserSessionToken;
    status.textContent = 'Memuat DRH terkirim…';
    try {
      const data = await requestApi('drh.get',{token});
      if (current!==version) return;
      if (!data.ok || data.status!=='TERKIRIM') {
        status.textContent = data.ok?'Kirim DRH terlebih dahulu dari Profil Saya.':'DRH gagal dimuat. Silakan muat ulang.';
        return;
      }
      let image, note = 'DRH siap dicetak.';
      try {
        const result = await requestApi('drh.photo.get',{token});
        if (current!==version) return;
        if (!result.ok) throw new Error();
        if (result.jpeg) {
          image = new Image();
          image.alt = 'Foto peserta';
          image.src = 'data:image/jpeg;base64,'+result.jpeg;
          await image.decode();
        } else note = 'Belum ada foto. Tambahkan di Profil Saya atau cetak tanpa foto.';
      } catch {
        image = null;
        note = 'Foto gagal dimuat. Muat ulang atau cetak tanpa foto.';
      }
      if (current!==version) return;
      build(data,image);
      status.textContent = note;
      print.disabled = false;
    } catch {
      if (current===version) status.textContent = 'DRH gagal dimuat. Periksa koneksi dan muat ulang.';
    }
  }
  print.onclick = ()=>{if (!page.hidden && !print.disabled) window.print();};
  document.getElementById('drh-reload').onclick = load;
  window.addEventListener('hashchange',load);
  window.addEventListener('melati-session-change',load);
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',e=>{if (e.persisted) load();});
  load();

  return function printIndividualDrh({labels,values}) {
    if (labels.length!==56 || values.length!==56 || !values.every(v=>typeof v==='string')) throw new Error();
    const report = node('article');
    report.className = 'drh-paper individual-drh';
    const fields = labels.map((label,i)=>({label,n:i+1}));
    build({fields,values},null,report);
    document.body.append(report);
    try { window.print(); } finally { report.remove(); }
  };
})();
