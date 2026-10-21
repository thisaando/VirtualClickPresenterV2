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

  let accessCodesData = [];
  let studentsData = [];
  let liveActivityMap = new Map();
  let socket = null;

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
          <td colspan="7" style="text-align: center; color: #64748b; padding: 2rem;">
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

      tr.innerHTML = `
        <td><strong>${escapeHtml(stu.username)}</strong></td>
        <td><span style="font-size:0.8rem; color:#94a3b8;">${escapeHtml(stu.className || stu.classCode)}</span></td>
        <td>${statusBadge}</td>
        <td><span class="material-tag">${material}</span></td>
        <td>${slideInfo}</td>
        <td>${remoteBadge}</td>
        <td>${roomCode}</td>
      `;

      studentActivityTbody.appendChild(tr);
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
