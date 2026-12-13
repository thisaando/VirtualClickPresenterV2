// Smartphone Controller Logic - VirtualClicker
document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const roomBadge = document.getElementById('room-badge');
  const socketDot = document.getElementById('socket-dot');
  const socketStatus = document.getElementById('socket-status');
  const alertBanner = document.getElementById('alert-banner');
  const btnRequestPermission = document.getElementById('btn-request-permission');
  
  // Timer Elements
  const timerSection = document.getElementById('timer-section');
  const timerStatusBadge = document.getElementById('timer-status-badge');
  const timerDisplay = document.getElementById('timer-display');
  const timerProgress = document.getElementById('timer-progress');
  const timerTargetMinutesInput = document.getElementById('timer-target-minutes');
  const btnTimerToggle = document.getElementById('btn-timer-toggle');
  const btnTimerReset = document.getElementById('btn-timer-reset');
  const timerPresetBtns = document.querySelectorAll('[data-time]');

  // Private Speaker Notes Elements
  const speakerNotesPanel = document.getElementById('speaker-notes-panel');
  const notesSlideLabel = document.getElementById('notes-slide-label');
  const notesSaveStatus = document.getElementById('notes-save-status');
  const btnToggleNotes = document.getElementById('btn-toggle-notes');
  const speakerNotesInput = document.getElementById('speaker-notes-input');

  // Mode Tabs
  const tabGyro = document.getElementById('tab-gyro');
  const tabTrackpad = document.getElementById('tab-trackpad');
  const panelGyro = document.getElementById('panel-gyro');
  const panelTrackpad = document.getElementById('panel-trackpad');

  // Gyro Controls
  const airAimButton = document.getElementById('air-aim-button');
  const btnRecenter = document.getElementById('btn-recenter');
  const btnToggleLaserLock = document.getElementById('btn-toggle-laser-lock');
  const laserLockIcon = document.getElementById('laser-lock-icon');
  const laserLockText = document.getElementById('laser-lock-text');
  const gyroStatusBadge = document.getElementById('gyro-status-badge');
  const gyroReadout = document.getElementById('gyro-readout');
  const btnEnableSensorAction = document.getElementById('btn-enable-sensor-action');
  const httpSensorNotice = document.getElementById('http-sensor-notice');

  // Trackpad & Live Slide Mirror Controls
  const controllerApp = document.getElementById('controller-app');
  const trackpadArea = document.getElementById('trackpad-area');
  const trackpadIndicator = document.getElementById('trackpad-indicator');
  const trackpadHint = document.getElementById('trackpad-hint');
  const slideMirrorStage = document.getElementById('slide-mirror-stage');
  const slideZoomViewport = document.getElementById('slide-zoom-viewport');
  const phoneSlideImg = document.getElementById('phone-slide-img');
  const phoneSlideHtmlHost = document.getElementById('phone-slide-html-host');
  const phoneSlideHtmlInner = document.getElementById('phone-slide-html-inner');
  const phoneSlideBlankOverlay = document.getElementById('phone-slide-blank-overlay');
  const phoneAnnoCanvas = document.getElementById('phone-anno-canvas');
  const phoneAnnoCtx = phoneAnnoCanvas ? phoneAnnoCanvas.getContext('2d') : null;
  const phoneLaserDot = document.getElementById('phone-laser-dot');
  const phoneSlideBadge = document.getElementById('phone-slide-badge');
  const btnZoomOut = document.getElementById('btn-zoom-out');
  const btnZoomReset = document.getElementById('btn-zoom-reset');
  const btnZoomIn = document.getElementById('btn-zoom-in');
  const btnTogglePanMode = document.getElementById('btn-toggle-pan-mode');
  const btnToggleTouchMode = document.getElementById('btn-toggle-touch-mode');
  const btnExpandSlideMirror = document.getElementById('btn-expand-slide-mirror');
  const btnRefreshMirror = document.getElementById('btn-refresh-mirror');
  const gyroMiniPreview = document.getElementById('gyro-mini-preview');
  const gyroMiniImg = document.getElementById('gyro-mini-img');
  const gyroMiniHtml = document.getElementById('gyro-mini-html');
  const gyroMiniDot = document.getElementById('gyro-mini-dot');
  const gyroMiniLabel = document.getElementById('gyro-mini-label');
  const aimText = document.getElementById('aim-text');
  const aimHint = document.getElementById('aim-hint');

  // Annotation Toolbar Elements
  const annoToolBtns = document.querySelectorAll('.btn-anno-tool');
  const colorSwatches = document.querySelectorAll('.color-swatch');
  const btnAnnoUndo = document.getElementById('btn-anno-undo');
  const btnAnnoClear = document.getElementById('btn-anno-clear');

  // Slide & Quick Action Buttons
  const btnSlidePrev = document.getElementById('btn-slide-prev');
  const btnSlideNext = document.getElementById('btn-slide-next');
  const btnActionBlank = document.getElementById('btn-action-blank');
  const btnActionSpotlight = document.getElementById('btn-action-spotlight');
  const btnActionPing = document.getElementById('btn-action-ping');
  const btnActionColor = document.getElementById('btn-action-color');
  const colorPreviewDot = document.getElementById('color-preview-dot');
  const btnActionCloudFiles = document.getElementById('btn-action-cloud-files');
  const btnActionSubtitle = document.getElementById('btn-action-subtitle');
  const btnActionSubtitleLang = document.getElementById('btn-action-subtitle-lang');
  const subtitleLangBadge = document.getElementById('subtitle-lang-badge');
  const cloudFilesDrawer = document.getElementById('cloud-files-drawer');
  const cloudDrawerTitle = document.getElementById('cloud-drawer-title');
  const btnBackFileOptions = document.getElementById('btn-back-file-options');
  const btnCloseCloudFiles = document.getElementById('btn-close-cloud-files');
  const btnRefreshCloudFiles = document.getElementById('btn-refresh-cloud-files');
  const cloudDrawerStatus = document.getElementById('cloud-drawer-status');
  const fileSourceOptions = document.getElementById('file-source-options');
  const btnOptCloudFiles = document.getElementById('btn-opt-cloud-files');
  const btnOptLaptopFiles = document.getElementById('btn-opt-laptop-files');
  const cloudFilesList = document.getElementById('cloud-files-list');

  // Join Modal
  const modalJoin = document.getElementById('modal-join');
  const inputRoom = document.getElementById('input-room');
  const btnSubmitJoin = document.getElementById('btn-submit-join');

  // State
  let currentRoom = '';
  let currentMode = 'gyro'; // 'gyro' or 'trackpad'
  let isLaserActive = false;
  let isLaserLockedOn = false;
  let spotlightActive = false;

  // Live Annotation & Slide Mirror State
  let activeTool = 'laser'; // 'laser' | 'pen' | 'highlighter'
  let activeInkColor = '#ef4444';
  let activeStrokeId = null;
  let isDrawingNow = false;
  let isTrackpadMouseDown = false;
  let currentSlideKey = 'default:0';
  let annotationsBySlide = {};
  let speakerNotesBySlide = {};
  let speakerNotesDebounceTimer = null;
  let lastSyncedNotesSlideKey = 'default:0';
  let lastSlidePreview = null;
  let touchInputMode = 'direct'; // 'direct' (presisi sentuh slide) | 'relative' (trackpad geser)
  let isMirrorExpanded = false;
  let zoomScale = 1;
  let panX = 0;
  let panY = 0;
  let isPanMode = false;
  let pinchState = null;
  let panDragLast = { x: 0, y: 0 };
  let isPanDraggingMouse = false;
  let lastStrokeStartedAt = 0;
  
  // Normalized pointer coordinates [0.0 - 1.0]
  let pointerCoords = { x: 0.5, y: 0.5 };
  
  // Gyro calibration baseline (sudut referensi ujung kamera HP)
  let gyroCenter = { alpha: null, beta: 45, gamma: 0, set: false };
  const gyroSensitivities = [1.0, 1.5, 2.2];
  let gyroSensIndex = 1; // default 1.5x
  let gyroSensitivity = gyroSensitivities[gyroSensIndex];
  let hasReceivedGyroData = false;

  const btnToggleSensitivity = document.getElementById('btn-toggle-sensitivity');
  const sensLabel = document.getElementById('sens-label');

  // Trackpad tracking
  let trackpadLastTouch = { x: 0, y: 0, startTime: 0 };
  let trackpadSensitivity = 0.0035;

  // Colors
  const colors = [
    { name: 'Neon Blue', hex: '#00f0ff', glow: 'rgba(0, 240, 255, 0.85)' },
    { name: 'Red Laser', hex: '#ef4444', glow: 'rgba(239, 68, 68, 0.85)' },
    { name: 'Green Neon', hex: '#10b981', glow: 'rgba(16, 185, 129, 0.85)' },
    { name: 'Gold Neon', hex: '#f59e0b', glow: 'rgba(245, 158, 11, 0.85)' }
  ];
  let colorIndex = 0;

  // Haptic Feedback Engine
  function triggerHaptic(pattern = 30) {
    if ('vibrate' in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch (err) {
        // Abaikan jika browser membatasi haptic
      }
    }
  }

  // Socket.io Connection
  const socket = io();

  // Extract Room and Security Token from URL query
  const urlParams = new URLSearchParams(window.location.search);
  const roomParam = urlParams.get('room');
  let currentToken = urlParams.get('token') || '';

  if (roomParam) {
    currentRoom = roomParam.toUpperCase().trim();
    roomBadge.textContent = currentRoom;
  } else {
    modalJoin.classList.remove('hidden');
  }

  // Join Room Event
  btnSubmitJoin.addEventListener('click', () => {
    const val = inputRoom.value.trim().toUpperCase();
    if (val.length >= 3) {
      currentRoom = val;
      roomBadge.textContent = currentRoom;
      modalJoin.classList.add('hidden');
      joinRoom(currentRoom, currentToken);
    }
  });

  function joinRoom(room, token) {
    socket.emit('join_room', { room, token }, (res) => {
      if (res && res.success) {
        socketDot.classList.add('connected');
        socketStatus.textContent = '🔒 Terkunci Aman';
        if (res.token) currentToken = res.token;
        if (res.slideKey) currentSlideKey = String(res.slideKey);
        if (res.annotations && typeof res.annotations === 'object') {
          annotationsBySlide = res.annotations;
        }
        syncSpeakerNotesUI(
          currentSlideKey,
          `Slide ${(typeof res.currentSlide === 'number' ? res.currentSlide : 0) + 1}`,
          undefined,
          res.speakerNotes
        );
        if (res.lastSlidePreview) {
          applySlidePreview(res.lastSlidePreview);
        } else {
          socket.emit('request_slide_preview');
        }
        triggerHaptic([30, 50, 30]);
      } else {
        showAlertDialog({
          title: 'Koneksi Gagal',
          message: res ? res.message : 'Gagal menghubungkan ke ruangan presentasi.',
          type: 'danger'
        });
        modalJoin.classList.remove('hidden');
      }
    });
  }

  // ==========================================
  // LIVE SLIDE MIRROR & PHONE ANNOTATION RENDERER
  // ==========================================
  function clampPan(nx, ny, scaleVal) {
    if (!slideMirrorStage || scaleVal <= 1) {
      return { x: 0, y: 0 };
    }
    const stageRect = slideMirrorStage.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0) {
      return { x: 0, y: 0 };
    }
    const minX = stageRect.width * (1 - scaleVal);
    const minY = stageRect.height * (1 - scaleVal);
    return {
      x: Math.max(minX, Math.min(0, nx)),
      y: Math.max(minY, Math.min(0, ny))
    };
  }

  function applyZoomTransform() {
    const clamped = clampPan(panX, panY, zoomScale);
    panX = clamped.x;
    panY = clamped.y;

    if (slideZoomViewport) {
      slideZoomViewport.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomScale})`;
      slideZoomViewport.style.setProperty('--inv-scale', String(1 / zoomScale));
    }
    if (btnZoomReset) {
      const label = Number.isInteger(zoomScale) ? `${zoomScale}x` : `${zoomScale.toFixed(1)}x`;
      btnZoomReset.textContent = label;
      btnZoomReset.classList.toggle('active', zoomScale > 1);
    }
    if (trackpadArea) {
      trackpadArea.classList.toggle('pan-mode', isPanMode);
    }
    if (btnTogglePanMode) {
      btnTogglePanMode.classList.toggle('active', isPanMode);
    }
  }

  function resetZoomAndPan() {
    zoomScale = 1;
    panX = 0;
    panY = 0;
    applyZoomTransform();
  }

  function setZoomAtPoint(targetScale, focalClientX = null, focalClientY = null) {
    const nextScale = Math.max(1, Math.min(4, Math.round(targetScale * 100) / 100));
    if (!slideMirrorStage) {
      zoomScale = nextScale;
      applyZoomTransform();
      return;
    }

    const stageRect = slideMirrorStage.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0) {
      zoomScale = nextScale;
      applyZoomTransform();
      return;
    }

    const fx = focalClientX !== null ? (focalClientX - stageRect.left) : (stageRect.width * 0.5);
    const fy = focalClientY !== null ? (focalClientY - stageRect.top) : (stageRect.height * 0.5);

    const contentX = (fx - panX) / zoomScale;
    const contentY = (fy - panY) / zoomScale;

    zoomScale = nextScale;
    panX = fx - contentX * zoomScale;
    panY = fy - contentY * zoomScale;
    applyZoomTransform();
  }

  function setPanMode(enabled) {
    isPanMode = !!enabled;
    if (isPanMode && isDrawingNow) {
      endStroke();
    }
    applyZoomTransform();
  }

  function updatePhoneLaserDot() {
    const px = `${(pointerCoords.x * 100).toFixed(2)}%`;
    const py = `${(pointerCoords.y * 100).toFixed(2)}%`;
    if (phoneLaserDot) {
      phoneLaserDot.style.left = px;
      phoneLaserDot.style.top = py;
      phoneLaserDot.classList.toggle('active', isLaserActive || isLaserLockedOn);
    }
    if (gyroMiniDot) {
      gyroMiniDot.style.left = px;
      gyroMiniDot.style.top = py;
    }
  }

  function resizePhoneAnnoCanvas() {
    if (!slideMirrorStage || !phoneAnnoCanvas) return;
    const rect = slideMirrorStage.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 2));
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (phoneAnnoCanvas.width !== w || phoneAnnoCanvas.height !== h) {
        phoneAnnoCanvas.width = w;
        phoneAnnoCanvas.height = h;
      }
    }
    applyZoomTransform();
    rescaleHtmlPreview();
    renderPhoneAnnotations();
  }

  function rescaleHtmlPreview() {
    if (!slideMirrorStage || !phoneSlideHtmlInner || !lastSlidePreview) return;
    if (phoneSlideHtmlHost && phoneSlideHtmlHost.classList.contains('hidden')) return;
    const rect = slideMirrorStage.getBoundingClientRect();
    if (rect.width <= 0) return;
    const hostW = lastSlidePreview.hostWidth || 1280;
    const hostH = lastSlidePreview.hostHeight || 720;
    const scale = rect.width / hostW;
    phoneSlideHtmlInner.style.width = `${hostW}px`;
    phoneSlideHtmlInner.style.height = `${hostH}px`;
    phoneSlideHtmlInner.style.transform = `scale(${scale})`;
  }

  function renderPhoneAnnotations() {
    if (!phoneAnnoCtx || !phoneAnnoCanvas) return;
    const w = phoneAnnoCanvas.width;
    const h = phoneAnnoCanvas.height;
    phoneAnnoCtx.clearRect(0, 0, w, h);

    const strokes = annotationsBySlide[currentSlideKey];
    if (!Array.isArray(strokes) || strokes.length === 0) return;

    for (const stroke of strokes) {
      const pts = stroke.points;
      if (!pts || pts.length === 0) continue;

      phoneAnnoCtx.save();
      phoneAnnoCtx.lineCap = 'round';
      phoneAnnoCtx.lineJoin = 'round';
      phoneAnnoCtx.strokeStyle = stroke.color || '#ef4444';
      phoneAnnoCtx.globalAlpha = typeof stroke.alpha === 'number' ? stroke.alpha : (stroke.tool === 'highlighter' ? 0.36 : 1);
      const normWidth = typeof stroke.width === 'number' ? stroke.width : (stroke.tool === 'highlighter' ? 0.022 : 0.0042);
      phoneAnnoCtx.lineWidth = Math.max(1.5, normWidth * w);

      phoneAnnoCtx.beginPath();
      if (pts.length === 1) {
        phoneAnnoCtx.arc(pts[0].x * w, pts[0].y * h, phoneAnnoCtx.lineWidth * 0.5, 0, Math.PI * 2);
        phoneAnnoCtx.fillStyle = phoneAnnoCtx.strokeStyle;
        phoneAnnoCtx.fill();
      } else {
        phoneAnnoCtx.moveTo(pts[0].x * w, pts[0].y * h);
        for (let i = 1; i < pts.length - 1; i++) {
          const midX = ((pts[i].x + pts[i + 1].x) * 0.5) * w;
          const midY = ((pts[i].y + pts[i + 1].y) * 0.5) * h;
          phoneAnnoCtx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, midX, midY);
        }
        const last = pts[pts.length - 1];
        phoneAnnoCtx.lineTo(last.x * w, last.y * h);
        phoneAnnoCtx.stroke();
      }
      phoneAnnoCtx.restore();
    }
  }

  function setNotesStatus(text, stateClass = '') {
    if (!notesSaveStatus) return;
    notesSaveStatus.textContent = text;
    notesSaveStatus.className = 'notes-save-status' + (stateClass ? ` ${stateClass}` : '');
  }

  function emitSaveSpeakerNote(slideKey, noteText) {
    if (!currentRoom || !currentToken || !slideKey) {
      setNotesStatus('Belum terhubung', '');
      return;
    }
    setNotesStatus('Menyimpan...', 'saving');
    socket.emit('save_speaker_note', {
      roomCode: currentRoom,
      token: currentToken,
      slideKey,
      note: noteText
    }, (ack) => {
      if (ack && ack.success) {
        const confirmedKey = ack.slideKey || slideKey;
        if (typeof ack.note === 'string') {
          speakerNotesBySlide[confirmedKey] = ack.note;
        }
        if (!speakerNotesDebounceTimer) {
          setNotesStatus('Tersimpan ✓', 'saved');
        }
      } else {
        setNotesStatus('Gagal simpan', 'error');
      }
    });
  }

  function flushPendingSpeakerNote() {
    if (!speakerNotesDebounceTimer) return;
    clearTimeout(speakerNotesDebounceTimer);
    speakerNotesDebounceTimer = null;
    const keyToSave = lastSyncedNotesSlideKey || currentSlideKey || 'default:0';
    emitSaveSpeakerNote(keyToSave, speakerNotesBySlide[keyToSave] || '');
  }

  function syncSpeakerNotesUI(slideKey, slideLabelText, incomingNote, incomingNotesMap) {
    const resolvedKey = String(slideKey || currentSlideKey || 'default:0');
    const slideChanged = resolvedKey !== lastSyncedNotesSlideKey;

    if (slideChanged) {
      flushPendingSpeakerNote();
    }

    if (incomingNotesMap && typeof incomingNotesMap === 'object') {
      for (const [k, v] of Object.entries(incomingNotesMap)) {
        if (speakerNotesDebounceTimer && k === lastSyncedNotesSlideKey) continue;
        speakerNotesBySlide[k] = typeof v === 'string' ? v : '';
      }
    }

    if (typeof incomingNote === 'string') {
      if (!(speakerNotesDebounceTimer && resolvedKey === lastSyncedNotesSlideKey)) {
        speakerNotesBySlide[resolvedKey] = incomingNote;
      }
    }

    lastSyncedNotesSlideKey = resolvedKey;

    if (notesSlideLabel && slideLabelText) {
      notesSlideLabel.textContent = slideLabelText;
    }

    if (speakerNotesInput && (slideChanged || document.activeElement !== speakerNotesInput)) {
      const nextVal = speakerNotesBySlide[resolvedKey] || '';
      if (speakerNotesInput.value !== nextVal) {
        speakerNotesInput.value = nextVal;
      }
      if (slideChanged) {
        setNotesStatus(nextVal ? 'Tersimpan ✓' : 'Privat HP', nextVal ? 'saved' : '');
      }
    }
  }

  if (btnToggleNotes && speakerNotesPanel) {
    btnToggleNotes.addEventListener('click', () => {
      triggerHaptic(15);
      const isCollapsed = speakerNotesPanel.classList.toggle('collapsed');
      btnToggleNotes.setAttribute('aria-expanded', String(!isCollapsed));
    });
  }

  if (speakerNotesInput) {
    speakerNotesInput.addEventListener('input', () => {
      const activeKey = currentSlideKey || lastSyncedNotesSlideKey || 'default:0';
      lastSyncedNotesSlideKey = activeKey;
      speakerNotesBySlide[activeKey] = speakerNotesInput.value;
      setNotesStatus('Mengetik...', 'saving');

      clearTimeout(speakerNotesDebounceTimer);
      speakerNotesDebounceTimer = setTimeout(() => {
        speakerNotesDebounceTimer = null;
        emitSaveSpeakerNote(activeKey, speakerNotesBySlide[activeKey] || '');
      }, 400);
    });
  }

  function applySlidePreview(data) {
    if (!data) return;
    lastSlidePreview = data;
    if (data.slideKey) {
      const nextKey = String(data.slideKey);
      if (nextKey !== currentSlideKey) {
        currentSlideKey = nextKey;
        resetZoomAndPan();
      }
    }
    if (Array.isArray(data.annotations)) {
      annotationsBySlide[currentSlideKey] = data.annotations;
    }

    const slideText = `Slide ${(data.current || 0) + 1} / ${data.total || 1}`;
    syncSpeakerNotesUI(
      data.slideKey || currentSlideKey,
      slideText,
      data.speakerNote,
      data.speakerNotes
    );
    if (phoneSlideBadge) phoneSlideBadge.textContent = slideText;
    if (gyroMiniLabel) gyroMiniLabel.textContent = slideText;
    if (gyroMiniPreview) gyroMiniPreview.classList.remove('hidden');

    if (slideMirrorStage) {
      slideMirrorStage.classList.remove('no-preview');
      if (data.aspectRatio) {
        slideMirrorStage.style.aspectRatio = String(data.aspectRatio);
      }
    }
    if (trackpadHint) trackpadHint.classList.add('hidden');
    if (phoneSlideBlankOverlay) {
      phoneSlideBlankOverlay.classList.toggle('hidden', !data.isBlank);
    }

    if (data.imageDataUrl) {
      if (phoneSlideImg) {
        phoneSlideImg.src = data.imageDataUrl;
        phoneSlideImg.classList.remove('hidden');
      }
      if (phoneSlideHtmlHost) phoneSlideHtmlHost.classList.add('hidden');
      if (gyroMiniImg) {
        gyroMiniImg.src = data.imageDataUrl;
        gyroMiniImg.classList.remove('hidden');
      }
      if (gyroMiniHtml) gyroMiniHtml.classList.add('hidden');
    } else if (data.html) {
      if (phoneSlideImg) phoneSlideImg.classList.add('hidden');
      if (phoneSlideHtmlHost && phoneSlideHtmlInner) {
        phoneSlideHtmlInner.className = 'mirror-slide-inner' + (data.isPptx ? ' pptx-mode' : '');
        phoneSlideHtmlInner.innerHTML = data.html;
        phoneSlideHtmlHost.classList.remove('hidden');
      }
      if (gyroMiniImg) gyroMiniImg.classList.add('hidden');
      if (gyroMiniHtml) {
        const tmp = document.createElement('div');
        tmp.innerHTML = data.html;
        const heading = tmp.querySelector('h1, h2, h3');
        gyroMiniHtml.textContent = heading ? heading.textContent.trim().slice(0, 48) : slideText;
        gyroMiniHtml.classList.remove('hidden');
      }
    } else {
      if (phoneSlideImg) phoneSlideImg.classList.add('hidden');
      if (phoneSlideHtmlHost && phoneSlideHtmlInner) {
        phoneSlideHtmlInner.className = 'mirror-slide-inner';
        phoneSlideHtmlInner.innerHTML = `<h2>${data.title || slideText}</h2><p>Mode Presentasi Live</p>`;
        phoneSlideHtmlHost.classList.remove('hidden');
      }
    }

    requestAnimationFrame(() => {
      resizePhoneAnnoCanvas();
      updatePhoneLaserDot();
    });

    if (pendingCloudLoad) {
      const loadedTitle = pendingCloudLoad.title;
      clearTimeout(pendingCloudLoad.timer);
      pendingCloudLoad = null;
      setCloudDrawerStatus(`✅ "${loadedTitle}" berhasil ditampilkan!`, 'success');
      if (currentMode !== 'trackpad') {
        setMode('trackpad');
      }
      setTimeout(() => {
        if (cloudFilesDrawer) cloudFilesDrawer.classList.add('hidden');
        setCloudDrawerStatus('');
        renderCloudFiles(cachedCloudFiles);
      }, 350);
    }
  }

  // Socket Listeners for Live Slide & Annotations Sync
  socket.on('slide_preview', (data) => {
    applySlidePreview(data);
  });

  socket.on('sync_slide', (data) => {
    if (!data) return;
    if (data.slideKey) {
      const nextKey = String(data.slideKey);
      if (nextKey !== currentSlideKey) {
        currentSlideKey = nextKey;
        resetZoomAndPan();
      }
    }
    const slideText = `Slide ${(data.current || 0) + 1} / ${data.total || 1}`;
    syncSpeakerNotesUI(
      data.slideKey || currentSlideKey,
      slideText,
      data.speakerNote,
      data.speakerNotes
    );
    if (phoneSlideBadge) phoneSlideBadge.textContent = slideText;
    if (gyroMiniLabel) gyroMiniLabel.textContent = slideText;
    renderPhoneAnnotations();
  });

  socket.on('draw_start', (data) => {
    if (!data || !data.id) return;
    const key = String(data.slideKey || currentSlideKey);
    if (!annotationsBySlide[key]) annotationsBySlide[key] = [];
    if (!annotationsBySlide[key].some(s => s.id === data.id)) {
      annotationsBySlide[key].push(data);
    }
    if (key === currentSlideKey) renderPhoneAnnotations();
  });

  socket.on('draw_move', (data) => {
    if (!data || !data.strokeId) return;
    const key = String(data.slideKey || currentSlideKey);
    const list = annotationsBySlide[key];
    if (!list) return;
    const stroke = list.find(s => s.id === data.strokeId);
    if (stroke) {
      stroke.points.push({ x: data.x, y: data.y });
      if (key === currentSlideKey) renderPhoneAnnotations();
    }
  });

  socket.on('draw_undo', (data) => {
    const key = String((data && data.slideKey) || currentSlideKey);
    const list = annotationsBySlide[key];
    if (list && list.length > 0) {
      if (data && data.strokeId) {
        const idx = list.findIndex(s => s.id === data.strokeId);
        if (idx !== -1) list.splice(idx, 1);
      } else {
        list.pop();
      }
      if (key === currentSlideKey) renderPhoneAnnotations();
    }
  });

  socket.on('draw_clear', (data) => {
    const key = String((data && data.slideKey) || currentSlideKey);
    annotationsBySlide[key] = [];
    if (key === currentSlideKey) renderPhoneAnnotations();
  });

  if (btnZoomOut) {
    btnZoomOut.addEventListener('click', () => {
      triggerHaptic(18);
      setZoomAtPoint(zoomScale - 0.5);
    });
  }

  if (btnZoomIn) {
    btnZoomIn.addEventListener('click', () => {
      triggerHaptic(18);
      setZoomAtPoint(zoomScale + 0.5);
    });
  }

  if (btnZoomReset) {
    btnZoomReset.addEventListener('click', () => {
      triggerHaptic(22);
      resetZoomAndPan();
    });
  }

  if (btnTogglePanMode) {
    btnTogglePanMode.addEventListener('click', () => {
      triggerHaptic(20);
      setPanMode(!isPanMode);
    });
  }

  if (btnToggleTouchMode) {
    btnToggleTouchMode.addEventListener('click', () => {
      setPanMode(false);
      touchInputMode = touchInputMode === 'direct' ? 'relative' : 'direct';
      btnToggleTouchMode.classList.toggle('active', touchInputMode === 'direct');
      btnToggleTouchMode.textContent = touchInputMode === 'direct' ? '🎯 Sentuh Langsung' : '🖱️ Geser Relatif';
      triggerHaptic(20);
    });
  }

  if (btnExpandSlideMirror && controllerApp) {
    btnExpandSlideMirror.addEventListener('click', () => {
      isMirrorExpanded = !isMirrorExpanded;
      controllerApp.classList.toggle('mirror-expanded', isMirrorExpanded);
      btnExpandSlideMirror.classList.toggle('active', isMirrorExpanded);
      btnExpandSlideMirror.textContent = isMirrorExpanded ? '🗗 Normal' : '⛶ Perbesar';
      triggerHaptic(20);
      setTimeout(resizePhoneAnnoCanvas, 60);
    });
  }

  if (btnRefreshMirror) {
    btnRefreshMirror.addEventListener('click', () => {
      triggerHaptic(20);
      socket.emit('request_slide_preview');
    });
  }

  window.addEventListener('resize', resizePhoneAnnoCanvas);

  socket.on('connect', () => {
    if (currentRoom) {
      joinRoom(currentRoom, currentToken);
    }
  });

  socket.on('disconnect', () => {
    socketDot.classList.remove('connected');
    socketStatus.textContent = 'Terputus';
  });

  socket.on('host_disconnected', () => {
    showAlertDialog({
      title: 'Presentasi Berakhir',
      message: 'Host laptop telah menutup sesi presentasi.',
      type: 'info'
    });
    socketDot.classList.remove('connected');
    socketStatus.textContent = 'Host Tutup';
  });

  // Switch Modes (Mode A: Gyro / Mode B: Trackpad)
  tabGyro.addEventListener('click', () => setMode('gyro'));
  tabTrackpad.addEventListener('click', () => setMode('trackpad'));

  function setMode(mode) {
    currentMode = mode;
    triggerHaptic(20);

    if (mode === 'gyro') {
      tabGyro.classList.add('active');
      tabTrackpad.classList.remove('active');
      panelGyro.classList.add('active');
      panelTrackpad.classList.remove('active');
      // Cek sensor orientasi
      checkGyroAvailability();
    } else {
      tabTrackpad.classList.add('active');
      tabGyro.classList.remove('active');
      panelTrackpad.classList.add('active');
      panelGyro.classList.remove('active');
      requestAnimationFrame(() => {
        resizePhoneAnnoCanvas();
        updatePhoneLaserDot();
      });
    }
  }

  // Sensor Permission & Availability Handling (iOS 13+ & Android)
  function checkGyroAvailability() {
    // 1. Cek jika browser memerlukan izin eksplisit (iOS 13+ Safari)
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      if (btnEnableSensorAction) btnEnableSensorAction.style.display = 'block';
      if (gyroStatusBadge) gyroStatusBadge.textContent = '🔒 Memerlukan Izin Sensor';

      const requestAction = async () => {
        try {
          const perm = await DeviceOrientationEvent.requestPermission();
          if (perm === 'granted') {
            if (btnEnableSensorAction) btnEnableSensorAction.style.display = 'none';
            if (alertBanner) alertBanner.style.display = 'none';
            initGyroListener();
            triggerHaptic(30);
          } else {
            if (gyroStatusBadge) gyroStatusBadge.textContent = '❌ Izin Sensor Ditolak';
          }
        } catch (err) {
          console.warn('Izin sensor gerak:', err);
        }
      };

      if (btnEnableSensorAction) btnEnableSensorAction.onclick = requestAction;
      if (btnRequestPermission) btnRequestPermission.onclick = requestAction;
    } else if (window.DeviceOrientationEvent) {
      initGyroListener();

      // Cek apakah data sensor masuk dalam 3 detik
      setTimeout(() => {
        if (!hasReceivedGyroData && currentMode === 'gyro') {
          const isSecure = window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
          if (!isSecure) {
            if (httpSensorNotice) httpSensorNotice.style.display = 'block';
            if (gyroStatusBadge) gyroStatusBadge.textContent = '🔒 Sensor Dibatasi (Perlu HTTPS)';
          } else {
            if (gyroStatusBadge) gyroStatusBadge.textContent = '⚠️ Sensor Belum Mengirim Data';
          }
        }
      }, 3000);
    } else {
      if (gyroStatusBadge) gyroStatusBadge.textContent = '❌ Sensor Tidak Didukung';
      if (httpSensorNotice) httpSensorNotice.style.display = 'block';
    }
  }

  // Inisialisasi DeviceOrientation Listener
  let isGyroListening = false;
  function initGyroListener() {
    if (isGyroListening) return;
    isGyroListening = true;

    window.addEventListener('deviceorientation', handleOrientation, true);
  }

  function handleOrientation(e) {
    if (e.beta === null) return;
    hasReceivedGyroData = true;

    const curAlpha = typeof e.alpha === 'number' ? e.alpha : 0;
    const curBeta = e.beta;
    const curGamma = typeof e.gamma === 'number' ? e.gamma : 0;

    // Inisialisasi kalibrasi awal jika belum diset
    if (!gyroCenter.set) {
      gyroCenter.alpha = curAlpha;
      gyroCenter.beta = curBeta;
      gyroCenter.gamma = curGamma;
      gyroCenter.set = true;
    }

    // 1. Hitung Deviasi Horizontal (Mengayunkan moncong kamera HP ke kiri / kanan)
    // dAlpha: selisih azimuth heading (lingkaran 360 derajat)
    let dAlpha = 0;
    if (typeof e.alpha === 'number' && gyroCenter.alpha !== null) {
      dAlpha = ((gyroCenter.alpha - curAlpha + 540) % 360) - 180;
    }

    // dGamma: selisih kemiringan roll (badan HP miring ke samping)
    const dGamma = curGamma - gyroCenter.gamma;

    // Bobot hibrida ergonomis berdasarkan sudut kemiringan tangan:
    // Jika HP dipegang mendatar mengarah ke proyektor (pitch rendah), panning didominasi oleh dAlpha.
    // Jika HP dipegang tegak lurus (pitch ~90 derajat), panning didominasi oleh dGamma.
    const pitchRad = Math.max(10, Math.min(85, Math.abs(curBeta))) * (Math.PI / 180);
    const weightAlpha = Math.cos(pitchRad);
    const weightGamma = Math.sin(pitchRad);

    let rawDeltaX = 0;
    if (typeof e.alpha === 'number' && e.alpha !== 0) {
      rawDeltaX = (dAlpha * weightAlpha) + (dGamma * weightGamma);
    } else {
      rawDeltaX = dGamma; // Fallback jika sensor alpha tidak aktif di browser
    }

    // 2. Hitung Deviasi Vertikal (Mengangkat / Menundukkan ujung kamera HP)
    // Saat ujung kamera HP mendongak ke ATAS, curBeta bertambah (dBeta > 0).
    // Karena pada layar monitor koordinat Y=0 adalah ATAS dan Y=1 adalah BAWAH,
    // maka kursor harus NAIK (Y berkurang). Maka rawDeltaY = -dBeta.
    const dBeta = curBeta - gyroCenter.beta;
    const rawDeltaY = -dBeta;

    // Update Live Tampilan Status & Angka Derajat di Layar HP
    if (gyroStatusBadge) {
      gyroStatusBadge.textContent = '🟢 Sensor Aktif (Siap Diarahkan)';
      gyroStatusBadge.style.color = '#10b981';
    }
    if (gyroReadout) {
      const dirX = rawDeltaX >= 0 ? `+${rawDeltaX.toFixed(1)}°` : `${rawDeltaX.toFixed(1)}°`;
      const dirY = rawDeltaY >= 0 ? `+${rawDeltaY.toFixed(1)}°` : `${rawDeltaY.toFixed(1)}°`;
      gyroReadout.textContent = `X: ${dirX} | Y: ${dirY}`;
    }
    if (btnEnableSensorAction) btnEnableSensorAction.style.display = 'none';
    if (httpSensorNotice) httpSensorNotice.style.display = 'none';

    if (currentMode !== 'gyro') return;

    // 3. Deadzone filter (0.22 derajat) untuk mengisolasi getaran halus jari tangan
    const deadzone = 0.22;
    const filteredX = Math.abs(rawDeltaX) > deadzone ? rawDeltaX : 0;
    const filteredY = Math.abs(rawDeltaY) > deadzone ? rawDeltaY : 0;

    // 4. Rentang Ayunan Ergonomis Pergelangan Tangan (Span Sudut)
    // Cukup ayunkan pergelangan tangan +/- 22 derajat horizontal dan +/- 16 derajat vertikal
    const spanX = 22.0;
    const spanY = 16.0;

    let nx = 0.5 + (filteredX * gyroSensitivity) / spanX;
    let ny = 0.5 + (filteredY * gyroSensitivity) / spanY;

    // Clamp dalam batas layar proyektor
    nx = Math.max(0.01, Math.min(0.99, nx));
    ny = Math.max(0.01, Math.min(0.99, ny));

    pointerCoords.x = nx;
    pointerCoords.y = ny;
    updatePhoneLaserDot();

    if (isLaserActive || isLaserLockedOn) {
      emitPointerMove();
    }
  }

  // Recenter Kalibrasi Pointer (Nol-kan ke posisi bidik ujung kamera saat ini)
  btnRecenter.addEventListener('click', () => {
    triggerHaptic(40);
    gyroCenter.set = false;
    pointerCoords = { x: 0.5, y: 0.5 };
    emitPointerMove();
  });

  // Toggle Sensitivitas Pointer (1.0x, 1.5x, 2.2x)
  if (btnToggleSensitivity) {
    btnToggleSensitivity.addEventListener('click', () => {
      gyroSensIndex = (gyroSensIndex + 1) % gyroSensitivities.length;
      gyroSensitivity = gyroSensitivities[gyroSensIndex];
      sensLabel.textContent = `⚡ ${gyroSensitivity.toFixed(1)}x`;
      triggerHaptic(25);
    });
  }

  // Toggle Mode Lock / Always On
  btnToggleLaserLock.addEventListener('click', () => {
    isLaserLockedOn = !isLaserLockedOn;
    triggerHaptic(30);

    if (isLaserLockedOn) {
      laserLockIcon.textContent = '🔒';
      laserLockText.textContent = 'Always On';
      airAimButton.classList.add('aiming');
      isLaserActive = true;
      socket.emit('pointer_toggle', { active: true });
    } else {
      laserLockIcon.textContent = '🔓';
      laserLockText.textContent = 'Hold Mode';
      airAimButton.classList.remove('aiming');
      isLaserActive = false;
      socket.emit('pointer_toggle', { active: false });
    }
  });

  // ==========================================
  // LIVE ANNOTATION & INK ENGINE (Pena & Stabilo)
  // ==========================================
  function setAnnotationTool(tool) {
    if (isDrawingNow) endStroke();
    setPanMode(false);
    activeTool = tool;
    triggerHaptic(22);

    annoToolBtns.forEach(b => b.classList.toggle('active', b.dataset.tool === tool));

    trackpadArea.classList.remove('pen-mode', 'highlighter-mode');
    airAimButton.classList.remove('pen-mode', 'highlighter-mode');

    if (tool === 'pen') {
      trackpadArea.classList.add('pen-mode');
      airAimButton.classList.add('pen-mode');
      if (aimText) aimText.textContent = 'Tahan Untuk Menggambar ✏️';
      if (aimHint) aimHint.textContent = 'Gerakkan HP sambil menahan tombol untuk mencoret slide';
      if (trackpadHint) trackpadHint.innerHTML = '<strong>Mode Pena Aktif ✏️</strong><br>Sentuh langsung pada pratinjau slide untuk menggambar.';
      // Matikan lock laser agar tidak mencoret tanpa sengaja
      if (isLaserLockedOn) btnToggleLaserLock.click();
      if (currentMode === 'gyro') setMode('trackpad');
    } else if (tool === 'highlighter') {
      trackpadArea.classList.add('highlighter-mode');
      airAimButton.classList.add('highlighter-mode');
      if (aimText) aimText.textContent = 'Tahan Untuk Sorot Stabilo 🖍️';
      if (aimHint) aimHint.textContent = 'Gerakkan HP untuk menandai teks penting dengan stabilo';
      if (trackpadHint) trackpadHint.innerHTML = '<strong>Mode Stabilo Aktif 🖍️</strong><br>Sentuh langsung pada teks/grafik slide untuk menyorot.';
      if (isLaserLockedOn) btnToggleLaserLock.click();
      if (currentMode === 'gyro') setMode('trackpad');
    } else {
      if (aimText) aimText.textContent = 'Tahan Untuk Mengarahkan';
      if (aimHint) aimHint.textContent = 'Arahkan ujung atas HP (kamera) ke layar proyektor';
      if (trackpadHint) trackpadHint.innerHTML = '<strong>Menunggu Pratinjau Slide...</strong><br>Slide / PDF / PPT dari laptop akan tampil di sini agar laser dan coretan lebih presisi.';
    }

    if (trackpadIndicator) {
      trackpadIndicator.style.borderColor = tool === 'laser' ? 'var(--olive-green)' : activeInkColor;
    }
    if (phoneLaserDot) {
      phoneLaserDot.style.borderColor = tool === 'laser' ? '#ef4444' : activeInkColor;
    }
  }

  annoToolBtns.forEach(btn => {
    btn.addEventListener('click', () => setAnnotationTool(btn.dataset.tool));
  });

  colorSwatches.forEach(swatch => {
    swatch.addEventListener('click', () => {
      colorSwatches.forEach(s => s.classList.remove('active'));
      swatch.classList.add('active');
      activeInkColor = swatch.dataset.color;
      triggerHaptic(18);
      if (activeTool === 'laser') {
        setAnnotationTool('pen');
      } else if (trackpadIndicator) {
        trackpadIndicator.style.borderColor = activeInkColor;
      }
      if (colorPreviewDot) colorPreviewDot.style.background = activeInkColor;
      socket.emit('pointer_style', {
        color: activeInkColor,
        glowColor: activeInkColor
      });
    });
  });

  if (btnAnnoUndo) {
    btnAnnoUndo.addEventListener('click', () => {
      triggerHaptic(25);
      const list = annotationsBySlide[currentSlideKey];
      if (list && list.length > 0) {
        list.pop();
        renderPhoneAnnotations();
      }
      socket.emit('draw_undo', { slideKey: currentSlideKey });
    });
  }

  if (btnAnnoClear) {
    btnAnnoClear.addEventListener('click', () => {
      triggerHaptic([35, 30, 35]);
      annotationsBySlide[currentSlideKey] = [];
      renderPhoneAnnotations();
      socket.emit('draw_clear', { slideKey: currentSlideKey });
    });
  }

  function startStroke() {
    if (activeTool === 'laser') return;
    activeStrokeId = 'str_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    isDrawingNow = true;
    lastStrokeStartedAt = Date.now();
    const isHigh = activeTool === 'highlighter';
    const strokeObj = {
      id: activeStrokeId,
      strokeId: activeStrokeId,
      slideKey: currentSlideKey,
      tool: activeTool,
      color: activeInkColor,
      width: isHigh ? 0.022 : 0.0042,
      alpha: isHigh ? 0.36 : 1.0,
      points: [{ x: pointerCoords.x, y: pointerCoords.y }]
    };

    if (!annotationsBySlide[currentSlideKey]) annotationsBySlide[currentSlideKey] = [];
    annotationsBySlide[currentSlideKey].push(strokeObj);
    renderPhoneAnnotations();

    socket.emit('draw_start', {
      ...strokeObj,
      x: pointerCoords.x,
      y: pointerCoords.y
    });
  }

  function moveStroke() {
    if (!isDrawingNow || !activeStrokeId || activeTool === 'laser') return;
    const list = annotationsBySlide[currentSlideKey];
    if (list) {
      const stroke = list.find(s => s.id === activeStrokeId);
      if (stroke) {
        stroke.points.push({ x: pointerCoords.x, y: pointerCoords.y });
        renderPhoneAnnotations();
      }
    }
    socket.emit('draw_move', {
      strokeId: activeStrokeId,
      slideKey: currentSlideKey,
      x: pointerCoords.x,
      y: pointerCoords.y
    });
  }

  function endStroke() {
    if (!isDrawingNow || !activeStrokeId) return;
    socket.emit('draw_end', { strokeId: activeStrokeId, slideKey: currentSlideKey });
    isDrawingNow = false;
    activeStrokeId = null;
  }

  // Mode A: Tombol Arahkan Laser / Gambar (Hold to Aim/Draw)
  function startAiming(e) {
    if (e) e.preventDefault();
    if (isLaserLockedOn && activeTool === 'laser') return;
    isLaserActive = true;
    airAimButton.classList.add('aiming');
    triggerHaptic(25);
    socket.emit('pointer_toggle', { active: true });
    if (activeTool !== 'laser') startStroke();
    emitPointerMove(true);
  }

  function stopAiming(e) {
    if (e) e.preventDefault();
    if (isDrawingNow) endStroke();
    if (isLaserLockedOn && activeTool === 'laser') return;
    isLaserActive = false;
    airAimButton.classList.remove('aiming');
    socket.emit('pointer_toggle', { active: false });
  }

  airAimButton.addEventListener('touchstart', startAiming, { passive: false });
  airAimButton.addEventListener('touchend', stopAiming, { passive: false });
  airAimButton.addEventListener('mousedown', startAiming);
  airAimButton.addEventListener('mouseup', stopAiming);

  // Mode B: Live Slide Mirror (Direct Absolute Mapping / Relative Trackpad / Zoom & Pan)
  function mapClientToSlideCoords(clientX, clientY) {
    const vpRect = slideZoomViewport
      ? slideZoomViewport.getBoundingClientRect()
      : (slideMirrorStage ? slideMirrorStage.getBoundingClientRect() : trackpadArea.getBoundingClientRect());
    if (vpRect.width <= 0 || vpRect.height <= 0) return;
    pointerCoords.x = Math.max(0.01, Math.min(0.99, (clientX - vpRect.left) / vpRect.width));
    pointerCoords.y = Math.max(0.01, Math.min(0.99, (clientY - vpRect.top) / vpRect.height));
  }

  function cancelAccidentalPinchStroke() {
    if (!isDrawingNow) return;
    const list = annotationsBySlide[currentSlideKey];
    const isFreshTap = Date.now() - lastStrokeStartedAt < 250;
    const lastStroke = list && list.length > 0 ? list[list.length - 1] : null;
    if (isFreshTap && lastStroke && lastStroke.id === activeStrokeId && lastStroke.points.length <= 3) {
      list.pop();
      renderPhoneAnnotations();
      socket.emit('draw_undo', { slideKey: currentSlideKey });
      isDrawingNow = false;
      activeStrokeId = null;
    } else {
      endStroke();
    }
  }

  function handleTrackpadStart(clientX, clientY) {
    const rect = trackpadArea.getBoundingClientRect();
    trackpadLastTouch.x = clientX;
    trackpadLastTouch.y = clientY;
    trackpadLastTouch.startTime = Date.now();

    if (touchInputMode === 'direct') {
      mapClientToSlideCoords(clientX, clientY);
    } else {
      trackpadIndicator.style.display = 'block';
      trackpadIndicator.style.left = `${clientX - rect.left}px`;
      trackpadIndicator.style.top = `${clientY - rect.top}px`;
    }

    isLaserActive = true;
    updatePhoneLaserDot();
    socket.emit('pointer_toggle', { active: true });
    if (activeTool !== 'laser') startStroke();
    emitPointerMove(true);
  }

  function handleTrackpadMove(clientX, clientY) {
    const rect = trackpadArea.getBoundingClientRect();

    if (touchInputMode === 'direct') {
      mapClientToSlideCoords(clientX, clientY);
    } else {
      const dx = (clientX - trackpadLastTouch.x) * trackpadSensitivity;
      const dy = (clientY - trackpadLastTouch.y) * trackpadSensitivity;

      trackpadLastTouch.x = clientX;
      trackpadLastTouch.y = clientY;

      pointerCoords.x = Math.max(0.01, Math.min(0.99, pointerCoords.x + dx));
      pointerCoords.y = Math.max(0.01, Math.min(0.99, pointerCoords.y + dy));

      trackpadIndicator.style.left = `${clientX - rect.left}px`;
      trackpadIndicator.style.top = `${clientY - rect.top}px`;
    }

    emitPointerMove();
  }

  function handleTrackpadEnd() {
    trackpadIndicator.style.display = 'none';

    if (isDrawingNow) endStroke();

    const touchDuration = Date.now() - trackpadLastTouch.startTime;
    if (touchDuration < 200 && activeTool === 'laser') {
      triggerPing();
    }

    if (!isLaserLockedOn) {
      setTimeout(() => {
        if (!isLaserActive) {
          socket.emit('pointer_toggle', { active: false });
          updatePhoneLaserDot();
        }
      }, 500);
      isLaserActive = false;
      updatePhoneLaserDot();
    }
  }

  trackpadArea.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (e.touches.length >= 2) {
      cancelAccidentalPinchStroke();
      isLaserActive = false;
      updatePhoneLaserDot();
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) * 0.5;
      const midY = (t1.clientY + t2.clientY) * 0.5;
      const stageRect = slideMirrorStage ? slideMirrorStage.getBoundingClientRect() : trackpadArea.getBoundingClientRect();
      pinchState = {
        startDist: Math.max(10, dist),
        startScale: zoomScale,
        contentX: (midX - stageRect.left - panX) / zoomScale,
        contentY: (midY - stageRect.top - panY) / zoomScale
      };
      return;
    }

    const t = e.touches[0];
    if (isPanMode) {
      panDragLast.x = t.clientX;
      panDragLast.y = t.clientY;
      return;
    }
    handleTrackpadStart(t.clientX, t.clientY);
  }, { passive: false });

  trackpadArea.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches.length >= 2 && pinchState) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) * 0.5;
      const midY = (t1.clientY + t2.clientY) * 0.5;
      const stageRect = slideMirrorStage ? slideMirrorStage.getBoundingClientRect() : trackpadArea.getBoundingClientRect();
      const nextScale = Math.max(1, Math.min(4, pinchState.startScale * (dist / pinchState.startDist)));
      zoomScale = nextScale;
      panX = (midX - stageRect.left) - pinchState.contentX * nextScale;
      panY = (midY - stageRect.top) - pinchState.contentY * nextScale;
      applyZoomTransform();
      return;
    }

    const t = e.touches[0];
    if (isPanMode && !pinchState) {
      const dx = t.clientX - panDragLast.x;
      const dy = t.clientY - panDragLast.y;
      panDragLast.x = t.clientX;
      panDragLast.y = t.clientY;
      panX += dx;
      panY += dy;
      applyZoomTransform();
      return;
    }
    if (!pinchState) {
      handleTrackpadMove(t.clientX, t.clientY);
    }
  }, { passive: false });

  trackpadArea.addEventListener('touchend', (e) => {
    e.preventDefault();
    if (pinchState) {
      if (e.touches.length < 2) {
        pinchState = null;
        if (e.touches.length === 1 && isPanMode) {
          panDragLast.x = e.touches[0].clientX;
          panDragLast.y = e.touches[0].clientY;
        }
      }
      return;
    }
    if (!isPanMode) {
      handleTrackpadEnd();
    }
  }, { passive: false });

  trackpadArea.addEventListener('touchcancel', () => {
    pinchState = null;
    if (!isPanMode) handleTrackpadEnd();
  });

  trackpadArea.addEventListener('mousedown', (e) => {
    if (isPanMode) {
      isPanDraggingMouse = true;
      panDragLast.x = e.clientX;
      panDragLast.y = e.clientY;
      return;
    }
    isTrackpadMouseDown = true;
    handleTrackpadStart(e.clientX, e.clientY);
  });

  window.addEventListener('mousemove', (e) => {
    if (isPanDraggingMouse) {
      const dx = e.clientX - panDragLast.x;
      const dy = e.clientY - panDragLast.y;
      panDragLast.x = e.clientX;
      panDragLast.y = e.clientY;
      panX += dx;
      panY += dy;
      applyZoomTransform();
      return;
    }
    if (!isTrackpadMouseDown) return;
    handleTrackpadMove(e.clientX, e.clientY);
  });

  window.addEventListener('mouseup', () => {
    if (isPanDraggingMouse) {
      isPanDraggingMouse = false;
      return;
    }
    if (!isTrackpadMouseDown) return;
    isTrackpadMouseDown = false;
    handleTrackpadEnd();
  });

  trackpadArea.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    setZoomAtPoint(zoomScale + delta, e.clientX, e.clientY);
  }, { passive: false });

  // Throttle Emit Pointer Move ke Server (60Hz)
  let lastEmitTime = 0;
  function emitPointerMove(force = false) {
    updatePhoneLaserDot();
    const now = Date.now();
    if (force || now - lastEmitTime > 16) {
      socket.emit('pointer_move', {
        x: pointerCoords.x,
        y: pointerCoords.y,
        active: isLaserActive || isLaserLockedOn
      });
      if (isDrawingNow) {
        moveStroke();
      }
      lastEmitTime = now;
    }
  }

  // Slide Navigation Handlers
  btnSlideNext.addEventListener('click', () => {
    triggerHaptic(35);
    socket.emit('slide_action', { action: 'next' });
  });

  btnSlidePrev.addEventListener('click', () => {
    triggerHaptic(35);
    socket.emit('slide_action', { action: 'prev' });
  });

  // Action Sub-Bar Handlers
  let isBlankActive = false;
  btnActionBlank.addEventListener('click', () => {
    isBlankActive = !isBlankActive;
    triggerHaptic(40);
    btnActionBlank.classList.toggle('active', isBlankActive);
    socket.emit('slide_action', { action: isBlankActive ? 'blank' : 'unblank' });
  });

  btnActionSpotlight.addEventListener('click', () => {
    spotlightActive = !spotlightActive;
    triggerHaptic(30);
    btnActionSpotlight.classList.toggle('active', spotlightActive);
    socket.emit('pointer_style', {
      mode: spotlightActive ? 'spotlight' : 'laser'
    });
  });

  function triggerPing() {
    triggerHaptic([40, 40]);
    socket.emit('pointer_click', {
      x: pointerCoords.x,
      y: pointerCoords.y
    });
  }
  btnActionPing.addEventListener('click', triggerPing);

  // Live Subtitle Controls (mengirim event kontrol ke Host tanpa mengganggu slide mirror/zoom/anotasi)
  let isSubtitleEnabled = false;
  let subtitleLang = localStorage.getItem('vc_ctrl_subtitle_lang') === 'en-US' ? 'en-US' : 'id-ID';

  function syncControllerSubtitleLangUI() {
    if (subtitleLangBadge) {
      subtitleLangBadge.textContent = subtitleLang === 'en-US' ? 'EN' : 'ID';
    }
    if (btnActionSubtitleLang) {
      btnActionSubtitleLang.classList.toggle('active', subtitleLang === 'en-US');
      btnActionSubtitleLang.title = `Bahasa Live Subtitle: ${subtitleLang} (ketuk untuk ganti)`;
    }
  }

  syncControllerSubtitleLangUI();

  if (btnActionSubtitle) {
    btnActionSubtitle.addEventListener('click', () => {
      isSubtitleEnabled = !isSubtitleEnabled;
      triggerHaptic(28);
      btnActionSubtitle.classList.toggle('active', isSubtitleEnabled);
      btnActionSubtitle.setAttribute('aria-pressed', String(isSubtitleEnabled));
      socket.emit('slide_action', {
        action: 'subtitle_toggle',
        enabled: isSubtitleEnabled,
        lang: subtitleLang
      });
    });
  }

  if (btnActionSubtitleLang) {
    btnActionSubtitleLang.addEventListener('click', () => {
      subtitleLang = subtitleLang === 'id-ID' ? 'en-US' : 'id-ID';
      try { localStorage.setItem('vc_ctrl_subtitle_lang', subtitleLang); } catch (e) {}
      triggerHaptic(20);
      syncControllerSubtitleLangUI();
      socket.emit('slide_action', {
        action: 'subtitle_lang',
        lang: subtitleLang
      });
    });
  }

  // ==========================================
  // CLOUD PRESENTATIONS DRAWER (BUKA FILE DARI HP)
  // ==========================================
  let pendingCloudLoad = null;
  let cachedCloudFiles = [];

  function setCloudDrawerStatus(msg, tone = 'loading') {
    if (!cloudDrawerStatus) return;
    if (!msg) {
      cloudDrawerStatus.classList.add('hidden');
      cloudDrawerStatus.textContent = '';
      return;
    }
    cloudDrawerStatus.classList.remove('hidden');
    cloudDrawerStatus.textContent = msg;
    if (tone === 'error') {
      cloudDrawerStatus.style.background = '#FAF0EE';
      cloudDrawerStatus.style.color = '#A14232';
    } else if (tone === 'success') {
      cloudDrawerStatus.style.background = '#EAF3EC';
      cloudDrawerStatus.style.color = '#3D6E4A';
    } else {
      cloudDrawerStatus.style.background = '#FCF6EA';
      cloudDrawerStatus.style.color = '#854d0e';
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderCloudFiles(files) {
    if (!cloudFilesList) return;
    cloudFilesList.innerHTML = '';

    if (!Array.isArray(files) || files.length === 0) {
      cloudFilesList.innerHTML = `
        <div style="text-align:center; padding:1.5rem 0.75rem; color:var(--text-muted); font-size:0.82rem; line-height:1.5;">
          Belum ada berkas presentasi (.pdf, .pptx, .docx, .xlsx) yang tersimpan untuk ruangan ini.<br>
          Unggah berkas lewat menu <strong>Berkas Saya</strong> di laptop Host.
        </div>
      `;
      return;
    }

    files.forEach((f) => {
      const card = document.createElement('div');
      card.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:0.6rem; padding:0.65rem 0.75rem; background:var(--bg-ivory); border:1px solid var(--sand-cream); border-radius:0.75rem;';

      const fmt = String(f.format || 'file').toUpperCase();
      const sizeKb = f.size ? `${(f.size / 1024).toFixed(1)} KB` : '';
      const isLoadingThis = pendingCloudLoad && pendingCloudLoad.fileId === f.id;
      const isBusy = Boolean(pendingCloudLoad);

      card.innerHTML = `
        <div style="min-width:0; flex:1;">
          <div style="font-size:0.82rem; font-weight:700; color:var(--text-main); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(f.title)}">${escapeHtml(f.title)}</div>
          <div style="display:flex; align-items:center; gap:0.4rem; margin-top:0.2rem;">
            <span style="font-family:var(--font-mono); font-size:0.66rem; font-weight:800; padding:1px 6px; border-radius:4px; background:var(--surface); border:1px solid var(--sand-cream); color:var(--olive-green);">${escapeHtml(fmt)}</span>
            ${sizeKb ? `<span style="font-size:0.7rem; color:var(--text-muted);">${escapeHtml(sizeKb)}</span>` : ''}
          </div>
        </div>
        <button type="button" class="btn-mini" ${isBusy ? 'disabled' : ''} style="background:var(--olive-green); color:var(--bg-ivory); border-color:var(--olive-green); padding:0.38rem 0.7rem; flex-shrink:0; opacity:${isBusy ? '0.65' : '1'};">
          ${isLoadingThis ? '⏳ Memuat...' : '▶️ Buka'}
        </button>
      `;

      const openBtn = card.querySelector('button');
      if (openBtn) {
        openBtn.addEventListener('click', () => openCloudPresentation(f));
      }
      cloudFilesList.appendChild(card);
    });
  }

  function showFileSourceMenu() {
    if (cloudDrawerTitle) cloudDrawerTitle.textContent = 'Pilih Sumber File Presentasi';
    if (fileSourceOptions) fileSourceOptions.classList.remove('hidden');
    if (cloudFilesList) cloudFilesList.classList.add('hidden');
    if (btnBackFileOptions) btnBackFileOptions.classList.add('hidden');
    if (btnRefreshCloudFiles) btnRefreshCloudFiles.classList.add('hidden');
    if (!pendingCloudLoad) setCloudDrawerStatus('');
  }

  function showCloudFilesView() {
    if (cloudDrawerTitle) cloudDrawerTitle.textContent = 'File Presentasi Website';
    if (fileSourceOptions) fileSourceOptions.classList.add('hidden');
    if (cloudFilesList) cloudFilesList.classList.remove('hidden');
    if (btnBackFileOptions) btnBackFileOptions.classList.remove('hidden');
    if (btnRefreshCloudFiles) btnRefreshCloudFiles.classList.remove('hidden');
    fetchCloudPresentations();
  }

  function triggerLaptopFilePicker() {
    if (!currentRoom) {
      setCloudDrawerStatus('Hubungkan ke ruangan presentasi terlebih dahulu.', 'error');
      return;
    }
    triggerHaptic(25);
    if (pendingCloudLoad) {
      clearTimeout(pendingCloudLoad.timer);
      pendingCloudLoad = null;
    }
    const timer = setTimeout(() => {
      if (pendingCloudLoad && pendingCloudLoad.fileId === 'laptop_local') {
        pendingCloudLoad = null;
        setCloudDrawerStatus('');
      }
    }, 60000);
    pendingCloudLoad = { fileId: 'laptop_local', title: 'File dari Laptop', timer };
    setCloudDrawerStatus('💻 Permintaan dikirim ke Laptop Host! Silakan pilih file (PDF/PPTX/Word/Excel) di layar Laptop...', 'loading');

    socket.emit('open_laptop_file_picker', {
      roomCode: currentRoom,
      token: currentToken
    }, (ack) => {
      if (!ack || !ack.success) {
        clearTimeout(timer);
        pendingCloudLoad = null;
        setCloudDrawerStatus((ack && ack.message) || 'Gagal menghubungi Laptop Host.', 'error');
      }
    });
  }

  async function fetchCloudPresentations() {
    if (!cloudFilesList) return;
    if (!currentRoom) {
      setCloudDrawerStatus('Hubungkan ke ruangan presentasi terlebih dahulu.', 'error');
      return;
    }

    setCloudDrawerStatus('⏳ Mengambil daftar file presentasi website...', 'loading');
    try {
      const jwt = localStorage.getItem('virtualclicker_auth_token');
      const headers = {};
      if (jwt) headers['Authorization'] = `Bearer ${jwt}`;
      if (currentToken) headers['x-controller-token'] = currentToken;

      const url = `/api/presentations?roomCode=${encodeURIComponent(currentRoom)}&token=${encodeURIComponent(currentToken || '')}`;
      const res = await fetch(url, { headers });
      const rawText = await res.text();
      let data = null;
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        setCloudDrawerStatus(`Respons server tidak valid (HTTP ${res.status}). Pastikan server Node.js terbaru sudah dijalankan ulang.`, 'error');
        renderCloudFiles([]);
        return;
      }

      if (!res.ok || !data.success) {
        setCloudDrawerStatus(data.message || `Gagal memuat daftar berkas (HTTP ${res.status}).`, 'error');
        renderCloudFiles([]);
        return;
      }

      cachedCloudFiles = data.data || [];
      setCloudDrawerStatus('');
      renderCloudFiles(cachedCloudFiles);
    } catch (err) {
      setCloudDrawerStatus('Gagal menghubungi server untuk mengambil daftar berkas.', 'error');
    }
  }

  function openCloudPresentation(file) {
    if (!file || !file.id || !currentRoom || pendingCloudLoad) return;
    triggerHaptic(25);

    const timer = setTimeout(() => {
      if (pendingCloudLoad && pendingCloudLoad.fileId === file.id) {
        pendingCloudLoad = null;
        setCloudDrawerStatus('⚠️ Timeout menunggu slide_preview dari Host laptop.', 'error');
        renderCloudFiles(cachedCloudFiles);
      }
    }, 15000);

    pendingCloudLoad = { fileId: file.id, title: file.title, timer };
    setCloudDrawerStatus(`⏳ Membuka "${file.title}" di laptop Host... Menunggu pratinjau slide...`, 'loading');
    renderCloudFiles(cachedCloudFiles);

    socket.emit('open_cloud_presentation', {
      roomCode: currentRoom,
      token: currentToken,
      fileId: file.id
    }, (ack) => {
      if (!ack || !ack.success) {
        clearTimeout(timer);
        pendingCloudLoad = null;
        setCloudDrawerStatus((ack && ack.message) || 'Gagal membuka presentasi di laptop Host.', 'error');
        renderCloudFiles(cachedCloudFiles);
      }
    });
  }

  if (btnActionCloudFiles && cloudFilesDrawer) {
    btnActionCloudFiles.addEventListener('click', () => {
      triggerHaptic(20);
      cloudFilesDrawer.classList.remove('hidden');
      showFileSourceMenu();
    });
  }

  if (btnOptCloudFiles) {
    btnOptCloudFiles.addEventListener('click', () => {
      triggerHaptic(20);
      showCloudFilesView();
    });
  }

  if (btnOptLaptopFiles) {
    btnOptLaptopFiles.addEventListener('click', triggerLaptopFilePicker);
  }

  if (btnBackFileOptions) {
    btnBackFileOptions.addEventListener('click', () => {
      triggerHaptic(18);
      showFileSourceMenu();
    });
  }

  if (btnCloseCloudFiles && cloudFilesDrawer) {
    btnCloseCloudFiles.addEventListener('click', () => {
      cloudFilesDrawer.classList.add('hidden');
    });
  }

  if (btnRefreshCloudFiles) {
    btnRefreshCloudFiles.addEventListener('click', () => {
      triggerHaptic(20);
      fetchCloudPresentations();
    });
  }

  if (cloudFilesDrawer) {
    cloudFilesDrawer.addEventListener('click', (e) => {
      if (e.target === cloudFilesDrawer) {
        cloudFilesDrawer.classList.add('hidden');
      }
    });
  }

  btnActionColor.addEventListener('click', () => {
    colorIndex = (colorIndex + 1) % colors.length;
    const c = colors[colorIndex];
    colorPreviewDot.style.background = c.hex;
    if (phoneLaserDot && activeTool === 'laser') {
      phoneLaserDot.style.borderColor = c.hex;
      phoneLaserDot.style.boxShadow = `0 0 12px 3px ${c.glow}`;
    }
    triggerHaptic(20);
    socket.emit('pointer_style', {
      color: c.hex,
      glowColor: c.glow
    });
  });

  // Presentation Segment Timer Logic (Target Menit, Warning < 2 Menit, Overtime +MM:SS)
  let timerTotalSeconds = 600; // Default 10 menit
  let timerRemainingSeconds = 600;
  let timerInterval = null;
  let isTimerRunning = false;

  function formatTimerSeconds(totalSecs) {
    const absSecs = Math.abs(totalSecs);
    const mins = Math.floor(absSecs / 60);
    const secs = absSecs % 60;
    const prefix = totalSecs < 0 ? '+' : '';
    return `${prefix}${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  function updateTimerUI() {
    timerDisplay.textContent = formatTimerSeconds(timerRemainingSeconds);

    const targetMins = Math.max(1, Math.round(timerTotalSeconds / 60));
    const percent = timerTotalSeconds > 0
      ? Math.max(0, Math.min(100, (timerRemainingSeconds / timerTotalSeconds) * 100))
      : 0;

    if (timerRemainingSeconds < 0) {
      // Lewat Waktu (Overtime)
      timerDisplay.className = 'timer-digits overtime';
      timerProgress.style.width = '100%';
      timerProgress.style.backgroundColor = 'var(--danger)';
      if (timerSection) {
        timerSection.classList.remove('is-warning');
        timerSection.classList.add('is-overtime');
      }
      if (timerStatusBadge) {
        timerStatusBadge.textContent = 'Lewat Waktu!';
        timerStatusBadge.className = 'timer-badge overtime';
      }
    } else if (timerRemainingSeconds === 0) {
      timerDisplay.className = 'timer-digits danger';
      timerProgress.style.width = '0%';
      timerProgress.style.backgroundColor = 'var(--danger)';
      if (timerSection) {
        timerSection.classList.remove('is-warning');
        timerSection.classList.add('is-overtime');
      }
      if (timerStatusBadge) {
        timerStatusBadge.textContent = 'Waktu Habis';
        timerStatusBadge.className = 'timer-badge overtime';
      }
    } else if (timerRemainingSeconds < 120) {
      // Peringatan Sisa < 2 Menit
      timerDisplay.className = 'timer-digits warning';
      timerProgress.style.width = `${percent}%`;
      timerProgress.style.backgroundColor = 'var(--warning)';
      if (timerSection) {
        timerSection.classList.add('is-warning');
        timerSection.classList.remove('is-overtime');
      }
      if (timerStatusBadge) {
        timerStatusBadge.textContent = '< 2 Menit';
        timerStatusBadge.className = 'timer-badge warning';
      }
    } else {
      timerDisplay.className = 'timer-digits';
      timerProgress.style.width = `${percent}%`;
      timerProgress.style.backgroundColor = 'var(--olive-green)';
      if (timerSection) {
        timerSection.classList.remove('is-warning', 'is-overtime');
      }
      if (timerStatusBadge) {
        timerStatusBadge.textContent = `Target ${targetMins}m`;
        timerStatusBadge.className = 'timer-badge';
      }
    }
  }

  function startTimer() {
    if (isTimerRunning) return;
    isTimerRunning = true;
    btnTimerToggle.textContent = '⏸ Jeda';
    btnTimerToggle.classList.add('running');
    btnTimerToggle.classList.remove('paused');

    timerInterval = setInterval(() => {
      timerRemainingSeconds--;
      updateTimerUI();

      // Peringatan getar saat tepat memasuki sisa < 2 menit
      if (timerRemainingSeconds === 119) {
        triggerHaptic([100, 100, 100]);
      }
      // Peringatan getar saat waktu target habis & mulai masuk overtime
      if (timerRemainingSeconds === 0) {
        triggerHaptic([200, 100, 200, 100, 300]);
      }
    }, 1000);
  }

  function pauseTimer() {
    isTimerRunning = false;
    clearInterval(timerInterval);
    timerInterval = null;
    btnTimerToggle.textContent = '▶ Lanjut';
    btnTimerToggle.classList.remove('running');
    btnTimerToggle.classList.add('paused');
  }

  function resetTimerToTarget(targetSeconds) {
    isTimerRunning = false;
    clearInterval(timerInterval);
    timerInterval = null;
    if (typeof targetSeconds === 'number' && targetSeconds >= 60) {
      timerTotalSeconds = targetSeconds;
    }
    timerRemainingSeconds = timerTotalSeconds;
    if (timerTargetMinutesInput) {
      timerTargetMinutesInput.value = String(Math.max(1, Math.round(timerTotalSeconds / 60)));
    }
    btnTimerToggle.textContent = '▶ Mulai';
    btnTimerToggle.classList.remove('running', 'paused');
    updateTimerUI();
  }

  btnTimerToggle.addEventListener('click', () => {
    triggerHaptic(20);
    if (isTimerRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  });

  btnTimerReset.addEventListener('click', () => {
    triggerHaptic(20);
    resetTimerToTarget();
  });

  timerPresetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      triggerHaptic(20);
      const secs = parseInt(btn.dataset.time, 10);
      resetTimerToTarget(secs);
    });
  });

  if (timerTargetMinutesInput) {
    const commitTargetMinutes = () => {
      let mins = parseInt(timerTargetMinutesInput.value, 10);
      if (isNaN(mins) || mins < 1) mins = 1;
      if (mins > 180) mins = 180;
      resetTimerToTarget(mins * 60);
    };

    timerTargetMinutesInput.addEventListener('change', commitTargetMinutes);
    timerTargetMinutesInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitTargetMinutes();
        timerTargetMinutesInput.blur();
      }
    });
  }

  // Inisialisasi awal
  updateTimerUI();
  checkGyroAvailability();
});
