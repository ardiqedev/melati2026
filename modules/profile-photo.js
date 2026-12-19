// Selalu enkode ulang agar berkas sumber dan metadata EXIF tidak ikut dikirim.
async function compressProfilePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      !file.size || file.size > 20 * 1024 * 1024) throw new Error('INVALID_FILE');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');
  try {
    const context = canvas.getContext('2d', {alpha: false});
    const longest = Math.max(bitmap.width, bitmap.height);
    for (let side = Math.min(1200, longest); side >= 1; side = Math.floor(side * .78)) {
      canvas.width = Math.max(1, Math.round(bitmap.width * side / longest));
      canvas.height = Math.max(1, Math.round(bitmap.height * side / longest));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [.9, .82, .74, .66, .58]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!blob || blob.type !== 'image/jpeg') throw new Error('ENCODE_FAILED');
        if (blob.size < 100000) {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let binary = '';
          for (let i = 0; i < bytes.length; i += 8192) {
            binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
          }
          return {jpeg: btoa(binary), size: blob.size};
        }
      }
    }
    throw new Error('TOO_LARGE');
  } finally {
    canvas.width = canvas.height = 1;
    bitmap.close();
  }
}

function setupProfilePhoto() {
  const byId = id => document.getElementById('drh-' + id);
  const image = byId('preview'), file = byId('file'), status = byId('photo-status');
  const choose = byId('choose'), upload = byId('upload'), cancel = byId('cancel');
  let saved = '', pending = '', sequence = 0, working = false;

  function show(message) {
    const jpeg = pending || saved;
    image.hidden = !jpeg;
    if (jpeg) image.src = 'data:image/jpeg;base64,' + jpeg;
    else image.removeAttribute('src');
    choose.textContent = jpeg ? 'Ganti foto' : 'Pilih foto';
    upload.hidden = cancel.hidden = !pending;
    choose.disabled = upload.disabled = cancel.disabled = working;
    status.textContent = message;
  }

  function reset() {
    sequence++;
    saved = pending = file.value = '';
    working = false;
    show('');
  }

  async function load(token) {
    const current = ++sequence;
    try {
      const result = await requestApi('drh.photo.get', {token});
      if (current !== sequence || token !== browserSessionToken) return;
      if (!result.ok) throw new Error();
      saved = result.jpeg;
      show('');
    } catch {
      if (current === sequence) show('Foto belum dapat dimuat. Periksa akses folder Drive.');
    }
  }

  choose.onclick = () => file.click();
  cancel.onclick = () => { pending = ''; show(''); };
  file.onchange = async () => {
    const original = file.files[0];
    if (!original || working) return;
    const current = ++sequence;
    file.value = pending = '';
    working = true;
    show('Mengompres foto…');
    try {
      const photo = await compressProfilePhoto(original);
      if (current !== sequence) return;
      pending = photo.jpeg;
      working = false;
      show('Ukuran ' + photo.size.toLocaleString('id-ID') + ' byte. Tekan Unggah foto untuk menyimpan.');
    } catch {
      if (current !== sequence) return;
      working = false;
      show('Gagal memproses foto. Pilih JPG, PNG atau WebP yang valid, maksimal 20 MB.');
    }
  };

  upload.onclick = async () => {
    if (working || !pending) return;
    const current = ++sequence;
    working = true;
    show('Mengunggah foto…');
    try {
      const result = await requestApi('drh.photo.save', {token: browserSessionToken, jpeg: pending});
      if (current !== sequence) return;
      if (!result.ok) throw new Error(result.error);
      saved = pending;
      pending = '';
      working = false;
      show('Foto profil tersimpan.');
    } catch (error) {
      if (current !== sequence) return;
      working = false;
      show(error.message === 'INVALID_PHOTO' ? 'Foto ditolak. Coba pilih foto lain.' :
        'Unggahan belum terkonfirmasi. Periksa koneksi atau izin Drive, lalu coba lagi.');
    }
  };
  return {load, reset, unfinished: () => working || Boolean(pending)};
}
