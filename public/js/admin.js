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

  // Campus RBAC Admin Elements
  const btnOpenCreateUser = document.getElementById('btn-open-create-user');
  const modalCreateUser = document.getElementById('modal-create-user');
  const formCreateUser = document.getElementById('form-create-user');
  const btnCloseCreateUser = document.getElementById('btn-close-create-user');
  const btnCancelCreateUser = document.getElementById('btn-cancel-create-user');
  const modalEditUser = document.getElementById('modal-edit-user');
  const formEditUser = document.getElementById('form-edit-user');
  const btnCloseEditUser = document.getElementById('btn-close-edit-user');
  const btnCancelEditUser = document.getElementById('btn-cancel-edit-user');
  const campusRoomsTbody = document.getElementById('campus-rooms-tbody');
  const btnRefreshCampusRooms = document.getElementById('btn-refresh-campus-rooms');
  const campusFilesTbody = document.getElementById('campus-files-tbody');
  const btnRefreshCampusFiles = document.getElementById('btn-refresh-campus-files');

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
  const specBtnPen = document.getElementById('spec-btn-pen');
  const specBtnClearInk = document.getElementById('spec-btn-clear-ink');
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
  let specAdminPenActive = false;
  let specIsMouseDrawing = false;
  let specCurrentStrokeId = null;
  let specAnnotationsBySlide = {};
  let specStudentLaser = { x: 0.5, y: 0.5, active: false };
  let specAdminLaser = { x: 0.5, y: 0.5, active: false };
  let specPdfDoc = null;
  let specCachedFileId = null;

  // 1. Verifikasi Autentikasi Admin
  async function verifyAdminAuth() {
    if (!authToken) {
      await showAlertDialog({
        title: 'Sesi Belum Ada',
        message: 'Silakan login sebagai Administrator terlebih dahulu.',
        type: 'warning'
      });
      window.location.href = 'index.html';
      return;
    }

    try {
      const res = await fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (!data.success || data.user.role !== 'admin') {
        await showAlertDialog({
          title: 'Akses Ditolak',
          message: 'Halaman ini khusus untuk Administrator (ADMIN).',
          type: 'danger'
        });
        window.location.href = 'index.html';
        return;
      }
      adminUsernameLabel.textContent = data.user.username;
      
      // Load Data
      await loadDbStatus();
      await loadCodesAndFolders();
      await loadStudentsActivity();
      await loadAllUsers();
      await loadCampusRooms();
      await loadCampusFiles();
      await loadActivityLogs();
      initAdminSocket();
    } catch (err) {
      console.error('Auth error:', err);
      window.location.href = 'index.html';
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
        showCustomToast(`✅ ${data.message || 'Kode akses berhasil dibuat!'}`, 'success');
        inputClassName.value = '';
        inputCode.value = '';
        inputQuota.value = '32';
        await loadCodesAndFolders();
      } else {
        await showAlertDialog({
          title: 'Gagal Membuat Kode',
          message: data.message || 'Tidak dapat membuat kode akses.',
          type: 'danger'
        });
      }
    } catch (err) {
      await showAlertDialog({
        title: 'Kesalahan Sistem',
        message: 'Gagal menghubungi server untuk membuat kode akses.',
        type: 'danger'
      });
    }
  });

  // 5. Salin Kode Akses
  window.copyCode = function(code) {
    navigator.clipboard.writeText(code).then(() => {
      showCustomToast(`📋 Kode akses <strong>${escapeHtml(code)}</strong> berhasil disalin ke clipboard!`, 'success');
    }).catch(() => {
      showAlertDialog({
        title: 'Kode Akses Kelas',
        message: `Silakan salin kode akses berikut:<br><strong style="font-size:1.3rem; letter-spacing:2px; font-family:monospace; color:var(--olive-green);">${escapeHtml(code)}</strong>`,
        type: 'info'
      });
    });
  };

  // 6. Hapus Kode Akses
  window.deleteCode = async function(code) {
    const confirmed = await showConfirmDialog({
      title: 'Hapus Folder & Kode Akses',
      message: `Apakah Anda yakin ingin menghapus kode akses <strong>${escapeHtml(code)}</strong>?`,
      detail: '⚠️ <strong>Perhatian:</strong> Siswa yang belum mendaftar tidak akan bisa lagi mendaftar menggunakan kode akses kelas ini.',
      confirmText: 'Ya, Hapus Kode',
      cancelText: 'Batal',
      type: 'danger'
    });

    if (!confirmed) return;

    try {
      const res = await fetch(`/api/admin/codes/${code}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        showCustomToast(`Kode akses "${code}" berhasil dihapus.`, 'success');
        await loadCodesAndFolders();
      } else {
        await showAlertDialog({
          title: 'Gagal Menghapus',
          message: data.message || 'Gagal menghapus kode akses.',
          type: 'danger'
        });
      }
    } catch (err) {
      await showAlertDialog({
        title: 'Kesalahan Sistem',
        message: 'Gagal menghubungi server.',
        type: 'danger'
      });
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
        ? `<span style="color: var(--success); font-weight:700;">📱 Terhubung</span>`
        : `<span style="color: var(--text-muted);">⚠️ Belum HP</span>`;

      const material = escapeHtml(live.materialTitle || (isOnline ? 'Slide Bawaan' : '-'));
      const slideInfo = isOnline ? `Slide ${live.currentSlide || 1} / ${live.totalSlides || 7}` : '-';
      const roomCode = live.roomCode ? `<strong style="font-family:var(--font-mono); color:var(--olive-green); background:var(--surface-warm); padding:2px 8px; border-radius:6px; border:1px solid var(--sand-cream);">${live.roomCode}</strong>` : '-';

      let actionBtn = `<span style="color:var(--text-muted); font-size:0.8rem;">Menunggu Sesi</span>`;
      if (isOnline && live.roomCode) {
        actionBtn = `
          <button class="btn-spectate-room" onclick="openSpectator('${live.roomCode}', '${escapeHtml(stu.username)}')" style="padding: 0.42rem 0.9rem; font-size: 0.8rem; background: var(--olive-green); color: var(--bg-ivory); font-weight: 700; border: none; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 0.45rem; box-shadow: 0 4px 12px rgba(74, 82, 64, 0.2); transition: all 0.2s;">
            <span>👁️</span> Masuk / Pantau Room
          </button>
        `;
      }

      tr.innerHTML = `
        <td>
          <strong>${escapeHtml(stu.username)}</strong>
          ${stu.email && stu.email !== '-' ? `<div style="font-size:0.75rem; color:var(--text-olive-muted);">${escapeHtml(stu.email)}</div>` : ''}
        </td>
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

      let roleBadge = `<span style="background: rgba(56, 189, 248, 0.15); color: #0284c7; border: 1px solid rgba(56, 189, 248, 0.35); padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 0.75rem;">🧑‍🎓 Mahasiswa</span>`;
      if (u.role === 'admin') {
        roleBadge = `<span style="background: rgba(168, 85, 247, 0.2); color: #9333ea; border: 1px solid rgba(168, 85, 247, 0.4); padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 0.75rem;">👑 Admin</span>`;
      } else if (u.role === 'dosen') {
        roleBadge = `<span style="background: rgba(245, 158, 11, 0.18); color: #b45309; border: 1px solid rgba(245, 158, 11, 0.4); padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 0.75rem;">🎓 Dosen</span>`;
      }

      const fileBadge = `<span style="color: ${u.fileCount > 0 ? '#10b981' : '#94a3b8'}; font-weight: 700;">📁 ${u.fileCount} Berkas</span>`;

      let actionHtml = '';
      if (u.role === 'admin' && u.username.toLowerCase() === 'admin') {
        actionHtml = `<span style="color: #64748b; font-size: 0.8rem;">Akun Utama Admin</span>`;
      } else {
        actionHtml = `
          <div style="display: flex; gap: 0.35rem; align-items: center; flex-wrap: wrap;">
            <button onclick="openEditUserModal('${escapeHtml(u.username)}')" style="background: var(--surface-warm); border: 1px solid var(--sand-cream); color: var(--olive-green); padding: 0.32rem 0.6rem; border-radius: 6px; font-size: 0.74rem; font-weight: 700; cursor: pointer;" title="Edit profil dan role pengguna">
              🛠️ Edit
            </button>
            <button onclick="openEditPasswordModal('${escapeHtml(u.username)}')" style="background: rgba(0, 212, 255, 0.12); border: 1px solid rgba(0, 150, 200, 0.35); color: #0284c7; padding: 0.32rem 0.6rem; border-radius: 6px; font-size: 0.74rem; font-weight: 700; cursor: pointer;" title="Reset kata sandi (Bcrypt)">
              🔑 Reset Sandi
            </button>
            <button onclick="deleteUserAccount('${escapeHtml(u.username)}')" style="background: rgba(255, 51, 102, 0.12); border: 1px solid rgba(255, 51, 102, 0.35); color: #e11d48; padding: 0.32rem 0.6rem; border-radius: 6px; font-size: 0.74rem; font-weight: 700; cursor: pointer;" title="Hapus akun pengguna">
              🗑️ Hapus
            </button>
          </div>
        `;
      }

      const subIdentity = [u.nimOrNidn && u.nimOrNidn !== '-' ? u.nimOrNidn : '', u.className || u.classCode || 'Umum'].filter(Boolean).join(' • ');

      tr.innerHTML = `
        <td style="color: #94a3b8; font-size: 0.85rem;">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(u.username)}</strong>
          ${u.fullName && u.fullName !== u.username ? `<div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(u.fullName)}</div>` : ''}
        </td>
        <td>${roleBadge}</td>
        <td><span style="font-size: 0.82rem; color: var(--text-olive-dark);">${escapeHtml(subIdentity)}</span></td>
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

  // Create User Modal Handlers
  if (btnOpenCreateUser && modalCreateUser) {
    btnOpenCreateUser.addEventListener('click', () => {
      if (formCreateUser) formCreateUser.reset();
      modalCreateUser.classList.remove('hidden');
    });
  }
  if (btnCloseCreateUser) btnCloseCreateUser.addEventListener('click', () => modalCreateUser.classList.add('hidden'));
  if (btnCancelCreateUser) btnCancelCreateUser.addEventListener('click', () => modalCreateUser.classList.add('hidden'));

  if (formCreateUser) {
    formCreateUser.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        fullName: document.getElementById('create-user-fullname').value.trim(),
        username: document.getElementById('create-user-username').value.trim(),
        email: document.getElementById('create-user-email').value.trim(),
        role: document.getElementById('create-user-role').value,
        nimOrNidn: document.getElementById('create-user-nim').value.trim(),
        password: document.getElementById('create-user-password').value
      };

      try {
        const res = await fetch('/api/admin/users', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          modalCreateUser.classList.add('hidden');
          showCustomToast(data.message || 'Akun berhasil dibuat!', 'success');
          await loadAllUsers();
          await loadStudentsActivity();
          await loadActivityLogs();
        } else {
          await showAlertDialog({ title: 'Gagal Membuat Akun', message: data.message, type: 'danger' });
        }
      } catch (err) {
        await showAlertDialog({ title: 'Kesalahan Sistem', message: 'Gagal menghubungi server.', type: 'danger' });
      }
    });
  }

  // Edit User Profile/Role Modal Handlers
  window.openEditUserModal = function(username) {
    const user = allUsersData.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (!user || !modalEditUser) return;
    document.getElementById('edit-user-username').value = user.username;
    document.getElementById('edit-user-fullname').value = user.fullName || user.username;
    document.getElementById('edit-user-email').value = user.email && user.email !== '-' ? user.email : '';
    document.getElementById('edit-user-role').value = user.role || 'mahasiswa';
    document.getElementById('edit-user-nim').value = user.nimOrNidn && user.nimOrNidn !== '-' ? user.nimOrNidn : '';
    modalEditUser.classList.remove('hidden');
  };
  if (btnCloseEditUser) btnCloseEditUser.addEventListener('click', () => modalEditUser.classList.add('hidden'));
  if (btnCancelEditUser) btnCancelEditUser.addEventListener('click', () => modalEditUser.classList.add('hidden'));

  if (formEditUser) {
    formEditUser.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('edit-user-username').value;
      const payload = {
        fullName: document.getElementById('edit-user-fullname').value.trim(),
        email: document.getElementById('edit-user-email').value.trim(),
        role: document.getElementById('edit-user-role').value,
        nimOrNidn: document.getElementById('edit-user-nim').value.trim()
      };
      try {
        const res = await fetch(`/api/admin/users/${encodeURIComponent(username)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          modalEditUser.classList.add('hidden');
          showCustomToast(data.message || 'Profil akun diperbarui!', 'success');
          await loadAllUsers();
          await loadActivityLogs();
        } else {
          await showAlertDialog({ title: 'Gagal Memperbarui', message: data.message, type: 'danger' });
        }
      } catch (err) {
        await showAlertDialog({ title: 'Kesalahan Sistem', message: 'Gagal menghubungi server.', type: 'danger' });
      }
    });
  }

  // Campus Rooms Monitor & Force Close
  async function loadCampusRooms() {
    if (!campusRoomsTbody) return;
    try {
      const res = await fetch('/api/admin/rooms', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (!data.success) return;
      const list = data.data || [];
      campusRoomsTbody.innerHTML = '';
      if (list.length === 0) {
        campusRoomsTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#64748b; padding:1.5rem;">Belum ada room kelas kampus yang dibuat oleh Dosen.</td></tr>`;
        return;
      }
      list.forEach(rm => {
        const tr = document.createElement('tr');
        const statusHtml = rm.isActive
          ? (rm.isLocked ? '<span class="status-badge" style="background:rgba(245,158,11,0.15); color:#b45309;">🔒 Terkunci</span>' : '<span class="status-badge online">🟢 Aktif</span>')
          : `<span class="status-badge offline">⏹ Ditutup${rm.closedBy ? ' (' + escapeHtml(rm.closedBy) + ')' : ''}</span>`;
        tr.innerHTML = `
          <td><strong>${escapeHtml(rm.courseName)}</strong><div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(rm.className)}</div></td>
          <td>${escapeHtml(rm.dosenName || rm.dosenUsername)}</td>
          <td><strong style="font-family:var(--font-mono); color:var(--olive-green); background:var(--surface-warm); padding:2px 8px; border-radius:6px; border:1px solid var(--sand-cream);">${escapeHtml(rm.accessCode)}</strong></td>
          <td><strong>${rm.participantCount || 0}</strong> Mahasiswa</td>
          <td>${rm.fileCount || 0} File • ${rm.quizCount || 0} Kuis</td>
          <td>${statusHtml}</td>
          <td>
            <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
              <a href="campus.html?roomId=${encodeURIComponent(rm.roomId)}" style="background:var(--olive-green); color:#fff; padding:0.32rem 0.65rem; border-radius:6px; font-size:0.75rem; font-weight:700; text-decoration:none;">👁️ Observer</a>
              ${rm.isActive ? `<button onclick="forceCloseCampusRoom('${escapeHtml(rm.roomId)}', '${escapeHtml(rm.courseName)}')" style="background:rgba(225,29,72,0.12); border:1px solid rgba(225,29,72,0.35); color:#e11d48; padding:0.32rem 0.65rem; border-radius:6px; font-size:0.75rem; font-weight:700; cursor:pointer;">⛔ Tutup Paksa</button>` : ''}
            </div>
          </td>
        `;
        campusRoomsTbody.appendChild(tr);
      });
    } catch (err) {
      console.error('Error loading campus rooms:', err);
    }
  }

  window.forceCloseCampusRoom = async function(roomId, courseName) {
    const confirmed = await showConfirmDialog({
      title: 'Tutup Paksa Room Kelas',
      message: `Tutup paksa room <strong>"${escapeHtml(courseName)}"</strong> sekarang?`,
      detail: 'Seluruh mahasiswa dan dosen di dalam room ini akan terputus dari sesi live.',
      confirmText: 'Ya, Tutup Paksa',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/admin/rooms/${encodeURIComponent(roomId)}/force-close`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        showCustomToast(data.message, 'success');
        await loadCampusRooms();
        await loadActivityLogs();
      } else {
        await showAlertDialog({ title: 'Gagal', message: data.message, type: 'danger' });
      }
    } catch (err) {
      await showAlertDialog({ title: 'Kesalahan', message: 'Gagal menghubungi server.', type: 'danger' });
    }
  };

  if (btnRefreshCampusRooms) {
    btnRefreshCampusRooms.addEventListener('click', async () => {
      btnRefreshCampusRooms.textContent = '⏳ Menyegarkan...';
      await loadCampusRooms();
      btnRefreshCampusRooms.textContent = '🔄 Segarkan Room Kelas';
    });
  }

  // All Campus Files Manager
  async function loadCampusFiles() {
    if (!campusFilesTbody) return;
    try {
      const res = await fetch('/api/admin/files', {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (!data.success) return;
      const list = data.data || [];
      campusFilesTbody.innerHTML = '';
      if (list.length === 0) {
        campusFilesTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748b; padding:1.5rem;">Belum ada berkas materi atau tugas yang diunggah.</td></tr>`;
        return;
      }
      list.forEach(f => {
        const tr = document.createElement('tr');
        const catBadge = f.category === 'materi'
          ? '<span style="background:rgba(245,158,11,0.16); color:#b45309; padding:2px 8px; border-radius:4px; font-weight:700; font-size:0.75rem;">📊 Materi Dosen</span>'
          : '<span style="background:rgba(16,185,129,0.15); color:#047857; padding:2px 8px; border-radius:4px; font-weight:700; font-size:0.75rem;">📝 Tugas Mahasiswa</span>';
        const kb = ((f.fileSize || 0) / 1024).toFixed(1) + ' KB';
        tr.innerHTML = `
          <td><strong>${escapeHtml(f.originalName)}</strong></td>
          <td>${catBadge}</td>
          <td>${escapeHtml(f.username)}</td>
          <td>${escapeHtml(f.courseName !== '-' ? `${f.courseName} (${f.accessCode})` : (f.className || 'Umum'))}</td>
          <td style="font-size:0.82rem; color:#64748b;">${kb}</td>
          <td>
            <a href="/api/admin/files/${encodeURIComponent(f.fileId)}/download?token=${encodeURIComponent(authToken)}" target="_blank" style="background:var(--surface-warm); border:1px solid var(--sand-cream); color:var(--olive-green); padding:0.32rem 0.7rem; border-radius:6px; font-size:0.75rem; font-weight:700; text-decoration:none;">⬇️ Unduh</a>
          </td>
        `;
        campusFilesTbody.appendChild(tr);
      });
    } catch (err) {
      console.error('Error loading campus files:', err);
    }
  }

  if (btnRefreshCampusFiles) {
    btnRefreshCampusFiles.addEventListener('click', async () => {
      btnRefreshCampusFiles.textContent = '⏳ Menyegarkan...';
      await loadCampusFiles();
      btnRefreshCampusFiles.textContent = '🔄 Segarkan Berkas';
    });
  }

  // Submit Edit Password
  if (formEditPassword) {
    formEditPassword.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = editPwdUsername.value;
      const newPassword = editPwdNew.value;

      if (!newPassword || newPassword.length < 6) {
        await showAlertDialog({
          title: 'Kata Sandi Kurang Panjang',
          message: 'Password baru minimal harus 6 karakter!',
          type: 'warning'
        });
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
          modalEditPassword.classList.add('hidden');
          showCustomToast(`Kata sandi akun "${username}" berhasil diubah!`, 'success');
          await loadActivityLogs();
        } else {
          await showAlertDialog({
            title: 'Gagal Mengubah Kata Sandi',
            message: data.message || 'Gagal mengubah password.',
            type: 'danger'
          });
        }
      } catch (err) {
        await showAlertDialog({
          title: 'Kesalahan Sistem',
          message: 'Terjadi kesalahan saat menghubungi server.',
          type: 'danger'
        });
      }
    });
  }

  // Delete User Account (Pop-up Peringatan Hapus Akun Elegan)
  window.deleteUserAccount = async function(username) {
    const confirmed = await showConfirmDialog({
      title: 'Hapus Akun Siswa',
      message: `Apakah Anda yakin ingin menghapus akun siswa <strong>"${escapeHtml(username)}"</strong>?`,
      detail: '⚠️ <strong>Peringatan Serius:</strong> Tindakan ini permanen. Seluruh riwayat presensi, aktivitas presentasi, dan berkas tugas milik siswa ini akan dihapus dari database.',
      confirmText: 'Ya, Hapus Akun',
      cancelText: 'Batal',
      type: 'danger'
    });

    if (!confirmed) return;

    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(username)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.success) {
        showCustomToast(`Akun "${username}" berhasil dihapus.`, 'success');
        await loadAllUsers();
        await loadStudentsActivity();
        await loadCodesAndFolders();
        await loadActivityLogs();
      } else {
        await showAlertDialog({
          title: 'Gagal Menghapus Akun',
          message: data.message || 'Gagal menghapus pengguna.',
          type: 'danger'
        });
      }
    } catch (err) {
      await showAlertDialog({
        title: 'Kesalahan Sistem',
        message: 'Gagal menghubungi server untuk menghapus akun.',
        type: 'danger'
      });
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
      const confirmed = await showConfirmDialog({
        title: 'Pembersihan Berkas Tugas',
        message: 'Jalankan pembersihan berkas tugas yang usianya sudah lebih dari 3 hari (72 jam) sekarang?',
        detail: '🧹 Berkas presentasi siswa yang kedaluwarsa akan dihapus secara fisik dari server untuk menghemat ruang penyimpanan.',
        confirmText: 'Bersihkan Sekarang',
        cancelText: 'Batal',
        type: 'warning'
      });

      if (!confirmed) return;

      btnCleanupFiles.textContent = '⏳ Membersihkan...';
      try {
        const res = await fetch('/api/admin/files/cleanup', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const data = await res.json();
        showCustomToast(data.message || 'Pembersihan berkas selesai.', 'success');
        await loadAllUsers();
        await loadActivityLogs();
      } catch (err) {
        await showAlertDialog({
          title: 'Gagal Membersihkan',
          message: 'Terjadi kesalahan saat melakukan pembersihan berkas.',
          type: 'danger'
        });
      } finally {
        btnCleanupFiles.textContent = '🧹 Bersihkan File Kadaluarsa (> 3 Hari)';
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

  function getSpecSlideKey() {
    return `${spectatorMode}:${Math.max(0, spectatorSlide - 1)}`;
  }

  function drawSpectatorStrokes(targetCtx, width, height, strokes) {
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

  // Render Laser & Ink Annotations loop in Spectator window
  function drawSpectatorLaser() {
    if (!specCtx || !specLaserCanvas) return;
    specCtx.clearRect(0, 0, specLaserCanvas.width, specLaserCanvas.height);

    // 0. Draw Student + Admin Annotations for Current Slide
    drawSpectatorStrokes(specCtx, specLaserCanvas.width, specLaserCanvas.height, specAnnotationsBySlide[getSpecSlideKey()]);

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
      specCtx.fillText('👑 Admin (ADMIN)', ax + 14, ay - 6);
    }

    requestAnimationFrame(drawSpectatorLaser);
  }
  requestAnimationFrame(drawSpectatorLaser);

  // Buka Live Spectator Room
  window.openSpectator = function(roomCode, username) {
    if (!socket || !socket.connected) {
      showCustomToast('⚠️ Koneksi WebSockets ke server belum siap. Mohon tunggu...', 'warning');
      return;
    }

    activeSpectatorRoom = roomCode.toUpperCase().trim();
    specRoomCode.textContent = activeSpectatorRoom;
    specOwnerName.textContent = username;
    specMaterialTitle.textContent = 'Menghubungkan ke sesi siswa...';

    modalSpectator.classList.remove('hidden');
    resizeSpectatorCanvas();

    // Gabung sebagai penonton supervisor ke room siswa
    socket.emit('admin_join_spectate', { roomCode: activeSpectatorRoom, authToken }, async (res) => {
      if (!res || !res.success) {
        await showAlertDialog({
          title: 'Gagal Memantau Ruangan',
          message: res ? res.message : 'Gagal bergabung ke ruangan presentasi siswa.',
          type: 'danger'
        });
        closeSpectator();
        return;
      }

      console.log('[SPECTATOR] Bergabung berhasil ke room:', activeSpectatorRoom, res);
      const pres = res.presentation || {};
      spectatorMode = pres.mode || 'default';
      spectatorSlide = pres.currentSlide || (res.slideIndex + 1) || 1;
      spectatorTotal = pres.totalSlides || 7;
      specAnnotationsBySlide = res.annotations || {};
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
          tabBtn.style.cssText = `background: ${idx === 0 ? 'var(--olive-green)' : 'var(--bg-surface-warm)'}; color: ${idx === 0 ? 'var(--bg-ivory)' : 'var(--text-olive)'}; border: 1px solid var(--sand-cream); padding: 0.4rem 0.85rem; border-radius: 6px; font-size: 0.78rem; font-weight: 700; cursor: pointer; transition: all 0.2s;`;
          tabBtn.onclick = () => {
            Array.from(specXlsxTabs.children).forEach(c => {
              c.style.background = 'var(--bg-surface-warm)';
              c.style.color = 'var(--text-olive)';
            });
            tabBtn.style.background = 'var(--olive-green)';
            tabBtn.style.color = 'var(--bg-ivory)';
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
    specAdminPenActive = false;
    specIsMouseDrawing = false;
    specCurrentStrokeId = null;
    specAnnotationsBySlide = {};
    specPointerHitbox.style.display = 'none';
    if (specBtnLaser) {
      specBtnLaser.textContent = '👑 Sorot Laser Emas Admin (OFF)';
      specBtnLaser.style.background = 'var(--warning-bg)';
      specBtnLaser.style.color = 'var(--warning)';
    }
    if (specBtnPen) {
      specBtnPen.textContent = '✏️ Pena Koreksi (OFF)';
      specBtnPen.style.background = 'var(--danger-bg)';
      specBtnPen.style.color = 'var(--danger)';
    }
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

  function updateSpecHitboxVisibility() {
    if (specPointerHitbox) {
      specPointerHitbox.style.display = (specAdminLaserActive || specAdminPenActive) ? 'block' : 'none';
    }
  }

  // Admin Laser Pointer Toggle
  if (specBtnLaser) {
    specBtnLaser.addEventListener('click', () => {
      specAdminLaserActive = !specAdminLaserActive;
      if (specAdminLaserActive) {
        specBtnLaser.textContent = '👑 Sorot Laser Emas Admin (AKTIF)';
        specBtnLaser.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
        specBtnLaser.style.color = '#fff';
      } else {
        specBtnLaser.textContent = '👑 Sorot Laser Emas Admin (OFF)';
        specBtnLaser.style.background = 'var(--warning-bg)';
        specBtnLaser.style.color = 'var(--warning)';
        specAdminLaser.active = false;
        if (activeSpectatorRoom) {
          socket.emit('admin_pointer_move', { roomCode: activeSpectatorRoom, x: 0.5, y: 0.5, active: false });
        }
      }
      updateSpecHitboxVisibility();
    });
  }

  // Admin Correction Pen Toggle
  if (specBtnPen) {
    specBtnPen.addEventListener('click', () => {
      specAdminPenActive = !specAdminPenActive;
      if (specAdminPenActive) {
        specBtnPen.textContent = '✏️ Pena Koreksi (AKTIF)';
        specBtnPen.style.background = '#C94A29';
        specBtnPen.style.color = '#fff';
        showCustomToast('✏️ Pena Koreksi Aktif: Klik & seret di layar presentasi siswa untuk memberi tanda.', 'info');
      } else {
        specBtnPen.textContent = '✏️ Pena Koreksi (OFF)';
        specBtnPen.style.background = 'var(--danger-bg)';
        specBtnPen.style.color = 'var(--danger)';
        specIsMouseDrawing = false;
      }
      updateSpecHitboxVisibility();
    });
  }

  if (specBtnClearInk) {
    specBtnClearInk.addEventListener('click', () => {
      if (!activeSpectatorRoom) return;
      const slideKey = getSpecSlideKey();
      specAnnotationsBySlide[slideKey] = [];
      socket.emit('draw_clear', { roomCode: activeSpectatorRoom, slideKey });
      showCustomToast('🧹 Coretan di slide ini dibersihkan.', 'success');
    });
  }

  // Pointer & Pen Interaction by Admin on Hitbox
  if (specPointerHitbox) {
    function getSpecHitCoords(e) {
      const rect = specPointerHitbox.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
      };
    }

    specPointerHitbox.addEventListener('mousedown', (e) => {
      if (!specAdminPenActive || !activeSpectatorRoom) return;
      specIsMouseDrawing = true;
      const { x, y } = getSpecHitCoords(e);
      const slideKey = getSpecSlideKey();
      specCurrentStrokeId = 'adm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const stroke = {
        id: specCurrentStrokeId,
        author: 'admin',
        tool: 'pen',
        color: '#C94A29',
        width: 0.0048,
        alpha: 1.0,
        points: [{ x, y }]
      };
      if (!specAnnotationsBySlide[slideKey]) specAnnotationsBySlide[slideKey] = [];
      specAnnotationsBySlide[slideKey].push(stroke);
      socket.emit('draw_start', { ...stroke, x, y, strokeId: specCurrentStrokeId, slideKey, roomCode: activeSpectatorRoom });
    });

    specPointerHitbox.addEventListener('mousemove', (e) => {
      if (!activeSpectatorRoom) return;
      const { x, y } = getSpecHitCoords(e);

      if (specAdminPenActive && specIsMouseDrawing && specCurrentStrokeId) {
        const slideKey = getSpecSlideKey();
        const list = specAnnotationsBySlide[slideKey];
        if (list) {
          const s = list.find(item => item.id === specCurrentStrokeId);
          if (s) s.points.push({ x, y });
        }
        socket.emit('draw_move', { strokeId: specCurrentStrokeId, x, y, slideKey, roomCode: activeSpectatorRoom });
      }

      if (specAdminLaserActive) {
        specAdminLaser.x = x;
        specAdminLaser.y = y;
        specAdminLaser.active = true;
        socket.emit('admin_pointer_move', { roomCode: activeSpectatorRoom, x, y, active: true });
      }
    });

    window.addEventListener('mouseup', () => {
      if (!specIsMouseDrawing) return;
      specIsMouseDrawing = false;
      if (activeSpectatorRoom && specCurrentStrokeId) {
        socket.emit('draw_end', { strokeId: specCurrentStrokeId, slideKey: getSpecSlideKey(), roomCode: activeSpectatorRoom });
      }
      specCurrentStrokeId = null;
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
    showCustomToast('💬 Pesan berhasil dikirim dan tampil di layar siswa!', 'success');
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
        if (data.mode) spectatorMode = data.mode;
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

    // Sinkronisasi Live Coretan / Anotasi dari Mahasiswa & Controller HP
    socket.on('draw_start', (data) => {
      if (!activeSpectatorRoom || !data || !data.id) return;
      const slideKey = String(data.slideKey || getSpecSlideKey());
      if (!specAnnotationsBySlide[slideKey]) specAnnotationsBySlide[slideKey] = [];
      specAnnotationsBySlide[slideKey].push(data);
    });

    socket.on('draw_move', (data) => {
      if (!activeSpectatorRoom || !data || !data.strokeId) return;
      const slideKey = String(data.slideKey || getSpecSlideKey());
      const list = specAnnotationsBySlide[slideKey];
      if (!list) return;
      const s = list.find(item => item.id === data.strokeId);
      if (s && typeof data.x === 'number' && typeof data.y === 'number') {
        s.points.push({ x: data.x, y: data.y });
      }
    });

    socket.on('draw_undo', (data) => {
      if (!activeSpectatorRoom) return;
      const slideKey = String((data && data.slideKey) || getSpecSlideKey());
      const list = specAnnotationsBySlide[slideKey];
      if (list && list.length > 0) list.pop();
    });

    socket.on('draw_clear', (data) => {
      if (!activeSpectatorRoom) return;
      const slideKey = String((data && data.slideKey) || getSpecSlideKey());
      specAnnotationsBySlide[slideKey] = [];
    });

    // Jika host siswa keluar dari room
    socket.on('host_disconnected', async () => {
      if (activeSpectatorRoom) {
        await showAlertDialog({
          title: 'Sesi Telah Ditutup',
          message: 'Presenter telah mengakhiri sesi presentasi atau menutup ruangan.',
          type: 'info'
        });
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
      dbDot.style.background = '#3D6E4A';
      dbDot.style.boxShadow = '0 0 8px rgba(61, 110, 74, 0.6)';
      dbStatusText.textContent = '🟢 MongoDB Atlas Online';
      dbStatusPill.style.borderColor = 'rgba(61, 110, 74, 0.4)';
    } else {
      dbDot.style.background = '#B27B22';
      dbDot.style.boxShadow = 'none';
      dbStatusText.textContent = '🟡 Mode File Lokal (JSON)';
      dbStatusPill.style.borderColor = 'rgba(178, 123, 34, 0.4)';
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
  btnLogout.addEventListener('click', async () => {
    const confirmed = await showConfirmDialog({
      title: 'Keluar dari Panel Admin',
      message: 'Apakah Anda yakin ingin keluar dari sesi Administrator?',
      confirmText: 'Ya, Keluar Akun',
      cancelText: 'Batal',
      type: 'warning'
    });

    if (confirmed) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      }).catch(() => {});
      localStorage.removeItem('virtualclicker_auth_token');
      window.location.href = 'index.html';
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
