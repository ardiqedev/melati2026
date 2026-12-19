(() => {
  const el = id => document.getElementById(id);
  const list = el('news-list'), home = el('news-home'), count = el('news-count');
  const message = el('news-message'), dialog = el('news-editor'), form = el('news-form');
  const seen = new Map();
  let selected, editing, generation = 0;
  const unread = item => seen.get(item.id) !== item.revision;

  function node(tag,text,style) {
    const n = document.createElement(tag);
    n.textContent = text;
    if (style) n.className = style;
    return n;
  }

  async function request(action,fields={}) {
    const result = await requestApi('news.'+action,{token:browserSessionToken,...fields});
    if (result.ok) return result;
    const errors = {
      INVALID_REQUEST:'Periksa judul, isi, dan tautan HTTPS.',
      CONFLICT:'Pengumuman berubah. Muat ulang untuk melihat versi terbaru.',
      FORBIDDEN:'Akses ditolak.',
      AUTH_BUSY:'Server sibuk. Coba lagi.'
    };
    throw new Error(errors[result.error] || 'Pengumuman belum tersedia. Periksa tab PENGUMUMAN.');
  }

  function feedback(err) {
    return err instanceof TypeError || err instanceof DOMException ?
      'Koneksi terganggu. Muat ulang untuk memeriksa hasil.' : err.message;
  }

  function renderHome(items) {
    const total = items.filter(unread).length;
    count.hidden = !total;
    count.textContent = total+' baru';
    for (const item of items.filter(i=>i.pinned)) {
      const link = node('a','','news-pin');
      link.href = '#pengumuman';
      link.append(node('small',unread(item)?'Penting · Baru':'Penting'),node('strong',item.title));
      link.onclick = ()=>{selected=item.id;};
      home.append(link);
    }
  }

  function edit(item) {
    form.reset();
    editing = item || {id:crypto.randomUUID(),revision:'0'};
    el('news-title').textContent = item?'Edit pengumuman':'Tambah pengumuman';
    for (const key of ['title','body','url']) form.elements[key].value = editing[key] || '';
    for (const key of ['pinned','active']) form.elements[key].checked = Boolean(editing[key]);
    form.querySelector('p').textContent = '';
    dialog.showModal();
  }

  async function mutate(action,data,notice) {
    const v = generation;
    const target = dialog.open ? form.querySelector('p') : message;
    const buttons = el('pengumuman').querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    target.textContent = 'Memproses…';
    try {
      await request(action,data);
      if (v===generation) load(notice);
    } catch (err) {
      if (v===generation) target.textContent = feedback(err);
    } finally {
      buttons.forEach(b=>b.disabled=false);
    }
  }

  function render(item,admin) {
    const card = node('details','','news-item');
    const summary = node('summary','');
    const tags = node('span','','news-tags');
    if (admin) tags.append(node('small',item.active?'Aktif':'Nonaktif',item.active?'live':''));
    if (item.pinned) tags.append(node('small','Disematkan','important'));
    if (!admin && unread(item)) {
      const badge = node('small','Baru','live');
      tags.append(badge);
      card.ontoggle = ()=>{
        if (card.open && card.isConnected) {
          seen.set(item.id,item.revision);
          badge.remove();
        }
      };
    }
    const date = new Date(item.updated).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});
    tags.append(node('time',date+' WIB'));
    summary.append(tags,node('strong',item.title));
    card.append(summary,node('p',item.body));
    if (item.url && /^https:\/\//i.test(item.url)) {
      const link = node('a','Buka tautan · '+item.url.split('/')[2]+' ↗');
      link.href = item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      card.append(link);
    }
    if (admin) {
      const actions = node('div','','news-tools');
      const change = node('button','Edit','button'), remove = node('button','Hapus','button danger');
      change.onclick = ()=>edit(item);
      remove.onclick = ()=>{
        if (confirm('Hapus permanen pengumuman “'+item.title+'”?')) {
          mutate('delete',{id:item.id,revision:item.revision},'Pengumuman dihapus.');
        }
      };
      actions.append(change,remove);
      card.append(actions);
    }
    list.append(card);
    if (selected===item.id) {
      card.open = true;
      summary.focus();
    }
  }

  async function load(notice='') {
    const v = ++generation;
    dialog.close();
    form.reset();
    editing = null;
    list.replaceChildren();
    home.replaceChildren();
    count.hidden = true;
    message.textContent = '';
    const admin = browserSessionIsAdmin;
    const dashboard = !el('beranda').hidden && !admin;
    if (!browserSessionReady || (!dashboard && el('pengumuman').hidden)) return;
    el('news-add').hidden = !admin;
    el('news-heading').textContent = admin?'Kelola Pengumuman':'Pengumuman';
    if (!dashboard) message.textContent = notice || 'Memuat pengumuman…';
    try {
      const {items} = await request(dashboard?'home':'list');
      if (v!==generation) return;
      if (dashboard) return renderHome(items);
      message.textContent = notice || (!items.length?'Belum ada pengumuman.':'');
      items.forEach(item=>render(item,admin));
      selected = null;
    } catch (err) {
      if (v!==generation) return;
      if (dashboard) home.append(node('small','Pengumuman gagal dimuat. Coba buka menu Pengumuman.'));
      else message.textContent = (notice+' '+feedback(err)).trim();
    }
  }
  form.onsubmit = e=>{
    e.preventDefault();
    const data = {id:editing.id,revision:editing.revision};
    for (const key of ['title','body','url']) data[key]=form.elements[key].value.trim();
    for (const key of ['pinned','active']) data[key]=form.elements[key].checked?'YA':'TIDAK';
    mutate('save',data,data.active==='YA'?'Pengumuman aktif.':'Disimpan sebagai nonaktif.');
  };
  el('news-add').onclick = ()=>edit();
  el('news-cancel').onclick = ()=>dialog.close();
  el('news-refresh').onclick = ()=>load();
  window.addEventListener('hashchange',()=>load());
  window.addEventListener('melati-session-change',()=>{seen.clear();selected=null;load();});
  load();
})();
