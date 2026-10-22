// VirtualClicker Admin Dashboard Engine
document.addEventListener('DOMContentLoaded', () => {
  const authToken = localStorage.getItem('virtualclicker_auth_token');

  // DOM Elements
  const adminUsernameLabel = document.getElementById('admin-username-label');
  const btnLogout = document.getElementById('btn-logout');
  const formCreateCode = document.getElementById('form-create-code');
  const inputClassName = document.getElementById('input-class-name');
  const inputCode = document.getElementById('input-code');
  const inputQuota = document.getElementById('input-quota');
  const foldersContainer = document.getElementById('folders-container');
  const studentActivityTbody = document.getElementById('student-activity-tbody');

  // Stats Elements
  const statTotalCodes = document.getElementById('stat-total-codes');
  const statTotalStudents = document.getElementById('stat-total-students');
  const statOnlineStudents = document.getElementById('stat-online-students');
  const statTotalQuota = document.getElementById('stat-total-quota');

  // Modal Elements
  const modalFolderStudents = document.getElementById('modal-folder-students');
  const modalFolderTitle = document.getElementById('modal-folder-title');
  const modalStudentsList = document.getElementById('modal-students-list');
  const btnCloseModal = document.getElementById('btn-close-modal');

  // Database Elements
  const dbStatusPill = document.getElementById('db-status-pill');
  const dbDot = document.getElementById('db-dot');
  const dbStatusText = document.getElementById('db-status-text');
  const modalDbInfo = document.getElementById('modal-db-info');
  const btnCloseDbModal = document.getElementById('btn-close-db-modal');
  const dbInfoDetails = document.getElementById('db-info-details');
  const dbLogsTbody = document.getElementById('db-logs-tbody');
  const btnRefreshLogs = document.getElementById('btn-refresh-logs');

  // User Management DOM Elements
  const usersTableTbody = document.getElementById('users-table-tbody');
  const btnRefreshUsers = document.getElementById('btn-refresh-users');
  const btnCleanupFiles = document.getElementById('btn-cleanup-files');
  const modalEditPassword = document.getElementById('modal-edit-password');
  const formEditPassword = document.getElementById('form-edit-password');
  const editPwdUsername = document.getElementById('edit-pwd-username');
  const editPwdNew = document.getElementById('edit-pwd-new');
  const btnCloseEditPwd = document.getElementById('btn-close-edit-pwd');
  const btnCancelEditPwd = document.getElementById('btn-cancel-edit-pwd');

  // Spectator DOM Elements
  const modalSpectator = document.getElementById('modal-spectator');
  const specRoomCode = document.getElementById('spec-room-code');
  const specOwnerName = document.getElementById('spec-owner-name');
  const specMaterialTitle = document.getElementById('spec-material-title');
  const specCurrentSlide = document.getElementById('spec-current-slide');
  const specTotalSlides = document.getElementById('spec-total-slides');
  const btnCloseSpectator = document.getElementById('btn-close-spectator');
  const specBtnPrev = document.getElementById('spec-btn-prev');
  const specBtnNext = document.getElementById('spec-btn-next');
  const specBtnLaser = document.getElementById('spec-btn-laser');
  const specLaserCanvas = document.getElementById('spec-laser-canvas');
  const specPointerHitbox = document.getElementById('spec-pointer-hitbox');
  const specPdfContainer = document.getElementById('spec-pdf-container');
  const specPdfCanvas = document.getElementById('spec-pdf-canvas');
  const specDocxContainer = document.getElementById('spec-docx-container');
  const specDocxWrapper = document.getElementById('spec-docx-wrapper');
  const specXlsxContainer = document.getElementById('spec-xlsx-container');
  const specXlsxTabs = document.getElementById('spec-xlsx-tabs');
  const specXlsxContent = document.getElementById('spec-xlsx-content');
  const specDefaultSlides = document.getElementById('spec-default-slides');
  const specSlideTitle = document.getElementById('spec-slide-title');
  const specSlideDesc = document.getElementById('spec-slide-desc');
  const specCustomMsg = document.getElementById('spec-custom-msg');
  const specBtnSendMsg = document.getElementById('spec-btn-send-msg');

  let accessCodesData = [];
  let studentsData = [];
  let allUsersData = [];
  let liveActivityMap = new Map();
  let socket = null;

  // Spectator Active State
  let activeSpectatorRoom = null;
  let spectatorDoc = null;
  let spectatorMode = 'default';
  let spectatorSlide = 1;
  let spectatorTotal = 1;
  let specAdminLaserActive = false;
  let specStudentLaser = { x: 0.5, y: 0.5, active: false };
  let specAdminLaser = { x: 0.5, y: 0.5, active: false };
  let specPdfDoc = null;
  let specCachedFileId = null;

  // 1. Verifikasi Autentikasi Admin
  async function verifyAdminAuth() {
    if (!authToken) {
      alert('Sesi belum ada! Silakan login sebagai Admin terlebih dahulu.');
      window.location.href = '/';
      return;
    }

    try {
      const res = await fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (!data.success || data.user.role !== 'admin') {
        alert('Akses ditolak! Halaman ini hanya untuk Administrator (TRICKSTER).');
        window.location.href = '/';
        return;
      }
      adminUsernameLabel.textContent = data.user.username;
      
      // Load Data
      await loadDbStatus();
      await loadCodesAndFolders();
      await loadStudentsActivity();
      await loadAllUsers();
      await loadActivityLogs();
      initAdminSocket();
    } catch (err) {
      console.error('Auth error:', err);
      window.location.href = '/';
    }
  }

  // 2. Load Folder Kode Akses Kelas
  async function loadCodesAndFolders() {
    try {
      const res = await fetch('/api/admin/codes', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        accessCodesData = data.data || [];
        renderFoldersGrid();
        updateStats();
      }
    } catch (err) {
      console.error('Error loading codes:', err);
    }
  }

  // 3. Render Folder Grid
  function renderFoldersGrid() {
    foldersContainer.innerHTML = '';
    if (accessCodesData.length === 0) {
      foldersContainer.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: #64748b;">
          Belum ada kode akses kelas. Buat kode akses baru di atas untuk memulai!
        </div>
      `;
      return;
    }

    accessCodesData.forEach(item => {
      const card = document.createElement('div');
      card.className = 'folder-card';
      
      const percent = Math.min(100, Math.round((item.usedCount / item.quota) * 100));

      card.innerHTML = `
        <div class="folder-top">
          <div class="folder-icon-title">
            <div class="folder-icon">📁</div>
            <div class="folder-title-box">
              <h3>${escapeHtml(item.name)}</h3>
              <div class="code-tag" title="Klik untuk salin kode" onclick="copyCode('${item.code}')">
                <span>🔑 ${item.code}</span>
                <span style="font-size: 0.7rem; color: #64748b;">📋</span>
              </div>
            </div>
          </div>
          <button class="btn-delete-folder" title="Hapus Kode Akses" onclick="deleteCode('${item.code}')">&times;</button>
        </div>

        <div class="quota-box">
          <div class="quota-label-row">
            <span>Kuota Pendaftaran:</span>
            <span class="quota-numbers">${item.usedCount} / ${item.quota} Siswa</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${percent}%;"></div>
          </div>
        </div>

        <div class="folder-actions">
          <button class="btn-view-students" onclick="openFolderStudents('${item.code}')">
            <span>👥</span> Lihat Siswa (${item.students ? item.students.length : item.usedCount})
          </button>
        </div>
      `;
      foldersContainer.appendChild(card);
    });
  }

  // 4. Buat Kode Akses Baru
  formCreateCode.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = inputClassName.value.trim();
    const code = inputCode.value.trim().toUpperCase();
    const quota = parseInt(inputQuota.value, 10);

    try {
      const res = await fetch('/api/admin/codes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ name, code, quota })
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        inputClassName.value = '';
        inputCode.value = '';
        inputQuota.value = '32';
        await loadCodesAndFolders();
      } else {
        alert(data.message);
      }
    } catch (err) {
      alert('Gagal membuat kode akses.');
    }
  });

  // 5. Salin Kode Akses
  window.copyCode = function(code) {
    navigator.clipboard.writeText(code).then(() => {
      alert(`Kode akses ${code} berhasil disalin ke clipboard! Bagikan kode ini ke siswa Anda.`);
    });
  };

  // 6. Hapus Kode Akses
  window.deleteCode = async function(code) {
    if (confirm(`Yakin ingin menghapus kode akses ${code}?`)) {
      try {
        const res = await fetch(`/api/admin/codes/${code}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const data = await res.json();
        if (data.success) {
          await loadCodesAndFolders();
        } else {
          alert(data.message);
        }
      } catch (err) {
        alert('Gagal menghapus kode.');
      }
    }
  };

  // 7. Modal Detail Siswa dalam Folder Kelas
  window.openFolderStudents = function(code) {
    const item = accessCodesData.find(c => c.code === code);
    if (!item) return;

    modalFolderTitle.textContent = `📁 Siswa Terdaftar: ${item.name} (${item.code})`;
    modalStudentsList.innerHTML = '';

    if (!item.students || item.students.length === 0) {
      modalStudentsList.innerHTML = '<p style="color: #64748b; text-align: center;">Belum ada siswa yang mendaftar dengan kode ini.</p>';
    } else {
      item.students.forEach((stu, idx) => {
        const div = document.createElement('div');
        div.className = 'student-list-item';
        const d = new Date(stu.registeredAt);
        const dateStr = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

        div.innerHTML = `
          <div>
            <strong>${idx + 1}. ${escapeHtml(stu.username)}</strong>
            <div style="font-size: 0.75rem; color: #64748b;">Mendaftar: ${dateStr}</div>
          </div>
          <span class="status-badge online" style="font-size: 0.7rem;">Terverifikasi</span>
        `;
        modalStudentsList.appendChild(div);
      });
    }

    modalFolderStudents.classList.remove('hidden');
  };

  btnCloseModal.addEventListener('click', () => {
    modalFolderStudents.classList.add('hidden');
  });

  // 8. Load Siswa & Pemantau Presentasi Real-Time
  async function loadStudentsActivity() {
    try {
      const res = await fetch('/api/admin/students', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        studentsData = data.data || [];
        renderStudentActivityTable();
        updateStats();
      }
    } catch (err) {
      console.error('Error loading students:', err);
    }
  }

  // 9. Render Tabel Pemantau Live
  function renderStudentActivityTable() {
    studentActivityTbody.innerHTML = '';
    if (studentsData.length === 0) {
      studentActivityTbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; color: #64748b; padding: 2rem;">
            Belum ada akun siswa yang terdaftar. Bagikan kode akses ke kelas Anda!
          </td>
        </tr>
      `;
      return;
    }

    studentsData.forEach(stu => {
      // Cek apakah ada data stream live dari memory map
      const live = liveActivityMap.get(stu.username.toLowerCase()) || stu.live || {};
      const tr = document.createElement('tr');

      const isOnline = !!live.isOnline;
      const statusBadge = isOnline 
        ? `<span class="status-badge online">🟢 Presentasi</span>` 
        : `<span class="status-badge offline">⚪ Offline</span>`;

      const remoteBadge = live.controllerConnected 
        ? `<span style="color: #10b981; font-weight:700;">📱 Terhubung</span>`
        : `<span style="color: #64748b;">⚠️ Belum HP</span>`;

      const material = escapeHtml(live.materialTitle || (isOnline ? 'Slide Bawaan' : '-'));
      const slideInfo = isOnline ? `Slide ${live.currentSlide || 1} / ${live.totalSlides || 7}` : '-';
      const roomCode = live.roomCode ? `<strong style="font-family:monospace; color:#38bdf8;">${live.roomCode}</strong>` : '-';

      let actionBtn = `<span style="color:#64748b; font-size:0.8rem;">Menunggu Sesi</span>`;
      if (isOnline && live.roomCode) {
        actionBtn = `
          <button class="btn-spectate-room" onclick="openSpectator('${live.roomCode}', '${escapeHtml(stu.username)}')" style="padding: 0.35rem 0.8rem; font-size: 0.78rem; background: linear-gradient(135deg, #0066ff, #00d4ff); color: #fff; font-weight: 700; border: none; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 0.35rem; box-shadow: 0 0 12px rgba(0, 212, 255, 0.4); transition: all 0.2s;">
            <span>👁️</span> Masuk / Pantau Room
          </button>
        `;
      }

      tr.innerHTML = `
        <td><strong>${escapeHtml(stu.username)}</strong></td>
        <td><span style="font-size:0.8rem; color:#94a3b8;">${escapeHtml(stu.className || stu.classCode)}</span></td>
        <td>${statusBadge}</td>
        <td><span class="material-tag">${material}</span></td>
        <td>${slideInfo}</td>
        <td>${remoteBadge}</td>
        <td>${roomCode}</td>
        <td>${actionBtn}</td>
      `;

      studentActivityTbody.appendChild(tr);
    });
  }

  // ==========================================
  // USER MANAGEMENT (LIHAT, EDIT PASSWORD, HAPUS AKUN)
  // ==========================================

  async function loadAllUsers() {
    try {
      const res = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        allUsersData = data.data || [];
        renderUsersTable();
      }
    } catch (err) {
      console.error('Error loading users:', err);
    }
  }

  function renderUsersTable() {
    if (!usersTableTbody) return;
    usersTableTbody.innerHTML = '';

    if (allUsersData.length === 0) {
      usersTableTbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; color: #64748b; padding: 2rem;">
            Belum ada akun pengguna tersimpan di database.
          </td>
        </tr>
      `;
      return;
    }

    allUsersData.forEach((u, idx) => {
      const tr = document.createElement('tr');
      const d = new Date(u.createdAt);
      const regDate = d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });

      const roleBadge = u.role === 'admin'
        ? `<span style="background: rgba(168, 85, 247, 0.2); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.4); padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 0.75rem;">👑 Admin</span>`
        : `<span style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.35); padding: 2px 8px; border-radius: 4px; font-weight: 600; font-size: 0.75rem;">🎓 Siswa</span>`;

      const fileBadge = `<span style="color: ${u.fileCount > 0 ? '#10b981' : '#94a3b8'}; font-weight: 700;">📁 ${u.fileCount} Berkas</span>`;

      let actionHtml = '';
      if (u.role === 'admin') {
        actionHtml = `<span style="color: #64748b; font-size: 0.8rem;">Akun Utama Admin</span>`;
      } else {
        actionHtml = `
          <div style="display: flex; gap: 0.4rem; align-items: center;">
            <button onclick="openEditPasswordModal('${escapeHtml(u.username)}')" style="background: rgba(0, 212, 255, 0.15); border: 1px solid rgba(0, 212, 255, 0.4); color: #00d4ff; padding: 0.35rem 0.65rem; border-radius: 6px; font-size: 0.75rem; font-weight: 700; cursor: pointer;" title="Ubah kata sandi siswa ini">
              ✏️ Edit Password
            </button>
            <button onclick="deleteUserAccount('${escapeHtml(u.username)}')" style="background: rgba(255, 51, 102, 0.15); border: 1px solid rgba(255, 51, 102, 0.4); color: #ff3366; padding: 0.35rem 0.65rem; border-radius: 6px; font-size: 0.75rem; font-weight: 700; cursor: pointer;" title="Hapus akun siswa">
              🗑️ Hapus
            </button>
          </div>
        `;
      }

      tr.innerHTML = `
        <td style="color: #94a3b8; font-size: 0.85rem;">${idx + 1}</td>
        <td><strong>${escapeHtml(u.username)}</strong></td>
        <td>${roleBadge}</td>
        <td><span style="font-size: 0.85rem; color: #cbd5e1;">${escapeHtml(u.className || u.classCode || 'Umum')}</span></td>
        <td>${fileBadge}</td>
        <td style="font-size: 0.82rem; color: #94a3b8;">${regDate}</td>
        <td>${actionHtml}</td>
      `;

      usersTableTbody.appendChild(tr);
    });
  }

  // Open Edit Password Modal
  window.openEditPasswordModal = function(username) {
    editPwdUsername.value = username;
    editPwdNew.value = '';
    modalEditPassword.classList.remove('hidden');
    editPwdNew.focus();
  };

  if (btnCloseEditPwd) {
    btnCloseEditPwd.addEventListener('click', () => modalEditPassword.classList.add('hidden'));
  }
  if (btnCancelEditPwd) {
    btnCancelEditPwd.addEventListener('click', () => modalEditPassword.classList.add('hidden'));
  }

  // Submit Edit Password
  if (formEditPassword) {
    formEditPassword.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = editPwdUsername.value;
      const newPassword = editPwdNew.value;

      if (!newPassword || newPassword.length < 6) {
        alert('Password baru minimal 6 karakter!');
        return;
      }

      try {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(username)}/password`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ newPassword })
        });
        const data = await res.json();
        if (data.success) {
          alert(`Kata sandi akun "${username}" berhasil diubah!`);
          modalEditPassword.classList.add('hidden');
          await loadActivityLogs();
        } else {
          alert(data.message || 'Gagal mengubah password');
        }
      } catch (err) {
        alert('Terjadi kesalahan koneksi server.');
      }
    });
  }

  // Delete User Account
  window.deleteUserAccount = async function(username) {
    if (confirm(`PERINGATAN: Apakah Anda yakin ingin menghapus akun siswa "${username}" beserta seluruh riwayatnya?`)) {
      try {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(username)}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const data = await res.json();
        if (data.success) {
          alert(`Akun "${username}" berhasil dihapus.`);
          await loadAllUsers();
          await loadStudentsActivity();
          await loadCodesAndFolders();
          await loadActivityLogs();
        } else {
          alert(data.message || 'Gagal menghapus pengguna.');
        }
      } catch (err) {
        alert('Gagal menghapus akun pengguna.');
      }
    }
  };

  // Refresh Users Button
  if (btnRefreshUsers) {
    btnRefreshUsers.addEventListener('click', async () => {
      btnRefreshUsers.textContent = '⏳ Menyegarkan...';
      await loadAllUsers();
      btnRefreshUsers.textContent = '🔄 Segarkan Pengguna';
    });
  }

  // Manual File Cleanup Button (> 3 Hari)
  if (btnCleanupFiles) {
    btnCleanupFiles.addEventListener('click', async () => {
      if (confirm('Jalankan pembersihan berkas tugas yang usianya sudah lebih dari 3 hari sekarang?')) {
        btnCleanupFiles.textContent = '⏳ Membersihkan...';
        try {
          const res = await fetch('/api/admin/files/cleanup', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${authToken}` }
          });
          const data = await res.json();
          alert(data.message || 'Pembersihan berkas selesai.');
          await loadAllUsers();
          await loadActivityLogs();
        } catch (err) {
          alert('Gagal melakukan pembersihan berkas.');
        } finally {
          btnCleanupFiles.textContent = '🧹 Bersihkan File Kadaluarsa (> 3 Hari)';
        }
      }
    });
  }

  // ==========================================
  // LIVE SPECTATOR & CO-PRESENTER SUPERVISOR MODE
  // ==========================================

  const specCtx = specLaserCanvas ? specLaserCanvas.getContext('2d') : null;

  function resizeSpectatorCanvas() {
    if (!specLaserCanvas || !specLaserCanvas.parentElement) return;
    specLaserCanvas.width = specLaserCanvas.parentElement.clientWidth;
    specLaserCanvas.height = specLaserCanvas.parentElement.clientHeight;
  }
  window.addEventListener('resize', resizeSpectatorCanvas);

  // Render Laser loop in Spectator window
  function drawSpectatorLaser() {
    if (!specCtx || !specLaserCanvas) return;
    specCtx.clearRect(0, 0, specLaserCanvas.width, specLaserCanvas.height);

    // 1. Draw Presenter's Laser (Cyan / Neon Blue)
    if (specStudentLaser.active) {
      const px = specStudentLaser.x * specLaserCanvas.width;
      const py = specStudentLaser.y * specLaserCanvas.height;

      // Glow
      const grad = specCtx.createRadialGradient(px, py, 2, px, py, 24);
      grad.addColorStop(0, 'rgba(0, 240, 255, 1)');
      grad.addColorStop(0.5, 'rgba(0, 240, 255, 0.4)');
      grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
      specCtx.fillStyle = grad;
      specCtx.beginPath();
      specCtx.arc(px, py, 24, 0, Math.PI * 2);
      specCtx.fill();

      // Dot
      specCtx.fillStyle = '#ffffff';
      specCtx.beginPath();
      specCtx.arc(px, py, 4, 0, Math.PI * 2);
      specCtx.fill();

      // Label Presenter
      specCtx.fillStyle = 'rgba(0, 212, 255, 0.9)';
      specCtx.font = 'bold 11px JetBrains Mono, monospace';
      specCtx.fillText('👨‍🎓 Presenter', px + 12, py - 6);
    }

    // 2. Draw Admin's Laser (Gold Crown / Yellow)
    if (specAdminLaser.active) {
      const ax = specAdminLaser.x * specLaserCanvas.width;
      const ay = specAdminLaser.y * specLaserCanvas.height;

      // Glow
      const grad = specCtx.createRadialGradient(ax, ay, 2, ax, ay, 28);
      grad.addColorStop(0, 'rgba(251, 191, 36, 1)');
      grad.addColorStop(0.5, 'rgba(251, 191, 36, 0.45)');
      grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      specCtx.fillStyle = grad;
      specCtx.beginPath();
      specCtx.arc(ax, ay, 28, 0, Math.PI * 2);
      specCtx.fill();

      // Dot
      specCtx.fillStyle = '#ffffff';
      specCtx.beginPath();
      specCtx.arc(ax, ay, 5, 0, Math.PI * 2);
      specCtx.fill();

      // Label Admin
      specCtx.fillStyle = 'rgba(251, 191, 36, 0.95)';
      specCtx.font = 'bold 11px JetBrains Mono, monospace';
      specCtx.fillText('👑 Admin (TRICKSTER)', ax + 14, ay - 6);
    }

    requestAnimationFrame(drawSpectatorLaser);
  }
  requestAnimationFrame(drawSpectatorLaser);

  // Buka Live Spectator Room
  window.openSpectator = function(roomCode, username) {
    if (!socket || !socket.connected) {
      alert('Koneksi WebSockets ke server belum siap. Mohon tunggu...');
      return;
    }

    activeSpectatorRoom = roomCode.toUpperCase().trim();
    specRoomCode.textContent = activeSpectatorRoom;
    specOwnerName.textContent = username;
    specMaterialTitle.textContent = 'Menghubungkan ke sesi siswa...';

    modalSpectator.classList.remove('hidden');
    resizeSpectatorCanvas();

    // Gabung sebagai penonton supervisor ke room siswa
    socket.emit('admin_join_spectate', { roomCode: activeSpectatorRoom, authToken }, (res) => {
      if (!res || !res.success) {
        alert(res ? res.message : 'Gagal bergabung ke ruangan!');
        closeSpectator();
        return;
      }

      console.log('[SPECTATOR] Bergabung berhasil ke room:', activeSpectatorRoom, res);
      const pres = res.presentation || {};
      spectatorMode = pres.mode || 'default';
      spectatorSlide = pres.currentSlide || (res.slideIndex + 1) || 1;
      spectatorTotal = pres.totalSlides || 7;
      specCurrentSlide.textContent = spectatorSlide;
      specTotalSlides.textContent = spectatorTotal;
      specMaterialTitle.textContent = pres.materialTitle || 'Slide Bawaan Siswa';

      loadSpectatorContent(pres);
    });
  };

  // Muat Konten Materi di Spectator View
  async function loadSpectatorContent(pres) {
    // Reset Views
    specPdfContainer.style.display = 'none';
    specDocxContainer.style.display = 'none';
    specXlsxContainer.style.display = 'none';
    specDefaultSlides.style.display = 'none';

    if (pres.mode === 'pdf' && pres.fileId) {
      specPdfContainer.style.display = 'flex';
      await renderSpectatorPdf(pres.fileId, spectatorSlide);
    } else if (pres.mode === 'docx' && pres.fileId) {
      specDocxContainer.style.display = 'block';
      await renderSpectatorDocx(pres.fileId);
    } else if (pres.mode === 'xlsx' && pres.fileId) {
      specXlsxContainer.style.display = 'block';
      await renderSpectatorXlsx(pres.fileId);
    } else {
      // Default slides
      specDefaultSlides.style.display = 'flex';
      specSlideTitle.textContent = pres.materialTitle || `Slide Halaman #${spectatorSlide}`;
      specSlideDesc.textContent = `Mahasiswa sedang menampilkan materi presentasi aktif di slide ${spectatorSlide} dari ${spectatorTotal}.`;
    }
  }

  // Render PDF untuk Spectator
  async function renderSpectatorPdf(fileId, pageNum) {
    try {
      if (specCachedFileId !== fileId || !specPdfDoc) {
        specMaterialTitle.textContent = 'Memuat berkas PDF...';
        const res = await fetch(`/api/files/raw/${fileId}`);
        const buffer = await res.arrayBuffer();
        specPdfDoc = await pdfjsLib.getDocument({ data: buffer }).promise;
        specCachedFileId = fileId;
        spectatorTotal = specPdfDoc.numPages;
        specTotalSlides.textContent = spectatorTotal;
      }

      const page = await specPdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.5 });
      specPdfCanvas.width = viewport.width;
      specPdfCanvas.height = viewport.height;
      const ctx = specPdfCanvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;
      specMaterialTitle.textContent = 'Dokumen PDF Presentasi Siswa';
    } catch (err) {
      console.warn('Spectator PDF error:', err);
    }
  }

  // Render DOCX untuk Spectator
  async function renderSpectatorDocx(fileId) {
    try {
      specMaterialTitle.textContent = 'Memuat dokumen Word (DOCX)...';
      const res = await fetch(`/api/files/raw/${fileId}`);
      const buffer = await res.arrayBuffer();
      specDocxWrapper.innerHTML = '';
      if (window.docx) {
        await docx.renderAsync(buffer, specDocxWrapper, null, { className: 'docx-preview', inWrapper: true });
      }
      specMaterialTitle.textContent = 'Dokumen Word (DOCX)';
    } catch (err) {
      console.warn('Spectator DOCX error:', err);
    }
  }

  // Render XLSX untuk Spectator
  async function renderSpectatorXlsx(fileId) {
    try {
      specMaterialTitle.textContent = 'Memuat spreadsheet Excel (XLSX)...';
      const res = await fetch(`/api/files/raw/${fileId}`);
      const buffer = await res.arrayBuffer();
      if (window.XLSX) {
        const workbook = XLSX.read(buffer, { type: 'array' });
        specXlsxTabs.innerHTML = '';
        specXlsxContent.innerHTML = '';

        workbook.SheetNames.forEach((name, idx) => {
          const tabBtn = document.createElement('button');
          tabBtn.textContent = name;
          tabBtn.style.cssText = `background: ${idx === 0 ? '#0066ff' : 'rgba(255,255,255,0.08)'}; color: #fff; border: 1px solid rgba(255,255,255,0.2); padding: 0.35rem 0.75rem; border-radius: 6px; font-size: 0.75rem; font-weight: 700; cursor: pointer;`;
          tabBtn.onclick = () => {
            Array.from(specXlsxTabs.children).forEach(c => c.style.background = 'rgba(255,255,255,0.08)');
            tabBtn.style.background = '#0066ff';
            const html = XLSX.utils.sheet_to_html(workbook.Sheets[name]);
            specXlsxContent.innerHTML = html;
          };
          specXlsxTabs.appendChild(tabBtn);
        });

        const initialHtml = XLSX.utils.sheet_to_html(workbook.Sheets[workbook.SheetNames[0]]);
        specXlsxContent.innerHTML = initialHtml;
      }
      specMaterialTitle.textContent = 'Berkas Excel (XLSX)';
    } catch (err) {
      console.warn('Spectator XLSX error:', err);
    }
  }

  // Tutup Spectator Window
  function closeSpectator() {
    modalSpectator.classList.add('hidden');
    activeSpectatorRoom = null;
    specAdminLaserActive = false;
    specPointerHitbox.style.display = 'none';
    specBtnLaser.textContent = '👑 Sorot Laser Emas Admin (OFF)';
    specBtnLaser.style.background = 'rgba(245, 158, 11, 0.15)';
    specAdminLaser.active = false;
    specStudentLaser.active = false;
  }

  if (btnCloseSpectator) {
    btnCloseSpectator.addEventListener('click', closeSpectator);
  }

  // Admin Slide Navigation (Next / Prev)
  if (specBtnNext) {
    specBtnNext.addEventListener('click', () => {
      if (!activeSpectatorRoom) return;
      socket.emit('admin_slide_action', { roomCode: activeSpectatorRoom, action: 'next' });
    });
  }

  if (specBtnPrev) {
    specBtnPrev.addEventListener('click', () => {
      if (!activeSpectatorRoom) return;
      socket.emit('admin_slide_action', { roomCode: activeSpectatorRoom, action: 'prev' });
    });
  }

  // Admin Laser Pointer Toggle
  if (specBtnLaser) {
    specBtnLaser.addEventListener('click', () => {
      specAdminLaserActive = !specAdminLaserActive;
      if (specAdminLaserActive) {
        specBtnLaser.textContent = '👑 Sorot Laser Emas Admin (AKTIF)';
        specBtnLaser.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
        specBtnLaser.style.color = '#fff';
        specPointerHitbox.style.display = 'block';
      } else {
        specBtnLaser.textContent = '👑 Sorot Laser Emas Admin (OFF)';
        specBtnLaser.style.background = 'rgba(245, 158, 11, 0.15)';
        specBtnLaser.style.color = '#f59e0b';
        specPointerHitbox.style.display = 'none';
        specAdminLaser.active = false;
        if (activeSpectatorRoom) {
          socket.emit('admin_pointer_move', { roomCode: activeSpectatorRoom, x: 0.5, y: 0.5, active: false });
        }
      }
    });
  }

  // Pointer Movement by Admin on Hitbox
  if (specPointerHitbox) {
    specPointerHitbox.addEventListener('mousemove', (e) => {
      if (!specAdminLaserActive || !activeSpectatorRoom) return;
      const rect = specPointerHitbox.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

      specAdminLaser.x = x;
      specAdminLaser.y = y;
      specAdminLaser.active = true;

      socket.emit('admin_pointer_move', {
        roomCode: activeSpectatorRoom,
        x,
        y,
        active: true
      });
    });

    specPointerHitbox.addEventListener('mouseleave', () => {
      if (!specAdminLaserActive || !activeSpectatorRoom) return;
      specAdminLaser.active = false;
      socket.emit('admin_pointer_move', {
        roomCode: activeSpectatorRoom,
        x: 0.5,
        y: 0.5,
        active: false
      });
    });
  }

  // Quick Reaction Buttons Click Handler
  document.querySelectorAll('.spec-reaction-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!activeSpectatorRoom) return;
      const type = btn.getAttribute('data-reaction');
      const text = btn.getAttribute('data-text');
      socket.emit('admin_send_reaction', {
        roomCode: activeSpectatorRoom,
        type,
        message: text
      });
      // Flash effect on button
      btn.style.transform = 'scale(0.92)';
      setTimeout(() => btn.style.transform = 'scale(1)', 150);
    });
  });

  // Custom Message Sending to Presenter Screen
  function sendCustomMessageToPresenter() {
    if (!activeSpectatorRoom || !specCustomMsg) return;
    const msg = specCustomMsg.value.trim();
    if (!msg) return;

    socket.emit('admin_send_reaction', {
      roomCode: activeSpectatorRoom,
      type: 'custom',
      message: `💬 Pesan Admin: ${msg}`
    });

    specCustomMsg.value = '';
    alert('Pesan berhasil ditampilkan di layar proyektor presentasi siswa!');
  }

  if (specBtnSendMsg) {
    specBtnSendMsg.addEventListener('click', sendCustomMessageToPresenter);
  }
  if (specCustomMsg) {
    specCustomMsg.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        sendCustomMessageToPresenter();
      }
    });
  }

  // 10. Update Quick Stats Counter
  function updateStats() {
    statTotalCodes.textContent = accessCodesData.length;
    statTotalStudents.textContent = studentsData.length;

    let onlineCount = 0;
    studentsData.forEach(s => {
      const live = liveActivityMap.get(s.username.toLowerCase()) || s.live;
      if (live && live.isOnline) onlineCount++;
    });
    statOnlineStudents.textContent = onlineCount;

    let totalQ = 0;
    accessCodesData.forEach(c => totalQ += (c.quota || 0));
    statTotalQuota.textContent = totalQ;
  }

  // 11. WebSocket Connection Khusus Admin untuk Live Stream Monitoring
  function initAdminSocket() {
    socket = io();

    socket.on('connect', () => {
      console.log('[SOCKET] Admin connected. Joining admin channel...');
      socket.emit('join_admin_channel', { authToken }, (res) => {
        if (res && res.success) {
          console.log('[SOCKET] Bergabung ke admin channel live monitor!');
        }
      });
    });

    // Menerima update aktivitas presentasi secara live saat siswa berganti slide / materi!
    socket.on('activity_stream_update', (streamList) => {
      if (Array.isArray(streamList)) {
        streamList.forEach(act => {
          if (act.username) {
            liveActivityMap.set(act.username.toLowerCase(), act);
          }
        });
        renderStudentActivityTable();
        updateStats();
      }
    });

    // Menerima perpindahan slide saat sedang menonton di Spectator
    socket.on('sync_slide', (data) => {
      if (activeSpectatorRoom) {
        spectatorSlide = (data.current || 0) + 1;
        spectatorTotal = data.total || spectatorTotal;
        specCurrentSlide.textContent = spectatorSlide;
        specTotalSlides.textContent = spectatorTotal;

        if (spectatorMode === 'pdf' && specCachedFileId) {
          renderSpectatorPdf(specCachedFileId, spectatorSlide);
        } else if (spectatorMode === 'default') {
          specSlideTitle.textContent = `Slide Halaman #${spectatorSlide}`;
          specSlideDesc.textContent = `Mahasiswa sedang menampilkan materi presentasi aktif di slide ${spectatorSlide} dari ${spectatorTotal}.`;
        }
      }
    });

    // Menerima sinkronisasi pergantian materi presentasi siswa
    socket.on('spectator_presentation_sync', (pres) => {
      if (activeSpectatorRoom && pres) {
        spectatorMode = pres.mode || 'default';
        spectatorSlide = pres.currentSlide || 1;
        spectatorTotal = pres.totalSlides || spectatorTotal;
        specCurrentSlide.textContent = spectatorSlide;
        specTotalSlides.textContent = spectatorTotal;
        specMaterialTitle.textContent = pres.materialTitle || 'Slide Materi Presentasi';
        loadSpectatorContent(pres);
      }
    });

    // Menerima posisi laser pointer siswa saat sedang menonton
    socket.on('pointer_move', (data) => {
      if (activeSpectatorRoom && data) {
        specStudentLaser.x = data.x;
        specStudentLaser.y = data.y;
        specStudentLaser.active = true;
      }
    });

    socket.on('pointer_toggle', (data) => {
      if (activeSpectatorRoom && data) {
        specStudentLaser.active = !!data.active;
      }
    });

    // Jika host siswa keluar dari room
    socket.on('host_disconnected', () => {
      if (activeSpectatorRoom) {
        alert('Presenter telah mengakhiri sesi presentasi atau menutup ruangan.');
        closeSpectator();
        loadStudentsActivity();
      }
    });
  }

  // ==========================================
  // DATABASE STATUS & ONLINE CLOUD INTEGRATION
  // ==========================================
  let currentDbInfo = null;

  async function loadDbStatus() {
    try {
      const res = await fetch('/api/admin/db-status', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success && data.data) {
        currentDbInfo = data.data;
        renderDbStatus();
      }
    } catch (err) {
      console.warn('Error loading DB status:', err);
    }
  }

  function renderDbStatus() {
    if (!currentDbInfo) return;
    if (currentDbInfo.isOnline) {
      dbDot.style.background = '#10b981';
      dbDot.style.boxShadow = '0 0 8px #10b981';
      dbStatusText.textContent = '🟢 MongoDB Atlas Online';
      dbStatusPill.style.borderColor = 'rgba(16, 185, 129, 0.4)';
    } else {
      dbDot.style.background = '#eab308';
      dbDot.style.boxShadow = 'none';
      dbStatusText.textContent = '🟡 Mode File Lokal (JSON)';
      dbStatusPill.style.borderColor = 'rgba(234, 179, 8, 0.3)';
    }
  }

  if (dbStatusPill) {
    dbStatusPill.addEventListener('click', () => {
      if (!currentDbInfo) return;
      let html = '';
      if (currentDbInfo.isOnline) {
        html = `
          <div style="display:flex; align-items:center; gap:0.5rem; color:#10b981; font-weight:700; margin-bottom:0.5rem;">
            <span style="font-size:1.2rem;">🟢</span> Terhubung ke MongoDB Atlas Cloud
          </div>
          <p>Database saat ini online dan seluruh akun siswa, folder kelas, serta log aktivitas tersimpan otomatis di cloud cluster MongoDB Anda.</p>
        `;
      } else {
        html = `
          <div style="display:flex; align-items:center; gap:0.5rem; color:#f59e0b; font-weight:700; margin-bottom:0.5rem;">
            <span style="font-size:1.2rem;">🟡</span> Mode File Lokal (JSON) Aktif
          </div>
          <p>Data akun disimpan di berkas lokal (<code>users.json</code> & <code>access_codes.json</code>).</p>
          <p style="margin-top:0.35rem; color:#94a3b8;">Untuk mempublikasikan ke internet dengan database online gratis selamanya, ikuti panduan MongoDB Atlas di bawah ini.</p>
        `;
      }
      dbInfoDetails.innerHTML = html;
      modalDbInfo.classList.remove('hidden');
    });
  }

  if (btnCloseDbModal) {
    btnCloseDbModal.addEventListener('click', () => {
      modalDbInfo.classList.add('hidden');
    });
  }

  // ==========================================
  // AUDIT HISTORY ACTIVITY LOGS (DATABASE)
  // ==========================================
  async function loadActivityLogs() {
    try {
      const res = await fetch('/api/admin/activity-logs?limit=50', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        renderActivityLogs(data.data || []);
      }
    } catch (err) {
      console.warn('Error loading logs:', err);
    }
  }

  function renderActivityLogs(logs) {
    if (!dbLogsTbody) return;
    dbLogsTbody.innerHTML = '';

    if (logs.length === 0) {
      dbLogsTbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; color: #64748b; padding: 2rem;">
            Belum ada log riwayat presentasi yang tercatat di database.
          </td>
        </tr>
      `;
      return;
    }

    logs.forEach(log => {
      const tr = document.createElement('tr');
      const d = new Date(log.timestamp);
      const timeStr = d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });

      let eventBadge = '';
      if (log.event === 'room_created') {
        eventBadge = '<span style="color:#38bdf8; font-weight:700; background:rgba(56,189,248,0.12); padding:2px 8px; border-radius:4px;">⚡ Mulai Sesi</span>';
      } else if (log.event === 'controller_connected') {
        eventBadge = '<span style="color:#10b981; font-weight:700; background:rgba(16,185,129,0.12); padding:2px 8px; border-radius:4px;">📱 HP Terkoneksi</span>';
      } else if (log.event === 'room_closed') {
        eventBadge = '<span style="color:#94a3b8; font-weight:700; background:rgba(148,163,184,0.12); padding:2px 8px; border-radius:4px;">⏹ Sesi Selesai</span>';
      } else if (log.event === 'register') {
        eventBadge = '<span style="color:#a855f7; font-weight:700; background:rgba(168,85,247,0.12); padding:2px 8px; border-radius:4px;">👤 Registrasi</span>';
      } else if (log.event === 'login') {
        eventBadge = '<span style="color:#06b6d4; font-weight:700; background:rgba(6,182,212,0.12); padding:2px 8px; border-radius:4px;">🔑 Login</span>';
      } else {
        eventBadge = `<span style="color:#cbd5e1;">${escapeHtml(log.event)}</span>`;
      }

      const matInfo = log.materialTitle 
        ? `${escapeHtml(log.materialTitle)} (Slide ${log.currentSlide}/${log.totalSlides})`
        : '-';

      tr.innerHTML = `
        <td style="font-size:0.8rem; color:#94a3b8; white-space:nowrap;">${timeStr}</td>
        <td><strong>${escapeHtml(log.username)}</strong></td>
        <td><span style="font-size:0.8rem; color:#94a3b8;">${escapeHtml(log.classCode || '-')}</span></td>
        <td>${eventBadge}</td>
        <td><strong style="font-family:monospace; color:#38bdf8;">${escapeHtml(log.roomCode || '-')}</strong></td>
        <td style="font-size:0.82rem; color:#cbd5e1;">${matInfo}</td>
        <td style="font-size:0.82rem; color:#94a3b8;">${escapeHtml(log.details || '-')}</td>
      `;
      dbLogsTbody.appendChild(tr);
    });
  }

  if (btnRefreshLogs) {
    btnRefreshLogs.addEventListener('click', async () => {
      btnRefreshLogs.textContent = '⏳ Menyegarkan...';
      await loadActivityLogs();
      await loadDbStatus();
      btnRefreshLogs.textContent = '🔄 Segarkan Log';
    });
  }

  // Logout
  btnLogout.addEventListener('click', () => {
    if (confirm('Yakin ingin keluar dari panel admin?')) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      }).catch(() => {});
      localStorage.removeItem('virtualclicker_auth_token');
      window.location.href = '/';
    }
  });

  function escapeHtml(text) {
    if (!text) return '';
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return text.toString().replace(/[&<>"']/g, m => map[m]);
  }

  // Start Auth Check
  verifyAdminAuth();
});
