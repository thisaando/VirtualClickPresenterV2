// Host Presentation & Laser Pointer Engine
document.addEventListener('DOMContentLoaded', () => {
  // Opening Intro Overlay Engine (1x per tab session, max 1.6s)
  (function initOpeningIntro() {
    const overlay = document.getElementById('intro-overlay');
    if (!overlay) return;

    const btnSkip = document.getElementById('btn-skip-intro');
    const INTRO_STORAGE_KEY = 'vc_intro_seen';
    const qs = window.location.search || '';
    const isControllerTarget = /[?&](room|token)=|[?&]role=controller\b/i.test(qs);
    const fromPort5500 = Boolean(document.referrer && document.referrer.indexOf(':5500') !== -1);
    const isStaticPort = window.location.port === '5500' || window.location.protocol === 'file:';
    const prefersReducedMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(INTRO_STORAGE_KEY) === '1';
      if (fromPort5500 && !isStaticPort) {
        sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
        alreadySeen = true;
      }
    } catch (e) {}

    let fadeTimer = null;
    let hideTimer = null;

    function closeIntro(immediate) {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
      try {
        sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
      } catch (e) {}

      if (immediate || prefersReducedMotion) {
        overlay.classList.add('is-fading-out', 'is-hidden');
        return;
      }

      overlay.classList.add('is-fading-out');
      hideTimer = setTimeout(() => {
        overlay.classList.add('is-hidden');
      }, 360);
    }

    if (alreadySeen || isStaticPort || isControllerTarget || prefersReducedMotion) {
      overlay.classList.add('is-fading-out', 'is-hidden');
      try {
        if (!isStaticPort) sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
      } catch (e) {}
      return;
    }

    try {
      sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch (e) {}

    if (btnSkip) {
      btnSkip.addEventListener('click', () => closeIntro(false));
    }

    // Total durasi maksimal <= 1.6 detik (fade-out di 1150ms, selesai di 1510ms)
    fadeTimer = setTimeout(() => {
      closeIntro(false);
    }, 1150);
  })();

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
  const groupEmail = document.getElementById('group-email');
  const authEmailInput = document.getElementById('auth-email');
  const rowForgotLink = document.getElementById('row-forgot-link');
  const linkForgotPassword = document.getElementById('link-forgot-password');
  const groupAccessCode = document.getElementById('group-access-code');
  const authAccessCodeInput = document.getElementById('auth-access-code');
  const authTabs = document.getElementById('auth-tabs');
  const tabAuthLogin = document.getElementById('tab-auth-login');
  const tabAuthRegister = document.getElementById('tab-auth-register');
  const btnAuthSubmit = document.getElementById('btn-auth-submit');
  const authError = document.getElementById('auth-error');
  const authSuccessAlert = document.getElementById('auth-success-alert');

  // Forgot password form elements
  const forgotFormContainer = document.getElementById('forgot-form-container');
  const formForgotStep1 = document.getElementById('form-forgot-step1');
  const forgotInputEmail = document.getElementById('forgot-input-email');
  const btnSubmitForgotStep1 = document.getElementById('btn-submit-forgot-step1');
  const linkBackToLogin = document.getElementById('link-back-to-login');
  const formForgotStep2 = document.getElementById('form-forgot-step2');
  const forgotTargetEmail = document.getElementById('forgot-target-email');
  const forgotInputCode = document.getElementById('forgot-input-code');
  const forgotNewPassword = document.getElementById('forgot-new-password');
  const forgotConfirmPassword = document.getElementById('forgot-confirm-password');
  const btnSubmitForgotStep2 = document.getElementById('btn-submit-forgot-step2');
  const linkResendCode = document.getElementById('link-resend-code');
  const linkBackToLoginStep2 = document.getElementById('link-back-to-login-step2');

  const userBadge = document.getElementById('user-badge');
  const usernameDisplay = document.getElementById('username-display');
  const btnLogout = document.getElementById('btn-logout');
  const btnAdminLink = document.getElementById('btn-admin-link');
  const btnCampusLink = document.getElementById('btn-campus-link');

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
  const btnMyFiles = document.getElementById('btn-my-files');
  const btnToggleAnnotate = document.getElementById('btn-toggle-annotate');
  const hostAnnoPalette = document.getElementById('host-annotation-palette');
  const btnHostUndo = document.getElementById('btn-host-undo');
  const btnHostClear = document.getElementById('btn-host-clear');
  const hostAnnoToolBtns = document.querySelectorAll('.host-anno-btn[data-tool]');
  const hostColorDots = document.querySelectorAll('.host-color-dot');

  // Multi-Format Presentation DOM Elements
  const docxContainer = document.getElementById('docx-container');
  const docxWrapper = document.getElementById('docx-wrapper');
  const xlsxContainer = document.getElementById('xlsx-container');
  const xlsxSheetTabs = document.getElementById('xlsx-sheet-tabs');
  const xlsxTableWrapper = document.getElementById('xlsx-table-wrapper');
  const adminReactionBanner = document.getElementById('admin-reaction-banner');
  const reactionIcon = document.getElementById('reaction-icon');
  const reactionMsg = document.getElementById('reaction-msg');

  // Personal Task Storage DOM Elements
  const modalMyFiles = document.getElementById('modal-my-files');
  const btnCloseMyFiles = document.getElementById('btn-close-my-files');
  const btnTriggerUpload = document.getElementById('btn-trigger-upload');
  const assignmentFileInput = document.getElementById('assignment-file-input');
  const uploadStatus = document.getElementById('upload-status');
  const btnRefreshMyFiles = document.getElementById('btn-refresh-my-files');
  const myFilesTbody = document.getElementById('my-files-tbody');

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
  let presentationMode = 'default'; // 'default' | 'pdf' | 'gslides' | 'docx' | 'xlsx' | 'pptx'
  let currentSlideIndex = 0;
  let defaultTotalSlides = slides.length;
  let totalSlides = defaultTotalSlides;
  totalSlidesEl.textContent = totalSlides;

  // Multi-format & Storage State
  let currentPresentationFileId = null;
  let originalDefaultSlidesHtml = slidesDeck ? slidesDeck.innerHTML : '';
  let xlsxWorkbook = null;
  let currentXlsxSheetIdx = 0;
  let reactionBannerTimer = null;

  // Live Screen Annotation & Ink State (per slideKey)
  let annotationsBySlide = {};
  let isHostDrawingMode = false;
  let hostActiveTool = 'pen'; // 'pen' | 'highlighter'
  let hostActiveColor = '#ef4444';
  let isHostMouseDrawing = false;
  let hostCurrentStrokeId = null;

  // Admin Pointer State (Gold Crown Laser)
  let adminPointer = {
    x: 0.5,
    y: 0.5,
    active: false
  };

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
  function notifyPresentationActivity(extraTitle, extraFileId, extraFileType) {
    if (socket && roomCode) {
      const activeFid = extraFileId || currentPresentationFileId || null;
      socket.emit('update_presentation_activity', {
        mode: presentationMode,
        currentSlide: currentSlideIndex + 1,
        totalSlides: totalSlides,
        materialTitle: extraTitle || (presentationMode === 'pdf' ? 'Dokumen PDF Presentasi' : (presentationMode === 'docx' ? 'Dokumen Word (DOCX)' : (presentationMode === 'xlsx' ? 'Spreadsheet Excel (XLSX)' : (presentationMode === 'pptx' ? 'PowerPoint Presentation (PPTX)' : (presentationMode === 'gslides' ? 'Google Slides Embedded' : 'VirtualClicker Interactive Slides'))))),
        fileId: activeFid,
        fileUrl: activeFid ? `/api/files/raw/${activeFid}` : null,
        fileType: extraFileType || presentationMode
      });
    }
  }

  function getActiveSlideKey() {
    return `${presentationMode}:${currentSlideIndex}`;
  }

  function captureAndEmitSlidePreview() {
    if (!socket || !roomCode) return;

    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const aspectRatio = Math.max(0.5, vw / vh);
    const slideKey = getActiveSlideKey();

    const payload = {
      slideKey,
      mode: presentationMode,
      current: currentSlideIndex,
      total: totalSlides,
      aspectRatio,
      hostWidth: vw,
      hostHeight: vh,
      isBlank: blackScreen ? blackScreen.classList.contains('active') : false,
      annotations: annotationsBySlide[slideKey] || []
    };

    try {
      if (presentationMode === 'pdf' && pdfCanvas && pdfCanvas.width > 0 && pdfCanvas.height > 0) {
        const previewW = 960;
        const previewH = Math.max(240, Math.round(previewW / aspectRatio));
        const offscreen = document.createElement('canvas');
        offscreen.width = previewW;
        offscreen.height = previewH;
        const octx = offscreen.getContext('2d');

        // Background sama dengan #pdf-container (--bg-ivory)
        octx.fillStyle = '#FBF9F5';
        octx.fillRect(0, 0, previewW, previewH);

        const rect = pdfCanvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const dx = (rect.left / vw) * previewW;
          const dy = (rect.top / vh) * previewH;
          const dw = (rect.width / vw) * previewW;
          const dh = (rect.height / vh) * previewH;
          octx.drawImage(pdfCanvas, dx, dy, dw, dh);
        } else {
          const scale = Math.min(previewW / pdfCanvas.width, previewH / pdfCanvas.height);
          const dw = pdfCanvas.width * scale;
          const dh = pdfCanvas.height * scale;
          octx.drawImage(pdfCanvas, (previewW - dw) / 2, (previewH - dh) / 2, dw, dh);
        }

        payload.imageDataUrl = offscreen.toDataURL('image/jpeg', 0.72);
      } else if ((presentationMode === 'default' || presentationMode === 'pptx') && slidesDeck) {
        const activeSlide = slidesDeck.querySelector('.slide.active') || slidesDeck.querySelectorAll('.slide')[currentSlideIndex];
        if (activeSlide) {
          payload.html = activeSlide.innerHTML;
          payload.isPptx = presentationMode === 'pptx';
        }
      } else if (presentationMode === 'docx' && docxWrapper) {
        payload.html = docxWrapper.innerHTML.slice(0, 80000);
      } else if (presentationMode === 'xlsx' && xlsxTableWrapper) {
        payload.html = xlsxTableWrapper.innerHTML.slice(0, 80000);
      } else if (presentationMode === 'gslides') {
        payload.title = 'Google Slides Live';
      }
    } catch (err) {
      console.warn('Preview capture notice:', err.message);
    }

    socket.emit('slide_preview', payload);
  }

  function updateSlide(index) {
    if (index < 0) index = 0;
    if (index >= totalSlides) index = totalSlides - 1;

    currentSlideIndex = index;
    currentSlideEl.textContent = index + 1;

    if (presentationMode === 'default' || presentationMode === 'pptx') {
      const currentDeckSlides = slidesDeck.querySelectorAll('.slide');
      currentDeckSlides.forEach((s, idx) => {
        s.classList.toggle('active', idx === index);
      });
    } else if (presentationMode === 'pdf') {
      renderPdfPage(index + 1);
    } else if (presentationMode === 'xlsx') {
      renderXlsxSheet(index);
    }

    if (socket && roomCode) {
      socket.emit('sync_slide', {
        current: currentSlideIndex,
        total: totalSlides,
        mode: presentationMode,
        slideKey: getActiveSlideKey()
      });
      notifyPresentationActivity();
      if (presentationMode !== 'pdf') {
        captureAndEmitSlidePreview();
      }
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
    captureAndEmitSlidePreview();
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
  // MULTI-FORMAT DOCUMENT ENGINES (PDF, PPTX, DOCX, XLSX)
  // ==========================================

  // 1. PDF Presentation Rendering
  async function loadPdfData(data, fileName, fileId) {
    try {
      showToast('⏳ Memuat file PDF presentasi...');
      currentPresentationFileId = fileId || null;
      const loadingTask = pdfjsLib.getDocument(data);
      pdfDoc = await loadingTask.promise;
      
      presentationMode = 'pdf';
      totalSlides = pdfDoc.numPages;
      totalSlidesEl.textContent = totalSlides;

      // Switch tampilan ke full view
      slidesDeck.style.display = 'none';
      iframeContainer.style.display = 'none';
      docxContainer.style.display = 'none';
      xlsxContainer.style.display = 'none';
      pdfContainer.style.display = 'flex';
      btnDefaultSlides.style.display = 'inline-flex';

      setZenMode(true);
      showToast(`✅ PDF Dimuat: ${totalSlides} Halaman. Layar bersih aktif!`);
      updateSlide(0);
      notifyPresentationActivity(fileName ? `PDF: ${fileName}` : 'Dokumen PDF Presentasi', fileId, 'pdf');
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
      const unscaledViewport = page.getViewport({ scale: 1.0 });

      const maxCssWidth = window.innerWidth * 0.98;
      const maxCssHeight = window.innerHeight * 0.96;
      const cssScale = Math.min(maxCssWidth / unscaledViewport.width, maxCssHeight / unscaledViewport.height);

      const dpr = Math.max(window.devicePixelRatio || 1, 2.5);
      const renderScale = cssScale * dpr;
      const viewport = page.getViewport({ scale: renderScale });

      pdfCanvas.width = Math.floor(viewport.width);
      pdfCanvas.height = Math.floor(viewport.height);

      const cssWidth = Math.floor(viewport.width / dpr);
      const cssHeight = Math.floor(viewport.height / dpr);
      pdfCanvas.style.width = `${cssWidth}px`;
      pdfCanvas.style.height = `${cssHeight}px`;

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
      captureAndEmitSlidePreview();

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

  // 2. Word (DOCX) Presentation Rendering
  async function loadDocxData(buffer, fileName, fileId) {
    try {
      showToast('⏳ Memuat dokumen Word (DOCX)...');
      presentationMode = 'docx';
      currentPresentationFileId = fileId || null;
      totalSlides = 1;
      totalSlidesEl.textContent = totalSlides;

      slidesDeck.style.display = 'none';
      iframeContainer.style.display = 'none';
      pdfContainer.style.display = 'none';
      xlsxContainer.style.display = 'none';
      docxContainer.style.display = 'block';
      btnDefaultSlides.style.display = 'inline-flex';

      docxWrapper.innerHTML = '';
      if (window.docx) {
        await docx.renderAsync(buffer, docxWrapper, null, {
          className: 'docx-preview',
          inWrapper: true
        });
      }

      setZenMode(true);
      showToast(`✅ Dokumen Word Dimuat: ${fileName}`);
      updateSlide(0);
      notifyPresentationActivity(`Word: ${fileName}`, fileId, 'docx');
    } catch (err) {
      console.error('Error loading DOCX:', err);
      showToast('❌ Gagal memuat file Word (DOCX).');
    }
  }

  // 3. Excel (XLSX) Presentation Rendering
  async function loadXlsxData(buffer, fileName, fileId) {
    try {
      showToast('⏳ Memuat spreadsheet Excel (XLSX)...');
      presentationMode = 'xlsx';
      currentPresentationFileId = fileId || null;

      if (!window.XLSX) {
        throw new Error('SheetJS library tidak ditemukan');
      }

      xlsxWorkbook = XLSX.read(buffer, { type: 'array' });
      const sheetNames = xlsxWorkbook.SheetNames;
      totalSlides = sheetNames.length || 1;
      totalSlidesEl.textContent = totalSlides;

      slidesDeck.style.display = 'none';
      iframeContainer.style.display = 'none';
      pdfContainer.style.display = 'none';
      docxContainer.style.display = 'none';
      xlsxContainer.style.display = 'block';
      btnDefaultSlides.style.display = 'inline-flex';

      renderXlsxTabs(sheetNames);
      renderXlsxSheet(0);

      setZenMode(true);
      showToast(`✅ Berkas Excel Dimuat: ${sheetNames.length} Lembar Kerja.`);
      updateSlide(0);
      notifyPresentationActivity(`Excel: ${fileName}`, fileId, 'xlsx');
    } catch (err) {
      console.error('Error loading XLSX:', err);
      showToast('❌ Gagal memuat file Excel.');
    }
  }

  function renderXlsxTabs(names) {
    xlsxSheetTabs.innerHTML = '';
    names.forEach((name, idx) => {
      const tabBtn = document.createElement('button');
      tabBtn.textContent = name;
      tabBtn.className = 'btn-hud';
      tabBtn.style.padding = '0.35rem 0.85rem';
      tabBtn.style.fontSize = '0.82rem';
      tabBtn.style.background = idx === currentXlsxSheetIdx ? '#0066ff' : 'rgba(255,255,255,0.08)';
      tabBtn.addEventListener('click', () => {
        renderXlsxSheet(idx);
        updateSlide(idx);
      });
      xlsxSheetTabs.appendChild(tabBtn);
    });
  }

  function renderXlsxSheet(idx) {
    if (!xlsxWorkbook || !xlsxWorkbook.SheetNames[idx]) return;
    currentXlsxSheetIdx = idx;
    const name = xlsxWorkbook.SheetNames[idx];
    const sheet = xlsxWorkbook.Sheets[name];
    const html = XLSX.utils.sheet_to_html(sheet);
    xlsxTableWrapper.innerHTML = html;

    Array.from(xlsxSheetTabs.children).forEach((tab, i) => {
      tab.style.background = i === idx ? '#0066ff' : 'rgba(255,255,255,0.08)';
    });
  }

  // 4. PowerPoint (PPTX) Presentation Rendering via JSZip
  async function loadPptxData(buffer, fileName, fileId) {
    try {
      showToast('⏳ Membaca slide presentasi PowerPoint (PPTX)...');
      presentationMode = 'pptx';
      currentPresentationFileId = fileId || null;

      if (!window.JSZip) {
        throw new Error('JSZip library tidak ditemukan');
      }

      const zip = await JSZip.loadAsync(buffer);
      const slideFiles = [];
      zip.forEach((relPath) => {
        const match = relPath.match(/^ppt\/slides\/slide([0-9]+)\.xml$/i);
        if (match) {
          slideFiles.push({ index: parseInt(match[1], 10), path: relPath });
        }
      });

      slideFiles.sort((a, b) => a.index - b.index);

      if (slideFiles.length === 0) {
        throw new Error('Tidak ada slide terdeteksi di dalam file PPTX');
      }

      slidesDeck.innerHTML = '';
      for (let i = 0; i < slideFiles.length; i++) {
        const xmlStr = await zip.file(slideFiles[i].path).async('string');
        const textMatches = xmlStr.match(/<a:t[^>]*>(.*?)<\/a:t>/g) || [];
        const texts = textMatches.map(t => t.replace(/<[^>]+>/g, '').trim()).filter(Boolean);

        const title = texts.length > 0 ? texts[0] : `Slide Presentasi #${i + 1}`;
        const bodyTexts = texts.slice(1);

        const slideArticle = document.createElement('article');
        slideArticle.className = `slide ${i === 0 ? 'active' : ''}`;
        slideArticle.setAttribute('data-slide', i + 1);

        let bodyHtml = '';
        if (bodyTexts.length > 0) {
          bodyHtml = '<ul style="text-align: left; max-width: 820px; margin: 1.5rem auto; font-size: 1.25rem; line-height: 1.8; color: #cbd5e1;">';
          bodyTexts.slice(0, 8).forEach(txt => {
            bodyHtml += `<li style="margin-bottom: 0.5rem;">${escapeHtml(txt)}</li>`;
          });
          bodyHtml += '</ul>';
        } else {
          bodyHtml = '<p style="color: #94a3b8; font-size: 1.15rem; margin-top: 1rem;">Materi Slide PowerPoint Terdeteksi</p>';
        }

        slideArticle.innerHTML = `
          <div class="slide-badge">📊 PowerPoint Presentation • Slide ${i + 1} / ${slideFiles.length}</div>
          <h2 style="font-size: 2.2rem; margin-top: 1rem; color: #00d4ff;">${escapeHtml(title)}</h2>
          ${bodyHtml}
        `;
        slidesDeck.appendChild(slideArticle);
      }

      totalSlides = slideFiles.length;
      totalSlidesEl.textContent = totalSlides;

      slidesDeck.style.display = 'flex';
      iframeContainer.style.display = 'none';
      pdfContainer.style.display = 'none';
      docxContainer.style.display = 'none';
      xlsxContainer.style.display = 'none';
      btnDefaultSlides.style.display = 'inline-flex';

      setZenMode(true);
      showToast(`✅ PowerPoint Dimuat: ${totalSlides} Slide Presentasi.`);
      updateSlide(0);
      notifyPresentationActivity(`PowerPoint: ${fileName}`, fileId, 'pptx');
    } catch (err) {
      console.error('Error loading PPTX:', err);
      showToast('❌ Gagal memuat file PPTX: ' + err.message);
    }
  }

  // Unified File Router: Mendeteksi format berkas dan mengarahkan ke engine yang tepat
  function handlePresentationFile(file, optionalFileId) {
    if (!file) return;
    const name = file.name.toLowerCase();
    const reader = new FileReader();

    reader.onload = function() {
      const buffer = this.result;
      if (name.endsWith('.pdf')) {
        loadPdfData(new Uint8Array(buffer), file.name, optionalFileId);
      } else if (name.endsWith('.docx') || name.endsWith('.doc')) {
        loadDocxData(buffer, file.name, optionalFileId);
      } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
        loadXlsxData(buffer, file.name, optionalFileId);
      } else if (name.endsWith('.pptx') || name.endsWith('.ppt')) {
        loadPptxData(buffer, file.name, optionalFileId);
      } else {
        showToast('Format file tidak didukung! Format yang didukung: PDF, PPTX, DOCX, XLSX.');
      }
    };

    reader.readAsArrayBuffer(file);
  }

  // Tombol Buka File di HUD Bottom Bar
  function hideLaptopPickerPrompt() {
    const existing = document.getElementById('remote-laptop-picker-banner');
    if (existing) existing.remove();
  }

  function showLaptopPickerPrompt() {
    hideLaptopPickerPrompt();
    const banner = document.createElement('div');
    banner.id = 'remote-laptop-picker-banner';
    banner.style.cssText = 'position:fixed; top:4.5rem; left:50%; transform:translateX(-50%); z-index:9998; background:var(--bg-surface, #fff); border:2px solid var(--olive-green, #4A5240); border-radius:14px; padding:0.9rem 1.25rem; box-shadow:0 12px 32px rgba(44,49,37,0.22); display:flex; align-items:center; gap:0.85rem; max-width:92vw;';
    banner.innerHTML = `
      <span style="font-size:1.35rem;">💻</span>
      <div style="font-size:0.86rem; color:var(--text-olive-dark, #272C21); line-height:1.35;">
        <strong>Permintaan Buka File dari HP</strong><br>
        <span>Pilih berkas presentasi (PDF / PPTX / Word / Excel) dari laptop ini.</span>
      </div>
      <button type="button" id="btn-remote-pick-file" style="background:var(--olive-green, #4A5240); color:#fff; border:none; border-radius:8px; padding:0.5rem 0.9rem; font-weight:700; font-size:0.82rem; cursor:pointer; white-space:nowrap;">📂 Pilih File</button>
      <button type="button" id="btn-remote-pick-close" style="background:transparent; border:1px solid var(--sand-cream, #D8CFC4); color:var(--text-olive, #4A5240); border-radius:8px; padding:0.45rem 0.65rem; font-weight:700; cursor:pointer;">✕</button>
    `;
    document.body.appendChild(banner);
    const pickBtn = document.getElementById('btn-remote-pick-file');
    const closeBtn = document.getElementById('btn-remote-pick-close');
    if (pickBtn) {
      pickBtn.addEventListener('click', () => {
        hideLaptopPickerPrompt();
        if (pdfFileInput) pdfFileInput.click();
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', hideLaptopPickerPrompt);
    }
  }

  btnOpenPdf.addEventListener('click', () => {
    hideLaptopPickerPrompt();
    pdfFileInput.click();
  });

  pdfFileInput.addEventListener('change', (e) => {
    hideLaptopPickerPrompt();
    const file = e.target.files[0];
    if (file) {
      handlePresentationFile(file);
    }
  });

  // Tombol Kembali ke Slide Awal Bawaan
  btnDefaultSlides.addEventListener('click', () => {
    presentationMode = 'default';
    currentPresentationFileId = null;
    
    // Kembalikan slide awal jika sebelumnya di-replace oleh PPTX
    if (originalDefaultSlidesHtml) {
      slidesDeck.innerHTML = originalDefaultSlidesHtml;
    }
    totalSlides = defaultTotalSlides;
    totalSlidesEl.textContent = totalSlides;

    pdfContainer.style.display = 'none';
    docxContainer.style.display = 'none';
    xlsxContainer.style.display = 'none';
    iframeContainer.style.display = 'none';
    slidesDeck.style.display = 'flex';
    btnDefaultSlides.style.display = 'none';

    setZenMode(false);
    updateSlide(0);
    notifyPresentationActivity('Slide Bawaan VirtualClicker');
    showToast('↩ Kembali ke slide bawaan VirtualClicker');
  });

  // Drag and Drop Berkas Presentasi ke Layar Browser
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
      handlePresentationFile(file);
    }
  });

  // ==========================================
  // PERSONAL TASK STORAGE ENGINE (#modal-my-files)
  // (Auto-Hapus Berkas Setiap 3 Hari)
  // ==========================================

  if (btnMyFiles) {
    btnMyFiles.addEventListener('click', () => {
      if (!currentUser && !authToken) {
        showToast('Harap login terlebih dahulu untuk mengakses penyimpanan tugas Anda!');
        checkAuth();
        return;
      }
      modalMyFiles.classList.remove('hidden');
      loadMyFiles();
    });
  }

  if (btnCloseMyFiles) {
    btnCloseMyFiles.addEventListener('click', () => {
      modalMyFiles.classList.add('hidden');
    });
  }

  if (btnRefreshMyFiles) {
    btnRefreshMyFiles.addEventListener('click', () => {
      loadMyFiles();
    });
  }

  if (btnTriggerUpload) {
    btnTriggerUpload.addEventListener('click', () => {
      assignmentFileInput.click();
    });
  }

  if (assignmentFileInput) {
    assignmentFileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const formData = new FormData();
      formData.append('file', file);

      uploadStatus.style.display = 'block';
      uploadStatus.style.color = '#38bdf8';
      uploadStatus.textContent = `⏳ Mengunggah "${file.name}" ke penyimpanan pribadi...`;

      try {
        const res = await fetch('/api/files/upload', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${authToken}`
          },
          body: formData
        });
        const data = await res.json();
        if (data.success) {
          uploadStatus.style.color = '#10b981';
          uploadStatus.textContent = '✅ Berkas berhasil diunggah! Tersimpan selama 3 hari.';
          assignmentFileInput.value = '';
          await loadMyFiles();
          setTimeout(() => { uploadStatus.style.display = 'none'; }, 3000);
        } else {
          uploadStatus.style.color = '#ff3366';
          uploadStatus.textContent = '❌ ' + (data.message || 'Gagal mengunggah berkas.');
        }
      } catch (err) {
        uploadStatus.style.color = '#ff3366';
        uploadStatus.textContent = '❌ Gagal menghubungi server pengunggah.';
      }
    });
  }

  async function loadMyFiles() {
    if (!myFilesTbody) return;
    myFilesTbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #94a3b8; padding: 1.5rem;">⏳ Memuat berkas Anda...</td></tr>`;

    try {
      const res = await fetch('/api/files/my-files', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        renderMyFilesTable(data.data || []);
      } else {
        myFilesTbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #ff3366; padding: 1.5rem;">Gagal memuat berkas.</td></tr>`;
      }
    } catch (err) {
      myFilesTbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #ff3366; padding: 1.5rem;">Koneksi error.</td></tr>`;
    }
  }

  function renderMyFilesTable(files) {
    if (!myFilesTbody) return;
    myFilesTbody.innerHTML = '';

    if (files.length === 0) {
      myFilesTbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: #64748b; padding: 2rem;">
            Belum ada berkas tugas yang diunggah. Klik tombol <strong>Pilih Berkas dari Laptop</strong> di atas untuk menambahkan tugas Anda!
          </td>
        </tr>
      `;
      return;
    }

    files.forEach(f => {
      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid rgba(255,255,255,0.06)';

      let typeBadge = '';
      if (f.fileType === 'pdf') {
        typeBadge = `<span style="background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 0.72rem;">PDF</span>`;
      } else if (f.fileType === 'pptx') {
        typeBadge = `<span style="background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 0.72rem;">PPTX</span>`;
      } else if (f.fileType === 'docx') {
        typeBadge = `<span style="background: rgba(0, 102, 255, 0.2); color: #60a5fa; border: 1px solid rgba(0, 102, 255, 0.4); padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 0.72rem;">DOCX</span>`;
      } else if (f.fileType === 'xlsx') {
        typeBadge = `<span style="background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); padding: 2px 7px; border-radius: 4px; font-weight: 700; font-size: 0.72rem;">XLSX</span>`;
      } else {
        typeBadge = `<span style="background: rgba(148, 163, 184, 0.2); color: #cbd5e1; padding: 2px 7px; border-radius: 4px; font-size: 0.72rem;">FILE</span>`;
      }

      // Hitung sisa waktu kedaluwarsa 3 hari
      const expiryMs = new Date(f.expiresAt).getTime() - Date.now();
      let expiryText = '';
      if (expiryMs <= 0) {
        expiryText = `<span style="color: #ff3366; font-weight: 700;">Kedaluwarsa</span>`;
      } else {
        const hours = Math.floor(expiryMs / (1000 * 60 * 60));
        const days = Math.floor(hours / 24);
        const remHours = hours % 24;
        expiryText = `<span style="color: #10b981; font-weight: 600;">⏳ ${days > 0 ? `${days}h ` : ''}${remHours} jam lagi</span>`;
      }

      const sizeKb = (f.fileSize / 1024).toFixed(1) + ' KB';

      tr.innerHTML = `
        <td style="padding: 0.65rem 0.85rem;">${typeBadge}</td>
        <td style="padding: 0.65rem 0.85rem; max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
          <strong style="color: #f8fafc;" title="${escapeHtml(f.originalName)}">${escapeHtml(f.originalName)}</strong>
        </td>
        <td style="padding: 0.65rem 0.85rem; color: #94a3b8; font-size: 0.8rem;">${sizeKb}</td>
        <td style="padding: 0.65rem 0.85rem; font-size: 0.8rem;">${expiryText}</td>
        <td style="padding: 0.65rem 0.85rem;">
          <div style="display: flex; gap: 0.4rem;">
            <button onclick="openSavedAssignmentFile('${f.fileId}', '${f.fileType}', '${escapeHtml(f.originalName)}')" style="background: linear-gradient(135deg, #0066ff, #00d4ff); border: none; color: #fff; padding: 0.35rem 0.7rem; border-radius: 6px; font-size: 0.75rem; font-weight: 700; cursor: pointer;" title="Buka dan tampilkan ke layar proyektor">
              ▶️ Buka
            </button>
            <button onclick="deleteSavedAssignmentFile('${f.fileId}')" style="background: rgba(255, 51, 102, 0.15); border: 1px solid rgba(255, 51, 102, 0.4); color: #ff3366; padding: 0.35rem 0.6rem; border-radius: 6px; font-size: 0.75rem; font-weight: 700; cursor: pointer;" title="Hapus berkas ini">
              🗑️
            </button>
          </div>
        </td>
      `;

      myFilesTbody.appendChild(tr);
    });
  }

  // Buka Berkas Tersimpan Langsung ke Layar Presentasi
  window.openSavedAssignmentFile = async function(fileId, fileType, originalName) {
    showToast(`⏳ Mengambil berkas "${originalName}" dari penyimpanan...`);
    modalMyFiles.classList.add('hidden');

    try {
      const res = await fetch(`/api/files/raw/${fileId}`);
      if (!res.ok) throw new Error('Gagal mengunduh berkas');
      const buffer = await res.arrayBuffer();

      if (fileType === 'pdf') {
        await loadPdfData(new Uint8Array(buffer), originalName, fileId);
      } else if (fileType === 'docx' || fileType === 'doc') {
        await loadDocxData(buffer, originalName, fileId);
      } else if (fileType === 'xlsx' || fileType === 'xls') {
        await loadXlsxData(buffer, originalName, fileId);
      } else if (fileType === 'pptx' || fileType === 'ppt') {
        await loadPptxData(buffer, originalName, fileId);
      } else {
        showToast('Format berkas tidak dikenali.');
      }
    } catch (err) {
      showToast('❌ Gagal memuat berkas dari server: ' + err.message);
    }
  };

  // Hapus Berkas Tugas
  window.deleteSavedAssignmentFile = async function(fileId) {
    const confirmed = await showConfirmDialog({
      title: 'Hapus Berkas Tugas',
      message: 'Apakah Anda yakin ingin menghapus berkas materi ini?',
      detail: '⚠️ Berkas akan dihapus permanen dari ruang penyimpanan tugas Anda di server.',
      confirmText: 'Ya, Hapus Berkas',
      cancelText: 'Batal',
      type: 'danger'
    });

    if (!confirmed) return;

    try {
      const res = await fetch(`/api/files/${fileId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        showCustomToast('Berkas berhasil dihapus.', 'success');
        await loadMyFiles();
      } else {
        showCustomToast(data.message || 'Gagal menghapus berkas.', 'danger');
      }
    } catch (err) {
      showCustomToast('Koneksi server gagal.', 'danger');
    }
  };

  function escapeHtml(text) {
    if (!text) return '';
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return text.toString().replace(/[&<>"']/g, m => map[m]);
  }

  // Google Slides Embed Handler
  btnOpenGslides.addEventListener('click', async () => {
    const inputUrl = await showPromptDialog({
      title: 'Tautkan Google Slides',
      message: 'Masukkan tautan Publikasikan ke Web / Embed Google Slides:',
      detail: '💡 Di Google Slides buka: <strong>File &gt; Bagikan &gt; Publikasikan ke web &gt; tab Sematkan / Tautan</strong>',
      placeholder: 'https://docs.google.com/presentation/d/e/.../pub?start=false...',
      confirmText: 'Buka Slide',
      cancelText: 'Batal',
      type: 'info'
    });
    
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

  // ==========================================
  // HOST ANNOTATION CONTROLS (Mouse / Touchpad + Shortcuts)
  // ==========================================
  function toggleHostDrawingMode(forceState) {
    isHostDrawingMode = typeof forceState === 'boolean' ? forceState : !isHostDrawingMode;
    if (btnToggleAnnotate) btnToggleAnnotate.classList.toggle('active', isHostDrawingMode);
    if (canvas) canvas.classList.toggle('drawing-active', isHostDrawingMode);
    if (hostAnnoPalette) hostAnnoPalette.style.display = isHostDrawingMode ? 'flex' : 'none';
    showToast(isHostDrawingMode ? '✏️ Mode Coretan Aktif (Klik & seret di layar untuk menggambar)' : '✏️ Mode Coretan Nonaktif');
  }

  function hostUndoAnnotation() {
    const slideKey = getActiveSlideKey();
    const list = annotationsBySlide[slideKey];
    if (list && list.length > 0) {
      list.pop();
      if (socket && roomCode) socket.emit('draw_undo', { slideKey });
    }
  }

  function hostClearAnnotation() {
    const slideKey = getActiveSlideKey();
    annotationsBySlide[slideKey] = [];
    if (socket && roomCode) socket.emit('draw_clear', { slideKey });
    showToast('🧹 Coretan di slide ini dibersihkan.');
  }

  if (btnToggleAnnotate) {
    btnToggleAnnotate.addEventListener('click', () => toggleHostDrawingMode());
  }

  hostAnnoToolBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      hostActiveTool = btn.dataset.tool;
      hostAnnoToolBtns.forEach(b => b.classList.toggle('active', b.dataset.tool === hostActiveTool));
    });
  });

  hostColorDots.forEach(dot => {
    dot.addEventListener('click', () => {
      hostActiveColor = dot.dataset.color;
      hostColorDots.forEach(d => d.classList.toggle('active', d.dataset.color === hostActiveColor));
    });
  });

  if (btnHostUndo) btnHostUndo.addEventListener('click', hostUndoAnnotation);
  if (btnHostClear) btnHostClear.addEventListener('click', hostClearAnnotation);

  // Host Canvas Mouse/Pointer Drawing
  function getNormCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
    };
  }

  canvas.addEventListener('mousedown', (e) => {
    if (!isHostDrawingMode) return;
    isHostMouseDrawing = true;
    const { x, y } = getNormCanvasCoords(e.clientX, e.clientY);
    const slideKey = getActiveSlideKey();
    hostCurrentStrokeId = 'host_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const isHigh = hostActiveTool === 'highlighter';
    const stroke = {
      id: hostCurrentStrokeId,
      author: 'host',
      tool: hostActiveTool,
      color: hostActiveColor,
      width: isHigh ? 0.022 : 0.0042,
      alpha: isHigh ? 0.36 : 1.0,
      points: [{ x, y }]
    };
    if (!annotationsBySlide[slideKey]) annotationsBySlide[slideKey] = [];
    annotationsBySlide[slideKey].push(stroke);
    if (socket && roomCode) {
      socket.emit('draw_start', { ...stroke, x, y, strokeId: hostCurrentStrokeId, slideKey });
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (!isHostMouseDrawing || !hostCurrentStrokeId) return;
    const { x, y } = getNormCanvasCoords(e.clientX, e.clientY);
    const slideKey = getActiveSlideKey();
    const list = annotationsBySlide[slideKey];
    if (list) {
      const s = list.find(item => item.id === hostCurrentStrokeId);
      if (s) s.points.push({ x, y });
    }
    if (socket && roomCode) {
      socket.emit('draw_move', { strokeId: hostCurrentStrokeId, x, y, slideKey });
    }
  });

  window.addEventListener('mouseup', () => {
    if (!isHostMouseDrawing) return;
    isHostMouseDrawing = false;
    if (socket && roomCode && hostCurrentStrokeId) {
      socket.emit('draw_end', { strokeId: hostCurrentStrokeId, slideKey: getActiveSlideKey() });
    }
    hostCurrentStrokeId = null;
  });

  // Keyboard navigation
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      hostUndoAnnotation();
      return;
    }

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
      case 'a':
      case 'A':
        toggleHostDrawingMode();
        break;
      case 'c':
      case 'C':
        hostClearAnnotation();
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
        if (isHostDrawingMode) toggleHostDrawingMode(false);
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
    if (authSuccessAlert) authSuccessAlert.style.display = 'none';

    if (mode === 'login') {
      if (authTabs) authTabs.style.display = 'flex';
      if (authForm) authForm.style.display = 'block';
      if (forgotFormContainer) forgotFormContainer.style.display = 'none';
      tabAuthLogin.classList.add('active');
      tabAuthRegister.classList.remove('active');
      btnAuthSubmit.textContent = 'Masuk ke VirtualClicker';
      if (groupEmail) groupEmail.style.display = 'none';
      if (authEmailInput) authEmailInput.removeAttribute('required');
      if (rowForgotLink) rowForgotLink.style.display = 'block';
      if (groupAccessCode) groupAccessCode.style.display = 'none';
      if (authAccessCodeInput) authAccessCodeInput.removeAttribute('required');
    } else if (mode === 'register') {
      if (authTabs) authTabs.style.display = 'flex';
      if (authForm) authForm.style.display = 'block';
      if (forgotFormContainer) forgotFormContainer.style.display = 'none';
      tabAuthRegister.classList.add('active');
      tabAuthLogin.classList.remove('active');
      btnAuthSubmit.textContent = 'Daftar Akun Baru';
      if (groupEmail) groupEmail.style.display = 'block';
      if (authEmailInput) authEmailInput.setAttribute('required', 'true');
      if (rowForgotLink) rowForgotLink.style.display = 'none';
      if (groupAccessCode) groupAccessCode.style.display = 'block';
      if (authAccessCodeInput) authAccessCodeInput.setAttribute('required', 'true');
    } else if (mode === 'forgot') {
      if (authTabs) authTabs.style.display = 'none';
      if (authForm) authForm.style.display = 'none';
      if (forgotFormContainer) forgotFormContainer.style.display = 'block';
      if (formForgotStep1) formForgotStep1.style.display = 'block';
      if (formForgotStep2) formForgotStep2.style.display = 'none';
    }
  }

  function onAuthSuccess() {
    modalAuth.classList.add('hidden');
    userBadge.style.display = 'flex';
    usernameDisplay.textContent = currentUser.username;
    
    // Tampilkan tombol panel admin jika akun adalah admin
    if (currentUser.role === 'admin' && btnAdminLink) {
      btnAdminLink.style.display = 'inline-flex';
    } else if (btnAdminLink) {
      btnAdminLink.style.display = 'none';
    }

    // Tampilkan tombol Portal Kelas Kampus sesuai role (Dosen / Mahasiswa / Admin)
    if (btnCampusLink) {
      btnCampusLink.style.display = 'inline-flex';
      if (currentUser.role === 'dosen') {
        btnCampusLink.textContent = '🎓 Portal Kelas Dosen';
      } else if (currentUser.role === 'mahasiswa') {
        btnCampusLink.textContent = '📚 Ruang Kelas Mahasiswa';
      } else {
        btnCampusLink.textContent = '🏫 Portal Kampus';
      }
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
    if (authSuccessAlert) authSuccessAlert.style.display = 'none';

    if (window.location.protocol === 'file:') {
      authError.textContent = 'Halaman dibuka dari file lokal. Jalankan server lalu akses melalui http://localhost:3000';
      authError.style.display = 'block';
      return;
    }

    const username = authUsernameInput.value.trim();
    const password = authPasswordInput.value;
    const email = authEmailInput ? authEmailInput.value.trim() : '';
    const accessCode = authAccessCodeInput ? authAccessCodeInput.value.trim().toUpperCase() : '';

    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload = authMode === 'login' 
      ? { username, password }
      : { username, email, password, accessCode };

    try {
      btnAuthSubmit.disabled = true;
      btnAuthSubmit.textContent = 'Memproses...';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const rawText = await res.text();
      let data = null;
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        if (res.status === 405) {
          const cleanPath = (window.location.pathname || '/index.html').replace(/^.*\/public(?=\/)/i, '');
          const redirectUrl = `http://localhost:3000${cleanPath}${window.location.search || ''}`;
          setTimeout(() => { window.location.href = redirectUrl; }, 1200);
          throw new Error(`HTTP 405: Halaman dibuka lewat Live Server (port ${window.location.port || '-'}), bukan server Node.js. Mengalihkan ke http://localhost:3000...`);
        }
        throw new Error(`Respons server tidak valid (HTTP ${res.status})`);
      }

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
      authError.textContent = err && err.message && (err.message.startsWith('Respons server') || err.message.startsWith('HTTP 405:'))
        ? err.message
        : 'Gagal terhubung ke server. Pastikan server Node.js berjalan di http://localhost:3000';
      authError.style.display = 'block';
    }
  });

  // Forgot Password Event Listeners
  let forgotEmailHolder = '';

  if (linkForgotPassword) {
    linkForgotPassword.addEventListener('click', (e) => {
      e.preventDefault();
      showAuthModal('forgot');
    });
  }

  if (linkBackToLogin) {
    linkBackToLogin.addEventListener('click', (e) => {
      e.preventDefault();
      showAuthModal('login');
    });
  }

  if (linkBackToLoginStep2) {
    linkBackToLoginStep2.addEventListener('click', (e) => {
      e.preventDefault();
      showAuthModal('login');
    });
  }

  if (formForgotStep1) {
    formForgotStep1.addEventListener('submit', async (e) => {
      e.preventDefault();
      authError.style.display = 'none';
      if (authSuccessAlert) authSuccessAlert.style.display = 'none';
      
      const email = forgotInputEmail ? forgotInputEmail.value.trim() : '';
      if (!email) return;

      try {
        if (btnSubmitForgotStep1) {
          btnSubmitForgotStep1.disabled = true;
          btnSubmitForgotStep1.textContent = 'Memeriksa & Mengirim Kode...';
        }
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        });
        const data = await res.json();
        if (btnSubmitForgotStep1) {
          btnSubmitForgotStep1.disabled = false;
          btnSubmitForgotStep1.textContent = 'Kirim Kode Verifikasi ke Email ➔';
        }

        if (data.success) {
          forgotEmailHolder = email;
          formForgotStep1.style.display = 'none';
          formForgotStep2.style.display = 'block';
          if (forgotTargetEmail) forgotTargetEmail.textContent = email;
          if (authSuccessAlert) {
            if (data.mode === 'simulation' && data.previewCode) {
              authSuccessAlert.innerHTML = `
                <div>✉️ Permintaan kode reset untuk <strong>${escapeHtml(email)}</strong> berhasil!</div>
                <div style="margin-top:0.45rem; padding:0.55rem 0.75rem; background:rgba(74,82,64,0.12); border-radius:8px; border:1px dashed var(--olive-green);">
                  <div style="font-size:0.75rem; color:var(--text-olive-muted);">Mode Uji Coba (Tanpa SMTP Aktif):</div>
                  <div style="display:flex; align-items:center; gap:0.5rem; margin-top:0.25rem;">
                    <span style="font-size:0.85rem; font-weight:700;">Kode OTP Anda:</span>
                    <strong style="font-family:monospace; font-size:1.3rem; letter-spacing:3px; color:var(--olive-green); background:#fff; padding:2px 8px; border-radius:4px; border:1px solid var(--sand-cream);">${escapeHtml(data.previewCode)}</strong>
                  </div>
                  <div style="font-size:0.72rem; color:var(--text-olive-muted); margin-top:0.35rem;">*Salin kode di atas ke kolom di bawah. Untuk pengiriman langsung ke kotak masuk email/temp-mail asli, isi konfigurasi SMTP di file .env.</div>
                </div>
              `;
            } else {
              authSuccessAlert.textContent = data.message || 'Kode verifikasi telah dikirim ke email Anda.';
            }
            authSuccessAlert.style.display = 'block';
          }
          if (forgotInputCode) {
            forgotInputCode.value = '';
            forgotInputCode.focus();
          }
          showToast('✉️ Kode 6 digit telah dikirim ke email!');
        } else {
          authError.textContent = data.message || 'Email tidak ditemukan di sistem.';
          authError.style.display = 'block';
        }
      } catch (err) {
        if (btnSubmitForgotStep1) {
          btnSubmitForgotStep1.disabled = false;
          btnSubmitForgotStep1.textContent = 'Kirim Kode Verifikasi ke Email ➔';
        }
        authError.textContent = 'Gagal menghubungi server.';
        authError.style.display = 'block';
      }
    });
  }

  if (linkResendCode) {
    linkResendCode.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!forgotEmailHolder) {
        showAuthModal('forgot');
        return;
      }
      try {
        linkResendCode.textContent = 'Mengirim...';
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: forgotEmailHolder })
        });
        const data = await res.json();
        linkResendCode.textContent = '🔄 Kirim Ulang Kode';
        if (data.success) {
          if (data.mode === 'simulation' && data.previewCode && authSuccessAlert) {
            authSuccessAlert.innerHTML = `
              <div>✉️ Kode verifikasi baru telah dibuat untuk <strong>${escapeHtml(forgotEmailHolder)}</strong>!</div>
              <div style="margin-top:0.45rem; padding:0.55rem 0.75rem; background:rgba(74,82,64,0.12); border-radius:8px; border:1px dashed var(--olive-green);">
                <div style="font-size:0.75rem; color:var(--text-olive-muted);">Kode Baru (Mode Uji Coba):</div>
                <div style="display:flex; align-items:center; gap:0.5rem; margin-top:0.25rem;">
                  <span style="font-size:0.85rem; font-weight:700;">Kode OTP Baru:</span>
                  <strong style="font-family:monospace; font-size:1.3rem; letter-spacing:3px; color:var(--olive-green); background:#fff; padding:2px 8px; border-radius:4px; border:1px solid var(--sand-cream);">${escapeHtml(data.previewCode)}</strong>
                </div>
              </div>
            `;
            authSuccessAlert.style.display = 'block';
          }
          showToast('✉️ Kode verifikasi baru telah dibuat!');
        } else {
          showToast(`⚠️ ${data.message || 'Gagal mengirim ulang'}`);
        }
      } catch (err) {
        linkResendCode.textContent = '🔄 Kirim Ulang Kode';
        showToast('⚠️ Gagal menghubungi server');
      }
    });
  }

  if (formForgotStep2) {
    formForgotStep2.addEventListener('submit', async (e) => {
      e.preventDefault();
      authError.style.display = 'none';
      if (authSuccessAlert) authSuccessAlert.style.display = 'none';

      const code = forgotInputCode ? forgotInputCode.value.trim() : '';
      const newPassword = forgotNewPassword ? forgotNewPassword.value : '';
      const confirmPassword = forgotConfirmPassword ? forgotConfirmPassword.value : '';

      if (newPassword !== confirmPassword) {
        authError.textContent = 'Konfirmasi kata sandi baru tidak cocok!';
        authError.style.display = 'block';
        return;
      }

      if (newPassword.length < 6) {
        authError.textContent = 'Kata sandi minimal 6 karakter!';
        authError.style.display = 'block';
        return;
      }

      try {
        if (btnSubmitForgotStep2) {
          btnSubmitForgotStep2.disabled = true;
          btnSubmitForgotStep2.textContent = 'Menyimpan Sandi...';
        }
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: forgotEmailHolder,
            code,
            newPassword
          })
        });
        const data = await res.json();
        if (btnSubmitForgotStep2) {
          btnSubmitForgotStep2.disabled = false;
          btnSubmitForgotStep2.textContent = 'Simpan Kata Sandi Baru ➔';
        }

        if (data.success) {
          showToast('✅ Kata sandi berhasil diperbarui! Silakan masuk.');
          showAuthModal('login');
          if (authSuccessAlert) {
            authSuccessAlert.textContent = 'Kata sandi berhasil diubah! Silakan login dengan kata sandi baru Anda.';
            authSuccessAlert.style.display = 'block';
          }
          if (authUsernameInput && forgotEmailHolder) {
            authPasswordInput.value = '';
            authPasswordInput.focus();
          }
        } else {
          authError.textContent = data.message || 'Kode verifikasi tidak valid atau kedaluwarsa.';
          authError.style.display = 'block';
        }
      } catch (err) {
        if (btnSubmitForgotStep2) {
          btnSubmitForgotStep2.disabled = false;
          btnSubmitForgotStep2.textContent = 'Simpan Kata Sandi Baru ➔';
        }
        authError.textContent = 'Gagal menghubungi server.';
        authError.style.display = 'block';
      }
    });
  }

  btnLogout.addEventListener('click', async () => {
    const confirmed = await showConfirmDialog({
      title: 'Konfirmasi Keluar',
      message: 'Apakah Anda yakin ingin keluar dari akun VirtualClicker?',
      confirmText: 'Ya, Keluar Akun',
      cancelText: 'Batal',
      type: 'warning'
    });

    if (confirmed) {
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
      socket.emit('create_room', { authToken, campusRoomId: campusRoomIdParam }, async (response) => {
        if (response && response.success) {
          roomCode = response.room;
          secretToken = response.secretToken;
          if (response.annotations && typeof response.annotations === 'object') {
            annotationsBySlide = { ...response.annotations, ...annotationsBySlide };
          }
          roomCodeText.textContent = roomCode;
          console.log('[ROOM SECURE] Room:', roomCode, 'Owner:', response.owner);
          captureAndEmitSlidePreview();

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
        total: totalSlides,
        mode: presentationMode,
        slideKey: getActiveSlideKey()
      });
      captureAndEmitSlidePreview();
    });

    socket.on('request_slide_preview', () => {
      captureAndEmitSlidePreview();
    });

    socket.on('load_presentation', async (data) => {
      if (!data || !data.fileId) return;
      const fileType = (data.fileType || data.format || '').toLowerCase();
      const title = data.originalName || data.title || 'Presentasi';
      if (typeof window.openSavedAssignmentFile === 'function') {
        await window.openSavedAssignmentFile(data.fileId, fileType, title);
        captureAndEmitSlidePreview();
      }
    });

    socket.on('request_laptop_file_picker', () => {
      handleUserActivity();
      showLaptopPickerPrompt();
      if (pdfFileInput) {
        try {
          pdfFileInput.click();
        } catch (e) {
          // Browser mungkin memblokir file dialog tanpa klik langsung; banner di layar tetap muncul
        }
      }
    });

    // Saat Smartphone controller terputus
    socket.on('controller_disconnected', () => {
      statusDot.classList.remove('online');
      statusText.textContent = 'HP Terputus';
      showToast('⚠️ Smartphone terputus.');
    });

    // Navigasi Slide
    socket.on('slide_action', (data) => {
      if (data && data.fromAdmin) {
        showToast('👑 Slide digeser oleh Supervisor / Admin');
      }
      switch (data.action) {
        case 'next': nextSlide(); break;
        case 'prev': prevSlide(); break;
        case 'first': updateSlide(0); break;
        case 'last': updateSlide(totalSlides - 1); break;
        case 'blank': toggleBlank(); break;
        case 'unblank': blackScreen.classList.remove('active'); break;
        case 'subtitle_toggle':
          if (data.lang) setSubtitleLanguage(data.lang, false);
          setSubtitleEnabled(typeof data.enabled === 'boolean' ? data.enabled : !isSubtitleEnabled);
          break;
        case 'subtitle_lang':
          if (data.lang) setSubtitleLanguage(data.lang, true);
          break;
      }
    });

    // Supervisor Admin Bergabung Memantau Sesi
    socket.on('admin_joined_room', (data) => {
      showToast('👑 Supervisor / Dosen bergabung memantau sesi presentasi Anda!', 4500);
    });

    // Supervisor Admin Mengirim Reaksi / Masukan Langsung ke Layar Proyektor
    socket.on('admin_reaction', (data) => {
      if (!adminReactionBanner) return;
      clearTimeout(reactionBannerTimer);

      reactionMsg.textContent = data.message || 'Pesan dari supervisor.';
      if (data.type === 'applause') {
        reactionIcon.textContent = '👏';
      } else if (data.type === 'warning') {
        reactionIcon.textContent = '⏱️';
      } else if (data.type === 'question') {
        reactionIcon.textContent = '❓';
      } else if (data.type === 'thumbsup') {
        reactionIcon.textContent = '👍';
      } else {
        reactionIcon.textContent = '👑';
      }

      adminReactionBanner.style.display = 'block';
      adminReactionBanner.style.opacity = '1';

      reactionBannerTimer = setTimeout(() => {
        adminReactionBanner.style.opacity = '0';
        setTimeout(() => {
          adminReactionBanner.style.display = 'none';
        }, 500);
      }, 5500);
    });

    // Supervisor Admin Menggerakkan Pointer Laser Emas (Admin Crown Pointer)
    socket.on('admin_pointer_move', (data) => {
      if (typeof data.x === 'number' && typeof data.y === 'number') {
        adminPointer.x = Math.max(0, Math.min(1, data.x));
        adminPointer.y = Math.max(0, Math.min(1, data.y));
      }
      adminPointer.active = !!data.active;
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

    // Live Screen Annotation Listeners (Pena & Stabilo dari HP / Admin)
    socket.on('draw_start', (data) => {
      if (!data || !data.id) return;
      const slideKey = String(data.slideKey || getActiveSlideKey());
      if (!annotationsBySlide[slideKey]) annotationsBySlide[slideKey] = [];
      annotationsBySlide[slideKey].push(data);
    });

    socket.on('draw_move', (data) => {
      if (!data || !data.strokeId) return;
      const slideKey = String(data.slideKey || getActiveSlideKey());
      const list = annotationsBySlide[slideKey];
      if (!list) return;
      const stroke = list.find(s => s.id === data.strokeId);
      if (stroke && typeof data.x === 'number' && typeof data.y === 'number') {
        stroke.points.push({ x: data.x, y: data.y });
      }
    });

    socket.on('draw_end', () => {});

    socket.on('draw_undo', (data) => {
      const slideKey = String((data && data.slideKey) || getActiveSlideKey());
      const list = annotationsBySlide[slideKey];
      if (list && list.length > 0) list.pop();
    });

    socket.on('draw_clear', (data) => {
      const slideKey = String((data && data.slideKey) || getActiveSlideKey());
      annotationsBySlide[slideKey] = [];
    });
  }

  // Smooth Quadratic Bezier Ink Renderer
  function drawSmoothStrokes(targetCtx, width, height, strokes) {
    if (!strokes || strokes.length === 0) return;
    for (const stroke of strokes) {
      if (!stroke.points || stroke.points.length === 0) continue;
      targetCtx.save();
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      targetCtx.strokeStyle = stroke.color || '#ef4444';
      targetCtx.fillStyle = stroke.color || '#ef4444';
      targetCtx.globalAlpha = typeof stroke.alpha === 'number' ? stroke.alpha : 1;
      const strokePx = Math.max(2, (stroke.width || 0.0042) * width);
      targetCtx.lineWidth = strokePx;

      if (stroke.tool === 'pen') {
        targetCtx.shadowBlur = 4;
        targetCtx.shadowColor = stroke.color || '#ef4444';
      }

      const pts = stroke.points;
      if (pts.length === 1) {
        targetCtx.beginPath();
        targetCtx.arc(pts[0].x * width, pts[0].y * height, strokePx / 2, 0, Math.PI * 2);
        targetCtx.fill();
      } else {
        targetCtx.beginPath();
        targetCtx.moveTo(pts[0].x * width, pts[0].y * height);
        for (let i = 1; i < pts.length - 1; i++) {
          const cx = pts[i].x * width;
          const cy = pts[i].y * height;
          const nx = pts[i + 1].x * width;
          const ny = pts[i + 1].y * height;
          targetCtx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
        }
        const last = pts[pts.length - 1];
        targetCtx.lineTo(last.x * width, last.y * height);
        targetCtx.stroke();
      }
      targetCtx.restore();
    }
  }

  // ==========================================
  // Render Loop Canvas 60 FPS
  // ==========================================
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 0. Render Permanently Drawn Ink Annotations for Current Slide
    drawSmoothStrokes(ctx, canvas.width, canvas.height, annotationsBySlide[getActiveSlideKey()]);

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

    // Render Admin Gold Crown Laser Pointer (Jika Sedang Disorot oleh Admin)
    if (adminPointer.active) {
      const ax = adminPointer.x * canvas.width;
      const ay = adminPointer.y * canvas.height;

      ctx.save();
      // Glow Emas
      const glowGrad = ctx.createRadialGradient(ax, ay, 0, ax, ay, 28);
      glowGrad.addColorStop(0, 'rgba(251, 191, 36, 1)');
      glowGrad.addColorStop(0.4, 'rgba(245, 158, 11, 0.45)');
      glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(ax, ay, 28, 0, Math.PI * 2);
      ctx.fill();

      // Core Emas
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#fbbf24';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ax, ay, 5, 0, Math.PI * 2);
      ctx.fill();

      // Label Supervisor Admin
      ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
      ctx.font = 'bold 12px JetBrains Mono, monospace';
      ctx.fillText('👑 Admin', ax + 14, ay - 8);
      ctx.restore();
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
  const campusRoomIdParam = urlParams.get('roomId') || null;

  // ==========================================
  // EXPORT PNG (OFFSCREEN CANVAS) & MULTI-SLIDE PDF (@media print)
  // ==========================================
  function initHostExportControls() {
    if (!document.getElementById('host-export-print-style')) {
      const style = document.createElement('style');
      style.id = 'host-export-print-style';
      style.textContent = `
        #host-print-export-sheet {
          display: none;
        }
        @media print {
          @page {
            size: landscape;
            margin: 0.4cm;
          }
          body > *:not(#host-print-export-sheet) {
            display: none !important;
          }
          #host-print-export-sheet {
            display: block !important;
            width: 100%;
            background: #ffffff;
          }
          .host-print-slide-page {
            width: 100%;
            page-break-after: always;
            break-after: page;
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 0;
            padding: 0;
          }
          .host-print-slide-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          .host-print-slide-page img {
            width: 100%;
            max-height: 96vh;
            object-fit: contain;
            display: block;
            border-radius: 6px;
          }
        }
      `;
      document.head.appendChild(style);
    }

    let printSheet = document.getElementById('host-print-export-sheet');
    if (!printSheet) {
      printSheet = document.createElement('div');
      printSheet.id = 'host-print-export-sheet';
      document.body.appendChild(printSheet);
    }

    const hudActions = document.querySelector('#bottom-bar .hud-actions');
    if (hudActions && !document.getElementById('btn-export-png')) {
      const btnPng = document.createElement('button');
      btnPng.type = 'button';
      btnPng.className = 'btn-hud';
      btnPng.id = 'btn-export-png';
      btnPng.title = 'Export Slide Aktif + Anotasi (PNG)';
      btnPng.innerHTML = '<span>🖼️</span><span>Export PNG</span>';
      btnPng.addEventListener('click', exportActiveSlidePng);

      const btnPdf = document.createElement('button');
      btnPdf.type = 'button';
      btnPdf.className = 'btn-hud';
      btnPdf.id = 'btn-export-pdf';
      btnPdf.title = 'Export Semua Slide + Anotasi (PDF Cetak)';
      btnPdf.innerHTML = '<span>📄</span><span>Export PDF</span>';
      btnPdf.addEventListener('click', exportMultiSlidePdf);

      const fsBtn = document.getElementById('btn-fullscreen');
      if (fsBtn && fsBtn.parentElement === hudActions) {
        hudActions.insertBefore(btnPng, fsBtn);
        hudActions.insertBefore(btnPdf, fsBtn);
      } else {
        hudActions.appendChild(btnPng);
        hudActions.appendChild(btnPdf);
      }
    }
  }

  function wrapCanvasText(targetCtx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return y;
    let line = '';
    let linesDrawn = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (targetCtx.measureText(test).width > maxWidth && line) {
        targetCtx.fillText(line, x, y);
        y += lineHeight;
        linesDrawn++;
        line = words[i];
        if (maxLines && linesDrawn >= maxLines) {
          return y;
        }
      } else {
        line = test;
      }
    }
    if (line && (!maxLines || linesDrawn < maxLines)) {
      targetCtx.fillText(line, x, y);
      y += lineHeight;
    }
    return y;
  }

  function drawSlideDomToCanvas(targetCtx, w, h, slideEl, slideIndex, isDark) {
    targetCtx.save();
    targetCtx.fillStyle = isDark ? '#141812' : '#FBF9F5';
    targetCtx.fillRect(0, 0, w, h);

    // Subtle decorative frame
    targetCtx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(74,82,64,0.16)';
    targetCtx.lineWidth = 2;
    targetCtx.strokeRect(36, 36, w - 72, h - 72);

    const badge = slideEl ? slideEl.querySelector('.slide-badge') : null;
    const h1 = slideEl ? slideEl.querySelector('h1') : null;
    const h2 = slideEl ? slideEl.querySelector('h2') : null;
    const h3 = slideEl ? slideEl.querySelector('h3') : null;
    const paragraphs = slideEl ? Array.from(slideEl.querySelectorAll('p, li')) : [];

    let cursorY = 120;
    targetCtx.textAlign = 'center';

    if (badge && badge.textContent.trim()) {
      targetCtx.fillStyle = isDark ? '#38bdf8' : '#4A5240';
      targetCtx.font = '700 22px system-ui, -apple-system, sans-serif';
      targetCtx.fillText(badge.textContent.trim(), w / 2, cursorY);
      cursorY += 56;
    }

    const headingText = (h1 && h1.textContent.trim()) || (h2 && h2.textContent.trim()) || `Slide ${slideIndex + 1}`;
    targetCtx.fillStyle = isDark ? '#f4f1ea' : '#272C21';
    targetCtx.font = '800 54px system-ui, -apple-system, sans-serif';
    cursorY = wrapCanvasText(targetCtx, headingText, w / 2, cursorY, w - 220, 66, 3);
    cursorY += 16;

    if (h3 && h3.textContent.trim()) {
      targetCtx.fillStyle = isDark ? '#cbd5e1' : '#6B7462';
      targetCtx.font = '600 30px system-ui, -apple-system, sans-serif';
      cursorY = wrapCanvasText(targetCtx, h3.textContent.trim(), w / 2, cursorY, w - 260, 42, 3);
      cursorY += 20;
    }

    targetCtx.fillStyle = isDark ? '#e2e8f0' : '#3a4133';
    targetCtx.font = '500 26px system-ui, -apple-system, sans-serif';
    for (const p of paragraphs.slice(0, 8)) {
      const txt = p.textContent.trim();
      if (!txt) continue;
      if (cursorY > h - 110) break;
      cursorY = wrapCanvasText(targetCtx, txt, w / 2, cursorY, w - 260, 36, 3);
      cursorY += 10;
    }

    targetCtx.fillStyle = isDark ? 'rgba(255,255,255,0.45)' : 'rgba(74,82,64,0.55)';
    targetCtx.font = '600 18px system-ui, -apple-system, sans-serif';
    targetCtx.textAlign = 'right';
    targetCtx.fillText(`VirtualClicker • Slide ${slideIndex + 1} / ${totalSlides}`, w - 56, h - 54);
    targetCtx.restore();
  }

  async function fetchMergedAnnotationsFromServer() {
    const merged = { ...annotationsBySlide };
    const targetId = campusRoomIdParam || roomCode;
    if (!targetId || !authToken) return merged;
    try {
      const resp = await fetch(`/api/rooms/${encodeURIComponent(targetId)}/export-annotated`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (!resp.ok) return merged;
      const json = await resp.json();
      if (json && json.success && json.data && json.data.annotationsBySlide) {
        for (const [k, strokes] of Object.entries(json.data.annotationsBySlide)) {
          if (!merged[k] || merged[k].length === 0) {
            merged[k] = strokes;
          }
        }
      }
    } catch (e) {}
    return merged;
  }

  async function renderHostSlideWithAnnotations(slideIdx, mergedAnnotations, outW = 1600) {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const aspect = Math.max(1.2, Math.min(2.2, vw / vh));
    const outH = Math.round(outW / aspect);

    const offscreen = document.createElement('canvas');
    offscreen.width = outW;
    offscreen.height = outH;
    const octx = offscreen.getContext('2d');

    if (presentationMode === 'pdf' && pdfDoc) {
      octx.fillStyle = '#FBF9F5';
      octx.fillRect(0, 0, outW, outH);
      const pageNum = Math.max(1, Math.min(pdfDoc.numPages, slideIdx + 1));
      const page = await pdfDoc.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      const fitScale = Math.min((outW * 0.94) / baseVp.width, (outH * 0.94) / baseVp.height);
      const vp = page.getViewport({ scale: Math.max(1, fitScale) });
      const tmp = document.createElement('canvas');
      tmp.width = Math.round(vp.width);
      tmp.height = Math.round(vp.height);
      await page.render({ canvasContext: tmp.getContext('2d'), viewport: vp }).promise;
      octx.drawImage(tmp, (outW - tmp.width) / 2, (outH - tmp.height) / 2, tmp.width, tmp.height);
    } else if ((presentationMode === 'default' || presentationMode === 'pptx') && slidesDeck) {
      const slideEl = slidesDeck.querySelectorAll('.slide')[slideIdx] || null;
      drawSlideDomToCanvas(octx, outW, outH, slideEl, slideIdx, presentationMode === 'pptx');
    } else if (presentationMode === 'docx' && docxWrapper) {
      drawSlideDomToCanvas(octx, outW, outH, docxWrapper, slideIdx, false);
    } else if (presentationMode === 'xlsx' && xlsxTableWrapper) {
      drawSlideDomToCanvas(octx, outW, outH, xlsxTableWrapper, slideIdx, false);
    } else {
      drawSlideDomToCanvas(octx, outW, outH, null, slideIdx, false);
    }

    const slideKey = `${presentationMode}:${slideIdx}`;
    const strokes = (mergedAnnotations && (mergedAnnotations[slideKey] || mergedAnnotations[String(slideIdx)])) || [];
    if (strokes.length > 0) {
      drawSmoothStrokes(octx, outW, outH, strokes);
    }

    return offscreen;
  }

  async function exportActiveSlidePng() {
    try {
      showToast('🖼️ Merender slide & anotasi menjadi PNG...');
      const merged = await fetchMergedAnnotationsFromServer();
      const offscreen = await renderHostSlideWithAnnotations(currentSlideIndex, merged, 1920);
      const dataUrl = offscreen.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `VirtualClicker-${roomCode || 'Host'}-Slide-${currentSlideIndex + 1}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast(`✅ Slide ${currentSlideIndex + 1} berhasil diexport ke PNG!`);
    } catch (err) {
      console.error('Export PNG failed:', err);
      showToast('❌ Gagal mengekspor slide ke PNG.');
    }
  }

  async function exportMultiSlidePdf() {
    const printSheet = document.getElementById('host-print-export-sheet');
    if (!printSheet) return;
    try {
      const count = Math.max(1, totalSlides || (pdfDoc ? pdfDoc.numPages : 1));
      showToast(`📄 Menyiapkan ${count} slide untuk Export PDF...`);
      const merged = await fetchMergedAnnotationsFromServer();
      printSheet.innerHTML = '';

      for (let i = 0; i < count; i++) {
        const offscreen = await renderHostSlideWithAnnotations(i, merged, 1600);
        const pageDiv = document.createElement('div');
        pageDiv.className = 'host-print-slide-page';
        const img = document.createElement('img');
        img.src = offscreen.toDataURL('image/jpeg', 0.92);
        img.alt = `Slide ${i + 1}`;
        pageDiv.appendChild(img);
        printSheet.appendChild(pageDiv);
      }

      const cleanup = () => {
        printSheet.innerHTML = '';
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      setTimeout(() => window.print(), 120);
    } catch (err) {
      console.error('Export PDF failed:', err);
      showToast('❌ Gagal menyiapkan cetak PDF multi-slide.');
    }
  }

  initHostExportControls();

  // ==========================================
  // LIVE SUBTITLE (WEB SPEECH API: id-ID / en-US)
  // ==========================================
  const btnToggleSubtitle = document.getElementById('btn-toggle-subtitle');
  const subtitleOverlayBar = document.getElementById('subtitle-overlay-bar');
  const subtitleStatusLabel = document.getElementById('subtitle-status-label');
  const subtitleTextEl = document.getElementById('subtitle-text');
  const btnSubtitleLang = document.getElementById('btn-subtitle-lang');
  const btnSubtitleClose = document.getElementById('btn-subtitle-close');
  const subtitleSizeBtns = document.querySelectorAll('.subtitle-size-btn[data-sub-size]');

  let isSubtitleEnabled = false;
  let subtitleLang = localStorage.getItem('vc_subtitle_lang') === 'en-US' ? 'en-US' : 'id-ID';
  let subtitleSize = ['sm', 'md', 'lg'].includes(localStorage.getItem('vc_subtitle_size'))
    ? localStorage.getItem('vc_subtitle_size')
    : 'md';
  let speechRecognition = null;
  let subtitleFinalBuffer = '';
  let subtitleRestartTimer = null;

  function applySubtitleSize(size) {
    const clean = ['sm', 'md', 'lg'].includes(size) ? size : 'md';
    subtitleSize = clean;
    try { localStorage.setItem('vc_subtitle_size', clean); } catch (e) {}
    if (subtitleOverlayBar) {
      subtitleOverlayBar.setAttribute('data-size', clean);
    }
    subtitleSizeBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.subSize === clean);
    });
  }

  function trimToTrailingSubtitleWindow(text, maxChars = 175) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxChars) return clean;
    const sliced = clean.slice(-maxChars);
    const firstSpace = sliced.indexOf(' ');
    return firstSpace > 0 ? sliced.slice(firstSpace + 1) : sliced;
  }

  function stopSpeechRecognitionInstance() {
    clearTimeout(subtitleRestartTimer);
    subtitleRestartTimer = null;
    if (speechRecognition) {
      const rec = speechRecognition;
      speechRecognition = null;
      try { rec.onend = null; } catch (e) {}
      try { rec.onerror = null; } catch (e) {}
      try { rec.onresult = null; } catch (e) {}
      try { rec.stop(); } catch (e) {}
    }
  }

  function startSpeechRecognition() {
    stopSpeechRecognitionInstance();
    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      if (subtitleOverlayBar) {
        subtitleOverlayBar.classList.remove('hidden', 'is-listening', 'is-error');
        subtitleOverlayBar.classList.add('is-unsupported');
      }
      if (subtitleStatusLabel) subtitleStatusLabel.textContent = 'Web Speech Tidak Didukung';
      if (subtitleTextEl) {
        subtitleTextEl.textContent = 'Browser ini belum mendukung Web Speech API (SpeechRecognition). Gunakan Chrome atau Edge terbaru untuk mengaktifkan Live Subtitle.';
      }
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = subtitleLang;
      speechRecognition = recognition;

      if (subtitleOverlayBar) {
        subtitleOverlayBar.classList.remove('hidden', 'is-unsupported', 'is-error');
        subtitleOverlayBar.classList.add('is-listening');
      }
      if (subtitleStatusLabel) subtitleStatusLabel.textContent = `Live • ${subtitleLang}`;
      if (subtitleTextEl && !subtitleFinalBuffer) {
        subtitleTextEl.textContent = subtitleLang === 'en-US'
          ? 'Listening for speaker audio...'
          : 'Mendengarkan suara pembicara...';
      }

      recognition.onstart = () => {
        if (!isSubtitleEnabled || speechRecognition !== recognition) return;
        if (subtitleOverlayBar) {
          subtitleOverlayBar.classList.remove('is-error', 'is-unsupported');
          subtitleOverlayBar.classList.add('is-listening');
        }
        if (subtitleStatusLabel) subtitleStatusLabel.textContent = `Live • ${subtitleLang}`;
      };

      recognition.onresult = (event) => {
        if (!isSubtitleEnabled || speechRecognition !== recognition) return;
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = (event.results[i][0] && event.results[i][0].transcript) || '';
          if (event.results[i].isFinal) {
            subtitleFinalBuffer = trimToTrailingSubtitleWindow(`${subtitleFinalBuffer} ${transcript}`, 240);
          } else {
            interim += ` ${transcript}`;
          }
        }
        const combined = trimToTrailingSubtitleWindow(`${subtitleFinalBuffer} ${interim}`, 175);
        if (combined && subtitleTextEl) {
          subtitleTextEl.textContent = combined;
        }
      };

      recognition.onerror = (event) => {
        if (speechRecognition !== recognition) return;
        const errCode = event && event.error;
        if (errCode === 'no-speech' || errCode === 'aborted') return;

        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          isSubtitleEnabled = false;
          stopSpeechRecognitionInstance();
          if (btnToggleSubtitle) btnToggleSubtitle.classList.remove('active');
          if (subtitleOverlayBar) {
            subtitleOverlayBar.classList.remove('is-listening');
            subtitleOverlayBar.classList.add('is-error');
          }
          if (subtitleStatusLabel) subtitleStatusLabel.textContent = 'Izin Mikrofon Ditolak';
          if (subtitleTextEl) {
            subtitleTextEl.textContent = 'Akses mikrofon ditolak oleh browser. Izinkan mikrofon lalu nyalakan ulang Live Subtitle.';
          }
        } else if (errCode === 'audio-capture') {
          if (subtitleOverlayBar) {
            subtitleOverlayBar.classList.remove('is-listening');
            subtitleOverlayBar.classList.add('is-error');
          }
          if (subtitleStatusLabel) subtitleStatusLabel.textContent = 'Mikrofon Tidak Terdeteksi';
          if (subtitleTextEl) {
            subtitleTextEl.textContent = 'Mikrofon tidak ditemukan atau sedang digunakan aplikasi lain.';
          }
        }
      };

      recognition.onend = () => {
        if (speechRecognition !== recognition) return;
        speechRecognition = null;
        if (isSubtitleEnabled) {
          clearTimeout(subtitleRestartTimer);
          subtitleRestartTimer = setTimeout(() => {
            if (isSubtitleEnabled) startSpeechRecognition();
          }, 250);
        }
      };

      recognition.start();
    } catch (err) {
      if (subtitleOverlayBar) {
        subtitleOverlayBar.classList.remove('hidden', 'is-listening');
        subtitleOverlayBar.classList.add('is-error');
      }
      if (subtitleStatusLabel) subtitleStatusLabel.textContent = 'Gagal Memulai Subtitle';
      if (subtitleTextEl) {
        subtitleTextEl.textContent = 'Tidak dapat memulai pengenalan suara pada sesi ini.';
      }
    }
  }

  function setSubtitleLanguage(lang, restartIfActive = true) {
    subtitleLang = lang === 'en-US' ? 'en-US' : 'id-ID';
    try { localStorage.setItem('vc_subtitle_lang', subtitleLang); } catch (e) {}
    if (btnSubtitleLang) {
      btnSubtitleLang.textContent = subtitleLang === 'en-US' ? '🇺🇸 en-US' : '🇮🇩 id-ID';
    }
    if (isSubtitleEnabled && restartIfActive) {
      subtitleFinalBuffer = '';
      startSpeechRecognition();
    }
  }

  function setSubtitleEnabled(enabled) {
    isSubtitleEnabled = Boolean(enabled);
    if (btnToggleSubtitle) {
      btnToggleSubtitle.classList.toggle('active', isSubtitleEnabled);
    }

    if (isSubtitleEnabled) {
      subtitleFinalBuffer = '';
      startSpeechRecognition();
      showToast(`🎙️ Live Subtitle Aktif (${subtitleLang})`);
    } else {
      stopSpeechRecognitionInstance();
      if (subtitleOverlayBar) {
        subtitleOverlayBar.classList.add('hidden');
        subtitleOverlayBar.classList.remove('is-listening', 'is-error', 'is-unsupported');
      }
      showToast('🎙️ Live Subtitle Dimatikan');
    }
  }

  applySubtitleSize(subtitleSize);
  setSubtitleLanguage(subtitleLang, false);

  if (btnToggleSubtitle) {
    btnToggleSubtitle.addEventListener('click', () => {
      setSubtitleEnabled(!isSubtitleEnabled);
    });
  }

  if (btnSubtitleClose) {
    btnSubtitleClose.addEventListener('click', () => {
      setSubtitleEnabled(false);
    });
  }

  if (btnSubtitleLang) {
    btnSubtitleLang.addEventListener('click', () => {
      setSubtitleLanguage(subtitleLang === 'id-ID' ? 'en-US' : 'id-ID', true);
    });
  }

  subtitleSizeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      applySubtitleSize(btn.dataset.subSize);
    });
  });

  // 1. Jika URL berasal dari Scan QR atau parameter controller, langsung ke Remote HP!
  if (roomParam || tokenParam || roleParam === 'controller') {
    window.location.href = 'controller.html' + window.location.search;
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
      window.location.href = 'controller.html';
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
