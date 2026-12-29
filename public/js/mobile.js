// VirtualClicker - Interactive Mobile Portal & Role-Based Menu Hub
document.addEventListener('DOMContentLoaded', () => {
  const TOKEN_KEY = 'virtualclicker_auth_token';
  let authToken = localStorage.getItem(TOKEN_KEY) || '';
  let currentUser = null;
  let authMode = 'login';
  let activeView = 'home';
  let savedFilesCount = 0;

  // Camera QR Scanner State
  let qrStream = null;
  let qrScanRaf = null;
  let isScanning = false;

  // Auth Elements
  const authScreen = document.getElementById('mobile-auth-screen');
  const appScreen = document.getElementById('mobile-app-screen');
  const mAuthTabs = document.getElementById('m-auth-tabs');
  const mTabLogin = document.getElementById('m-tab-login');
  const mTabRegister = document.getElementById('m-tab-register');
  const mAuthForm = document.getElementById('m-auth-form');
  const mAuthUsername = document.getElementById('m-auth-username');
  const mGroupFullname = document.getElementById('m-group-fullname');
  const mAuthFullname = document.getElementById('m-auth-fullname');
  const mGroupEmail = document.getElementById('m-group-email');
  const mAuthEmail = document.getElementById('m-auth-email');
  const mAuthPassword = document.getElementById('m-auth-password');
  const mTogglePassEye = document.getElementById('m-toggle-pass-eye');
  const mRowForgot = document.getElementById('m-row-forgot');
  const mLinkForgot = document.getElementById('m-link-forgot');
  const mGroupAccessCode = document.getElementById('m-group-access-code');
  const mAuthAccessCode = document.getElementById('m-auth-access-code');
  const mBtnAuthSubmit = document.getElementById('m-btn-auth-submit');
  const mAuthError = document.getElementById('m-auth-error');
  const mAuthSuccess = document.getElementById('m-auth-success');

  // Forgot Password Elements
  const mForgotContainer = document.getElementById('m-forgot-container');
  const mForgotStep1 = document.getElementById('m-forgot-step1');
  const mForgotStep2 = document.getElementById('m-forgot-step2');
  const mForgotEmail = document.getElementById('m-forgot-email');
  const mForgotTargetEmail = document.getElementById('m-forgot-target-email');
  const mForgotCode = document.getElementById('m-forgot-code');
  const mForgotNewPass = document.getElementById('m-forgot-new-pass');
  const mForgotConfirmPass = document.getElementById('m-forgot-confirm-pass');
  const mLinkBackLogin1 = document.getElementById('m-link-back-login-1');
  const mLinkBackLogin2 = document.getElementById('m-link-back-login-2');

  // Header & Dock Elements
  const mBtnBackHome = document.getElementById('m-btn-back-home');
  const mHeaderTitle = document.getElementById('m-header-title');
  const mHeaderRoleChip = document.getElementById('m-header-role-chip');
  const mBtnHeaderProfile = document.getElementById('m-btn-header-profile');
  const mHeaderAvatarImg = document.getElementById('m-header-avatar-img');
  const mHeaderAvatarInitials = document.getElementById('m-header-avatar-initials');
  const mBtnLogout = document.getElementById('m-btn-logout');
  const dockBtns = document.querySelectorAll('.dock-btn[data-dock-view]');

  // Home Elements
  const viewHome = document.getElementById('view-home');
  const viewProfile = document.getElementById('view-profile');
  const viewFiles = document.getElementById('view-files');
  const viewScan = document.getElementById('view-scan');
  const viewRoleHub = document.getElementById('view-role-hub');
  const heroProfileCard = document.getElementById('m-hero-profile-card');
  const heroAvatarImg = document.getElementById('m-hero-avatar-img');
  const heroAvatarInitials = document.getElementById('m-hero-avatar-initials');
  const heroGreeting = document.getElementById('m-hero-greeting');
  const heroFullname = document.getElementById('m-hero-fullname');
  const heroUsername = document.getElementById('m-hero-username');
  const heroRoleLabel = document.getElementById('m-hero-role-label');
  const heroEmail = document.getElementById('m-hero-email');
  const statFilesCount = document.getElementById('m-stat-files-count');
  const statRoleExtra = document.getElementById('m-stat-role-extra');
  const menuRoleHint = document.getElementById('m-menu-role-hint');
  const squareMenuGrid = document.getElementById('square-menu-grid');

  // Profile View Elements
  const pAvatarImg = document.getElementById('p-avatar-img');
  const pAvatarInitials = document.getElementById('p-avatar-initials');
  const pAvatarInput = document.getElementById('p-avatar-input');
  const pBtnChangeAvatar = document.getElementById('p-btn-change-avatar');
  const pBtnRemoveAvatar = document.getElementById('p-btn-remove-avatar');
  const pInfoUsername = document.getElementById('p-info-username');
  const pInfoRole = document.getElementById('p-info-role');
  const pInfoClasscode = document.getElementById('p-info-classcode');
  const pInfoCreated = document.getElementById('p-info-created');
  const pInfoLastlogin = document.getElementById('p-info-lastlogin');
  const pFormProfile = document.getElementById('p-form-profile');
  const pInputFullname = document.getElementById('p-input-fullname');
  const pInputEmail = document.getElementById('p-input-email');
  const pInputNim = document.getElementById('p-input-nim');
  const pFormPassword = document.getElementById('p-form-password');
  const pInputCurrPass = document.getElementById('p-input-curr-pass');
  const pInputNewPass = document.getElementById('p-input-new-pass');
  const pInputConfirmPass = document.getElementById('p-input-confirm-pass');

  // Upload Files View Elements
  const fFileInput = document.getElementById('f-file-input');
  const fBtnPickFile = document.getElementById('f-btn-pick-file');
  const fUploadStatus = document.getElementById('f-upload-status');
  const fBtnRefresh = document.getElementById('f-btn-refresh');
  const fFilesList = document.getElementById('f-files-list');

  // Scan QR View Elements
  const qrVideo = document.getElementById('qr-video');
  const qrDecodeCanvas = document.getElementById('qr-decode-canvas');
  const qrCamOverlay = document.getElementById('qr-cam-overlay');
  const sBtnToggleCam = document.getElementById('s-btn-toggle-cam');
  const sScanStatus = document.getElementById('s-scan-status');
  const sQrImageInput = document.getElementById('s-qr-image-input');
  const sBtnPickQrImg = document.getElementById('s-btn-pick-qr-img');
  const sFormManualRoom = document.getElementById('s-form-manual-room');
  const sInputRoomCode = document.getElementById('s-input-room-code');

  // Role Hub Container
  const roleHubContainer = document.getElementById('role-hub-container');

  // Crisp SVG Icon Library for Square Tiles
  const ICONS = {
    user: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    qr: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="7" y="7" width="4" height="4"/><rect x="13" y="7" width="4" height="4"/><rect x="7" y="13" width="4" height="4"/><path d="M13 13h4v4h-4z"/></svg>`,
    upload: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
    monitor: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
    key: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>`,
    logs: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
    crown: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>`,
    host: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
    plusClass: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="12" y1="9" x2="12" y2="15"/><line x1="9" y1="12" x2="15" y2="12"/></svg>`,
    grad: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>`,
    book: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getTimeGreeting() {
    const h = new Date().getHours();
    if (h < 11) return 'Selamat Pagi ☀️';
    if (h < 15) return 'Selamat Siang 🌤️';
    if (h < 19) return 'Selamat Sore 🌅';
    return 'Selamat Malam 🌙';
  }

  function formatDateID(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getInitials(user) {
    const base = (user && (user.fullName || user.username)) || 'U';
    return base.trim().slice(0, 2).toUpperCase();
  }

  function getRoleLabel(role) {
    if (role === 'admin') return 'Administrator';
    if (role === 'dosen') return 'Dosen';
    return 'Mahasiswa';
  }

  function applyRoleBadge(el, role) {
    if (!el) return;
    const clean = (role || 'mahasiswa').toLowerCase();
    el.className = `m-role-chip role-${clean}`;
    el.textContent = clean === 'admin' ? '👑 ADMIN' : (clean === 'dosen' ? '🎓 DOSEN' : '🧑‍🎓 MAHASISWA');
  }

  function spawnTapRipple(containerEl, evt) {
    if (!containerEl || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const rect = containerEl.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 0.55;
    const x = (evt && typeof evt.clientX === 'number' ? evt.clientX - rect.left : rect.width / 2) - size / 2;
    const y = (evt && typeof evt.clientY === 'number' ? evt.clientY - rect.top : rect.height / 2) - size / 2;

    const ripple = document.createElement('span');
    ripple.className = 'tap-ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    containerEl.appendChild(ripple);
    setTimeout(() => ripple.remove(), 550);
  }

  function showAuthAlert(type, message) {
    mAuthError.classList.add('hidden');
    mAuthSuccess.classList.add('hidden');
    if (!message) return;
    const target = type === 'success' ? mAuthSuccess : mAuthError;
    target.textContent = message;
    target.classList.remove('hidden');
  }

  function setAuthMode(mode) {
    authMode = mode;
    showAuthAlert('', '');

    if (mode === 'forgot') {
      mAuthTabs.classList.add('hidden');
      mAuthForm.classList.add('hidden');
      mForgotContainer.classList.remove('hidden');
      mForgotStep1.classList.remove('hidden');
      mForgotStep2.classList.add('hidden');
      return;
    }

    mAuthTabs.classList.remove('hidden');
    mAuthForm.classList.remove('hidden');
    mForgotContainer.classList.add('hidden');

    const isReg = mode === 'register';
    mTabLogin.classList.toggle('active', !isReg);
    mTabRegister.classList.toggle('active', isReg);
    mGroupFullname.classList.toggle('hidden', !isReg);
    mGroupEmail.classList.toggle('hidden', !isReg);
    mGroupAccessCode.classList.toggle('hidden', !isReg);
    mRowForgot.classList.toggle('hidden', isReg);

    if (isReg) {
      mAuthEmail.setAttribute('required', 'true');
      mAuthAccessCode.setAttribute('required', 'true');
      mBtnAuthSubmit.textContent = 'Daftar Akun Baru';
    } else {
      mAuthEmail.removeAttribute('required');
      mAuthAccessCode.removeAttribute('required');
      mBtnAuthSubmit.textContent = 'Masuk ke Mobile Menu';
    }
  }

  if (mTogglePassEye && mAuthPassword) {
    mTogglePassEye.addEventListener('click', () => {
      mAuthPassword.type = mAuthPassword.type === 'password' ? 'text' : 'password';
    });
  }

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    const res = await fetch(url, { ...options, headers });
    return await res.json();
  }

  // ==========================================
  // NAVIGATION & DOCK SWITCHING
  // ==========================================
  function syncDockActive(viewName) {
    dockBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.dockView === viewName);
    });
  }

  function switchView(viewName, customTitle) {
    if (activeView === 'scan' && viewName !== 'scan') {
      stopQrScanner();
    }
    activeView = viewName;

    [viewHome, viewProfile, viewFiles, viewScan, viewRoleHub].forEach(v => {
      if (v) v.classList.add('hidden');
    });

    const isHome = viewName === 'home';
    mBtnBackHome.classList.toggle('hidden', isHome);
    syncDockActive(viewName);

    if (viewName === 'home') {
      mHeaderTitle.textContent = 'VirtualClicker';
      viewHome.classList.remove('hidden');
      refreshQuickStats();
      if (window.vcAiAssistant) window.vcAiAssistant.explainContext('mobile:home');
    } else if (viewName === 'profile') {
      mHeaderTitle.textContent = 'Profil Akun';
      renderProfileView();
      viewProfile.classList.remove('hidden');
      if (window.vcAiAssistant) window.vcAiAssistant.explainContext('mobile:profile');
    } else if (viewName === 'files') {
      mHeaderTitle.textContent = 'Upload Berkas';
      viewFiles.classList.remove('hidden');
      loadMyFiles();
      if (window.vcAiAssistant) window.vcAiAssistant.explainContext('mobile:files');
    } else if (viewName === 'scan') {
      mHeaderTitle.textContent = 'Mulai Presentasi';
      viewScan.classList.remove('hidden');
      startQrScanner();
      if (window.vcAiAssistant) window.vcAiAssistant.explainContext('mobile:scan');
    } else if (viewName === 'role-hub') {
      mHeaderTitle.textContent = customTitle || 'Menu Kelas';
      viewRoleHub.classList.remove('hidden');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  window.__vcMobileSwitchView = switchView;

  dockBtns.forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.dockView));
  });
  mBtnBackHome.addEventListener('click', () => switchView('home'));
  mBtnHeaderProfile.addEventListener('click', () => switchView('profile'));
  heroProfileCard.addEventListener('click', (e) => {
    spawnTapRipple(heroProfileCard, e);
    setTimeout(() => switchView('profile'), 90);
  });

  // ==========================================
  // RENDER USER IDENTITY, STATS & SQUARE BENTO MENU
  // ==========================================
  function renderAvatar(imgEl, initialsEl, user) {
    if (!imgEl || !initialsEl) return;
    initialsEl.textContent = getInitials(user);
    if (user && user.avatarUrl) {
      imgEl.src = user.avatarUrl;
      imgEl.classList.remove('hidden');
      initialsEl.classList.add('hidden');
    } else {
      imgEl.removeAttribute('src');
      imgEl.classList.add('hidden');
      initialsEl.classList.remove('hidden');
    }
  }

  async function refreshQuickStats() {
    if (!currentUser || !authToken) return;
    try {
      const res = await apiFetch('/api/files/my-files');
      if (res && res.success && Array.isArray(res.data)) {
        savedFilesCount = res.data.length;
        if (statFilesCount) statFilesCount.textContent = String(savedFilesCount);
        const fileTileMeta = document.getElementById('tile-files-meta');
        if (fileTileMeta) {
          fileTileMeta.textContent = savedFilesCount > 0 ? `${savedFilesCount} File Aktif` : 'Siap Upload';
        }
      }
    } catch (e) {}
  }

  function renderUserIdentity() {
    if (!currentUser) return;
    applyRoleBadge(mHeaderRoleChip, currentUser.role);
    renderAvatar(mHeaderAvatarImg, mHeaderAvatarInitials, currentUser);
    renderAvatar(heroAvatarImg, heroAvatarInitials, currentUser);

    if (heroGreeting) heroGreeting.textContent = getTimeGreeting();
    heroFullname.textContent = currentUser.fullName || currentUser.username;
    heroUsername.textContent = `@${currentUser.username}`;
    heroRoleLabel.textContent = getRoleLabel(currentUser.role);
    heroEmail.textContent = currentUser.email || 'Email belum diatur • ketuk untuk lengkapi';
    menuRoleHint.textContent = `Role: ${currentUser.role.toUpperCase()}`;

    if (statRoleExtra) {
      if (currentUser.role === 'admin') statRoleExtra.textContent = 'Superuser Akses';
      else if (currentUser.role === 'dosen') statRoleExtra.textContent = 'Pengelola Kelas';
      else statRoleExtra.textContent = currentUser.classCode ? `Kelas ${currentUser.classCode}` : 'Peserta Kelas';
    }

    renderSquareMenuGrid();
    refreshQuickStats();
  }

  function renderSquareMenuGrid() {
    if (!squareMenuGrid || !currentUser) return;
    const role = (currentUser.role || 'mahasiswa').toLowerCase();

    const tiles = [
      {
        id: 'tile-profile',
        title: 'Profil Saya',
        sub: 'Akun, email, sandi & foto',
        tag: 'Akun',
        meta: currentUser.email ? 'Terverifikasi' : 'Lengkapi Info',
        theme: 'theme-profile',
        isAvatar: true,
        svg: ICONS.user,
        onClick: () => switchView('profile')
      },
      {
        id: 'tile-scan-qr',
        title: 'Mulai Presentasi',
        sub: 'Scan QR masuk room remote',
        tag: 'Scan QR',
        meta: 'Kamera Live',
        featured: true,
        svg: ICONS.qr,
        onClick: () => switchView('scan')
      },
      {
        id: 'tile-upload-files',
        title: 'Upload Berkas',
        sub: 'Upload file tugas & materi',
        tag: 'Storage',
        metaId: 'tile-files-meta',
        meta: savedFilesCount > 0 ? `${savedFilesCount} File Aktif` : 'PDF • PPTX',
        theme: 'theme-files',
        svg: ICONS.upload,
        onClick: () => switchView('files')
      }
    ];

    if (role === 'admin') {
      tiles.push(
        {
          id: 'tile-admin-rooms',
          title: 'Monitor Room',
          sub: 'Pantau room aktif & observer',
          tag: 'Admin',
          meta: 'Live Observer',
          theme: 'theme-monitor',
          svg: ICONS.monitor,
          onClick: () => openRoleHub('admin-rooms', 'Monitor Room Kampus')
        },
        {
          id: 'tile-admin-codes',
          title: 'Kode Akses',
          sub: 'Buat & kelola kuota kelas',
          tag: 'Admin',
          meta: 'Undangan Kelas',
          theme: 'theme-codes',
          svg: ICONS.key,
          onClick: () => openRoleHub('admin-codes', 'Kode Akses Kelas')
        },
        {
          id: 'tile-admin-logs',
          title: 'Log Aktivitas',
          sub: 'Riwayat login & presentasi',
          tag: 'Audit',
          meta: 'Real-Time',
          theme: 'theme-logs',
          svg: ICONS.logs,
          onClick: () => openRoleHub('admin-logs', 'Log Aktivitas Sistem')
        },
        {
          id: 'tile-admin-panel',
          title: 'Panel Admin',
          sub: 'Kelola user, file & reset sandi',
          tag: 'Full',
          meta: 'Dashboard Web',
          theme: 'theme-admin',
          svg: ICONS.crown,
          href: 'admin.html'
        },
        {
          id: 'tile-host-screen',
          title: 'Layar Host',
          sub: 'Buka tampilan layar presentasi',
          tag: 'Host',
          meta: 'Proyektor',
          theme: 'theme-host',
          svg: ICONS.host,
          href: 'index.html?role=host'
        }
      );
    } else if (role === 'dosen') {
      tiles.push(
        {
          id: 'tile-dosen-create',
          title: 'Buat Room Kelas',
          sub: 'Generate kode akses & QR kelas',
          tag: 'Dosen',
          meta: 'Kode Otomatis',
          theme: 'theme-codes',
          svg: ICONS.plusClass,
          onClick: () => openRoleHub('dosen-create', 'Buat Room Kelas')
        },
        {
          id: 'tile-dosen-rooms',
          title: 'Kelas & Kuis',
          sub: 'Materi, kuis, absensi & rekap',
          tag: 'Dosen',
          meta: 'Portal Kampus',
          theme: 'theme-class',
          svg: ICONS.grad,
          onClick: () => openRoleHub('dosen-rooms', 'Daftar Kelas Saya')
        },
        {
          id: 'tile-host-screen',
          title: 'Layar Presentasi',
          sub: 'Buka mode proyektor host',
          tag: 'Host',
          meta: 'Proyektor',
          theme: 'theme-host',
          svg: ICONS.host,
          href: 'index.html?role=host'
        }
      );
    } else {
      tiles.push(
        {
          id: 'tile-mhs-join',
          title: 'Gabung Kelas',
          sub: 'Masukkan kode akses Dosen',
          tag: 'Kelas',
          meta: 'Absen & Masuk',
          theme: 'theme-codes',
          svg: ICONS.key,
          onClick: () => openRoleHub('mhs-join', 'Gabung Room Kelas')
        },
        {
          id: 'tile-mhs-rooms',
          title: 'Kelas Saya',
          sub: 'Slide live, kuis & tanya dosen',
          tag: 'Peserta',
          meta: 'Portal Kampus',
          theme: 'theme-class',
          svg: ICONS.book,
          onClick: () => openRoleHub('mhs-rooms', 'Kelas yang Diikuti')
        },
        {
          id: 'tile-host-screen',
          title: 'Layar Presentasi',
          sub: 'Buka tampilan proyektor host',
          tag: 'Host',
          meta: 'Proyektor',
          theme: 'theme-host',
          svg: ICONS.host,
          href: 'index.html?role=host'
        }
      );
    }

    squareMenuGrid.innerHTML = '';
    tiles.forEach((tile, idx) => {
      const el = document.createElement(tile.href ? 'a' : 'button');
      if (tile.href) {
        el.href = tile.href;
      } else {
        el.type = 'button';
      }
      el.id = tile.id;
      el.style.setProperty('--tile-index', String(idx));
      el.className = `menu-square-tile ${tile.theme || ''}${tile.featured ? ' tile-featured' : ''}`;

      el.addEventListener('click', (e) => {
        spawnTapRipple(el, e);
        if (tile.onClick) {
          setTimeout(() => tile.onClick(), 85);
        }
      });

      const iconInner = tile.isAvatar
        ? (currentUser.avatarUrl
            ? `<img src="${escapeHtml(currentUser.avatarUrl)}" alt="Profil">`
            : `<span style="font-weight:800;font-size:0.95rem;">${escapeHtml(getInitials(currentUser))}</span>`)
        : `${tile.svg}${tile.featured ? '<span class="qr-radar-ring" aria-hidden="true"></span>' : ''}`;

      el.innerHTML = `
        <div class="tile-watermark" aria-hidden="true">${tile.svg}</div>
        <div class="tile-top-row">
          <div class="tile-icon-box">${iconInner}</div>
          <span class="tile-tag">${escapeHtml(tile.tag)}</span>
        </div>
        <div class="tile-mid-meta">
          <span class="tile-mid-dot"></span>
          <span ${tile.metaId ? `id="${tile.metaId}"` : ''}>${escapeHtml(tile.meta || '')}</span>
        </div>
        <div class="tile-text-wrap">
          <div class="tile-title">${escapeHtml(tile.title)}</div>
          <div class="tile-sub">${escapeHtml(tile.sub)}</div>
        </div>
      `;

      squareMenuGrid.appendChild(el);
    });
  }

  // ==========================================
  // MENU PROFIL (INFO, EMAIL, SANDI, TANGGAL, FOTO)
  // ==========================================
  function renderProfileView() {
    if (!currentUser) return;
    renderAvatar(pAvatarImg, pAvatarInitials, currentUser);
    pBtnRemoveAvatar.classList.toggle('hidden', !currentUser.avatarUrl);

    pInfoUsername.textContent = `@${currentUser.username}`;
    applyRoleBadge(pInfoRole, currentUser.role);
    pInfoClasscode.textContent = currentUser.classCode || 'Umum / Tanpa Kode';
    pInfoCreated.textContent = formatDateID(currentUser.createdAt);
    pInfoLastlogin.textContent = formatDateID(currentUser.lastLogin);

    pInputFullname.value = currentUser.fullName || currentUser.username || '';
    pInputEmail.value = currentUser.email || '';
    pInputNim.value = currentUser.nimOrNidn || '';
  }

  function resizeImageFileToAvatarDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
        img.onload = () => {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  pBtnChangeAvatar.addEventListener('click', () => pAvatarInput.click());

  pAvatarInput.addEventListener('change', async () => {
    const file = pAvatarInput.files && pAvatarInput.files[0];
    pAvatarInput.value = '';
    if (!file) return;
    try {
      pBtnChangeAvatar.disabled = true;
      pBtnChangeAvatar.textContent = '⏳ Memproses...';
      const avatarUrl = await resizeImageFileToAvatarDataUrl(file);
      const res = await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarUrl })
      });
      if (res.success && res.user) {
        currentUser = res.user;
        renderUserIdentity();
        renderProfileView();
        showCustomToast('Foto profil berhasil diperbarui!', 'success');
      } else {
        await showAlertDialog({ title: 'Gagal', message: res.message || 'Gagal mengganti foto profil.', type: 'danger' });
      }
    } catch (err) {
      await showAlertDialog({ title: 'Gagal', message: err.message || 'Gagal memproses gambar.', type: 'danger' });
    } finally {
      pBtnChangeAvatar.disabled = false;
      pBtnChangeAvatar.textContent = '📷 Ganti Foto Profil';
    }
  });

  pBtnRemoveAvatar.addEventListener('click', async () => {
    const ok = await showConfirmDialog({
      title: 'Hapus Foto Profil',
      message: 'Kembalikan foto profil ke inisial default?',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'warning'
    });
    if (!ok) return;
    const res = await apiFetch('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avatarUrl: null })
    });
    if (res.success && res.user) {
      currentUser = res.user;
      renderUserIdentity();
      renderProfileView();
      showCustomToast('Foto profil dihapus.', 'success');
    }
  });

  pFormProfile.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await apiFetch('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: pInputFullname.value.trim(),
        email: pInputEmail.value.trim(),
        nimOrNidn: pInputNim.value.trim()
      })
    });
    if (res.success && res.user) {
      currentUser = res.user;
      renderUserIdentity();
      renderProfileView();
      showCustomToast('Profil & email disimpan!', 'success');
    } else {
      await showAlertDialog({ title: 'Gagal Simpan', message: res.message || 'Gagal menyimpan profil.', type: 'danger' });
    }
  });

  pFormPassword.addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = pInputCurrPass.value;
    const newPassword = pInputNewPass.value;
    const confirmPass = pInputConfirmPass.value;

    if (newPassword !== confirmPass) {
      await showAlertDialog({ title: 'Validasi', message: 'Konfirmasi kata sandi baru tidak cocok!', type: 'warning' });
      return;
    }

    const res = await apiFetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword })
    });
    if (res.success) {
      pFormPassword.reset();
      showCustomToast('Kata sandi berhasil diperbarui!', 'success');
    } else {
      await showAlertDialog({ title: 'Gagal', message: res.message || 'Gagal mengubah kata sandi.', type: 'danger' });
    }
  });

  // ==========================================
  // MENU UPLOAD BERKAS TUGAS
  // ==========================================
  function setUploadStatus(msg, tone = '') {
    if (!msg) {
      fUploadStatus.classList.add('hidden');
      fUploadStatus.textContent = '';
      return;
    }
    fUploadStatus.className = 'status-note' + (tone ? ` ${tone}` : '');
    fUploadStatus.textContent = msg;
    fUploadStatus.classList.remove('hidden');
  }

  fBtnPickFile.addEventListener('click', () => fFileInput.click());
  fBtnRefresh.addEventListener('click', loadMyFiles);

  fFileInput.addEventListener('change', async () => {
    const file = fFileInput.files && fFileInput.files[0];
    fFileInput.value = '';
    if (!file) return;

    const fd = new FormData();
    fd.append('file', file);
    setUploadStatus(`⏳ Mengunggah "${file.name}"...`);
    fBtnPickFile.disabled = true;

    try {
      const res = await fetch('/api/files/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: fd
      });
      const data = await res.json();
      if (data.success) {
        setUploadStatus(`✅ "${file.name}" berhasil disimpan!`, 'success');
        await loadMyFiles();
      } else {
        setUploadStatus(`❌ ${data.message || 'Upload gagal.'}`, 'error');
      }
    } catch (err) {
      setUploadStatus('❌ Gagal terhubung ke server saat upload.', 'error');
    } finally {
      fBtnPickFile.disabled = false;
    }
  });

  async function loadMyFiles() {
    fFilesList.innerHTML = '<div class="hint-text">Memuat berkas tersimpan...</div>';
    try {
      const res = await apiFetch('/api/files/my-files');
      if (!res.success) {
        fFilesList.innerHTML = `<div class="hint-text">${escapeHtml(res.message || 'Gagal memuat berkas.')}</div>`;
        return;
      }
      const files = res.data || [];
      savedFilesCount = files.length;
      if (statFilesCount) statFilesCount.textContent = String(savedFilesCount);

      if (!files.length) {
        fFilesList.innerHTML = '<div class="hint-text">Belum ada berkas tugas diunggah. Ketuk tombol di atas untuk upload file dari HP Anda.</div>';
        return;
      }
      fFilesList.innerHTML = '';
      files.forEach(f => {
        const card = document.createElement('div');
        card.className = 'file-item-card';
        const kb = (Number(f.fileSize || 0) / 1024).toFixed(1);
        const remHours = Math.max(0, Math.floor((new Date(f.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60)));
        card.innerHTML = `
          <div class="file-item-top">
            <div class="file-item-name">${escapeHtml(f.originalName)}</div>
            <span class="m-role-chip">${escapeHtml((f.fileType || 'FILE').toUpperCase())}</span>
          </div>
          <div class="file-item-meta">${kb} KB • Sisa simpan: ${remHours > 0 ? `${remHours} jam` : 'Segera kedaluwarsa'}</div>
          <div class="file-item-actions">
            <a class="btn-file-open" href="/api/files/raw/${encodeURIComponent(f.fileId)}" target="_blank">📄 Buka</a>
            <button type="button" class="btn-file-del" data-del-file="${escapeHtml(f.fileId)}">🗑️ Hapus</button>
          </div>
        `;
        card.querySelector('[data-del-file]').addEventListener('click', async () => {
          const ok = await showConfirmDialog({
            title: 'Hapus Berkas',
            message: `Hapus "${f.originalName}" dari penyimpanan website?`,
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            type: 'danger'
          });
          if (!ok) return;
          const delRes = await apiFetch(`/api/files/${encodeURIComponent(f.fileId)}`, { method: 'DELETE' });
          if (delRes.success) {
            showCustomToast('Berkas dihapus.', 'success');
            await loadMyFiles();
          } else {
            await showAlertDialog({ title: 'Gagal', message: delRes.message || 'Gagal menghapus berkas.', type: 'danger' });
          }
        });
        fFilesList.appendChild(card);
      });
    } catch (err) {
      fFilesList.innerHTML = '<div class="hint-text">Gagal menghubungi server.</div>';
    }
  }

  // ==========================================
  // MENU MULAI PRESENTASI (SCAN QR & MANUAL ROOM)
  // ==========================================
  function setScanStatus(msg, tone = '') {
    if (!msg) {
      sScanStatus.classList.add('hidden');
      sScanStatus.textContent = '';
      return;
    }
    sScanStatus.className = 'status-note' + (tone ? ` ${tone}` : '');
    sScanStatus.textContent = msg;
    sScanStatus.classList.remove('hidden');
  }

  function resolveControllerTargetFromQr(rawText) {
    const raw = String(rawText || '').trim();
    if (!raw) return null;
    try {
      const parsed = new URL(raw, window.location.origin);
      const room = parsed.searchParams.get('room');
      const token = parsed.searchParams.get('token');
      if (room) {
        const cleanRoom = room.toUpperCase().trim();
        return `controller.html?room=${encodeURIComponent(cleanRoom)}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
      }
    } catch (e) {}

    if (/^[A-Z0-9]{3,8}$/i.test(raw)) {
      return `controller.html?room=${encodeURIComponent(raw.toUpperCase())}`;
    }
    return null;
  }

  function handleDecodedQr(rawText) {
    const targetUrl = resolveControllerTargetFromQr(rawText);
    if (!targetUrl) {
      setScanStatus('QR terbaca, namun bukan kode room VirtualClicker yang valid.', 'error');
      return;
    }
    stopQrScanner();
    setScanStatus('✅ QR Room ditemukan! Membuka Controller Presentasi...', 'success');
    window.location.href = targetUrl;
  }

  async function scanFrameLoop() {
    if (!isScanning || !qrVideo || qrVideo.readyState < 2) {
      if (isScanning) qrScanRaf = requestAnimationFrame(scanFrameLoop);
      return;
    }

    try {
      if ('BarcodeDetector' in window) {
        if (!scanFrameLoop._detector) {
          scanFrameLoop._detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        }
        const codes = await scanFrameLoop._detector.detect(qrVideo);
        if (codes && codes.length > 0 && codes[0].rawValue) {
          handleDecodedQr(codes[0].rawValue);
          return;
        }
      } else if (typeof window.jsQR === 'function' && qrDecodeCanvas) {
        const vw = qrVideo.videoWidth || 480;
        const vh = qrVideo.videoHeight || 480;
        qrDecodeCanvas.width = vw;
        qrDecodeCanvas.height = vh;
        const dctx = qrDecodeCanvas.getContext('2d');
        dctx.drawImage(qrVideo, 0, 0, vw, vh);
        const imgData = dctx.getImageData(0, 0, vw, vh);
        const decoded = window.jsQR(imgData.data, vw, vh);
        if (decoded && decoded.data) {
          handleDecodedQr(decoded.data);
          return;
        }
      }
    } catch (e) {}

    if (isScanning) {
      qrScanRaf = requestAnimationFrame(scanFrameLoop);
    }
  }

  async function startQrScanner() {
    if (isScanning) return;
    setScanStatus('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      qrCamOverlay.textContent = 'Kamera tidak tersedia di konteks browser ini. Gunakan Scan dari Foto atau ketik kode room.';
      qrCamOverlay.classList.remove('hidden');
      sBtnToggleCam.textContent = 'Mulai Kamera';
      return;
    }

    try {
      qrCamOverlay.textContent = 'Membuka kamera belakang...';
      qrCamOverlay.classList.remove('hidden');
      qrStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      qrVideo.srcObject = qrStream;
      await qrVideo.play();
      isScanning = true;
      qrCamOverlay.classList.add('hidden');
      sBtnToggleCam.textContent = 'Hentikan Kamera';
      scanFrameLoop();
    } catch (err) {
      qrCamOverlay.textContent = 'Izin kamera ditolak atau kamera sibuk. Gunakan Scan dari Foto atau ketik kode room di bawah.';
      qrCamOverlay.classList.remove('hidden');
      sBtnToggleCam.textContent = 'Mulai Kamera';
    }
  }

  function stopQrScanner() {
    isScanning = false;
    if (qrScanRaf) {
      cancelAnimationFrame(qrScanRaf);
      qrScanRaf = null;
    }
    if (qrStream) {
      qrStream.getTracks().forEach(t => t.stop());
      qrStream = null;
    }
    if (qrVideo) {
      qrVideo.srcObject = null;
    }
    qrCamOverlay.textContent = 'Kamera berhenti. Ketuk "Mulai Kamera" untuk scan ulang.';
    qrCamOverlay.classList.remove('hidden');
    sBtnToggleCam.textContent = 'Mulai Kamera';
  }

  sBtnToggleCam.addEventListener('click', () => {
    if (isScanning) stopQrScanner();
    else startQrScanner();
  });

  sBtnPickQrImg.addEventListener('click', () => sQrImageInput.click());

  sQrImageInput.addEventListener('change', () => {
    const file = sQrImageInput.files && sQrImageInput.files[0];
    sQrImageInput.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          if ('BarcodeDetector' in window) {
            const det = new window.BarcodeDetector({ formats: ['qr_code'] });
            const res = await det.detect(img);
            if (res && res.length > 0 && res[0].rawValue) {
              handleDecodedQr(res[0].rawValue);
              return;
            }
          }
          if (typeof window.jsQR === 'function' && qrDecodeCanvas) {
            qrDecodeCanvas.width = img.width;
            qrDecodeCanvas.height = img.height;
            const c = qrDecodeCanvas.getContext('2d');
            c.drawImage(img, 0, 0);
            const data = c.getImageData(0, 0, img.width, img.height);
            const code = window.jsQR(data.data, img.width, img.height);
            if (code && code.data) {
              handleDecodedQr(code.data);
              return;
            }
          }
          setScanStatus('QR Code tidak terdeteksi dari gambar tersebut.', 'error');
        } catch (err) {
          setScanStatus('Gagal membaca QR dari gambar.', 'error');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  sFormManualRoom.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = sInputRoomCode.value.trim().toUpperCase();
    if (code.length < 3) return;
    stopQrScanner();
    window.location.href = `controller.html?room=${encodeURIComponent(code)}`;
  });

  // ==========================================
  // ROLE-SPECIFIC MOBILE SUB-VIEWS (ADMIN / DOSEN / MAHASISWA)
  // ==========================================
  async function openRoleHub(sectionKey, headerTitle) {
    switchView('role-hub', headerTitle);
    if (window.vcAiAssistant) window.vcAiAssistant.explainContext(`mobile:${sectionKey}`);
    roleHubContainer.innerHTML = '<div class="card-block"><div class="hint-text">Memuat data sesuai peran akun...</div></div>';

    if (sectionKey === 'admin-rooms') {
      await renderAdminRoomsMobile();
    } else if (sectionKey === 'admin-codes') {
      await renderAdminCodesMobile();
    } else if (sectionKey === 'admin-logs') {
      await renderAdminLogsMobile();
    } else if (sectionKey === 'dosen-create' || sectionKey === 'dosen-rooms') {
      await renderDosenHubMobile(sectionKey === 'dosen-create');
    } else if (sectionKey === 'mhs-join' || sectionKey === 'mhs-rooms') {
      await renderMahasiswaHubMobile(sectionKey === 'mhs-join');
    }
  }

  async function renderAdminRoomsMobile() {
    const res = await apiFetch('/api/admin/rooms');
    const rooms = (res && res.success && res.data) || [];
    roleHubContainer.innerHTML = `
      <div class="card-block">
        <div class="card-header-flex">
          <div class="card-block-title" style="margin-bottom:0;">🛰️ Daftar Room Kampus (${rooms.length})</div>
          <a href="admin.html" class="btn-chip" style="text-decoration:none;">👑 Panel Penuh</a>
        </div>
        <div class="role-list-stack" id="m-admin-rooms-list"></div>
      </div>
    `;
    const list = document.getElementById('m-admin-rooms-list');
    if (!rooms.length) {
      list.innerHTML = '<div class="hint-text">Belum ada room kelas kampus yang dibuat.</div>';
      return;
    }
    rooms.forEach(r => {
      const card = document.createElement('div');
      card.className = 'role-item-card';
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
          <strong>${escapeHtml(r.courseName)}</strong>
          <span class="m-role-chip">${escapeHtml(r.accessCode)}</span>
        </div>
        <div class="hint-text">Dosen: ${escapeHtml(r.dosenName || r.dosenUsername)} • Kelas ${escapeHtml(r.className)} • ${r.isActive ? '🟢 Aktif' : '⏹ Ditutup'}</div>
        <a href="campus.html?roomId=${encodeURIComponent(r.roomId)}" class="btn-olive" style="text-align:center; text-decoration:none; display:inline-flex; align-items:center; justify-content:center;">👁️ Masuk Observer Room</a>
      `;
      list.appendChild(card);
    });
  }

  async function renderAdminCodesMobile() {
    const res = await apiFetch('/api/admin/codes');
    const codes = (res && res.success && res.data) || [];
    roleHubContainer.innerHTML = `
      <form class="card-block" id="m-admin-create-code-form" style="margin-bottom:0.9rem;">
        <div class="card-block-title">🔑 Buat Kode Akses Kelas Baru</div>
        <div class="form-group">
          <label for="m-code-name">Nama Kelas / Mata Kuliah</label>
          <input type="text" id="m-code-name" class="m-input" placeholder="cth: TI-3A Keamanan Web" required>
        </div>
        <div class="form-group">
          <label for="m-code-custom">Kode Kustom (Opsional)</label>
          <input type="text" id="m-code-custom" class="m-input code-style" placeholder="Otomatis jika kosong">
        </div>
        <div class="form-group">
          <label for="m-code-quota">Kuota Mahasiswa</label>
          <input type="number" id="m-code-quota" class="m-input" min="1" max="500" value="32" required>
        </div>
        <button type="submit" class="btn-primary-full">➕ Buat Kode Akses</button>
      </form>
      <div class="card-block">
        <div class="card-block-title">📋 Daftar Kode Akses (${codes.length})</div>
        <div class="role-list-stack" id="m-admin-codes-list"></div>
      </div>
    `;

    document.getElementById('m-admin-create-code-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('m-code-name').value.trim();
      const code = document.getElementById('m-code-custom').value.trim();
      const quota = parseInt(document.getElementById('m-code-quota').value, 10) || 32;
      const createRes = await apiFetch('/api/admin/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, code, quota })
      });
      if (createRes.success) {
        showCustomToast(createRes.message || 'Kode akses dibuat!', 'success');
        await renderAdminCodesMobile();
      } else {
        await showAlertDialog({ title: 'Gagal', message: createRes.message || 'Gagal membuat kode.', type: 'danger' });
      }
    });

    const list = document.getElementById('m-admin-codes-list');
    if (!codes.length) {
      list.innerHTML = '<div class="hint-text">Belum ada kode akses.</div>';
      return;
    }
    codes.forEach(c => {
      const card = document.createElement('div');
      card.className = 'role-item-card';
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong class="mono">${escapeHtml(c.code)}</strong>
          <span class="m-role-chip">${c.usedCount || 0} / ${c.quota || 0}</span>
        </div>
        <div class="hint-text">${escapeHtml(c.name)}</div>
      `;
      list.appendChild(card);
    });
  }

  async function renderAdminLogsMobile() {
    const res = await apiFetch('/api/admin/activity-logs?limit=25');
    const logs = (res && res.success && res.data) || [];
    roleHubContainer.innerHTML = `
      <div class="card-block">
        <div class="card-header-flex">
          <div class="card-block-title" style="margin-bottom:0;">📈 Log Aktivitas Terbaru</div>
          <button type="button" class="btn-chip" id="m-btn-refresh-logs">🔄 Segarkan</button>
        </div>
        <div class="role-list-stack" id="m-admin-logs-list"></div>
      </div>
    `;
    document.getElementById('m-btn-refresh-logs').addEventListener('click', renderAdminLogsMobile);
    const list = document.getElementById('m-admin-logs-list');
    if (!logs.length) {
      list.innerHTML = '<div class="hint-text">Belum ada aktivitas tercatat.</div>';
      return;
    }
    logs.forEach(log => {
      const card = document.createElement('div');
      card.className = 'role-item-card';
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
          <strong>${escapeHtml(log.username || 'Sistem')}</strong>
          <span class="m-role-chip">${escapeHtml(log.event || 'info')}</span>
        </div>
        <div class="hint-text">${escapeHtml(log.details || '-')}</div>
        <div style="font-size:0.68rem; color:var(--text-subtle);">${escapeHtml(formatDateID(log.timestamp))}</div>
      `;
      list.appendChild(card);
    });
  }

  async function renderDosenHubMobile(focusCreate = false) {
    const res = await apiFetch('/api/dosen/rooms');
    const rooms = (res && res.success && res.data) || [];
    roleHubContainer.innerHTML = `
      <form class="card-block" id="m-dosen-create-form" style="margin-bottom:0.9rem;">
        <div class="card-block-title">➕ Buat Room Kelas Baru</div>
        <div class="form-group">
          <label for="m-dosen-course">Nama Mata Kuliah</label>
          <input type="text" id="m-dosen-course" class="m-input" placeholder="cth: Rekayasa Perangkat Lunak" required>
        </div>
        <div class="form-group">
          <label for="m-dosen-class">Kelas</label>
          <input type="text" id="m-dosen-class" class="m-input" placeholder="cth: TI-3A" required>
        </div>
        <button type="submit" class="btn-primary-full">🚀 Buat Room &amp; Kode Akses</button>
      </form>
      <div class="card-block">
        <div class="card-header-flex">
          <div class="card-block-title" style="margin-bottom:0;">🎓 Daftar Kelas Saya (${rooms.length})</div>
          <a href="campus.html" class="btn-chip" style="text-decoration:none;">Portal Kampus</a>
        </div>
        <div class="role-list-stack" id="m-dosen-rooms-list"></div>
      </div>
    `;

    if (focusCreate) {
      const courseEl = document.getElementById('m-dosen-course');
      if (courseEl) courseEl.focus();
    }

    document.getElementById('m-dosen-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const courseName = document.getElementById('m-dosen-course').value.trim();
      const className = document.getElementById('m-dosen-class').value.trim();
      const createRes = await apiFetch('/api/dosen/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseName, className })
      });
      if (createRes.success && createRes.data && createRes.data.room) {
        showCustomToast(createRes.message || 'Room kelas dibuat!', 'success');
        window.location.href = `campus.html?roomId=${encodeURIComponent(createRes.data.room.roomId)}`;
      } else {
        await showAlertDialog({ title: 'Gagal', message: (createRes && createRes.message) || 'Gagal membuat room.', type: 'danger' });
      }
    });

    const list = document.getElementById('m-dosen-rooms-list');
    if (!rooms.length) {
      list.innerHTML = '<div class="hint-text">Belum ada room kelas. Buat room baru lewat formulir di atas.</div>';
      return;
    }
    rooms.forEach(rm => {
      const card = document.createElement('div');
      card.className = 'role-item-card';
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${escapeHtml(rm.courseName)}</strong>
          <span class="m-role-chip">${escapeHtml(rm.accessCode)}</span>
        </div>
        <div class="hint-text">Kelas ${escapeHtml(rm.className)} • 👥 ${rm.participantCount || 0} Hadir • ${rm.isActive ? '🟢 Aktif' : '⏹ Ditutup'}</div>
        <a href="campus.html?roomId=${encodeURIComponent(rm.roomId)}" class="btn-olive" style="text-align:center; text-decoration:none; display:inline-flex; align-items:center; justify-content:center;">Kelola Kelas, Kuis &amp; Rekap ➔</a>
      `;
      list.appendChild(card);
    });
  }

  async function renderMahasiswaHubMobile(focusJoin = false) {
    const res = await apiFetch('/api/mahasiswa/rooms');
    const joined = (res && res.success && res.data) || [];
    roleHubContainer.innerHTML = `
      <form class="card-block" id="m-mhs-join-form" style="margin-bottom:0.9rem;">
        <div class="card-block-title">🔑 Gabung Room Kelas Dosen</div>
        <div class="form-group">
          <label for="m-mhs-code">Kode Akses Kelas (6 Karakter)</label>
          <input type="text" id="m-mhs-code" class="m-input code-style" placeholder="A1B2C3" maxlength="8" required autocapitalize="characters">
        </div>
        <button type="submit" class="btn-primary-full">✅ Gabung &amp; Catat Kehadiran</button>
      </form>
      <div class="card-block">
        <div class="card-header-flex">
          <div class="card-block-title" style="margin-bottom:0;">📚 Kelas yang Diikuti (${joined.length})</div>
          <a href="campus.html" class="btn-chip" style="text-decoration:none;">Portal Kampus</a>
        </div>
        <div class="role-list-stack" id="m-mhs-rooms-list"></div>
      </div>
    `;

    if (focusJoin) {
      const codeEl = document.getElementById('m-mhs-code');
      if (codeEl) codeEl.focus();
    }

    document.getElementById('m-mhs-join-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const accessCode = document.getElementById('m-mhs-code').value.trim().toUpperCase();
      const joinRes = await apiFetch('/api/mahasiswa/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessCode })
      });
      if (joinRes.success && joinRes.data && joinRes.data.room) {
        showCustomToast(joinRes.message || 'Berhasil bergabung ke kelas!', 'success');
        window.location.href = `campus.html?roomId=${encodeURIComponent(joinRes.data.room.roomId)}`;
      } else {
        await showAlertDialog({ title: 'Gagal Gabung', message: (joinRes && joinRes.message) || 'Kode kelas tidak ditemukan.', type: 'danger' });
      }
    });

    const list = document.getElementById('m-mhs-rooms-list');
    if (!joined.length) {
      list.innerHTML = '<div class="hint-text">Belum ada kelas diikuti. Masukkan kode akses dari Dosen di atas.</div>';
      return;
    }
    joined.forEach(({ room }) => {
      if (!room) return;
      const card = document.createElement('div');
      card.className = 'role-item-card';
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${escapeHtml(room.courseName)}</strong>
          <span class="m-role-chip">${escapeHtml(room.accessCode)}</span>
        </div>
        <div class="hint-text">Dosen: ${escapeHtml(room.dosenName || room.dosenUsername)} • ${escapeHtml(room.className)}</div>
        <a href="campus.html?roomId=${encodeURIComponent(room.roomId)}" class="btn-olive" style="text-align:center; text-decoration:none; display:inline-flex; align-items:center; justify-content:center;">Masuk Kelas, Slide &amp; Kuis ➔</a>
      `;
      list.appendChild(card);
    });
  }

  // ==========================================
  // AUTH EVENTS & BOOTSTRAP
  // ==========================================
  mTabLogin.addEventListener('click', () => setAuthMode('login'));
  mTabRegister.addEventListener('click', () => setAuthMode('register'));
  mLinkForgot.addEventListener('click', (e) => {
    e.preventDefault();
    setAuthMode('forgot');
  });
  mLinkBackLogin1.addEventListener('click', (e) => {
    e.preventDefault();
    setAuthMode('login');
  });
  mLinkBackLogin2.addEventListener('click', (e) => {
    e.preventDefault();
    setAuthMode('login');
  });

  mAuthForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthAlert('', '');
    const username = mAuthUsername.value.trim();
    const password = mAuthPassword.value;
    const email = mAuthEmail.value.trim();
    const fullName = mAuthFullname.value.trim();
    const accessCode = mAuthAccessCode.value.trim().toUpperCase();

    mBtnAuthSubmit.disabled = true;
    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body = authMode === 'login'
        ? { username, password }
        : { username, email, password, accessCode, fullName };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!data.success) {
        showAuthAlert('error', data.message || 'Gagal autentikasi.');
        return;
      }

      if (authMode === 'register') {
        setAuthMode('login');
        mAuthUsername.value = username;
        mAuthPassword.value = '';
        showAuthAlert('success', 'Pendaftaran berhasil! Silakan masuk dengan akun baru Anda.');
        return;
      }

      authToken = data.token;
      localStorage.setItem(TOKEN_KEY, authToken);
      currentUser = data.user;
      enterApp();
    } catch (err) {
      showAuthAlert('error', 'Gagal terhubung ke server.');
    } finally {
      mBtnAuthSubmit.disabled = false;
    }
  });

  mForgotStep1.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthAlert('', '');
    const email = mForgotEmail.value.trim();
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (data.success) {
        mForgotTargetEmail.textContent = data.email || email;
        mForgotStep1.classList.add('hidden');
        mForgotStep2.classList.remove('hidden');
        showAuthAlert('success', data.message);
      } else {
        showAuthAlert('error', data.message || 'Gagal mengirim kode.');
      }
    } catch (err) {
      showAuthAlert('error', 'Gagal terhubung ke server.');
    }
  });

  mForgotStep2.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthAlert('', '');
    const email = mForgotTargetEmail.textContent.trim();
    const code = mForgotCode.value.trim();
    const newPassword = mForgotNewPass.value;
    if (newPassword !== mForgotConfirmPass.value) {
      showAuthAlert('error', 'Konfirmasi kata sandi baru tidak sama!');
      return;
    }
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, newPassword })
      });
      const data = await res.json();
      if (data.success) {
        setAuthMode('login');
        showAuthAlert('success', data.message);
      } else {
        showAuthAlert('error', data.message || 'Gagal mereset kata sandi.');
      }
    } catch (err) {
      showAuthAlert('error', 'Gagal terhubung ke server.');
    }
  });

  mBtnLogout.addEventListener('click', async () => {
    const ok = await showConfirmDialog({
      title: 'Keluar Akun',
      message: 'Keluar dari sesi mobile sekarang?',
      confirmText: 'Ya, Keluar',
      cancelText: 'Batal',
      type: 'warning'
    });
    if (!ok) return;
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
      });
    } catch (e) {}
    stopQrScanner();
    localStorage.removeItem(TOKEN_KEY);
    authToken = '';
    currentUser = null;
    appScreen.classList.add('hidden');
    authScreen.classList.remove('hidden');
    setAuthMode('login');
  });

  function enterApp() {
    authScreen.classList.add('hidden');
    appScreen.classList.remove('hidden');
    renderUserIdentity();
    const rawHash = (window.location.hash || '').replace(/^#/, '').toLowerCase();
    const validHashViews = ['home', 'profile', 'files', 'scan'];
    switchView(validHashViews.includes(rawHash) ? rawHash : 'home');
  }

  async function bootstrap() {
    if (!authToken) {
      setAuthMode('login');
      authScreen.classList.remove('hidden');
      appScreen.classList.add('hidden');
      if (window.vcAiAssistant) window.vcAiAssistant.explainContext('mobile:auth');
      return;
    }

    try {
      const res = await apiFetch('/api/auth/me');
      if (res && res.success && res.user) {
        currentUser = res.user;
        enterApp();
        return;
      }
    } catch (e) {}

    localStorage.removeItem(TOKEN_KEY);
    authToken = '';
    setAuthMode('login');
    authScreen.classList.remove('hidden');
    appScreen.classList.add('hidden');
    if (window.vcAiAssistant) window.vcAiAssistant.explainContext('mobile:auth');
  }

  // ==========================================
  // INTERACTIVE CANVAS BACKGROUND ENGINE (CONSTELLATION & TAP RIPPLES)
  // ==========================================
  function initInteractiveCanvasBg() {
    const bgCanvas = document.getElementById('interactive-bg-canvas');
    if (!bgCanvas) return;
    const ctx = bgCanvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nodes = [];
    const ripples = [];
    const pointer = { x: -9999, y: -9999, active: false };

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      bgCanvas.width = Math.round(width * dpr);
      bgCanvas.height = Math.round(height * dpr);
      bgCanvas.style.width = `${width}px`;
      bgCanvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.max(22, Math.min(48, Math.round((width * height) / 14500)));
      while (nodes.length < targetCount) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.45,
          vy: (Math.random() - 0.5) * 0.45,
          radius: 1.6 + Math.random() * 2.2,
          tone: Math.random() > 0.35 ? 'olive' : 'gold'
        });
      }
      if (nodes.length > targetCount) nodes.length = targetCount;
    }

    function spawnBgRipple(x, y) {
      if (prefersReduced) return;
      ripples.push({
        x,
        y,
        r: 6,
        maxR: 135,
        alpha: 0.42
      });
      if (ripples.length > 10) ripples.shift();
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    }, { passive: true });
    window.addEventListener('pointerdown', (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      spawnBgRipple(e.clientX, e.clientY);
    }, { passive: true });
    window.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) {
        pointer.x = e.touches[0].clientX;
        pointer.y = e.touches[0].clientY;
        pointer.active = true;
        spawnBgRipple(pointer.x, pointer.y);
      }
    }, { passive: true });
    window.addEventListener('pointerleave', () => {
      pointer.active = false;
    });

    resize();

    function drawFrame() {
      ctx.clearRect(0, 0, width, height);

      // Update nodes & draw node dots
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!prefersReduced) {
          n.x += n.vx;
          n.y += n.vy;

          if (pointer.active) {
            const dx = pointer.x - n.x;
            const dy = pointer.y - n.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 12 && dist < 140) {
              const pull = (1 - dist / 140) * 0.018;
              n.x += dx * pull;
              n.y += dy * pull;
            }
          }

          if (n.x < -10) n.x = width + 10;
          if (n.x > width + 10) n.x = -10;
          if (n.y < -10) n.y = height + 10;
          if (n.y > height + 10) n.y = -10;
        }
      }

      // Draw luminous constellation lines
      const linkDist = 115;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < linkDist) {
            const alpha = (1 - d / linkDist) * 0.24;
            ctx.strokeStyle = `rgba(67, 77, 56, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // Interactive thread from pointer to nearby nodes
        if (pointer.active) {
          const dp = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (dp < 145) {
            const alpha = (1 - dp / 145) * 0.42;
            ctx.strokeStyle = `rgba(179, 116, 25, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }

        ctx.fillStyle = a.tone === 'gold'
          ? 'rgba(179, 116, 25, 0.48)'
          : 'rgba(67, 77, 56, 0.42)';
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw expanding interactive touch ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 2.6;
        rp.alpha *= 0.945;
        if (rp.alpha <= 0.02 || rp.r >= rp.maxR) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(67, 77, 56, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(179, 116, 25, ${(rp.alpha * 0.7).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r * 0.58, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (!prefersReduced) {
        requestAnimationFrame(drawFrame);
      }
    }

    drawFrame();
  }

  initInteractiveCanvasBg();
  bootstrap();
});
