document.addEventListener('DOMContentLoaded', () => {
  const authToken = localStorage.getItem('virtualclicker_auth_token');
  if (!authToken) {
    window.location.href = 'index.html?role=host';
    return;
  }

  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  let currentUser = null;
  let activeRoom = null;
  let activePdfDoc = null;
  let activeAnnotatedData = null;
  let socket = null;

  const userRolePill = document.getElementById('user-role-pill');
  const navAdminBtn = document.getElementById('nav-admin-btn');
  const navHostLink = document.getElementById('nav-host-link');
  const btnLogout = document.getElementById('btn-campus-logout');
  const dosenLobby = document.getElementById('dosen-lobby');
  const mahasiswaLobby = document.getElementById('mahasiswa-lobby');
  const activeRoomView = document.getElementById('active-room-view');

  const escapeHtml = (str) => String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}), Authorization: `Bearer ${authToken}` };
    const res = await fetch(url, { ...options, headers });
    return await res.json();
  }

  btnLogout.addEventListener('click', () => {
    localStorage.removeItem('virtualclicker_auth_token');
    window.location.href = 'index.html?role=host';
  });

  document.getElementById('btn-back-lobby').addEventListener('click', () => {
    activeRoom = null;
    activePdfDoc = null;
    activeAnnotatedData = null;
    if (navHostLink) navHostLink.href = 'index.html?role=host';
    activeRoomView.classList.add('hidden');
    if (currentUser.role === 'dosen') {
      dosenLobby.classList.remove('hidden');
      loadDosenRooms();
    } else if (currentUser.role === 'mahasiswa') {
      mahasiswaLobby.classList.remove('hidden');
      loadMahasiswaRooms();
    } else {
      window.location.href = 'admin.html';
    }
  });

  // 1. Bootstrap Auth & Socket
  async function init() {
    try {
      const me = await apiFetch('/api/auth/me');
      if (!me.success || !me.user) {
        localStorage.removeItem('virtualclicker_auth_token');
        window.location.href = 'index.html?role=host';
        return;
      }
      currentUser = me.user;
      const roleEmoji = currentUser.role === 'admin' ? '👑 ADMIN' : (currentUser.role === 'dosen' ? '🎓 DOSEN' : '🧑‍🎓 MAHASISWA');
      userRolePill.textContent = `${roleEmoji} • ${currentUser.fullName || currentUser.username}`;

      if (currentUser.role === 'admin') {
        navAdminBtn.classList.remove('hidden');
      }

      socket = io({ auth: { token: authToken } });
      bindSocketEvents();

      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get('code');
      const urlRoomId = params.get('roomId');

      if (currentUser.role === 'dosen') {
        dosenLobby.classList.remove('hidden');
        await loadDosenRooms();
        if (urlRoomId) await openRoomWorkspace(urlRoomId);
      } else if (currentUser.role === 'mahasiswa') {
        mahasiswaLobby.classList.remove('hidden');
        await loadMahasiswaRooms();
        if (urlCode) {
          document.getElementById('join-access-code').value = urlCode.toUpperCase();
          await joinRoomByCode(urlCode);
        } else if (urlRoomId) {
          await openRoomWorkspace(urlRoomId);
        }
      } else if (currentUser.role === 'admin') {
        if (urlRoomId) {
          await openAdminObserver(urlRoomId);
        } else {
          window.location.href = 'admin.html';
        }
      }
    } catch (err) {
      console.error(err);
      window.location.href = 'index.html?role=host';
    }
  }

  // 2. Socket Real-Time Sync
  function bindSocketEvents() {
    socket.on('slide_synced', async (data) => {
      if (!activeRoom || data.roomId !== activeRoom.roomId) return;
      activeRoom.currentSlide = data.currentSlide;
      activeRoom.totalSlides = data.totalSlides;
      await renderCurrentSlide();
    });

    socket.on('material_synced', async ({ roomId, file }) => {
      if (!activeRoom || roomId !== activeRoom.roomId) return;
      activeRoom.activeFileId = file.fileId;
      activeRoom.currentSlide = 1;
      activePdfDoc = null;
      await refreshActiveRoomData();
    });

    socket.on('file_permissions_updated', async () => {
      if (activeRoom) await refreshActiveRoomData();
    });

    socket.on('quiz_launched', async () => {
      if (activeRoom) await refreshActiveRoomData();
    });

    socket.on('quiz_closed', async () => {
      if (activeRoom) await refreshActiveRoomData();
    });

    socket.on('quiz_stats_updated', async () => {
      if (activeRoom) await refreshActiveRoomData();
    });

    socket.on('question_added', async () => {
      if (activeRoom) await refreshActiveRoomData();
    });

    socket.on('question_updated', async () => {
      if (activeRoom) await refreshActiveRoomData();
    });

    socket.on('attendance_updated', async () => {
      if (activeRoom && currentUser.role === 'dosen') await refreshActiveRoomData();
    });

    socket.on('task_submitted', async () => {
      if (activeRoom && currentUser.role === 'dosen') await refreshActiveRoomData();
    });

    socket.on('room_status_updated', (updated) => {
      if (activeRoom && updated && updated.roomId === activeRoom.roomId) {
        activeRoom = updated;
        updateRoomHeaderMeta();
      }
    });

    socket.on('room_closed', async ({ message }) => {
      await showAlertDialog({ title: 'Kelas Ditutup', message: message || 'Sesi kelas berakhir.', type: 'warning' });
      document.getElementById('btn-back-lobby').click();
    });

    socket.on('room_force_closed', async ({ message }) => {
      await showAlertDialog({ title: 'Ditutup Admin', message: message || 'Room ditutup paksa oleh Admin.', type: 'danger' });
      document.getElementById('btn-back-lobby').click();
    });
  }

  // 3. DOSEN LOBBY
  document.getElementById('form-create-room').addEventListener('submit', async (e) => {
    e.preventDefault();
    const courseName = document.getElementById('room-course-name').value.trim();
    const className = document.getElementById('room-class-name').value.trim();
    const res = await apiFetch('/api/dosen/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseName, className })
    });
    if (res.success) {
      e.target.reset();
      showCustomToast(res.message, 'success');
      await loadDosenRooms();
      await openRoomWorkspace(res.data.room.roomId);
    } else {
      await showAlertDialog({ title: 'Gagal', message: res.message, type: 'danger' });
    }
  });

  document.getElementById('btn-refresh-dosen-rooms').addEventListener('click', loadDosenRooms);

  async function loadDosenRooms() {
    const res = await apiFetch('/api/dosen/rooms');
    const grid = document.getElementById('dosen-rooms-grid');
    grid.innerHTML = '';
    if (!res.success || !res.data.length) {
      grid.innerHTML = '<div style="color:var(--text-muted);">Belum ada room kelas. Buat room baru di atas!</div>';
      return;
    }
    res.data.forEach(rm => {
      const div = document.createElement('div');
      div.className = 'room-item';
      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${escapeHtml(rm.courseName)}</strong>
          <span class="code-chip">${escapeHtml(rm.accessCode)}</span>
        </div>
        <div style="font-size:0.82rem; color:var(--text-muted);">Kelas: ${escapeHtml(rm.className)} • ${rm.isActive ? (rm.isLocked ? '🔒 Terkunci' : '🟢 Aktif') : '⏹ Ditutup'}</div>
        <div style="font-size:0.8rem;">👥 ${rm.participantCount} Hadir • 📊 ${rm.materiCount} Materi • 📝 ${rm.tugasCount} Tugas</div>
        <button class="btn-primary" data-open-room="${escapeHtml(rm.roomId)}">Masuk Kelola Room ➔</button>
      `;
      div.querySelector('[data-open-room]').addEventListener('click', () => openRoomWorkspace(rm.roomId));
      grid.appendChild(div);
    });
  }

  // 4. MAHASISWA LOBBY
  document.getElementById('form-join-room').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = document.getElementById('join-access-code').value.trim().toUpperCase();
    await joinRoomByCode(code);
  });

  document.getElementById('btn-refresh-mhs-rooms').addEventListener('click', loadMahasiswaRooms);

  async function joinRoomByCode(code) {
    const res = await apiFetch('/api/mahasiswa/rooms/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessCode: code })
    });
    if (res.success) {
      showCustomToast(res.message, 'success');
      await openRoomWorkspace(res.data.room.roomId);
    } else {
      await showAlertDialog({ title: 'Gagal Gabung', message: res.message, type: 'danger' });
    }
  }

  async function loadMahasiswaRooms() {
    const res = await apiFetch('/api/mahasiswa/rooms');
    const grid = document.getElementById('mhs-rooms-grid');
    grid.innerHTML = '';
    if (!res.success || !res.data.length) {
      grid.innerHTML = '<div style="color:var(--text-muted);">Belum ada riwayat kelas. Masukkan kode akses dari Dosen di atas.</div>';
      return;
    }
    res.data.forEach(({ room }) => {
      const div = document.createElement('div');
      div.className = 'room-item';
      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${escapeHtml(room.courseName)}</strong>
          <span class="code-chip">${escapeHtml(room.accessCode)}</span>
        </div>
        <div style="font-size:0.82rem; color:var(--text-muted);">Dosen: ${escapeHtml(room.dosenName)} • ${escapeHtml(room.className)}</div>
        <button class="btn-primary" data-open-room="${escapeHtml(room.roomId)}">Masuk Kelas ➔</button>
      `;
      div.querySelector('[data-open-room]').addEventListener('click', () => openRoomWorkspace(room.roomId));
      grid.appendChild(div);
    });
  }

  // 5. ROOM WORKSPACE (DOSEN / MAHASISWA / ADMIN OBSERVER)
  async function openRoomWorkspace(roomId) {
    dosenLobby.classList.add('hidden');
    mahasiswaLobby.classList.add('hidden');
    activeRoomView.classList.remove('hidden');

    socket.emit('join_class_room', { roomId, token: authToken }, async (ack) => {
      if (!ack || !ack.success) {
        await showAlertDialog({ title: 'Akses Ditolak', message: ack?.message || 'Gagal masuk ke room.', type: 'danger' });
        document.getElementById('btn-back-lobby').click();
        return;
      }
      activeRoom = ack.room;
      activePdfDoc = null;
      activeAnnotatedData = null;
      if (navHostLink && activeRoom && activeRoom.roomId) {
        navHostLink.href = `index.html?role=host&roomId=${encodeURIComponent(activeRoom.roomId)}`;
      }
      setupRoleControls();
      await refreshActiveRoomData();
    });
  }

  async function openAdminObserver(roomId) {
    activeRoomView.classList.remove('hidden');
    socket.emit('join_class_room', { roomId, token: authToken }, async (ack) => {
      if (!ack || !ack.success) {
        await showAlertDialog({ title: 'Gagal', message: ack?.message || 'Room tidak ditemukan.', type: 'danger' });
        window.location.href = 'admin.html';
        return;
      }
      activeRoom = ack.room;
      activeAnnotatedData = null;
      if (navHostLink && activeRoom && activeRoom.roomId) {
        navHostLink.href = `index.html?role=host&roomId=${encodeURIComponent(activeRoom.roomId)}`;
      }
      updateRoomHeaderMeta();
      document.getElementById('campus-slide-label').textContent = `Mode Observer Admin — Room ${activeRoom.courseName}`;
      await renderCurrentSlide();
    });
  }

  function setupRoleControls() {
    const isDsn = currentUser.role === 'dosen';
    const isMhs = currentUser.role === 'mahasiswa';

    document.getElementById('dosen-clicker-controls').classList.toggle('hidden', !isDsn);
    document.getElementById('dosen-qr-panel').classList.toggle('hidden', !isDsn);
    document.getElementById('form-upload-materi').classList.toggle('hidden', !isDsn);
    document.getElementById('form-create-quiz').classList.toggle('hidden', !isDsn);
    document.getElementById('attendance-panel').classList.toggle('hidden', !isDsn);

    document.getElementById('form-upload-tugas').classList.toggle('hidden', !isMhs);
    document.getElementById('form-ask-question').classList.toggle('hidden', !isMhs);
  }

  function updateRoomHeaderMeta() {
    if (!activeRoom) return;
    document.getElementById('active-room-title').textContent = `${activeRoom.courseName} (${activeRoom.className})`;
    const statusLabel = activeRoom.isActive ? (activeRoom.isLocked ? '🔒 Terkunci' : '🟢 Live') : '⏹ Ditutup';
    document.getElementById('active-room-meta').textContent = `Dosen: ${activeRoom.dosenName || activeRoom.dosenUsername} • Kode: ${activeRoom.accessCode} • ${statusLabel}`;

    const btnLock = document.getElementById('btn-toggle-lock-room');
    if (btnLock) btnLock.textContent = activeRoom.isLocked ? '🔓 Buka Kunci Room' : '🔒 Kunci Room';
  }

  async function refreshActiveRoomData() {
    if (!activeRoom) return;
    if (currentUser.role === 'dosen') {
      const res = await apiFetch(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}`);
      if (!res.success) return;
      activeRoom = res.data.room;
      updateRoomHeaderMeta();

      document.getElementById('dosen-room-qr').src = res.data.qrDataUrl;
      document.getElementById('dosen-room-code-big').textContent = activeRoom.accessCode;
      document.getElementById('dosen-room-url').textContent = res.data.joinUrl;

      renderFilesList(res.data.files);
      renderQuizzesList(res.data.quizzes);
      renderQuestionsList(res.data.questions);
      renderAttendanceTable(res.data.attendance);
      await renderCurrentSlide();
    } else if (currentUser.role === 'mahasiswa') {
      const res = await apiFetch(`/api/mahasiswa/rooms/${encodeURIComponent(activeRoom.roomId)}/state`);
      if (!res.success) return;
      activeRoom = res.data.room;
      updateRoomHeaderMeta();

      renderFilesList([...res.data.materials, ...res.data.myTasks]);
      renderQuizzesList(res.data.quizzes);
      renderQuestionsList(res.data.questions);
      await renderCurrentSlide();
    }
  }

  // ==========================================
  // ANNOTATION RENDERER & EXPORT PNG / PDF
  // ==========================================
  function drawSmoothStrokes(targetCtx, width, height, strokes) {
    if (!targetCtx || !Array.isArray(strokes) || strokes.length === 0) return;
    for (const stroke of strokes) {
      if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) continue;
      targetCtx.save();
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      targetCtx.globalAlpha = typeof stroke.alpha === 'number' ? stroke.alpha : (stroke.tool === 'highlighter' ? 0.36 : 1);
      targetCtx.strokeStyle = stroke.color || '#ef4444';
      targetCtx.fillStyle = stroke.color || '#ef4444';
      const strokePx = Math.max(2, (stroke.width || (stroke.tool === 'highlighter' ? 0.022 : 0.0042)) * width);
      targetCtx.lineWidth = strokePx;

      if (stroke.tool === 'pen') {
        targetCtx.shadowBlur = 3;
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

  async function fetchExportAnnotatedData(roomId) {
    if (!roomId) return null;
    try {
      const res = await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/export-annotated`);
      if (res && res.success && res.data) {
        activeAnnotatedData = res.data;
        return res.data;
      }
    } catch (e) {}
    return activeAnnotatedData;
  }

  function resolveStrokesForSlideIndex(exportData, slideIdx0) {
    if (!exportData) return [];
    const map = exportData.annotationsBySlide || {};
    const mode = (exportData.room && exportData.room.mode) || 'default';
    const candidates = [
      `${mode}:${slideIdx0}`,
      `pdf:${slideIdx0}`,
      `default:${slideIdx0}`,
      `pptx:${slideIdx0}`,
      String(slideIdx0)
    ];
    for (const k of candidates) {
      if (Array.isArray(map[k]) && map[k].length > 0) return map[k];
    }
    if (Array.isArray(exportData.slides)) {
      const match = exportData.slides.find(s => Number(s.slideIndex) === slideIdx0 && Array.isArray(s.annotations) && s.annotations.length > 0);
      if (match) return match.annotations;
    }
    return [];
  }

  function renderCampusLiveAnnotationOverlay(slideIdx0) {
    const annoCanvas = document.getElementById('campus-anno-canvas');
    const stage = document.getElementById('campus-slide-stage');
    if (!annoCanvas || !stage) return;

    const strokes = resolveStrokesForSlideIndex(activeAnnotatedData, slideIdx0);
    if (!strokes.length) {
      annoCanvas.classList.add('hidden');
      const ctx = annoCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, annoCanvas.width, annoCanvas.height);
      return;
    }

    const pdfCanvas = document.getElementById('campus-pdf-canvas');
    const w = (!pdfCanvas.classList.contains('hidden') && pdfCanvas.width > 0)
      ? pdfCanvas.width
      : Math.max(640, stage.clientWidth || 960);
    const h = (!pdfCanvas.classList.contains('hidden') && pdfCanvas.height > 0)
      ? pdfCanvas.height
      : Math.max(360, stage.clientHeight || 540);

    annoCanvas.width = w;
    annoCanvas.height = h;
    const actx = annoCanvas.getContext('2d');
    actx.clearRect(0, 0, w, h);
    drawSmoothStrokes(actx, w, h, strokes);
    annoCanvas.classList.remove('hidden');
  }

  function loadImageSafe(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function wrapCampusText(targetCtx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return y;
    let line = '';
    let drawn = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (targetCtx.measureText(test).width > maxWidth && line) {
        targetCtx.fillText(line, x, y);
        y += lineHeight;
        drawn++;
        line = words[i];
        if (maxLines && drawn >= maxLines) return y;
      } else {
        line = test;
      }
    }
    if (line && (!maxLines || drawn < maxLines)) {
      targetCtx.fillText(line, x, y);
      y += lineHeight;
    }
    return y;
  }

  async function renderCampusSlideWithAnnotations(slideIdx0, exportData, outW = 1600) {
    const slideMeta = (exportData && Array.isArray(exportData.slides))
      ? exportData.slides.find(s => Number(s.slideIndex) === slideIdx0)
      : null;
    const aspect = (slideMeta && slideMeta.aspectRatio) ? Math.max(1.2, Math.min(2.2, Number(slideMeta.aspectRatio))) : (16 / 9);
    const outH = Math.round(outW / aspect);

    const offscreen = document.createElement('canvas');
    offscreen.width = outW;
    offscreen.height = outH;
    const octx = offscreen.getContext('2d');

    octx.fillStyle = (slideMeta && slideMeta.isPptx) ? '#141812' : '#FBF9F5';
    octx.fillRect(0, 0, outW, outH);

    if (activePdfDoc) {
      const pageNum = Math.max(1, Math.min(activePdfDoc.numPages, slideIdx0 + 1));
      const page = await activePdfDoc.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      const fitScale = Math.min((outW * 0.94) / baseVp.width, (outH * 0.94) / baseVp.height);
      const vp = page.getViewport({ scale: Math.max(1, fitScale) });
      const tmp = document.createElement('canvas');
      tmp.width = Math.round(vp.width);
      tmp.height = Math.round(vp.height);
      await page.render({ canvasContext: tmp.getContext('2d'), viewport: vp }).promise;
      octx.drawImage(tmp, (outW - tmp.width) / 2, (outH - tmp.height) / 2, tmp.width, tmp.height);
    } else if (slideMeta && slideMeta.imageDataUrl) {
      try {
        const img = await loadImageSafe(slideMeta.imageDataUrl);
        const s = Math.min(outW / img.width, outH / img.height);
        const dw = img.width * s;
        const dh = img.height * s;
        octx.drawImage(img, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
      } catch (e) {}
    } else {
      const isDark = Boolean(slideMeta && slideMeta.isPptx);
      octx.strokeStyle = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(74,82,64,0.18)';
      octx.lineWidth = 2;
      octx.strokeRect(36, 36, outW - 72, outH - 72);
      octx.textAlign = 'center';

      const courseTitle = (activeRoom && activeRoom.courseName) || (exportData && exportData.room && exportData.room.courseName) || 'VirtualClicker Campus';
      octx.fillStyle = isDark ? '#38bdf8' : '#4A5240';
      octx.font = '700 22px system-ui, -apple-system, sans-serif';
      octx.fillText(courseTitle, outW / 2, 130);

      let heading = (slideMeta && slideMeta.title) || `Slide ${slideIdx0 + 1}`;
      let bodyText = '';
      if (slideMeta && slideMeta.html) {
        const tmp = document.createElement('div');
        tmp.innerHTML = slideMeta.html;
        const h = tmp.querySelector('h1, h2, h3');
        if (h && h.textContent.trim()) heading = h.textContent.trim();
        bodyText = Array.from(tmp.querySelectorAll('p, li')).map(n => n.textContent.trim()).filter(Boolean).slice(0, 4).join(' • ');
      }

      octx.fillStyle = isDark ? '#f4f1ea' : '#272C21';
      octx.font = '800 48px system-ui, -apple-system, sans-serif';
      let nextY = wrapCampusText(octx, heading, outW / 2, 220, outW - 220, 60, 3);

      if (bodyText) {
        octx.fillStyle = isDark ? '#cbd5e1' : '#525b49';
        octx.font = '500 26px system-ui, -apple-system, sans-serif';
        wrapCampusText(octx, bodyText, outW / 2, nextY + 30, outW - 260, 38, 5);
      }

      const totalCount = activePdfDoc ? activePdfDoc.numPages : ((activeRoom && activeRoom.totalSlides) || (exportData && exportData.room && exportData.room.totalSlides) || 1);
      octx.fillStyle = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(74,82,64,0.6)';
      octx.font = '600 18px system-ui, -apple-system, sans-serif';
      octx.textAlign = 'right';
      octx.fillText(`Slide ${slideIdx0 + 1} / ${totalCount}`, outW - 56, outH - 54);
    }

    const strokes = resolveStrokesForSlideIndex(exportData, slideIdx0);
    if (strokes.length > 0) {
      drawSmoothStrokes(octx, outW, outH, strokes);
    }
    return offscreen;
  }

  // Render Current Slide (PDF via PDF.js or Text Fallback)
  async function renderCurrentSlide() {
    if (!activeRoom) return;
    const canvas = document.getElementById('campus-pdf-canvas');
    const placeholder = document.getElementById('campus-slide-placeholder');
    const counter = document.getElementById('live-slide-counter');
    const current = activeRoom.currentSlide || 1;
    let total = activeRoom.totalSlides || 1;

    await fetchExportAnnotatedData(activeRoom.roomId);

    if (activeRoom.activeFileId) {
      try {
        const viewUrl = `/api/campus/rooms/${encodeURIComponent(activeRoom.roomId)}/files/${encodeURIComponent(activeRoom.activeFileId)}/view?token=${encodeURIComponent(authToken)}`;
        if (!activePdfDoc || activePdfDoc._fileId !== activeRoom.activeFileId) {
          const resp = await fetch(viewUrl);
          const contentType = resp.headers.get('content-type') || '';
          if (contentType.includes('pdf') && window.pdfjsLib) {
            const buf = await resp.arrayBuffer();
            activePdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
            activePdfDoc._fileId = activeRoom.activeFileId;
          } else {
            activePdfDoc = null;
          }
        }

        if (activePdfDoc) {
          total = activePdfDoc.numPages;
          activeRoom.totalSlides = total;
          const pageNum = Math.max(1, Math.min(total, current));
          const page = await activePdfDoc.getPage(pageNum);
          const viewport = page.getViewport({ scale: 1.35 });
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          canvas.classList.remove('hidden');
          placeholder.classList.add('hidden');
          counter.textContent = `Slide ${pageNum} / ${total}`;
          renderCampusLiveAnnotationOverlay(pageNum - 1);
          return;
        }
      } catch (err) {
        console.warn('PDF render info:', err.message);
      }
    }

    canvas.classList.add('hidden');
    placeholder.classList.remove('hidden');
    counter.textContent = `Slide ${current} / ${total}`;
    document.getElementById('campus-slide-label').textContent = `${activeRoom.courseName} — Slide #${current}`;
    renderCampusLiveAnnotationOverlay(Math.max(0, current - 1));
  }

  document.getElementById('btn-campus-export-png').addEventListener('click', async () => {
    if (!activeRoom) return;
    try {
      showCustomToast('🖼️ Merender slide aktif & anotasi ke PNG...', 'info');
      const exportData = await fetchExportAnnotatedData(activeRoom.roomId);
      const slideIdx0 = Math.max(0, (activeRoom.currentSlide || 1) - 1);
      const offscreen = await renderCampusSlideWithAnnotations(slideIdx0, exportData, 1920);
      const link = document.createElement('a');
      link.href = offscreen.toDataURL('image/png');
      link.download = `Campus-${activeRoom.accessCode || activeRoom.roomId}-Slide-${slideIdx0 + 1}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showCustomToast(`✅ Slide ${slideIdx0 + 1} berhasil diexport ke PNG!`, 'success');
    } catch (err) {
      console.error('Campus Export PNG error:', err);
      await showAlertDialog({ title: 'Gagal Export', message: 'Gagal merender slide PNG.', type: 'danger' });
    }
  });

  document.getElementById('btn-campus-export-pdf').addEventListener('click', async () => {
    if (!activeRoom) return;
    const printSheet = document.getElementById('campus-print-export-sheet');
    if (!printSheet) return;
    try {
      const exportData = await fetchExportAnnotatedData(activeRoom.roomId);
      const total = Math.max(
        1,
        activePdfDoc ? activePdfDoc.numPages : ((exportData && exportData.room && exportData.room.totalSlides) || activeRoom.totalSlides || 1)
      );
      showCustomToast(`📄 Menyiapkan ${total} slide beranotasi untuk Export PDF...`, 'info');
      printSheet.innerHTML = '';

      for (let i = 0; i < total; i++) {
        const offscreen = await renderCampusSlideWithAnnotations(i, exportData, 1600);
        const pageDiv = document.createElement('div');
        pageDiv.className = 'campus-print-slide-page';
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
      console.error('Campus Export PDF error:', err);
      await showAlertDialog({ title: 'Gagal Export PDF', message: 'Gagal menyiapkan cetak PDF multi-slide.', type: 'danger' });
    }
  });

  // DOSEN Virtual Clicker Controls
  function emitDosenSlide(action, targetSlide) {
    if (!activeRoom) return;
    socket.emit('dosen:slide_change', {
      roomId: activeRoom.roomId,
      token: authToken,
      action,
      targetSlide,
      totalSlides: activePdfDoc ? activePdfDoc.numPages : (activeRoom.totalSlides || 10)
    }, (ack) => {
      if (ack && !ack.success) showCustomToast(ack.message, 'danger');
    });
  }

  document.getElementById('btn-slide-prev').addEventListener('click', () => emitDosenSlide('prev'));
  document.getElementById('btn-slide-next').addEventListener('click', () => emitDosenSlide('next'));
  document.getElementById('btn-slide-jump').addEventListener('click', () => {
    const num = parseInt(document.getElementById('input-slide-jump').value, 10) || 1;
    emitDosenSlide('jump', num);
  });

  // DOSEN Lock / Close / Export
  document.getElementById('btn-toggle-lock-room').addEventListener('click', async () => {
    const res = await apiFetch(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isLocked: !activeRoom.isLocked })
    });
    if (res.success) {
      activeRoom = res.data;
      updateRoomHeaderMeta();
      showCustomToast(activeRoom.isLocked ? 'Room dikunci!' : 'Kunci room dibuka!', 'success');
    }
  });

  document.getElementById('btn-close-room').addEventListener('click', async () => {
    const ok = await showConfirmDialog({
      title: 'Tutup Room Kelas',
      message: 'Tutup sesi kelas ini sekarang?',
      confirmText: 'Ya, Tutup',
      cancelText: 'Batal',
      type: 'warning'
    });
    if (!ok) return;
    const res = await apiFetch(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: false })
    });
    if (res.success) {
      showCustomToast('Room ditutup.', 'success');
      document.getElementById('btn-back-lobby').click();
    }
  });

  document.getElementById('btn-export-recap').addEventListener('click', () => {
    if (!activeRoom) return;
    window.open(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/recap/export?token=${encodeURIComponent(authToken)}`, '_blank');
  });

  // Upload Materi (Dosen) & Tugas (Mahasiswa)
  document.getElementById('form-upload-materi').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('input-materi-file');
    if (!fileInput.files.length) return;
    const fd = new FormData();
    fd.append('file', fileInput.files[0]);
    fd.append('isDownloadableByMahasiswa', document.getElementById('chk-allow-download').checked ? 'true' : 'false');
    const res = await apiFetch(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/files`, {
      method: 'POST',
      body: fd
    });
    if (res.success) {
      e.target.reset();
      showCustomToast(res.message, 'success');
      await refreshActiveRoomData();
    } else {
      await showAlertDialog({ title: 'Gagal', message: res.message, type: 'danger' });
    }
  });

  document.getElementById('form-upload-tugas').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('input-tugas-file');
    if (!fileInput.files.length) return;
    const fd = new FormData();
    fd.append('file', fileInput.files[0]);
    const res = await apiFetch(`/api/mahasiswa/rooms/${encodeURIComponent(activeRoom.roomId)}/tasks`, {
      method: 'POST',
      body: fd
    });
    if (res.success) {
      e.target.reset();
      showCustomToast(res.message, 'success');
      await refreshActiveRoomData();
    } else {
      await showAlertDialog({ title: 'Gagal', message: res.message, type: 'danger' });
    }
  });

  function renderFilesList(files) {
    const container = document.getElementById('room-files-list');
    container.innerHTML = '';
    if (!files || !files.length) {
      container.innerHTML = '<div style="font-size:0.84rem; color:var(--text-muted);">Belum ada berkas di room ini.</div>';
      return;
    }
    files.forEach(f => {
      const div = document.createElement('div');
      div.className = 'list-card';
      const isMateri = f.category === 'materi';
      const dlUrl = currentUser.role === 'dosen'
        ? `/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/files/${encodeURIComponent(f.fileId)}/download?token=${encodeURIComponent(authToken)}`
        : `/api/mahasiswa/rooms/${encodeURIComponent(activeRoom.roomId)}/files/${encodeURIComponent(f.fileId)}/download?token=${encodeURIComponent(authToken)}`;

      let controls = '';
      if (currentUser.role === 'dosen') {
        controls = `
          <a href="${dlUrl}" target="_blank" class="btn-secondary">⬇️ Unduh</a>
          ${isMateri ? `<button class="btn-secondary" data-toggle-dl="${f.fileId}" data-val="${!f.isDownloadableByMahasiswa}">${f.isDownloadableByMahasiswa ? '✅ Bisa Diunduh Mhs' : '🚫 Kunci Unduh'}</button>` : ''}
          ${isMateri ? `<button class="btn-primary" data-set-active="${f.fileId}">📽️ Tampilkan</button>` : ''}
        `;
      } else {
        if (!isMateri || f.isDownloadableByMahasiswa) {
          controls = `<a href="${dlUrl}" target="_blank" class="btn-secondary">⬇️ Unduh</a>`;
        } else {
          controls = `<span style="font-size:0.78rem; color:var(--text-muted);">🔒 Unduhan dikunci Dosen</span>`;
        }
      }

      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
          <div>
            <strong>${isMateri ? '📊' : '📝'} ${escapeHtml(f.originalName)}</strong>
            <div style="font-size:0.76rem; color:var(--text-muted);">${isMateri ? 'Materi Dosen' : 'Tugas: ' + escapeHtml(f.username)} • ${(f.fileSize / 1024).toFixed(1)} KB</div>
          </div>
          <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">${controls}</div>
        </div>
      `;

      const toggleBtn = div.querySelector('[data-toggle-dl]');
      if (toggleBtn) {
        toggleBtn.addEventListener('click', async () => {
          await apiFetch(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/files/${encodeURIComponent(f.fileId)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isDownloadableByMahasiswa: !f.isDownloadableByMahasiswa })
          });
          await refreshActiveRoomData();
        });
      }

      const activeBtn = div.querySelector('[data-set-active]');
      if (activeBtn) {
        activeBtn.addEventListener('click', async () => {
          await apiFetch(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/files/${encodeURIComponent(f.fileId)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ setActive: true })
          });
          await refreshActiveRoomData();
        });
      }

      container.appendChild(div);
    });
  }

  // Live Quiz
  document.getElementById('form-create-quiz').addEventListener('submit', async (e) => {
    e.preventDefault();
    const question = document.getElementById('quiz-question').value.trim();
    const options = document.getElementById('quiz-options').value.split(',').map(s => s.trim()).filter(Boolean);
    const correctVal = document.getElementById('quiz-correct-idx').value;
    const res = await apiFetch(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/quizzes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, options, correctOptionIndex: correctVal === '' ? null : Number(correctVal) })
    });
    if (res.success) {
      e.target.reset();
      showCustomToast('Kuis live diluncurkan!', 'success');
      await refreshActiveRoomData();
    } else {
      await showAlertDialog({ title: 'Gagal', message: res.message, type: 'danger' });
    }
  });

  function renderQuizzesList(quizzes) {
    const container = document.getElementById('room-quizzes-list');
    container.innerHTML = '';
    if (!quizzes || !quizzes.length) {
      container.innerHTML = '<div style="font-size:0.84rem; color:var(--text-muted);">Belum ada kuis atau polling live.</div>';
      return;
    }
    quizzes.forEach(q => {
      const div = document.createElement('div');
      div.className = 'list-card';
      const totalResp = q.responses ? q.responses.length : (q.totalResponses || 0);

      let optionsHtml = '';
      if (currentUser.role === 'mahasiswa') {
        optionsHtml = q.options.map((opt, idx) => {
          const picked = q.myResponse && q.myResponse.selectedOptionIndex === idx;
          const disabled = !q.isOpen || !!q.myResponse;
          return `<button class="${picked ? 'btn-primary' : 'btn-secondary'}" ${disabled ? 'disabled' : ''} data-opt="${idx}" style="margin:0.25rem 0.25rem 0 0;">${escapeHtml(opt)} ${picked ? '✓' : ''}</button>`;
        }).join('');
      } else {
        optionsHtml = q.options.map((opt, idx) => {
          const cnt = (q.responses || []).filter(r => r.selectedOptionIndex === idx).length;
          return `<div style="font-size:0.8rem; margin-top:0.25rem;">• ${escapeHtml(opt)}: <strong>${cnt} suara</strong></div>`;
        }).join('');
      }

      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${escapeHtml(q.question)}</strong>
          <span style="font-size:0.75rem; color:var(--text-muted);">${q.isOpen ? '🟢 Aktif' : '⏹ Ditutup'} (${totalResp} jawaban)</span>
        </div>
        <div style="margin-top:0.45rem;">${optionsHtml}</div>
        ${currentUser.role === 'dosen' && q.isOpen ? `<button class="btn-danger" data-close-quiz="${q.quizId}" style="margin-top:0.6rem; padding:0.3rem 0.65rem;">Tutup Kuis</button>` : ''}
      `;

      div.querySelectorAll('[data-opt]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.opt);
          const res = await apiFetch(`/api/mahasiswa/rooms/${encodeURIComponent(activeRoom.roomId)}/quizzes/${encodeURIComponent(q.quizId)}/answer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ selectedOptionIndex: idx })
          });
          if (res.success) {
            showCustomToast(res.message, 'success');
            await refreshActiveRoomData();
          } else {
            await showAlertDialog({ title: 'Info', message: res.message, type: 'warning' });
          }
        });
      });

      const closeBtn = div.querySelector('[data-close-quiz]');
      if (closeBtn) {
        closeBtn.addEventListener('click', async () => {
          await apiFetch(`/api/dosen/rooms/${encodeURIComponent(activeRoom.roomId)}/quizzes/${encodeURIComponent(q.quizId)}/close`, {
            method: 'PATCH'
          });
          await refreshActiveRoomData();
        });
      }

      container.appendChild(div);
    });
  }

  // Q&A
  document.getElementById('form-ask-question').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('input-question-text');
    const text = input.value.trim();
    if (!text) return;
    socket.emit('mahasiswa:ask_question', { roomId: activeRoom.roomId, token: authToken, text }, (ack) => {
      if (ack && ack.success) {
        input.value = '';
      } else {
        showCustomToast(ack?.message || 'Gagal mengirim pertanyaan.', 'danger');
      }
    });
  });

  function renderQuestionsList(questions) {
    const container = document.getElementById('room-questions-list');
    container.innerHTML = '';
    if (!questions || !questions.length) {
      container.innerHTML = '<div style="font-size:0.84rem; color:var(--text-muted);">Belum ada pertanyaan masuk.</div>';
      return;
    }
    questions.forEach(q => {
      const div = document.createElement('div');
      div.className = 'list-card';
      div.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem;">
          <div>
            <strong>${escapeHtml(q.fullName || q.mahasiswaUsername)}</strong>
            <span style="font-size:0.74rem; color:var(--text-muted);">${q.status === 'answered' ? '✅ Terjawab' : '💬 Menunggu'}</span>
            <div style="font-size:0.86rem; margin-top:0.25rem;">${escapeHtml(q.text)}</div>
          </div>
          ${currentUser.role === 'dosen' ? `
            <div style="display:flex; gap:0.3rem;">
              <button class="btn-secondary" data-q-ans="${q.questionId}" style="padding:0.25rem 0.5rem; font-size:0.74rem;">✅</button>
              <button class="btn-danger" data-q-del="${q.questionId}" style="padding:0.25rem 0.5rem; font-size:0.74rem;">🗑️</button>
            </div>
          ` : ''}
        </div>
      `;
      const ansBtn = div.querySelector('[data-q-ans]');
      if (ansBtn) {
        ansBtn.addEventListener('click', () => socket.emit('dosen:moderate_question', { roomId: activeRoom.roomId, token: authToken, questionId: q.questionId, status: 'answered' }));
      }
      const delBtn = div.querySelector('[data-q-del]');
      if (delBtn) {
        delBtn.addEventListener('click', () => socket.emit('dosen:moderate_question', { roomId: activeRoom.roomId, token: authToken, questionId: q.questionId, status: 'dismissed' }));
      }
      container.appendChild(div);
    });
  }

  function renderAttendanceTable(attendance) {
    const tbody = document.getElementById('room-attendance-tbody');
    tbody.innerHTML = '';
    if (!attendance || !attendance.length) {
      tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:var(--text-muted);">Belum ada mahasiswa yang bergabung.</td></tr>';
      return;
    }
    attendance.forEach(a => {
      const tr = document.createElement('tr');
      const t = new Date(a.joinedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      tr.innerHTML = `
        <td><strong>${escapeHtml(a.fullName || a.mahasiswaUsername)}</strong> <span style="font-size:0.75rem; color:var(--text-muted);">(@${escapeHtml(a.mahasiswaUsername)})</span></td>
        <td>${escapeHtml(a.nimOrNidn || '-')}</td>
        <td>${t}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  init();
});
