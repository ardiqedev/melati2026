if (window.isSecureContext && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  setupPwaInstall();
  navigator.serviceWorker.register('./service-worker.js').catch(() => {
    console.warn('Pendaftaran Service Worker Melati Madya belum berhasil.');
  });
}

function setupPwaInstall() {
  const button = document.querySelector('#pwa-install');
  const help = document.querySelector('#pwa-install-help');
  const standalone = window.matchMedia('(display-mode: standalone)');
  let installPrompt;
  let installed = false;

  const agent = navigator.userAgent;
  const appleMobile = /iPhone|iPad|iPod/i.test(agent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const device = /Android/i.test(agent) ? 'android' : appleMobile ? 'ios' : 'desktop';
  for (const instruction of help.querySelectorAll('[data-install-device]')) {
    instruction.hidden = instruction.dataset.installDevice !== device;
  }

  function updateButton() {
    button.hidden = installed || standalone.matches || navigator.standalone === true;
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    updateButton();
  });

  window.addEventListener('appinstalled', () => {
    installed = true;
    installPrompt = undefined;
    if (help.open) help.close();
    updateButton();
  });

  button.addEventListener('click', async () => {
    if (button.hidden || button.disabled) return;
    const prompt = installPrompt;
    if (!prompt) {
      if (!help.open) help.showModal();
      return;
    }

    installPrompt = undefined;
    button.disabled = true;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') installed = true;
    } catch {
      if (!button.hidden && !help.open && !document.querySelector('#masuk').hidden) help.showModal();
    } finally {
      button.disabled = false;
      updateButton();
    }
  });

  standalone.addEventListener('change', updateButton);
  updateButton();
}
