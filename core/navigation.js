const views = [...document.querySelectorAll('.view')];
const navigationLinks = document.querySelectorAll('.navigation a, .bottom-navigation a');
const adminMemberRoutes = new Set(['kelola-peserta']);
const publicRoutes = new Set(['masuk', 'buat-akun']);
const adminMemberLink = document.querySelector('#admin-member-link');
const mobileAdminLink = document.querySelector('#mobile-admin-link');
const startupSessionStatus = document.querySelector('#startup-session-status');
let memberFeaturesAvailable = null;
let navigationSignedIn = null;
let navigationIsAdmin = false;
let navigationMustChangePassword = false;

function setNavigationSession(signedIn, hasProfile, isAdmin, mustChangePassword) {
  navigationSignedIn = signedIn;
  navigationMustChangePassword = signedIn === true && mustChangePassword === true;
  navigationIsAdmin = signedIn === true && isAdmin === true;
  setMemberFeatureAccess(signedIn === null ? null : hasProfile);
}

function setMemberFeatureAccess(allowed) {
  memberFeaturesAvailable = allowed;
  showView();
}

function showView() {
  const currentId = location.hash.slice(1);
  let requestedId = currentId;
  const startupPending = navigationSignedIn === null;
  const signedIn = navigationSignedIn === true;
  const defaultId = navigationIsAdmin ? 'beranda' : signedIn ? (memberFeaturesAvailable === true ? 'beranda' : 'profil') : 'masuk';
  const adminAccess = navigationIsAdmin && !navigationMustChangePassword;
  const directoryAccess = adminAccess || (signedIn && !navigationMustChangePassword && memberFeaturesAvailable === true);
  for (const item of document.querySelectorAll('.quick-scan,.mobile-schedule')) {
    item.hidden = !directoryAccess || adminAccess;
  }
  adminMemberLink.hidden = mobileAdminLink.hidden = !directoryAccess;
  for (const link of navigationLinks) {
    if (link.hash === '#profil') link.hidden = navigationIsAdmin;
  }
  document.getElementById('menu-admin').hidden = !adminAccess;
  document.getElementById('menu-peserta').hidden = !directoryAccess || adminAccess;
  const avatar = document.querySelector('.home-avatar');
  avatar.href = adminAccess ? '#kelola-peserta' : '#profil';
  avatar.setAttribute('aria-label', adminAccess ? 'Buka Data Peserta' : 'Buka Profil Saya');
  const attendance = directoryAccess && (adminAccess
    ? ['kelola-jadwal','absen-manual','rekap-absen']
    : ['jadwal','progres-absen','scan-qr']).includes(currentId);
  const recap = adminAccess && currentId === 'rekap-drh';
  document.querySelector('#kelola-peserta h1').textContent = recap ? 'Rekap DRH' : 'Data Peserta';
  if (!startupPending) {
    if (navigationMustChangePassword) {
      requestedId = 'ganti-password';
    } else if (!signedIn && !publicRoutes.has(requestedId)) {
      requestedId = 'masuk';
    } else if (currentId === 'tabel-drh' && !adminAccess) {
      requestedId = defaultId;
    } else if (attendance) {
      requestedId = 'absensi';
    } else if (currentId === 'absensi') {
      requestedId = defaultId;
    } else if (recap) {
      requestedId = 'kelola-peserta';
    } else if (!views.some(view => view.id === requestedId) || requestedId === 'ganti-password' ||
      (signedIn && publicRoutes.has(requestedId))) {
      requestedId = defaultId;
    } else if (!adminAccess && memberFeaturesAvailable !== true &&
      (requestedId === 'beranda' || requestedId === 'pengumuman' || ['cetak-drh','sertifikat'].includes(requestedId) || adminMemberRoutes.has(requestedId))) {
      requestedId = 'profil';
    } else if (adminAccess && ['profil','cetak-drh','sertifikat'].includes(requestedId)) {
      requestedId = defaultId;
    }
    if (!attendance && !recap && requestedId !== currentId) history.replaceState(history.state, '', '#' + requestedId);
  }
  const activeView = startupPending ? null :
    views.find(view => view.id === requestedId) ?? views.find(view => view.id === defaultId);
  const activeId = activeView?.id;

  startupSessionStatus.hidden = !startupPending;
  document.body.classList.toggle('session-pending', startupPending);
  document.body.classList.toggle('login-page', publicRoutes.has(activeId));
  document.body.classList.toggle('password-reset-page', activeId === 'ganti-password');
  document.body.classList.toggle('home-page', activeId === 'beranda');
  document.body.classList.toggle('member-feature-page',
    adminMemberRoutes.has(activeId) || activeId === 'absensi' || ['cetak-drh','sertifikat'].includes(activeId));

  for (const view of views) {
    view.hidden = view !== activeView;
  }

  for (const link of navigationLinks) {
    const inAdmin = link.hash === '#kelola-peserta' && adminMemberRoutes.has(activeId);
    if (link.hash === '#' + activeId || (attendance && link.hash === location.hash)) {
      link.setAttribute('aria-current', 'page');
    } else if (inAdmin) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  }
}

window.addEventListener('hashchange', () => {
  showView();
  const accountView = document.querySelector('.account-page:not([hidden])');
  if (accountView) {
    if (publicRoutes.has(accountView.id)) window.scrollTo(0, 0);
    else accountView.scrollIntoView({ block: 'start' });
    accountView.querySelector('h1').focus({ preventScroll: true });
  }
});
showView();
