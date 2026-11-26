// Smartphone Controller Logic - VirtualClicker
document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const roomBadge = document.getElementById('room-badge');
  const socketDot = document.getElementById('socket-dot');
  const socketStatus = document.getElementById('socket-status');
  const alertBanner = document.getElementById('alert-banner');
  const btnRequestPermission = document.getElementById('btn-request-permission');
  
  // Timer Elements
  const timerDisplay = document.getElementById('timer-display');
  const timerProgress = document.getElementById('timer-progress');
  const btnTimerToggle = document.getElementById('btn-timer-toggle');
  const btnTimerReset = document.getElementById('btn-timer-reset');
  const timerPresetBtns = document.querySelectorAll('[data-time]');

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

  // Trackpad Controls
  const trackpadArea = document.getElementById('trackpad-area');
  const trackpadIndicator = document.getElementById('trackpad-indicator');
  const trackpadHint = trackpadArea ? trackpadArea.querySelector('.trackpad-hint') : null;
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

  // Live Annotation State
  let activeTool = 'laser'; // 'laser' | 'pen' | 'highlighter'
  let activeInkColor = '#ef4444';
  let activeStrokeId = null;
  let isDrawingNow = false;
  let isTrackpadMouseDown = false;
  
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
      if (trackpadHint) trackpadHint.innerHTML = '<strong>Mode Pena Aktif ✏️</strong><br>Usap layar untuk menggambar langsung di slide proyektor.';
      // Matikan lock laser agar tidak mencoret tanpa sengaja
      if (isLaserLockedOn) btnToggleLaserLock.click();
    } else if (tool === 'highlighter') {
      trackpadArea.classList.add('highlighter-mode');
      airAimButton.classList.add('highlighter-mode');
      if (aimText) aimText.textContent = 'Tahan Untuk Sorot Stabilo 🖍️';
      if (aimHint) aimHint.textContent = 'Gerakkan HP untuk menandai teks penting dengan stabilo';
      if (trackpadHint) trackpadHint.innerHTML = '<strong>Mode Stabilo Aktif 🖍️</strong><br>Usap area untuk menyorot teks atau grafik di proyektor.';
      if (isLaserLockedOn) btnToggleLaserLock.click();
    } else {
      if (aimText) aimText.textContent = 'Tahan Untuk Mengarahkan';
      if (aimHint) aimHint.textContent = 'Arahkan ujung atas HP (kamera) ke layar proyektor';
      if (trackpadHint) trackpadHint.innerHTML = '<strong>Area Sentuh Layar</strong><br>Geser jempol untuk mengarahkan laser.<br>Ketuk 1x untuk efek sorotan (Ping).';
    }

    if (trackpadIndicator) {
      trackpadIndicator.style.borderColor = tool === 'laser' ? 'var(--olive-green)' : activeInkColor;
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
      socket.emit('draw_undo', {});
    });
  }

  if (btnAnnoClear) {
    btnAnnoClear.addEventListener('click', () => {
      triggerHaptic([35, 30, 35]);
      socket.emit('draw_clear', {});
    });
  }

  function startStroke() {
    if (activeTool === 'laser') return;
    activeStrokeId = 'str_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    isDrawingNow = true;
    const isHigh = activeTool === 'highlighter';
    socket.emit('draw_start', {
      strokeId: activeStrokeId,
      tool: activeTool,
      color: activeInkColor,
      width: isHigh ? 0.022 : 0.0042,
      alpha: isHigh ? 0.36 : 1.0,
      x: pointerCoords.x,
      y: pointerCoords.y
    });
  }

  function moveStroke() {
    if (!isDrawingNow || !activeStrokeId || activeTool === 'laser') return;
    socket.emit('draw_move', {
      strokeId: activeStrokeId,
      x: pointerCoords.x,
      y: pointerCoords.y
    });
  }

  function endStroke() {
    if (!isDrawingNow || !activeStrokeId) return;
    socket.emit('draw_end', { strokeId: activeStrokeId });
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

  // Mode B: Virtual Trackpad Shared Touch & Mouse Handlers
  function handleTrackpadStart(clientX, clientY) {
    const rect = trackpadArea.getBoundingClientRect();
    trackpadLastTouch.x = clientX;
    trackpadLastTouch.y = clientY;
    trackpadLastTouch.startTime = Date.now();

    trackpadIndicator.style.display = 'block';
    trackpadIndicator.style.left = `${clientX - rect.left}px`;
    trackpadIndicator.style.top = `${clientY - rect.top}px`;

    isLaserActive = true;
    socket.emit('pointer_toggle', { active: true });
    if (activeTool !== 'laser') startStroke();
  }

  function handleTrackpadMove(clientX, clientY) {
    const rect = trackpadArea.getBoundingClientRect();
    const dx = (clientX - trackpadLastTouch.x) * trackpadSensitivity;
    const dy = (clientY - trackpadLastTouch.y) * trackpadSensitivity;

    trackpadLastTouch.x = clientX;
    trackpadLastTouch.y = clientY;

    pointerCoords.x = Math.max(0.01, Math.min(0.99, pointerCoords.x + dx));
    pointerCoords.y = Math.max(0.01, Math.min(0.99, pointerCoords.y + dy));

    trackpadIndicator.style.left = `${clientX - rect.left}px`;
    trackpadIndicator.style.top = `${clientY - rect.top}px`;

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
        }
      }, 500);
      isLaserActive = false;
    }
  }

  trackpadArea.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.touches[0];
    handleTrackpadStart(t.clientX, t.clientY);
  }, { passive: false });

  trackpadArea.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const t = e.touches[0];
    handleTrackpadMove(t.clientX, t.clientY);
  }, { passive: false });

  trackpadArea.addEventListener('touchend', (e) => {
    e.preventDefault();
    handleTrackpadEnd();
  }, { passive: false });

  trackpadArea.addEventListener('mousedown', (e) => {
    isTrackpadMouseDown = true;
    handleTrackpadStart(e.clientX, e.clientY);
  });

  window.addEventListener('mousemove', (e) => {
    if (!isTrackpadMouseDown) return;
    handleTrackpadMove(e.clientX, e.clientY);
  });

  window.addEventListener('mouseup', () => {
    if (!isTrackpadMouseDown) return;
    isTrackpadMouseDown = false;
    handleTrackpadEnd();
  });

  // Throttle Emit Pointer Move ke Server (60Hz)
  let lastEmitTime = 0;
  function emitPointerMove(force = false) {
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

  btnActionColor.addEventListener('click', () => {
    colorIndex = (colorIndex + 1) % colors.length;
    const c = colors[colorIndex];
    colorPreviewDot.style.background = c.hex;
    triggerHaptic(20);
    socket.emit('pointer_style', {
      color: c.hex,
      glowColor: c.glow
    });
  });

  // Presentation Countdown Timer Logic
  let timerTotalSeconds = 600; // 10 menit
  let timerRemainingSeconds = 600;
  let timerInterval = null;
  let isTimerRunning = false;

  function updateTimerUI() {
    const mins = Math.floor(timerRemainingSeconds / 60);
    const secs = timerRemainingSeconds % 60;
    timerDisplay.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

    const percent = Math.max(0, (timerRemainingSeconds / timerTotalSeconds) * 100);
    timerProgress.style.width = `${percent}%`;

    // Dynamic Color Coding (Green -> Yellow -> Red)
    if (percent > 35) {
      timerDisplay.className = 'timer-digits';
      timerProgress.style.backgroundColor = 'var(--success)';
    } else if (percent > 15) {
      timerDisplay.className = 'timer-digits warning';
      timerProgress.style.backgroundColor = 'var(--warning)';
    } else {
      timerDisplay.className = 'timer-digits danger';
      timerProgress.style.backgroundColor = 'var(--danger)';
    }
  }

  function startTimer() {
    if (isTimerRunning) return;
    isTimerRunning = true;
    btnTimerToggle.textContent = '⏸ Jeda';
    btnTimerToggle.style.background = '#eab308';
    btnTimerToggle.style.borderColor = '#eab308';

    timerInterval = setInterval(() => {
      if (timerRemainingSeconds > 0) {
        timerRemainingSeconds--;
        updateTimerUI();

        // Peringatan getar di 2 menit tersisa
        if (timerRemainingSeconds === 120) {
          triggerHaptic([100, 100, 100]);
        }
        // Peringatan saat waktu habis
        if (timerRemainingSeconds === 0) {
          triggerHaptic([200, 100, 200, 100, 300]);
          clearInterval(timerInterval);
          isTimerRunning = false;
          btnTimerToggle.textContent = '▶ Mulai';
        }
      }
    }, 1000);
  }

  function pauseTimer() {
    isTimerRunning = false;
    clearInterval(timerInterval);
    btnTimerToggle.textContent = '▶ Lanjut';
    btnTimerToggle.style.background = '#3b82f6';
    btnTimerToggle.style.borderColor = '#3b82f6';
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
    pauseTimer();
    timerRemainingSeconds = timerTotalSeconds;
    btnTimerToggle.textContent = '▶ Mulai';
    updateTimerUI();
  });

  timerPresetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      triggerHaptic(20);
      const secs = parseInt(btn.dataset.time, 10);
      timerTotalSeconds = secs;
      timerRemainingSeconds = secs;
      pauseTimer();
      btnTimerToggle.textContent = '▶ Mulai';
      updateTimerUI();
    });
  });

  // Inisialisasi awal
  updateTimerUI();
  checkGyroAvailability();
});
