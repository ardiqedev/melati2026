(() => {
  const el = id => document.getElementById(id);
  const body = el('att-body'), message = el('att-message'), editor = el('att-editor'), form = el('att-form');
  const titles = {'scan-qr':'Scan QR Kehadiran','kelola-jadwal':'Jadwal & Materi','absen-manual':'Absen Manual','rekap-absen':'Rekap Absen',
    jadwal:'Jadwal & Hasil Absen','progres-absen':'Progres Absen'};
  const errors = {
    AUTH_BUSY:'Server sedang sibuk. Coba lagi.',
    AUTH_UNAVAILABLE:'Hasil belum terkonfirmasi. Muat ulang untuk memeriksa data sebelum mencoba lagi.',
    FORBIDDEN:'Akses ditolak. Periksa akun dan status DRH.',
    UNKNOWN_SESSION:'QR tidak cocok dengan sesi wajib. Periksa materi bersama panitia.',
    CONFLICT:'Jadwal telah berubah. Muat ulang sebelum mengedit.',
    HAS_MARKS:'Sesi yang sudah memiliki kehadiran harus tetap wajib.',
    INVALID_REQUEST:'Periksa kembali tanggal, waktu, dan nama materi.'
  };
  let version = 0, camera = null, scanId = 0, editing, selected = '', search = '';
  function node(tag,text,className) {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (className) n.className = className;
    return n;
  }
  function button(text,action) {
    const b = node('button',text,'button');
    b.type = 'button';
    b.onclick = action;
    return b;
  }
  function stop() {
    scanId++;
    camera?.getTracks().forEach(t => t.stop());
    camera = null;
    body.querySelector('video')?.remove();
  }
  async function api(action,fields={},v=version) {
    const token = browserSessionToken;
    const scan = action==='scan';
    if (scan) {
      // Sebar lonjakan scan pertama. QR hanya hidup selama permintaan ini.
      await new Promise(resolve=>setTimeout(resolve,Math.random()*4000));
    }
    for (let attempt=0; attempt<4 && v===version; attempt++) {
      if (token!==browserSessionToken) break;
      let result;
      try {
        result = await requestApi('attendance.'+action,{token,...fields});
      } catch {
        throw new Error('Koneksi terputus. Muat ulang untuk memeriksa hasil sebelum mencoba lagi.');
      }
      if (v!==version) break;
      if (result.ok) return result;
      if (result.error!=='AUTH_BUSY' || attempt===3) {
        throw new Error(errors[result.error] || 'Data tidak tersedia. Periksa koneksi dan tab JADWAL serta ABSEN.');
      }
      if (scan) message.textContent = 'Server sibuk. Mencoba ulang '+(attempt+1)+' dari 3…';
      const delay = scan ? 1000 + Math.random()*2500*2**attempt : 500 + Math.random()*1500*(attempt+1);
      await new Promise(resolve=>setTimeout(resolve,delay));
    }
    throw new Error('Halaman berubah.');
  }
  function library(file,globalName) {
    if (window[globalName]) return Promise.resolve();
    return new Promise((resolve,reject) => {
      const script = node('script');
      script.src = './assets/vendor/'+file+'.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }
  function when(s) {
    const date = new Date(s.date+'T12:00:00').toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    return date+' · '+s.start+'–'+s.end+(s.end<s.start?' (+1 hari)':'')+' WIB';
  }
  async function printQR(sessions) {
    const v = version;
    const sheets = node('div');
    sheets.id = 'qr-sheets';
    try {
      await library('qrcode','qrcode');
      if (v!==version) return;
      for (const s of sessions) {
        const qr = window.qrcode(0,'M');
        qr.addData(s.code);
        qr.make();
        const count = qr.getModuleCount(), canvas = node('canvas');
        canvas.width = canvas.height = (count+8)*12;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle = 'black';
        for (let y=0;y<count;y++) for (let x=0;x<count;x++) {
          if (qr.isDark(y,x)) ctx.fillRect((x+4)*12,(y+4)*12,12,12);
        }
        const article = node('article');
        article.append(node('p','Melati Madya · Wonosobo'),node('h1',s.title),node('h2',when(s)),
          node('p',s.staff),canvas,node('p','Buka Jadwal & Hasil Absen, lalu pilih Scan QR.'));
        sheets.append(article);
      }
      document.body.append(sheets);
      window.print();
    } catch {
      if (v===version) message.textContent = 'QR gagal dibuat. Muat ulang dan coba lagi.';
    } finally { sheets.remove(); }
  }
  function edit(s) {
    editing = s || {id:crypto.randomUUID(),revision:'0'};
    form.reset();
    for (const key of ['title','staff','date','start','end']) form.elements[key].value = editing[key] || '';
    form.elements.required.checked = editing.required ?? true;
    form.querySelector('p').textContent = '';
    form.querySelector('[type=submit]').disabled = false;
    editor.showModal();
  }
  el('att-cancel').onclick = () => editor.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const v = version, current = editing, submit = form.querySelector('[type=submit]');
    const fields = {id:current.id,revision:current.revision,required:form.elements.required.checked?'YA':'TIDAK'};
    for (const key of ['title','staff','date','start','end']) fields[key] = form.elements[key].value;
    submit.disabled = true;
    try {
      await api('save',fields);
      if (v===version && editing===current) load('Jadwal tersimpan.');
    } catch (err) {
      if (v===version && editing===current) form.querySelector('p').textContent = err.message;
    } finally { if (editing===current) submit.disabled = false; }
  };

  function summary(p) {
    if (!p.total) return 'Belum ada sesi wajib';
    return p.attended.length+' dari '+p.total+' sesi wajib · '+p.percent+'% · '+(p.passed?'Memenuhi 80%':'Belum mencapai 80%');
  }
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('class','icon');
    svg.setAttribute('aria-hidden','true');
    const use = document.createElementNS(ns,'use');
    use.setAttribute('href','./assets/icons/lucide.svg#'+name);
    svg.append(use);
    return svg;
  }

  function actionButton(label,symbol,handler,secondary=false) {
    const b = button(label,handler);
    b.prepend(icon(symbol));
    if (secondary) b.classList.add('att-secondary');
    return b;
  }

  function scheduleView(schedule,progress,route) {
    const admin = route==='kelola-jadwal';
    const required = schedule.filter(s => s.required);
    const panel = node('div','','att-panel');
    const tools = node('div','','att-tools');
    body.append(panel);
    if (admin) {
      tools.append(actionButton('Tambah jadwal','plus',()=>edit()));
      if (required.length) tools.append(actionButton('Cetak semua QR','qr-code',()=>printQR(required),true));
    } else {
      const bar = node('progress');
      bar.max = 100;
      bar.value = progress.percent;
      bar.setAttribute('aria-label','Persentase kehadiran');
      const stats = node('div','','att-stats');
      stats.append(node('strong','Kehadiran'),node('b',progress.percent+'%'));
      panel.append(stats,bar,node('div',progress.total ?
        progress.attended.length+' dari '+progress.total+' sesi wajib · '+(progress.passed?'Target tercapai':'Target 80%') :
        'Belum ada sesi wajib','att-caption'));
      if (required.length && route==='jadwal') scanner(schedule,tools,panel);
      const link = node('a',route==='jadwal'?'Progres absen':'Jadwal & scan QR','button att-secondary');
      link.href = route==='jadwal'?'#progres-absen':'#jadwal';
      link.prepend(icon(route==='jadwal'?'grid-2x2':'calendar-days'));
      tools.append(link);
      if (route==='progres-absen') {
        const certificate = node('a',progress.passed?'Cetak sertifikat':'Syarat sertifikat','button');
        certificate.href = '#sertifikat';
        tools.append(certificate);
      }
    }
    panel.append(tools);
    if (!schedule.length) body.append(node('p','Jadwal belum tersedia.','att-empty'));
    let day;
    for (const s of route==='progres-absen'?required:schedule) {
      if (day!==s.date) {
        day=s.date;
        const heading = node('h2',when(s).split(' · ')[0],'att-day');
        heading.prepend(icon('calendar-days'));
        body.append(heading);
      }
      const row = node('article','','att-entry');
      const top = node('div','','att-top');
      const time = node('strong',s.start+' – '+s.end+(s.end<s.start?' (+1 hari)':'')+' WIB');
      time.prepend(icon('clock'));
      const attended = !admin && progress.attended.includes(s.id);
      const status = !s.required?'Tidak wajib':admin?'Wajib absen':attended?'Hadir':'Belum tercatat';
      const badge = node('span',status,'att-badge '+(!s.required?'optional':!admin && !attended?'pending':''));
      top.append(time,badge);
      row.append(top,node('h3',s.title));
      if (s.staff) {
        const staff = node('p',s.staff,'att-staff');
        staff.prepend(icon('user-round'));
        row.append(staff);
      }
      if (admin) {
        const actions = node('div','','att-tools');
        actions.append(actionButton('Edit','pencil',()=>edit(s),true));
        if (s.required) actions.append(actionButton('Cetak QR','qr-code',()=>printQR([s])));
        row.append(actions);
      }
      body.append(row);
    }
  }
  let requestedScan = false;
  function quickPanel(progress) {
    const panel = node('div','','att-panel');
    const tools = node('div','','att-tools');
    if (progress) panel.append(node('p',summary(progress)));
    const start = scanner(null,tools,panel);
    const link = node('a','Lihat jadwal','button att-secondary');
    link.href = '#jadwal';
    tools.append(link);
    panel.append(tools);
    body.append(panel);
    if (requestedScan) start();
    requestedScan = false;
  }
  function scanner(schedule,tools,box) {
    const control = actionButton('Scan QR','qr-code',start);
    tools.append(control);
    return start;
    async function start() {
      if (control.textContent==='Hentikan kamera') {
        stop();
        control.replaceChildren(icon('qr-code'),'Scan QR');
        message.textContent = '';
        return;
      }
      const v = version, id = ++scanId;
      control.textContent = 'Hentikan kamera';
      message.textContent = 'Arahkan kamera ke QR materi.';
      try {
        await library('jsQR','jsQR');
        if (id!==scanId) return;
        const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if (id!==scanId) return stream.getTracks().forEach(t=>t.stop());
        camera = stream;
        const video = node('video'), canvas = node('canvas'), ctx = canvas.getContext('2d',{willReadFrequently:true});
        video.playsInline = video.muted = true;
        video.srcObject = stream;
        box.append(video);
        await video.play();
        if (id===scanId) video.scrollIntoView({block:'nearest'});
        while (id===scanId) {
          await new Promise(resolve=>setTimeout(resolve,220));
          if (id!==scanId) return;
          if (!video.videoWidth || !video.videoHeight) continue;
          const scale = Math.min(1,800/Math.max(video.videoWidth,video.videoHeight));
          const w = canvas.width = Math.round(video.videoWidth*scale);
          const h = canvas.height = Math.round(video.videoHeight*scale);
          ctx.drawImage(video,0,0,w,h);
          const qr = window.jsQR(ctx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'});
          if (!qr) continue;
          stop();
          control.disabled = true;
          control.replaceChildren(icon('qr-code'),'Scan QR');
          if (!/^BAM:[a-f0-9-]{36}$/i.test(qr.data)) {
            control.disabled = false;
            message.textContent = errors.UNKNOWN_SESSION;
            return;
          }
          el('att-refresh').disabled = true;
          message.textContent = 'Mengirim kehadiran… Tunggu konfirmasi, tidak perlu scan ulang.';
          try {
            const result = await api('scan',{code:qr.data});
            if (v===version) {
              message.textContent = (result.duplicate?'Sudah tercatat · ':'Hadir · ')+result.title;
              body.replaceChildren();
              if (schedule) scheduleView(schedule,result.progress,'jadwal');
              else quickPanel(result.progress);
            }
          } catch (err) {
            if (v===version) message.textContent = err.message;
          } finally {
            control.disabled = false;
            if (v===version) el('att-refresh').disabled = false;
          }
          return;
        }
      } catch {
        if (id!==scanId) return;
        stop();
        control.replaceChildren(icon('qr-code'),'Scan QR');
        message.textContent = 'Kamera tidak tersedia. Izinkan akses kamera melalui HTTPS atau minta absen manual kepada panitia.';
      }
    }
  }

  function rosterView(schedule,people,manual) {
    const sessions = schedule.filter(s=>s.required);
    if (!sessions.length) return body.append(node('p','Belum ada sesi wajib.'));
    const select = node('select'), input = node('input'), list = node('div'), count = node('p');
    select.setAttribute('aria-label','Sesi materi');
    select.add(new Option(manual?'Pilih sesi wajib':'Semua sesi',''));
    for (const s of sessions) select.add(new Option(s.title+' · '+when(s),s.id));
    select.value = sessions.some(s=>s.id===selected)?selected:'';
    input.type = 'search';
    input.placeholder = 'Cari nama atau NBM';
    input.setAttribute('aria-label',input.placeholder);
    input.autocomplete = 'off';
    input.value = search;
    body.append(select,count,input,list);
    function render() {
      const session = sessions.find(s=>s.id===select.value);
      const has = p=>p.progress.attended.includes(select.value);
      count.textContent = session ? people.filter(has).length+' dari '+people.length+' peserta hadir' :
        manual?'Pilih sesi sebelum mencatat kehadiran.':people.filter(p=>p.progress.passed).length+' dari '+people.length+' peserta memenuhi 80%';
      list.replaceChildren();
      const match = people.filter(p=>[p.name,p.nbm].some(t=>t.toLowerCase().includes(input.value.trim().toLowerCase())));
      if (!match.length) list.append(node('p','Tidak ada peserta yang cocok.'));
      for (const p of match) {
        const row = node('article','','att-entry');
        row.append(node('h3',p.name),node('small','NBM '+(p.nbm||'—')+' · '+p.delegation),
          node('p',session?(has(p)?'Hadir':'Belum tercatat'):summary(p.progress)));
        if (manual && session && !has(p)) {
          const mark = button('Catat hadir',async()=>{
            if (!confirm('Catat '+p.name+' hadir di '+session.title+'?')) return;
            const v = version;
            input.disabled = select.disabled = true;
            list.querySelectorAll('button').forEach(b=>b.disabled=true);
            try {
              const result = await api('manual',{id:session.id,memberId:p.memberId});
              if (v===version) {
                p.progress = result.progress;
                message.textContent = p.name+(result.duplicate?' sudah tercatat.':' tercatat hadir.');
                input.disabled = select.disabled = false;
                render();
              }
            } catch (err) {
              if (v!==version) return;
              input.disabled = select.disabled = false;
              render();
              message.textContent = err.message;
            }
          });
          row.append(mark);
        }
        list.append(row);
      }
    }
    input.oninput = ()=>{search=input.value; render();};
    select.onchange = ()=>{selected=select.value; render();};
    render();
  }

  async function load(notice='') {
    const v = ++version;
    el('att-refresh').disabled = false;
    stop();
    editor.close();
    editing = null;
    form.reset();
    body.replaceChildren();
    message.textContent = '';
    const route = location.hash.slice(1);
    if (!browserSessionReady || el('absensi').hidden || !Object.hasOwn(titles,route)) return;
    el('att-title').textContent = titles[route];
    el('att-refresh').hidden = route==='scan-qr';
    if (route==='scan-qr') {
      window.scrollTo(0,0);
      quickPanel();
      return;
    }
    message.textContent = notice || 'Memuat data…';
    try {
      const {schedule,progress} = await api('list');
      if (v!==version) return;
      if (route==='absen-manual'||route==='rekap-absen') {
        const {people} = await api('roster');
        if (v!==version) return;
        rosterView(schedule,people,route==='absen-manual');
      } else scheduleView(schedule,progress,route);
      message.textContent = notice;
    } catch (err) {
      if (v===version) message.textContent = (notice+' '+err.message).trim();
    }
  }
  function routeChanged() {
    search = selected = '';
    load();
  }
  for (const shortcut of document.querySelectorAll('.quick-scan')) {
    shortcut.onclick = ()=>{
      if (shortcut.hidden || !browserSessionReady || browserSessionIsAdmin) return;
      if (location.hash==='#scan-qr') {
        const control = body.querySelector('.att-tools button');
        if (control && !control.disabled && !camera && control.querySelector('svg')) control.click();
        return;
      }
      requestedScan = true;
      location.hash = '#scan-qr';
    };
  }
  el('att-refresh').onclick = ()=>load();
  window.addEventListener('melati-session-change',routeChanged);
  window.addEventListener('hashchange',routeChanged);
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',e=>{if (e.persisted) routeChanged();});
  routeChanged();
})();
