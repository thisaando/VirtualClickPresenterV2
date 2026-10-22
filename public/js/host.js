// Host Presentation & Laser Pointer Engine
document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const slides = document.querySelectorAll('.slide');
  const slidesDeck = document.getElementById('slides-deck');
  const currentSlideEl = document.getElementById('current-slide');
  const totalSlidesEl = document.getElementById('total-slides');
  const blackScreen = document.getElementById('black-screen');
  const qrCard = document.getElementById('qr-card');
  const qrImage = document.getElementById('qr-image');
  const roomCodeText = document.getElementById('room-code-text');
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const toastContainer = document.getElementById('toast-container');
  
  // Auth DOM Elements
  const modalAuth = document.getElementById('modal-auth');
  const authForm = document.getElementById('auth-form');
  const authUsernameInput = document.getElementById('auth-username');
  const authPasswordInput = document.getElementById('auth-password');
  const groupAccessCode = document.getElementById('group-access-code');
  const authAccessCodeInput = document.getElementById('auth-access-code');
  const tabAuthLogin = document.getElementById('tab-auth-login');
  const tabAuthRegister = document.getElementById('tab-auth-register');
  const btnAuthSubmit = document.getElementById('btn-auth-submit');
  const authError = document.getElementById('auth-error');
  const userBadge = document.getElementById('user-badge');
  const usernameDisplay = document.getElementById('username-display');
  const btnLogout = document.getElementById('btn-logout');
  const btnAdminLink = document.getElementById('btn-admin-link');

  // External presentation elements
  const pdfContainer = document.getElementById('pdf-container');
  const pdfCanvas = document.getElementById('pdf-canvas');
  const pdfCtx = pdfCanvas ? pdfCanvas.getContext('2d') : null;
  const iframeContainer = document.getElementById('iframe-container');
  const googleSlidesFrame = document.getElementById('google-slides-frame');
  const dropZoneOverlay = document.getElementById('drop-zone-overlay');
  const pdfFileInput = document.getElementById('pdf-file-input');

  // HUD Buttons
  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const btnBlank = document.getElementById('btn-blank');
  const btnToggleQr = document.getElementById('btn-toggle-qr');
  const btnCloseQr = document.getElementById('btn-close-qr');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnShowQrBig = document.getElementById('btn-show-qr-big');
  const btnOpenPdf = document.getElementById('btn-open-pdf');
  const btnOpenGslides = document.getElementById('btn-open-gslides');
  const btnDefaultSlides = document.getElementById('btn-default-slides');
  const btnZen = document.getElementById('btn-zen');

  // Role Picker DOM Elements
  const modalRolePicker = document.getElementById('modal-role-picker');
  const cardPickHost = document.getElementById('card-pick-host');
  const cardPickController = document.getElementById('card-pick-controller');
  const btnSelectHost = document.getElementById('btn-select-host');
  const btnSelectController = document.getElementById('btn-select-controller');
  const btnOpenRolePicker = document.getElementById('btn-open-role-picker');
  const mobileRecBadge = document.getElementById('mobile-rec-badge');

  // Canvas
  const canvas = document.getElementById('laser-canvas');
  const ctx = canvas.getContext('2d');

  // Auth & Security State
  let authMode = 'login'; // 'login' or 'register'
  let currentUser = null;
  let authToken = localStorage.getItem('virtualclicker_auth_token') || null;
  let secretToken = null;
  let roomCode = null;
  let socket = null;

  // Presentation State
  let presentationMode = 'default'; // 'default' | 'pdf' | 'gslides'
  let currentSlideIndex = 0;
  let defaultTotalSlides = slides.length;
  let totalSlides = defaultTotalSlides;
  totalSlidesEl.textContent = totalSlides;

  // Clean Screen / Zen Mode State
  let isZenMode = false;
  let hudHideTimer = null;

  // PDF.js State
  let pdfDoc = null;
  let isPdfRendering = false;
  let pdfPagePending = null;

  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  // Pointer state
  let pointer = {
    targetX: 0.5,
    targetY: 0.5,
    currX: 0.5,
    currY: 0.5,
    active: false,
    color: '#00f0ff',
    glowColor: 'rgba(0, 240, 255, 0.85)',
    mode: 'laser', // 'laser' or 'spotlight'
    trails: [],
    ripples: []
  };

  // Resize canvas to full window
  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    if (presentationMode === 'pdf' && pdfDoc) {
      renderPdfPage(currentSlideIndex + 1);
    }
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Toast Helper
  function showToast(msg, duration = 3500) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = msg;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-10px)';
      setTimeout(() => toast.remove(), 400);
    }, duration);
  }

  // ==========================================
  // Clean Screen / Zen Mode Logic (Auto-Hide HUD)
  // ==========================================
  function setZenMode(enabled) {
    isZenMode = enabled;
    document.body.classList.toggle('zen-mode', isZenMode);
    if (btnZen) {
      btnZen.textContent = isZenMode ? '📺 Tampilkan Navigasi' : '📺 Bersihkan Layar';
    }
    if (isZenMode) {
      qrCard.classList.add('minimized');
      document.body.classList.add('hud-hidden');
    } else {
      document.body.classList.remove('hud-hidden');
    }
  }

  function toggleZenMode() {
    setZenMode(!isZenMode);
    showToast(isZenMode ? '📺 Mode Layar Bersih Aktif (Tekan H untuk navigasi)' : '📺 Navigasi Ditampilkan');
  }

  if (btnZen) {
    btnZen.addEventListener('click', toggleZenMode);
  }

  // Auto-hide HUD on user idle
  function handleUserActivity() {
    document.body.classList.remove('hud-hidden');
    clearTimeout(hudHideTimer);
    
    // Auto-sembunyikan navigasi jika dalam mode presentasi PDF/Google Slides atau Zen Mode
    if (isZenMode || presentationMode === 'pdf' || presentationMode === 'gslides' || document.fullscreenElement) {
      hudHideTimer = setTimeout(() => {
        document.body.classList.add('hud-hidden');
      }, 2500);
    }
  }

  window.addEventListener('mousemove', handleUserActivity);
  window.addEventListener('touchstart', handleUserActivity);

  // ==========================================
  // Slide Navigation Functions
  // ==========================================
  function notifyPresentationActivity(extraTitle) {
    if (socket && roomCode) {
      socket.emit('update_presentation_activity', {
        mode: presentationMode,
        currentSlide: currentSlideIndex + 1,
        totalSlides: totalSlides,
        materialTitle: extraTitle || (presentationMode === 'pdf' ? 'Dokumen PDF Presentasi' : (presentationMode === 'gslides' ? 'Google Slides Embedded' : 'VirtualClicker Interactive Slides'))
      });
    }
  }

  function updateSlide(index) {
    if (index < 0) index = 0;
    if (index >= totalSlides) index = totalSlides - 1;

    currentSlideIndex = index;
    currentSlideEl.textContent = index + 1;

    if (presentationMode === 'default') {
      slides.forEach((s, idx) => {
        s.classList.toggle('active', idx === index);
      });
    } else if (presentationMode === 'pdf') {
      renderPdfPage(index + 1);
    }

    if (socket && roomCode) {
      socket.emit('sync_slide', {
        current: currentSlideIndex,
        total: totalSlides
      });
      notifyPresentationActivity();
    }
  }

  function nextSlide() {
    updateSlide(currentSlideIndex + 1);
  }

  function prevSlide() {
    updateSlide(currentSlideIndex - 1);
  }

  function toggleBlank() {
    blackScreen.classList.toggle('active');
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.warn('Fullscreen error:', err);
      });
    } else {
      document.exitFullscreen().catch(err => console.warn(err));
    }
  }

  // ==========================================
  // High-DPI PDF Presentation Rendering
  // ==========================================
  async function loadPdfData(data, fileName) {
    try {
      showToast('⏳ Memuat file PDF presentasi...');
      const loadingTask = pdfjsLib.getDocument(data);
      pdfDoc = await loadingTask.promise;
      
      presentationMode = 'pdf';
      totalSlides = pdfDoc.numPages;
      totalSlidesEl.textContent = totalSlides;

      // Switch tampilan ke full view
      slidesDeck.style.display = 'none';
      iframeContainer.style.display = 'none';
      pdfContainer.style.display = 'flex';
      btnDefaultSlides.style.display = 'inline-flex';

      // Aktifkan otomatis Zen Mode / Bersihkan Layar dari elemen website yang mengganggu!
      setZenMode(true);
      showToast(`✅ PDF Dimuat: ${totalSlides} Halaman. Layar bersih aktif!`);
      updateSlide(0);
      notifyPresentationActivity(fileName ? `PDF: ${fileName}` : 'Dokumen PDF Presentasi');
    } catch (err) {
      console.error('Error loading PDF:', err);
      showToast('❌ Gagal membaca file PDF.');
    }
  }

  async function renderPdfPage(num) {
    if (!pdfDoc) return;
    if (isPdfRendering) {
      pdfPagePending = num;
      return;
    }
    isPdfRendering = true;

    try {
      const page = await pdfDoc.getPage(num);
      
      // 1. Dapatkan ukuran unscaled asli halaman PDF
      const unscaledViewport = page.getViewport({ scale: 1.0 });

      // 2. Hitung ukuran tampilan di layar penuh (CSS Pixels)
      const maxCssWidth = window.innerWidth * 0.98;
      const maxCssHeight = window.innerHeight * 0.96;
      const cssScale = Math.min(maxCssWidth / unscaledViewport.width, maxCssHeight / unscaledViewport.height);

      // 3. High-DPI Supersampling (2.5x untuk crystal-clear vector text!)
      const dpr = Math.max(window.devicePixelRatio || 1, 2.5);
      const renderScale = cssScale * dpr;
      const viewport = page.getViewport({ scale: renderScale });

      // 4. Set resolusi internal canvas super-HD
      pdfCanvas.width = Math.floor(viewport.width);
      pdfCanvas.height = Math.floor(viewport.height);

      // 5. Kunci ukuran tampilan CSS (GPU downsampling membuat teks super tajam)
      const cssWidth = Math.floor(viewport.width / dpr);
      const cssHeight = Math.floor(viewport.height / dpr);
      pdfCanvas.style.width = `${cssWidth}px`;
      pdfCanvas.style.height = `${cssHeight}px`;

      // 6. Konfigurasi rendering berkualitas tinggi
      if (pdfCtx) {
        pdfCtx.imageSmoothingEnabled = true;
        pdfCtx.imageSmoothingQuality = 'high';
      }

      const renderContext = {
        canvasContext: pdfCtx,
        viewport: viewport
      };

      await page.render(renderContext).promise;
      isPdfRendering = false;

      if (pdfPagePending !== null) {
        const nextNum = pdfPagePending;
        pdfPagePending = null;
        renderPdfPage(nextNum);
      }
    } catch (err) {
      isPdfRendering = false;
      console.error('Error rendering high-DPI PDF page:', err);
    }
  }

  // File Input Handler
  btnOpenPdf.addEventListener('click', () => {
    pdfFileInput.click();
  });

  pdfFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file && file.type === 'application/pdf') {
      const fileName = file.name;
      const fileReader = new FileReader();
      fileReader.onload = function() {
        const typedArray = new Uint8Array(this.result);
        loadPdfData(typedArray, fileName);
      };
      fileReader.readAsArrayBuffer(file);
    }
  });

  // Drag and Drop PDF onto Browser Window
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZoneOverlay.classList.add('active');
  });

  window.addEventListener('dragleave', (e) => {
    if (e.relatedTarget === null) {
      dropZoneOverlay.classList.remove('active');
    }
  });

  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZoneOverlay.classList.remove('active');

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
        const fileName = file.name;
        const fileReader = new FileReader();
        fileReader.onload = function() {
          const typedArray = new Uint8Array(this.result);
          loadPdfData(typedArray, fileName);
        };
        fileReader.readAsArrayBuffer(file);
      } else {
        showToast('⚠️ Silakan drop file berformat .pdf (Export PPT ke PDF)');
      }
    }
  });

  // Google Slides Embed Handler
  btnOpenGslides.addEventListener('click', () => {
    const inputUrl = prompt('Masukkan tautan Google Slides / Embed link:\n(File > Bagikan > Publikasikan ke web > Sematkan)', '');
    
    if (inputUrl && inputUrl.trim().length > 10) {
      let finalUrl = inputUrl.trim();
      if (finalUrl.includes('/edit')) {
        finalUrl = finalUrl.replace(/\/edit.*$/, '/embed?start=false&loop=false');
      }
      
      googleSlidesFrame.src = finalUrl;
      presentationMode = 'gslides';
      slidesDeck.style.display = 'none';
      pdfContainer.style.display = 'none';
      iframeContainer.style.display = 'block';
      btnDefaultSlides.style.display = 'inline-flex';
      
      // Bersihkan layar dari tampilan website
      setZenMode(true);
      notifyPresentationActivity('Google Slides Embedded');
      showToast('🌐 Google Slides Tersemat. Layar bersih aktif!');
    }
  });

  // Kembali ke Slide Default
  btnDefaultSlides.addEventListener('click', () => {
    presentationMode = 'default';
    slidesDeck.style.display = 'block';
    pdfContainer.style.display = 'none';
    iframeContainer.style.display = 'none';
    btnDefaultSlides.style.display = 'none';
    totalSlides = defaultTotalSlides;
    totalSlidesEl.textContent = totalSlides;
    setZenMode(false);
    updateSlide(0);
    notifyPresentationActivity('VirtualClicker Interactive Slides');
    showToast('↩ Kembali ke Slide Bawaan.');
  });

  // HUD Button Listeners
  btnNext.addEventListener('click', nextSlide);
  btnPrev.addEventListener('click', prevSlide);
  btnBlank.addEventListener('click', toggleBlank);
  btnFullscreen.addEventListener('click', toggleFullscreen);

  btnToggleQr.addEventListener('click', () => {
    qrCard.classList.toggle('minimized');
  });

  btnCloseQr.addEventListener('click', () => {
    qrCard.classList.add('minimized');
  });

  if (btnShowQrBig) {
    btnShowQrBig.addEventListener('click', () => {
      qrCard.classList.remove('minimized');
    });
  }

  // Keyboard navigation
  window.addEventListener('keydown', (e) => {
    switch (e.key) {
      case 'ArrowRight':
      case 'PageDown':
      case ' ':
        nextSlide();
        break;
      case 'ArrowLeft':
      case 'PageUp':
        prevSlide();
        break;
      case 'b':
      case 'B':
        toggleBlank();
        break;
      case 'f':
      case 'F':
        toggleFullscreen();
        break;
      case 'h':
      case 'H':
        toggleZenMode();
        break;
      case 'q':
      case 'Q':
        qrCard.classList.toggle('minimized');
        break;
      case 'Escape':
        blackScreen.classList.remove('active');
        if (isZenMode) setZenMode(false);
        break;
    }
  });

  // ==========================================
  // AUTHENTICATION & LOGIN/REGISTER MODAL
  // ==========================================
  async function checkAuth() {
    if (!authToken) {
      showAuthModal('login');
      return;
    }

    try {
      const res = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });
      const data = await res.json();
      if (data.success && data.user) {
        currentUser = data.user;
        onAuthSuccess();
      } else {
        localStorage.removeItem('virtualclicker_auth_token');
        authToken = null;
        showAuthModal('login');
      }
    } catch (err) {
      console.warn('Auth check error:', err);
      showAuthModal('login');
    }
  }

  function showAuthModal(mode) {
    authMode = mode;
    modalAuth.classList.remove('hidden');
    authError.style.display = 'none';
    if (mode === 'login') {
      tabAuthLogin.classList.add('active');
      tabAuthRegister.classList.remove('active');
      btnAuthSubmit.textContent = 'Masuk ke VirtualClicker';
      if (groupAccessCode) groupAccessCode.style.display = 'none';
      if (authAccessCodeInput) authAccessCodeInput.removeAttribute('required');
    } else {
      tabAuthRegister.classList.add('active');
      tabAuthLogin.classList.remove('active');
      btnAuthSubmit.textContent = 'Daftar Akun Baru';
      if (groupAccessCode) groupAccessCode.style.display = 'block';
      if (authAccessCodeInput) authAccessCodeInput.setAttribute('required', 'true');
    }
  }

  function onAuthSuccess() {
    modalAuth.classList.add('hidden');
    userBadge.style.display = 'flex';
    usernameDisplay.textContent = currentUser.username;
    
    // Tampilkan tombol panel admin jika akun adalah admin (TRICKSTER)
    if (currentUser.role === 'admin' && btnAdminLink) {
      btnAdminLink.style.display = 'inline-flex';
    } else if (btnAdminLink) {
      btnAdminLink.style.display = 'none';
    }

    initHostSocket();
  }

  tabAuthLogin.addEventListener('click', (e) => {
    e.preventDefault();
    showAuthModal('login');
  });

  tabAuthRegister.addEventListener('click', (e) => {
    e.preventDefault();
    showAuthModal('register');
  });

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authError.style.display = 'none';
    const username = authUsernameInput.value.trim();
    const password = authPasswordInput.value;
    const accessCode = authAccessCodeInput ? authAccessCodeInput.value.trim().toUpperCase() : '';

    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload = authMode === 'login' 
      ? { username, password }
      : { username, password, accessCode };

    try {
      btnAuthSubmit.disabled = true;
      btnAuthSubmit.textContent = 'Memproses...';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      btnAuthSubmit.disabled = false;
      btnAuthSubmit.textContent = authMode === 'login' ? 'Masuk ke VirtualClicker' : 'Daftar Akun Baru';

      if (data.success && data.token) {
        authToken = data.token;
        localStorage.setItem('virtualclicker_auth_token', authToken);
        currentUser = data.user;
        onAuthSuccess();
        showToast(`👋 Selamat datang, ${currentUser.username}!`);
      } else {
        authError.textContent = data.message || 'Terjadi kesalahan saat masuk.';
        authError.style.display = 'block';
      }
    } catch (err) {
      btnAuthSubmit.disabled = false;
      btnAuthSubmit.textContent = authMode === 'login' ? 'Masuk ke VirtualClicker' : 'Daftar Akun Baru';
      authError.textContent = 'Gagal menghubungi server.';
      authError.style.display = 'block';
    }
  });

  btnLogout.addEventListener('click', async () => {
    if (confirm('Yakin ingin keluar dari akun?')) {
      if (authToken) {
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${authToken}` }
        }).catch(() => {});
      }
      localStorage.removeItem('virtualclicker_auth_token');
      location.reload();
    }
  });

  // ==========================================
  // SECURE WEBSOCKETS HOST CONNECTION
  // ==========================================
  function initHostSocket() {
    if (socket) return;
    socket = io();

    socket.on('connect', () => {
      console.log('[SOCKET] Connected to server with ID:', socket.id);
      socket.emit('create_room', { authToken }, async (response) => {
        if (response && response.success) {
          roomCode = response.room;
          secretToken = response.secretToken;
          roomCodeText.textContent = roomCode;
          console.log('[ROOM SECURE] Room:', roomCode, 'Owner:', response.owner);

          try {
            const res = await fetch(`/api/qr?room=${roomCode}&token=${secretToken}`);
            const data = await res.json();
            if (data.success) {
              qrImage.src = data.qr;
            }
          } catch (err) {
            console.error('Gagal mengambil QR code:', err);
          }
        } else {
          showToast(response ? response.message : 'Gagal membuat sesi presentasi.');
        }
      });
    });

    // Saat Smartphone controller sah terhubung & terkunci
    socket.on('controller_connected', (data) => {
      statusDot.classList.add('online');
      statusText.textContent = 'HP Terhubung (Terkunci Aman 🔒)';
      showToast('🎉 Smartphone presenter terhubung & ruangan DIKUNCI demi keamanan!');
      
      setTimeout(() => {
        qrCard.classList.add('minimized');
      }, 1500);

      socket.emit('sync_slide', {
        current: currentSlideIndex,
        total: totalSlides
      });
    });

    // Saat Smartphone controller terputus
    socket.on('controller_disconnected', () => {
      statusDot.classList.remove('online');
      statusText.textContent = 'HP Terputus';
      showToast('⚠️ Smartphone terputus.');
    });

    // Navigasi Slide
    socket.on('slide_action', (data) => {
      switch (data.action) {
        case 'next': nextSlide(); break;
        case 'prev': prevSlide(); break;
        case 'first': updateSlide(0); break;
        case 'last': updateSlide(totalSlides - 1); break;
        case 'blank': toggleBlank(); break;
        case 'unblank': blackScreen.classList.remove('active'); break;
      }
    });

    // Pergerakan Pointer
    socket.on('pointer_move', (data) => {
      if (typeof data.x === 'number' && typeof data.y === 'number') {
        pointer.targetX = Math.max(0, Math.min(1, data.x));
        pointer.targetY = Math.max(0, Math.min(1, data.y));
      }
      if (typeof data.active === 'boolean') {
        pointer.active = data.active;
      }
    });

    socket.on('pointer_toggle', (data) => {
      pointer.active = !!data.active;
    });

    socket.on('pointer_click', (data) => {
      const x = (typeof data.x === 'number' ? data.x : pointer.currX) * canvas.width;
      const y = (typeof data.y === 'number' ? data.y : pointer.currY) * canvas.height;
      pointer.ripples.push({
        x, y, radius: 10, maxRadius: 80, opacity: 1, color: pointer.color
      });
    });

    socket.on('pointer_style', (data) => {
      if (data.color) {
        pointer.color = data.color;
        pointer.glowColor = data.glowColor || data.color;
      }
      if (data.mode) {
        pointer.mode = data.mode;
      }
    });
  }

  // ==========================================
  // Render Loop Canvas 60 FPS
  // ==========================================
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const lerpFactor = 0.32;
    pointer.currX += (pointer.targetX - pointer.currX) * lerpFactor;
    pointer.currY += (pointer.targetY - pointer.currY) * lerpFactor;

    const px = pointer.currX * canvas.width;
    const py = pointer.currY * canvas.height;

    // Render Click Ripples
    for (let i = pointer.ripples.length - 1; i >= 0; i--) {
      const rip = pointer.ripples[i];
      rip.radius += 2.5;
      rip.opacity -= 0.035;

      if (rip.opacity <= 0) {
        pointer.ripples.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
      ctx.strokeStyle = rip.color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, rip.opacity);
      ctx.shadowBlur = 15;
      ctx.shadowColor = rip.color;
      ctx.stroke();
      ctx.restore();
    }

    if (pointer.active) {
      if (pointer.mode === 'spotlight') {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.globalCompositeOperation = 'destination-out';
        const grad = ctx.createRadialGradient(px, py, 40, px, py, 140);
        grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
        grad.addColorStop(0.8, 'rgba(0, 0, 0, 0.85)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, 140, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 120, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

      } else {
        pointer.trails.unshift({ x: px, y: py, alpha: 0.8 });
        if (pointer.trails.length > 7) {
          pointer.trails.pop();
        }

        for (let i = 0; i < pointer.trails.length; i++) {
          const t = pointer.trails[i];
          const trailRadius = Math.max(2, 6 - i * 0.7);
          ctx.beginPath();
          ctx.arc(t.x, t.y, trailRadius, 0, Math.PI * 2);
          ctx.fillStyle = pointer.color;
          ctx.globalAlpha = (t.alpha * (1 - i / pointer.trails.length)) * 0.4;
          ctx.fill();
        }

        ctx.save();
        ctx.globalAlpha = 1;

        const glowGradient = ctx.createRadialGradient(px, py, 0, px, py, 26);
        glowGradient.addColorStop(0, pointer.glowColor);
        glowGradient.addColorStop(0.4, pointer.glowColor);
        glowGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = glowGradient;
        ctx.beginPath();
        ctx.arc(px, py, 26, 0, Math.PI * 2);
        ctx.fill();

        const coreGradient = ctx.createRadialGradient(px, py, 0, px, py, 7);
        coreGradient.addColorStop(0, '#ffffff');
        coreGradient.addColorStop(0.6, pointer.color);
        coreGradient.addColorStop(1, pointer.color);

        ctx.shadowBlur = 18;
        ctx.shadowColor = pointer.color;
        ctx.fillStyle = coreGradient;
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    } else {
      pointer.trails = [];
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);

  // ==========================================
  // SINGLE-URL ROLE PICKER & ROUTER ENGINE
  // ==========================================
  const urlParams = new URLSearchParams(window.location.search);
  const roomParam = urlParams.get('room');
  const tokenParam = urlParams.get('token');
  const roleParam = urlParams.get('role');

  // 1. Jika URL berasal dari Scan QR atau parameter controller, langsung ke Remote HP!
  if (roomParam || tokenParam || roleParam === 'controller') {
    window.location.href = '/controller.html' + window.location.search;
    return;
  }

  // 2. Deteksi perangkat smartphone untuk merekomendasikan opsi HP
  const isMobileDevice = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
  if (isMobileDevice) {
    if (cardPickController) cardPickController.classList.add('highlight');
    if (mobileRecBadge) {
      mobileRecBadge.classList.add('rec');
      mobileRecBadge.textContent = '⭐ Rekomendasi Untuk HP Ini';
    }
  }

  function chooseRole(role) {
    if (role === 'host') {
      if (modalRolePicker) modalRolePicker.classList.add('hidden');
      checkAuth();
    } else if (role === 'controller') {
      window.location.href = '/controller.html';
    }
  }

  if (btnSelectHost) {
    btnSelectHost.addEventListener('click', (e) => {
      e.stopPropagation();
      chooseRole('host');
    });
  }
  if (cardPickHost) {
    cardPickHost.addEventListener('click', () => chooseRole('host'));
  }

  if (btnSelectController) {
    btnSelectController.addEventListener('click', (e) => {
      e.stopPropagation();
      chooseRole('controller');
    });
  }
  if (cardPickController) {
    cardPickController.addEventListener('click', () => chooseRole('controller'));
  }

  if (btnOpenRolePicker) {
    btnOpenRolePicker.addEventListener('click', () => {
      if (modalRolePicker) modalRolePicker.classList.remove('hidden');
    });
  }

  // 3. Routing Awal
  if (roleParam === 'host') {
    if (modalRolePicker) modalRolePicker.classList.add('hidden');
    checkAuth();
  } else {
    // Tampilkan modal pemilihan peran awal
    if (modalRolePicker) modalRolePicker.classList.remove('hidden');
  }
});
