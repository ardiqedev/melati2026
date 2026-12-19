(() => {
  const root = document.getElementById('drh');
  const get = id => document.getElementById('drh-' + id);
  const form = get('form'), editor = get('editor'), notice = get('result');
  const photo = setupProfilePhoto();
  const titles = ['Data pribadi', 'Motivasi', 'Orang tua', 'Asesmen diri', 'Keagamaan dan kemasyarakatan'];
  const last = [25, 30, 40, 51, 56];
  const stepFor = field => last.findIndex(end => field.n <= end);
  let model, owner = '', sequence = 0, dirty = false, step = 0;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function answer(field) {
    const value = model.answers[field.key];
    return Array.isArray(value) ? value.length > 0 : Boolean(value?.trim());
  }

  function progress() {
    const done = new Set(model.fields.filter(answer).map(f => f.n));
    if (!model.answers.tempat_lahir || !model.answers.tanggal_lahir) done.delete(5);
    get('progress').textContent = done.size + ' dari 56 pertanyaan terisi';
    get('status').textContent = dirty ? 'Belum disimpan' : model.status === 'TERKIRIM' ? 'Terkirim' : 'Draf';
  }

  function age() {
    const birth = model.answers.tanggal_lahir;
    const now = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    model.answers.umur = birth && birth <= now ?
      String(Number(now.slice(0,4)) - Number(birth.slice(0,4)) - Number(now.slice(5) < birth.slice(5))) : '';
    const control = get('umur');
    if (control) control.value = model.answers.umur;
  }

  function update(key, value) {
    model.answers[key] = value;
    if (key === 'tanggal_lahir') age();
    dirty = true;
    notice.textContent = '';
    progress();
  }

  function question(field) {
    const {key, n, label, type, other} = field;
    const group = element('div');
    group.className = 'drh-question';
    const caption = element('label', n + '. ' + label + (field.required ? ' *' : ''));
    caption.id = 'caption-' + key;
    group.append(caption);
    const selected = () => model.answers[key]?.includes('Lainnya');
    function change(value) {
      update(key, value);
      if (other) {
        const extra = get(other);
        extra.parentElement.hidden = !selected();
        if (!selected()) extra.value = model.answers[other] = '';
      }
    }

    if (type === 'multi') {
      const boxes = element('div');
      boxes.id = 'drh-' + key;
      boxes.setAttribute('role','group');
      boxes.setAttribute('aria-labelledby',caption.id);
      for (const option of field.options) {
        const box = element('input');
        box.type = 'checkbox';
        box.value = option;
        box.checked = model.answers[key].includes(option);
        box.onchange = () => change([...boxes.querySelectorAll(':checked')].map(x => x.value));
        const item = element('label');
        item.append(box, option);
        boxes.append(item);
      }
      group.append(boxes);
    } else {
      const menu = type === 'select' || type === 'utusan';
      const input = element(menu ? 'select' : type === 'textarea' ? 'textarea' : 'input');
      input.id = caption.htmlFor = 'drh-' + key;
      if (menu) {
        input.add(new Option('Pilih jawaban', ''));
        if (type === 'utusan') {
          for (const d of model.delegations) input.add(new Option(d.name, d.id));
          if (!model.delegations.length) group.append(element('small','Daftar utusan belum tersedia. Hubungi panitia. Draf tetap bisa disimpan.'));
          if (model.answers[key] && !model.delegations.some(d => d.id === model.answers[key])) {
            group.append(element('small','Utusan sebelumnya tidak aktif. Pilih kembali.'));
          }
        } else {
          for (const choice of field.options) input.add(new Option(choice, choice));
        }
      } else if (type === 'textarea') {
        input.rows = 3;
        input.maxLength = 1200;
      } else {
        input.type = type === 'age' ? 'text' : type;
        input.maxLength = 160;
        if (type === 'number') { input.min = '0'; input.max = '130'; }
        if (type === 'age') { input.readOnly = true; input.placeholder = 'Otomatis dari tanggal lahir'; }
      }
      input.value = model.answers[key] || '';
      if (field.required) input.setAttribute('aria-required','true');
      input.oninput = () => change(input.value);
      group.append(input);
    }
    if (other) {
      const extra = element('label','Sebutkan pilihan lainnya');
      const input = element('input');
      input.id = 'drh-' + other;
      input.maxLength = 160;
      input.value = model.answers[other] || '';
      input.oninput = () => update(other, input.value);
      extra.hidden = !selected();
      extra.append(input);
      group.append(extra);
    }
    return group;
  }

  function render(index, focus = true) {
    step = index;
    get('steps').replaceChildren(...titles.map((title,i) => {
      const button = element('button', String(i+1));
      button.type = 'button';
      button.setAttribute('aria-label', 'Bagian ' + (i+1) + '. ' + title);
      if (i === step) button.setAttribute('aria-current','step');
      button.onclick = () => render(i);
      return button;
    }));
    get('title').textContent = (step+1) + '. ' + titles[step];
    get('questions').replaceChildren(...model.fields.filter(f => stepFor(f) === step).map(question));
    get('back').hidden = step === 0;
    get('save').hidden = model.status === 'TERKIRIM';
    get('next').textContent = step !== 4 ? 'Lanjut' : model.status === 'TERKIRIM' ? 'Simpan perubahan' : 'Kirim DRH';
    notice.textContent = '';
    progress();
    if (focus) get('title').focus();
  }

  function invalid(field) {
    render(stepFor(field));
    const control = get(field.key);
    const hint = element('small', field.type === 'tel' ? 'Masukkan nomor telepon dengan 8–15 digit.' :
      'Periksa jawaban ini dan lengkapi pilihan lainnya jika dipilih.');
    control.parentElement.append(hint);
    const extra = field.other && get(field.other);
    const target = extra && !extra.parentElement.hidden && !extra.value.trim() ?
      extra : control.querySelector('input') || control;
    target.setAttribute('aria-invalid','true');
    target.focus();
    target.scrollIntoView({block:'center'});
  }

  async function save(status) {
    if (!model || editor.disabled) return;
    if (photo.unfinished()) {
      get('photo-status').textContent = 'Selesaikan unggahan atau batalkan pilihan foto terlebih dahulu.';
      get('photo-status').scrollIntoView({block:'center'});
      return;
    }
    if (status === 'TERKIRIM') {
      const missing = model.fields.find(f => f.required && !answer(f));
      if (missing) return invalid(missing);
      if (!confirm('Simpan dan kirim DRH ini kepada panitia?')) return;
    }
    const current = sequence;
    editor.disabled = true;
    notice.textContent = 'Menyimpan…';
    try {
      const result = await requestApi('drh.save', {token: owner, revision: model.revision,
        status, answers: JSON.stringify(model.answers)});
      if (current !== sequence) return;
      if (!result.ok) {
        const field = model.fields.find(f => f.key === result.field || (f.other && f.other === result.field));
        if (result.error === 'INVALID_FIELD' && field) {
          editor.disabled = false;
          return invalid(field);
        }
        if (result.error === 'CONFLICT') {
          get('reload').hidden = false;
          notice.textContent = 'Versi di server berubah. Salin perubahan yang ingin dipertahankan sebelum memuat ulang.';
          get('reload').scrollIntoView({block:'center'});
          get('loading').textContent = notice.textContent;
          return;
        }
        throw new Error();
      }
      dirty = false;
      model.revision = result.revision;
      model.status = result.status;
      if (status === 'TERKIRIM') {
        setMemberFeatureAccess(true);
        showHomeGreeting(model.answers.nama_lengkap);
        document.getElementById('profile-access-notice').hidden = true;
        get('save').hidden = true;
        get('next').textContent = 'Simpan perubahan';
      }
      progress();
      notice.textContent = status === 'DRAF' ? 'Draf tersimpan.' : 'DRH tersimpan. Beranda sudah bisa dibuka.';
    } catch {
      if (current === sequence) notice.textContent = 'Penyimpanan belum terkonfirmasi. Periksa koneksi dan coba lagi.';
    } finally {
      if (current === sequence) editor.disabled = false;
    }
  }

  function clear() {
    sequence++;
    photo.reset();
    model = null;
    owner = '';
    dirty = false;
    root.hidden = form.hidden = get('reload').hidden = true;
    editor.disabled = false;
    get('questions').replaceChildren();
    get('steps').replaceChildren();
    get('loading').textContent = notice.textContent = '';
  }

  async function load() {
    if (document.getElementById('profil').hidden || !browserSessionReady || browserSessionIsAdmin ||
        !browserSessionToken || owner) return;
    const current = ++sequence;
    owner = browserSessionToken;
    root.hidden = false;
    get('loading').textContent = 'Memuat DRH…';
    try {
      const result = await requestApi('drh.get',{token:owner});
      if (current !== sequence) return;
      if (!result.ok) throw new Error();
      model = result;
      age();
      render(0,false);
      get('loading').textContent = '';
      form.hidden = false;
      photo.load(owner);
    } catch {
      if (current !== sequence) return;
      get('loading').textContent = 'DRH belum bisa dimuat. Periksa koneksi dan versi layanan.';
      get('reload').hidden = false;
    }
  }

  get('back').onclick = () => render(step-1);
  get('next').onclick = () => step === 4 ? save('TERKIRIM') : render(step+1);
  get('save').onclick = () => save('DRAF');
  get('reload').onclick = () => {
    if ((dirty || photo.unfinished()) && !confirm('Buang perubahan lokal dan muat ulang?')) return;
    clear();
    load();
  };
  form.onsubmit = event => event.preventDefault();
  document.getElementById('account-logout').addEventListener('click', event => {
    if ((dirty || photo.unfinished()) && !confirm('Keluar dan buang perubahan yang belum disimpan?')) {
      event.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener('beforeunload', event => {
    if (dirty || photo.unfinished()) { event.preventDefault(); event.returnValue = true; }
  });
  window.addEventListener('melati-session-change', () => { clear(); load(); });
  window.addEventListener('hashchange',load);
  load();
})();
