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
  const btnMyFiles = document.getElementById('btn-my-files');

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
  btnOpenPdf.addEventListener('click', () => {
    pdfFileInput.click();
  });

  pdfFileInput.addEventListener('change', (e) => {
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
        loadPdfData(new Uint8Array(buffer), originalName, fileId);
      } else if (fileType === 'docx') {
        loadDocxData(buffer, originalName, fileId);
      } else if (fileType === 'xlsx') {
        loadXlsxData(buffer, originalName, fileId);
      } else if (fileType === 'pptx') {
        loadPptxData(buffer, originalName, fileId);
      } else {
        showToast('Format berkas tidak dikenali.');
      }
    } catch (err) {
      showToast('❌ Gagal memuat berkas dari server: ' + err.message);
    }
  };

  // Hapus Berkas Tugas
  window.deleteSavedAssignmentFile = async function(fileId) {
    if (confirm('Yakin ingin menghapus berkas tugas ini?')) {
      try {
        const res = await fetch(`/api/files/${fileId}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const data = await res.json();
        if (data.success) {
          showToast('Berkas berhasil dihapus.');
          await loadMyFiles();
        } else {
          showToast('Gagal menghapus berkas.');
        }
      } catch (err) {
        showToast('Koneksi server gagal.');
      }
    }
  };

  function escapeHtml(text) {
    if (!text) return '';
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return text.toString().replace(/[&<>"']/g, m => map[m]);
  }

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
      if (data && data.fromAdmin) {
        showToast('👑 Slide digeser oleh Supervisor / Admin (TRICKSTER)');
      }
      switch (data.action) {
        case 'next': nextSlide(); break;
        case 'prev': prevSlide(); break;
        case 'first': updateSlide(0); break;
        case 'last': updateSlide(totalSlides - 1); break;
        case 'blank': toggleBlank(); break;
        case 'unblank': blackScreen.classList.remove('active'); break;
      }
    });

    // Supervisor Admin Bergabung Memantau Sesi
    socket.on('admin_joined_room', (data) => {
      showToast('👑 Supervisor / Dosen (TRICKSTER) bergabung memantau sesi presentasi Anda!', 4500);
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
      ctx.fillText('👑 Admin (TRICKSTER)', ax + 14, ay - 8);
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
