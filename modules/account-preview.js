const signupSuccess = document.querySelector('#signup-success');
const signupSuccessUsername = document.querySelector('#signup-success-username');

document.querySelector('#signup-success-login').addEventListener('click', () => {
  document.querySelector('#login-username').value = signupSuccessUsername.textContent;
  document.querySelector('#login-password').value = '';
  signupSuccess.close();
  location.hash = '#masuk';
});

for (const form of document.querySelectorAll('.account-form')) {
  if (form.id === 'temporary-password-form') continue;
  const status = form.querySelector('.form-status');
  const signup = form.id === 'account-signup-preview';
  const username = form.querySelector('#signup-username');
  const passwords = form.querySelectorAll('input[type="password"]');
  const passwordToggle = form.querySelector('[data-password-toggle]');
  const submit = form.querySelector('[type="submit"]');
  let saving = false;
  let saved = false;

  function setPasswordVisible(visible) {
    if (!passwordToggle) return;
    passwords[0].type = visible ? 'text' : 'password';
    passwordToggle.setAttribute('aria-label', visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    passwordToggle.querySelector('use').setAttribute('href',
      './assets/icons/lucide.svg#' + (visible ? 'eye-off' : 'eye'));
  }

  window.addEventListener('hashchange', () => {
    if (!form.closest('.view').hidden || saving) return;
    for (const password of passwords) password.value = '';
    if (signup && saved) {
      saved = false;
      submit.disabled = false;
      submit.textContent = 'Buat akun';
      form.reset();
      form.classList.remove('preview-checked');
      status.textContent = '';
    }
  });

  if (passwordToggle) {
    passwordToggle.addEventListener('click', () => setPasswordVisible(passwords[0].type === 'password'));
    window.addEventListener('hashchange', () => setPasswordVisible(false));
  }

  form.addEventListener('input', event => {
    if (!signup) loginSessionNotice.hidden = true;
    if (signup && [...passwords].includes(event.target)) passwords[1].setCustomValidity('');
    if (saving || saved) return;
    form.classList.remove('preview-checked');
    status.textContent = '';
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || saved || !hasApiUrl()) return;
    if (signup) {
      passwords[1].setCustomValidity(passwords[0].value === passwords[1].value ? '' : 'Ulangi kata sandi yang sama.');
      if (!form.reportValidity()) return;

      saving = true;
      submit.disabled = true;
      submit.textContent = 'Membuat akun…';
      status.textContent = 'Menyimpan akun…';
      try {
        const result = await requestApi('accounts.create', { username: username.value, password: passwords[0].value });
        if (!result.ok) {
          const messages = {
            INVALID_USERNAME: 'Nama pengguna harus 3–32 karakter dan diawali huruf atau angka.',
            INVALID_PASSWORD: 'Gunakan minimal 8 karakter dan maksimal 72 byte untuk kata sandi.',
            USERNAME_TAKEN: 'Nama pengguna sudah dipakai. Pilih username lain.',
            ACCOUNT_BUSY: 'Server sedang sibuk. Tunggu sebentar, lalu coba lagi.',
            ACCOUNTS_NOT_CONFIGURED: 'Spreadsheet untuk akun belum dikonfigurasi.',
            INVALID_REQUEST: 'Perbarui deployment Apps Script ke versi terbaru.',
          };
          status.textContent = messages[result.error] ?? 'Akun belum berhasil dibuat.';
          return;
        }
        saved = true;
        for (const password of passwords) password.value = '';
        username.value = result.username;
        form.classList.add('preview-checked');
        status.textContent = 'Akun berhasil dibuat.';
        if (!form.closest('.view').hidden && typeof signupSuccess.showModal === 'function' && !signupSuccess.open) {
          signupSuccessUsername.textContent = result.username;
          signupSuccess.showModal();
        }
      } catch {
        status.textContent = 'Pembuatan akun belum terkonfirmasi. Periksa koneksi dan coba lagi.';
      } finally {
        saving = false;
        submit.disabled = saved;
        submit.textContent = saved ? 'Akun tersimpan' : 'Buat akun';
      }
      return;
    }
    saving = true;
    setPasswordVisible(false);
    submit.disabled = true;
    status.textContent = 'Memeriksa akun…';
    try {
      loginSessionNotice.hidden = true;
      const loginName = form.querySelector('#login-username');
      const data = {username:loginName.value,password:passwords[0].value};
      let result = await requestApi('auth.login',data);
      // Ulangi hanya jika server memastikan percobaan belum dihitung.
      if (result.error==='AUTH_BUSY' && result.retryable===true) {
        status.textContent = 'Server sibuk. Mencoba sekali lagi…';
        await new Promise(resolve=>setTimeout(resolve,1000+Math.random()*3000));
        if (location.hash!=='#masuk' || data.username!==loginName.value ||
            data.password!==passwords[0].value) {
          status.textContent = '';
          return;
        }
        result = await requestApi('auth.login',data);
      }
      if (!result.ok) {
        const messages = {
          INVALID_CREDENTIALS: 'Nama pengguna atau kata sandi salah.',
          LOGIN_LIMIT: 'Terlalu banyak percobaan. Tunggu sebelum mencoba lagi.',
          AUTH_BUSY: 'Server sedang sibuk. Coba lagi sebentar.',
          INVALID_REQUEST: 'Perbarui deployment Apps Script ke versi terbaru.',
        };
        status.textContent = messages[result.error] ?? 'Belum bisa masuk. Periksa koneksi dan coba lagi.';
        return;
      }
      passwords[0].value = '';
      openBrowserSession(result);
      status.textContent = '';
      navigateAfterSignIn(result);
    } catch {
      status.textContent = 'Belum bisa masuk. Periksa koneksi dan coba lagi.';
    } finally {
      saving = false;
      submit.disabled = false;
    }
  });

  form.addEventListener('invalid', () => {
    if (saving || saved) return;
    form.classList.remove('preview-checked');
    status.textContent = '';
  }, true);

  if (!hasApiUrl()) {
    status.textContent = 'Layanan akun belum terhubung.';
    continue;
  }
  for (const fieldset of form.querySelectorAll('fieldset')) fieldset.disabled = false;
}
