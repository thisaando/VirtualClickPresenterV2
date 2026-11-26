const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const os = require('os');
const QRCode = require('qrcode');
const { exec } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const auth = require('./auth');

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

// Deteksi IP LAN / Wi-Fi fisik aktif
function getLocalIpAddress() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const devName in interfaces) {
    const isVirtual = /virtual|vbox|vmnet|pseudo|loopback|vethernet/i.test(devName);
    const iface = interfaces[devName];

    for (let i = 0; i < iface.length; i++) {
      const alias = iface[i];
      if (alias.family === 'IPv4' && !alias.internal) {
        if (alias.address.startsWith('192.168.56.')) continue;

        candidates.push({
          name: devName,
          address: alias.address,
          isWifi: /wi-fi|wlan|wireless/i.test(devName),
          isVirtual
        });
      }
    }
  }

  const wifi = candidates.find(c => c.isWifi && !c.isVirtual);
  if (wifi) return wifi.address;

  const nonVirtual = candidates.find(c => !c.isVirtual);
  if (nonVirtual) return nonVirtual.address;

  return candidates[0] ? candidates[0].address : 'localhost';
}

const localIp = getLocalIpAddress();

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Konfigurasi Multer Penyimpanan File Tugas Siswa (PDF, PPTX, DOCX, XLSX)
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + crypto.randomBytes(4).toString('hex');
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 60 * 1024 * 1024 }, // Max 60MB per file
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.pptx', '.ppt', '.docx', '.doc', '.xlsx', '.xls'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Format file tidak didukung! Format yang didukung: PDF, PPTX, DOCX, XLSX.'));
    }
  }
});

// Shortcut URL ramah untuk Smartphone & Host
app.get(['/remote', '/hp', '/controller'], (req, res) => {
  const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  res.redirect('/controller.html' + query);
});

app.get('/host', (req, res) => {
  const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  res.redirect('/?role=host' + (query ? '&' + query.slice(1) : ''));
});

// In-memory data store
const rooms = new Map();
const failedAttempts = new Map();

// Map Pemantau Aktivitas Presentasi Siswa Real-Time:
// username -> { username, classCode, isOnline, roomCode, mode, currentSlide, totalSlides, materialTitle, controllerConnected, lastUpdated }
const activePresentations = new Map();

// Helper rate limiter anti-brute force
function checkRateLimit(ip) {
  const now = Date.now();
  if (failedAttempts.has(ip)) {
    const data = failedAttempts.get(ip);
    if (data.blockedUntil && data.blockedUntil > now) {
      const remainingSecs = Math.ceil((data.blockedUntil - now) / 1000);
      return { allowed: false, message: `Terlalu banyak percobaan gagal! IP diblokir sementara selama ${remainingSecs} detik.` };
    }
    if (data.blockedUntil && data.blockedUntil <= now) {
      failedAttempts.delete(ip);
    }
  }
  return { allowed: true };
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  const data = failedAttempts.get(ip) || { count: 0, firstAttempt: now };
  
  if (now - data.firstAttempt > 60000) {
    data.count = 1;
    data.firstAttempt = now;
  } else {
    data.count++;
  }

  if (data.count >= 5) {
    data.blockedUntil = now + 5 * 60 * 1000;
    console.warn(`[SECURITY WARNING] IP ${ip} diblokir selama 5 menit karena percobaan brute-force!`);
  }
  failedAttempts.set(ip, data);
}

function clearFailedAttempts(ip) {
  failedAttempts.delete(ip);
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Broadcast pembaruan aktivitas siswa ke channel Admin
function broadcastActivityToAdmin() {
  const list = Array.from(activePresentations.values());
  io.to('admin_channel').emit('activity_stream_update', list);
}

// ==========================================
// AUTHENTICATION REST API ENDPOINTS
// ==========================================

// 1. Registrasi Akun Siswa (Wajib email & kode akses dari Admin!)
app.post('/api/auth/register', async (req, res) => {
  const { username, email, password, accessCode } = req.body;
  const result = await auth.registerStudent(username, email, password, accessCode);
  res.json(result);
});

// 2. Login Akun (Admin & Siswa)
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  const result = await auth.loginUser(username, password);
  res.json(result);
});

// 2.1 Permintaan Kode Reset Kata Sandi (Lupa Kata Sandi)
app.post('/api/auth/forgot-password', async (req, res) => {
  const { email } = req.body;
  const result = await auth.requestPasswordReset(email);
  res.json(result);
});

// 2.2 Verifikasi Kode & Simpan Kata Sandi Baru
app.post('/api/auth/reset-password', async (req, res) => {
  const { email, code, newPassword } = req.body;
  const result = await auth.resetPasswordWithCode(email, code, newPassword);
  res.json(result);
});

// 3. Verifikasi Status Sesi Aktif
app.get('/api/auth/me', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const session = auth.verifySession(token);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Sesi tidak valid atau telah kedaluwarsa.' });
  }
  res.json({
    success: true,
    user: {
      username: session.username,
      role: session.role || 'student',
      classCode: session.classCode || null
    }
  });
});

// 4. Logout
app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  auth.logoutUser(token);
  res.json({ success: true, message: 'Logout berhasil.' });
});

// ==========================================
// ADMIN DASHBOARD REST API (KHUSUS AKUN ADMIN)
// ==========================================

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const session = auth.verifySession(token);
  if (!session || session.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Akses ditolak! Menu ini hanya untuk Akun Admin.' });
  }
  req.adminSession = session;
  next();
}

// 1. Ambil Semua Folder / Kode Akses Kelas
app.get('/api/admin/codes', requireAdmin, async (req, res) => {
  const list = await auth.getAccessCodesList();
  res.json({ success: true, data: list });
});

// 2. Buat Kode Akses Baru dengan Kuota (cth: 32 Siswa)
app.post('/api/admin/codes', requireAdmin, async (req, res) => {
  const { code, name, quota } = req.body;
  const result = await auth.createAccessCode(code, name, quota);
  res.json(result);
});

// 3. Hapus Kode Akses
app.delete('/api/admin/codes/:code', requireAdmin, async (req, res) => {
  const result = await auth.deleteAccessCode(req.params.code);
  res.json(result);
});

// 4. Pantau Seluruh Akun Siswa & Status Live Presentasi
app.get('/api/admin/students', requireAdmin, async (req, res) => {
  const users = await auth.loadUsers();
  const codes = await auth.loadAccessCodes();

  const studentsList = [];
  for (const key in users) {
    const u = users[key];
    if (u.role === 'admin') continue;

    const liveData = activePresentations.get(u.username.toLowerCase()) || {
      isOnline: false,
      roomCode: null,
      mode: 'idle',
      currentSlide: 0,
      totalSlides: 0,
      materialTitle: 'Belum membuka presentasi',
      controllerConnected: false
    };

    const className = u.classCode && codes[u.classCode] ? codes[u.classCode].name : (u.classCode || 'Umum');

    studentsList.push({
      username: u.username,
      email: u.email || '-',
      classCode: u.classCode || 'Umum',
      className,
      registeredAt: u.createdAt,
      live: liveData
    });
  }

  res.json({ success: true, data: studentsList });
});

// 5. Live Activity Stream untuk Admin Monitor
app.get('/api/admin/live-activity', requireAdmin, (req, res) => {
  const list = Array.from(activePresentations.values());
  res.json({ success: true, data: list });
});

// 6. Status Database Online (MongoDB Atlas / File Lokal)
app.get('/api/admin/db-status', requireAdmin, (req, res) => {
  res.json({ success: true, data: auth.getDbStatus() });
});

// 7. Riwayat Log Aktivitas Presentasi di Database
app.get('/api/admin/activity-logs', requireAdmin, async (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  const logs = await auth.getActivityLogs(limit);
  res.json({ success: true, data: logs });
});

// 8. Ambil Seluruh Pengguna untuk Manajemen Admin (Lihat, Edit Password, Hapus User)
app.get('/api/admin/users', requireAdmin, async (req, res) => {
  try {
    const list = await auth.getAllUsersDetailed();
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 9. Admin Mengubah / Reset Kata Sandi Pengguna
app.put('/api/admin/users/:username/password', requireAdmin, async (req, res) => {
  const { newPassword } = req.body;
  const result = await auth.editUserPassword(req.params.username, newPassword);
  res.json(result);
});

// 10. Admin Menghapus Akun Pengguna
app.delete('/api/admin/users/:username', requireAdmin, async (req, res) => {
  const result = await auth.deleteUser(req.params.username);
  res.json(result);
});

// 11. Admin Memicu Pembersihan Berkas Kedaluwarsa (> 3 hari)
app.post('/api/admin/files/cleanup', requireAdmin, async (req, res) => {
  try {
    const result = await auth.cleanupExpiredFiles();
    const count = typeof result === 'object' ? result.deletedCount : result;
    res.json({
      success: true,
      message: `Pembersihan berhasil! Sebanyak ${count} berkas kedaluwarsa telah dihapus dari penyimpanan.`,
      cleanedCount: count
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// FILE STORAGE & PERSONAL ASSIGNMENTS REST API
// ==========================================

// 1. Unggah Berkas Tugas / Materi Presentasi (PDF, PPTX, DOCX, XLSX)
app.post('/api/files/upload', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const session = auth.verifySession(token);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Harap login terlebih dahulu untuk mengunggah berkas!' });
  }

  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Tidak ada berkas yang dipilih!' });
    }

    try {
      const ext = path.extname(req.file.originalname).toLowerCase().replace('.', '');
      let fileType = 'other';
      if (['pdf'].includes(ext)) fileType = 'pdf';
      else if (['pptx', 'ppt'].includes(ext)) fileType = 'pptx';
      else if (['docx', 'doc'].includes(ext)) fileType = 'docx';
      else if (['xlsx', 'xls'].includes(ext)) fileType = 'xlsx';

      const fileId = 'file_' + crypto.randomBytes(8).toString('hex');
      // Otomatis terhapus setelah 3 hari (72 jam)
      const expiresAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

      const fileData = {
        fileId,
        username: session.username,
        classCode: session.classCode || null,
        originalName: req.file.originalname,
        storedName: req.file.filename,
        filePath: req.file.path,
        fileType,
        fileSize: req.file.size,
        uploadedAt: new Date().toISOString(),
        expiresAt: expiresAt.toISOString()
      };

      await auth.saveUserFile(fileData);
      await auth.recordActivityLog({
        username: session.username,
        classCode: session.classCode || 'Umum',
        event: 'file_uploaded',
        materialTitle: req.file.originalname,
        details: `Siswa mengunggah berkas presentasi (${fileType.toUpperCase()}) seukuran ${(req.file.size / 1024).toFixed(1)} KB`
      });

      res.json({
        success: true,
        message: 'Berkas berhasil diunggah! Otomatis disimpan dan akan dihapus dalam 3 hari.',
        file: fileData
      });
    } catch (saveErr) {
      res.status(500).json({ success: false, message: saveErr.message });
    }
  });
});

// 2. Ambil Berkas Pribadi Siswa yang Sedang Login
app.get('/api/files/my-files', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const session = auth.verifySession(token);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Harap login terlebih dahulu!' });
  }

  const files = await auth.getUserFiles(session.username);
  res.json({ success: true, data: files });
});

// 3. Hapus Berkas Tugas
app.delete('/api/files/:fileId', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const session = auth.verifySession(token);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Harap login terlebih dahulu!' });
  }

  const file = await auth.getFileById(req.params.fileId);
  if (!file) {
    return res.status(404).json({ success: false, message: 'Berkas tidak ditemukan!' });
  }

  if (session.role !== 'admin' && file.username.toLowerCase() !== session.username.toLowerCase()) {
    return res.status(403).json({ success: false, message: 'Akses ditolak! Anda hanya dapat menghapus berkas milik sendiri.' });
  }

  await auth.deleteUserFile(req.params.fileId);
  res.json({ success: true, message: 'Berkas berhasil dihapus.' });
});

// 4. Unduh / Stream Berkas Mentah (Untuk Dibuka di Viewer PDF/PPTX/DOCX/XLSX)
app.get('/api/files/raw/:fileId', async (req, res) => {
  const file = await auth.getFileById(req.params.fileId);
  if (!file || !fs.existsSync(file.filePath)) {
    return res.status(404).send('Berkas tidak ditemukan di server atau telah kedaluwarsa.');
  }

  let contentType = 'application/octet-stream';
  if (file.fileType === 'pdf') {
    contentType = 'application/pdf';
  } else if (file.fileType === 'docx') {
    contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  } else if (file.fileType === 'xlsx') {
    contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  } else if (file.fileType === 'pptx') {
    contentType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  }

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.originalName)}"`);
  fs.createReadStream(file.filePath).pipe(res);
});

// ==========================================
// QR CODE & SERVER INFO ENDPOINTS
// ==========================================

app.get('/api/qr', async (req, res) => {
  const room = (req.query.room || '').toUpperCase().trim();
  const token = req.query.token || '';
  const reqHost = req.headers['x-forwarded-host'] || req.get('host') || '';
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;

  let targetHost = reqHost;
  if (!targetHost || targetHost.includes('localhost') || targetHost.includes('127.0.0.1')) {
    targetHost = `${localIp}:${PORT}`;
  }

  const controllerUrl = `${protocol}://${targetHost}/controller.html?room=${room}&token=${token}`;

  try {
    const qrDataUrl = await QRCode.toDataURL(controllerUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });
    res.json({
      success: true,
      url: controllerUrl,
      qr: qrDataUrl
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/info', (req, res) => {
  res.json({
    localIp,
    port: PORT,
    roomsCount: rooms.size
  });
});

// ==========================================
// WEBSOCKETS ENGINE (LIVE MONITOR & SLIDE CONTROL)
// ==========================================

io.on('connection', (socket) => {
  let currentRoom = null;
  let userRole = null;
  let loggedUsername = null;
  const clientIp = socket.handshake.headers['x-forwarded-for'] || socket.handshake.address;

  // 0. Admin bergabung ke channel khusus untuk live monitoring
  socket.on('join_admin_channel', ({ authToken }, callback) => {
    const session = auth.verifySession(authToken);
    if (session && session.role === 'admin') {
      socket.join('admin_channel');
      console.log(`[ADMIN MONITOR] Admin ${session.username} terhubung ke live monitor.`);
      if (typeof callback === 'function') {
        callback({ success: true });
      }
      broadcastActivityToAdmin();
    } else {
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Unauthorized' });
      }
    }
  });

  // 1. Host mendaftar ruangan baru
  socket.on('create_room', ({ authToken }, callback) => {
    const session = auth.verifySession(authToken);
    if (!session) {
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Harap login terlebih dahulu untuk memulai presentasi!' });
      }
      return;
    }

    loggedUsername = session.username;

    let roomCode = generateRoomCode();
    while (rooms.has(roomCode)) {
      roomCode = generateRoomCode();
    }

    const secretToken = crypto.randomBytes(8).toString('hex');

    currentRoom = roomCode;
    userRole = 'host';
    socket.join(roomCode);

    rooms.set(roomCode, {
      hostSocketId: socket.id,
      controllerSocketId: null,
      secretToken,
      isLocked: false,
      ownerUsername: session.username,
      classCode: session.classCode || null,
      slideIndex: 0,
      annotations: {},
      createdAt: Date.now()
    });

    // Catat ke live presentation tracking agar Admin bisa memantau
    activePresentations.set(session.username.toLowerCase(), {
      username: session.username,
      classCode: session.classCode || 'Umum',
      isOnline: true,
      roomCode: roomCode,
      mode: 'default',
      currentSlide: 1,
      totalSlides: 7,
      materialTitle: 'Slide Bawaan VirtualClicker',
      controllerConnected: false,
      lastUpdated: Date.now()
    });
    broadcastActivityToAdmin();

    // Catat riwayat ke Database
    auth.recordActivityLog({
      username: session.username,
      classCode: session.classCode || 'Umum',
      roomCode: roomCode,
      event: 'room_created',
      mode: 'default',
      materialTitle: 'Slide Bawaan VirtualClicker',
      currentSlide: 1,
      totalSlides: 7,
      details: `Host membuat sesi presentasi di ruangan ${roomCode}`
    }).catch(() => {});

    console.log(`[ROOM CREATED] Room ${roomCode} by ${session.username} (Host ${socket.id})`);
    if (typeof callback === 'function') {
      callback({
        success: true,
        room: roomCode,
        secretToken,
        ip: localIp,
        owner: session.username,
        role: session.role
      });
    }
  });

  // 2. Controller bergabung ke ruangan dengan Proteksi Kunci & Anti-Hijack
  socket.on('join_room', ({ room, token }, callback) => {
    const rateCheck = checkRateLimit(clientIp);
    if (!rateCheck.allowed) {
      if (typeof callback === 'function') {
        callback({ success: false, message: rateCheck.message });
      }
      return;
    }

    const normalizedRoom = (room || '').toUpperCase().trim();
    if (!rooms.has(normalizedRoom)) {
      recordFailedAttempt(clientIp);
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Kode ruangan tidak ditemukan!' });
      }
      return;
    }

    const roomData = rooms.get(normalizedRoom);

    // Kunci Keamanan: jika sudah terkunci oleh controller lain dan token tidak cocok
    if (roomData.isLocked && roomData.controllerSocketId && roomData.controllerSocketId !== socket.id) {
      if (!token || token !== roomData.secretToken) {
        recordFailedAttempt(clientIp);
        console.warn(`[SECURITY] Percobaan membobol ruangan ${normalizedRoom} ditolak!`);
        if (typeof callback === 'function') {
          callback({
            success: false,
            message: 'Ruangan ini sedang aktif dan telah DIKUNCI oleh presenter demi keamanan!'
          });
        }
        return;
      }
    }

    if (roomData.secretToken && token && token !== roomData.secretToken) {
      recordFailedAttempt(clientIp);
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Token keamanan QR tidak valid!' });
      }
      return;
    }

    clearFailedAttempts(clientIp);
    currentRoom = normalizedRoom;
    userRole = 'controller';
    socket.join(normalizedRoom);

    roomData.controllerSocketId = socket.id;
    roomData.isLocked = true;

    console.log(`[CONTROLLER SECURED] Room ${normalizedRoom} locked to Controller ${socket.id}`);

    // Update status pemantau admin: HP siswa sudah terhubung!
    if (roomData.ownerUsername) {
      const act = activePresentations.get(roomData.ownerUsername.toLowerCase());
      if (act) {
        act.controllerConnected = true;
        act.lastUpdated = Date.now();
        broadcastActivityToAdmin();
      }
      auth.recordActivityLog({
        username: roomData.ownerUsername,
        classCode: roomData.classCode || 'Umum',
        roomCode: normalizedRoom,
        event: 'controller_connected',
        details: `Smartphone remote berhasil terhubung dan mengunci sesi ruangan ${normalizedRoom}`
      }).catch(() => {});
    }

    socket.to(normalizedRoom).emit('controller_connected', {
      controllerId: socket.id,
      isLocked: true,
      timestamp: Date.now()
    });

    if (typeof callback === 'function') {
      callback({
        success: true,
        room: normalizedRoom,
        token: roomData.secretToken,
        currentSlide: roomData.slideIndex
      });
    }
  });

  // 3. Update Aktivitas Materi Presentasi (Dilaporkan oleh Host Laptop)
  socket.on('update_presentation_activity', (data) => {
    if (!loggedUsername) return;
    const key = loggedUsername.toLowerCase();
    const act = activePresentations.get(key) || { username: loggedUsername, isOnline: true };
    
    if (data.mode) act.mode = data.mode;
    if (typeof data.currentSlide === 'number') act.currentSlide = data.currentSlide;
    if (typeof data.totalSlides === 'number') act.totalSlides = data.totalSlides;
    if (data.materialTitle) act.materialTitle = data.materialTitle;
    if (data.fileId) act.fileId = data.fileId;
    if (data.fileUrl) act.fileUrl = data.fileUrl;
    if (data.fileType) act.fileType = data.fileType;
    act.lastUpdated = Date.now();

    activePresentations.set(key, act);

    if (currentRoom && rooms.has(currentRoom)) {
      const roomData = rooms.get(currentRoom);
      roomData.currentPresentation = {
        mode: act.mode,
        currentSlide: act.currentSlide,
        totalSlides: act.totalSlides,
        materialTitle: act.materialTitle,
        fileId: act.fileId,
        fileUrl: act.fileUrl,
        fileType: act.fileType
      };
      // Broadcast update materi ke Admin spectator yang sedang menonton di dalam room
      socket.to(currentRoom).emit('spectator_presentation_sync', roomData.currentPresentation);
    }

    broadcastActivityToAdmin();
  });

  // Simulasi tombol keyboard global Windows (PowerPoint desktop / PDF)
  function sendNativeOsKey(action) {
    if (process.platform === 'win32') {
      let key = '';
      if (action === 'next') key = '{RIGHT}';
      else if (action === 'prev') key = '{LEFT}';
      else if (action === 'blank') key = 'b';
      else if (action === 'first') key = '{HOME}';
      else if (action === 'last') key = '{END}';

      if (key) {
        const cmd = `powershell -Command "$ws = New-Object -ComObject Wscript.Shell; $ws.SendKeys('${key}')"`;
        exec(cmd, (err) => {
          if (err) console.warn('[OS-KEY] Warning:', err.message);
        });
      }
    }
  }

  // 4. Navigasi Slide
  socket.on('slide_action', (data) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('slide_action', data);
    
    if (data && data.action) {
      sendNativeOsKey(data.action);
    }
  });

  // 5. Pergerakan Pointer (Laser)
  socket.on('pointer_move', (data) => {
    if (!currentRoom) return;
    socket.volatile.to(currentRoom).emit('pointer_move', data);
  });

  // 6. Laser Toggle
  socket.on('pointer_toggle', (data) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('pointer_toggle', data);
  });

  // 7. Laser Ping / Click Highlight
  socket.on('pointer_click', (data) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('pointer_click', data);
  });

  // 8. Pengaturan Laser Style
  socket.on('pointer_style', (data) => {
    if (!currentRoom) return;
    socket.to(currentRoom).emit('pointer_style', data);
  });

  // 8B. Live Screen Annotation (Pena & Stabilo Digital)
  function resolveAnnotationRoom(data) {
    const code = (data && data.roomCode ? data.roomCode : currentRoom || '').toUpperCase().trim();
    return code && rooms.has(code) ? { code, roomData: rooms.get(code) } : null;
  }

  socket.on('draw_start', (data) => {
    const resolved = resolveAnnotationRoom(data);
    if (!resolved || !data || !data.strokeId) return;
    const { code, roomData } = resolved;
    const slideKey = String(data.slideKey || roomData.currentSlideKey || roomData.slideIndex || 0);
    if (!roomData.annotations) roomData.annotations = {};
    if (!roomData.annotations[slideKey]) roomData.annotations[slideKey] = [];

    const stroke = {
      id: data.strokeId,
      author: data.author || (userRole === 'admin_spectator' ? 'admin' : 'presenter'),
      tool: data.tool === 'highlighter' ? 'highlighter' : 'pen',
      color: data.color || '#ef4444',
      width: typeof data.width === 'number' ? data.width : (data.tool === 'highlighter' ? 0.022 : 0.0042),
      alpha: typeof data.alpha === 'number' ? data.alpha : (data.tool === 'highlighter' ? 0.36 : 1),
      points: [{ x: data.x, y: data.y }]
    };

    roomData.annotations[slideKey].push(stroke);
    if (roomData.annotations[slideKey].length > 150) {
      roomData.annotations[slideKey].shift();
    }

    socket.to(code).emit('draw_start', { ...stroke, slideKey });
  });

  socket.on('draw_move', (data) => {
    const resolved = resolveAnnotationRoom(data);
    if (!resolved || !data || !data.strokeId) return;
    const { code, roomData } = resolved;
    const slideKey = String(data.slideKey || roomData.currentSlideKey || roomData.slideIndex || 0);
    const strokes = roomData.annotations && roomData.annotations[slideKey];
    if (strokes) {
      const stroke = strokes.find(s => s.id === data.strokeId);
      if (stroke && stroke.points.length < 2000) {
        stroke.points.push({ x: data.x, y: data.y });
      }
    }
    socket.to(code).emit('draw_move', {
      strokeId: data.strokeId,
      x: data.x,
      y: data.y,
      slideKey
    });
  });

  socket.on('draw_end', (data) => {
    const resolved = resolveAnnotationRoom(data);
    if (!resolved || !data) return;
    const { code, roomData } = resolved;
    const slideKey = String(data.slideKey || roomData.currentSlideKey || roomData.slideIndex || 0);
    socket.to(code).emit('draw_end', { strokeId: data.strokeId, slideKey });
  });

  socket.on('draw_undo', (data) => {
    const resolved = resolveAnnotationRoom(data);
    if (!resolved) return;
    const { code, roomData } = resolved;
    const slideKey = String((data && data.slideKey) || roomData.currentSlideKey || roomData.slideIndex || 0);
    const strokes = roomData.annotations && roomData.annotations[slideKey];
    let removedId = null;
    if (strokes && strokes.length > 0) {
      const removed = strokes.pop();
      removedId = removed ? removed.id : null;
    }
    socket.to(code).emit('draw_undo', { slideKey, strokeId: removedId });
  });

  socket.on('draw_clear', (data) => {
    const resolved = resolveAnnotationRoom(data);
    if (!resolved) return;
    const { code, roomData } = resolved;
    const slideKey = String((data && data.slideKey) || roomData.currentSlideKey || roomData.slideIndex || 0);
    if (roomData.annotations) {
      roomData.annotations[slideKey] = [];
    }
    socket.to(code).emit('draw_clear', { slideKey });
  });

  // 9. Sinkronisasi Slide
  socket.on('sync_slide', (data) => {
    if (!currentRoom) return;
    const roomData = rooms.get(currentRoom);
    if (roomData) {
      roomData.slideIndex = data.current;
      roomData.currentSlideKey = data.slideKey || `${data.mode || 'default'}:${data.current}`;
      
      if (roomData.ownerUsername) {
        const act = activePresentations.get(roomData.ownerUsername.toLowerCase());
        if (act) {
          act.currentSlide = data.current + 1;
          act.totalSlides = data.total;
          act.lastUpdated = Date.now();
          broadcastActivityToAdmin();
        }
      }
    }
    socket.to(currentRoom).emit('sync_slide', data);
  });

  // 10. Admin Bergabung Memantau Room Siswa (Live Spectator Mode)
  socket.on('admin_join_spectate', ({ roomCode, authToken }, callback) => {
    const session = auth.verifySession(authToken);
    if (!session || session.role !== 'admin') {
      if (typeof callback === 'function') callback({ success: false, message: 'Akses ditolak! Menu ini hanya untuk Akun Admin.' });
      return;
    }

    const normalizedRoom = (roomCode || '').toUpperCase().trim();
    if (!rooms.has(normalizedRoom)) {
      if (typeof callback === 'function') callback({ success: false, message: 'Ruangan tidak ditemukan atau presentasi telah selesai.' });
      return;
    }

    const roomData = rooms.get(normalizedRoom);
    socket.join(normalizedRoom);
    currentRoom = normalizedRoom;
    userRole = 'admin_spectator';

    const act = roomData.ownerUsername ? activePresentations.get(roomData.ownerUsername.toLowerCase()) : null;

    console.log(`[ADMIN SPECTATOR] Admin ${session.username} memantau ruangan ${normalizedRoom} milik ${roomData.ownerUsername}`);

    // Beri sinyal notifikasi ke proyektor presenter host
    socket.to(normalizedRoom).emit('admin_joined_room', {
      adminName: session.username,
      timestamp: Date.now()
    });

    if (typeof callback === 'function') {
      callback({
        success: true,
        room: normalizedRoom,
        owner: roomData.ownerUsername,
        slideIndex: roomData.slideIndex || 0,
        annotations: roomData.annotations || {},
        presentation: roomData.currentPresentation || act || {
          mode: 'default',
          currentSlide: 1,
          totalSlides: 7,
          materialTitle: 'Slide Bawaan VirtualClicker'
        }
      });
    }
  });

  // 11. Admin Mengontrol Slide dari Spectator Window
  socket.on('admin_slide_action', (data) => {
    const targetRoom = (data.roomCode || currentRoom || '').toUpperCase().trim();
    if (rooms.has(targetRoom)) {
      socket.to(targetRoom).emit('slide_action', { action: data.action, fromAdmin: true });
      sendNativeOsKey(data.action);
    }
  });

  // 12. Admin Menggerakkan Pointer Laser Emas (Admin Crown Pointer)
  socket.on('admin_pointer_move', (data) => {
    const targetRoom = (data.roomCode || currentRoom || '').toUpperCase().trim();
    if (rooms.has(targetRoom)) {
      socket.volatile.to(targetRoom).emit('admin_pointer_move', {
        x: data.x,
        y: data.y,
        active: data.active
      });
    }
  });

  // 13. Admin Mengirim Reaksi / Feedback Langsung ke Layar Presenter Siswa
  socket.on('admin_send_reaction', (data) => {
    const targetRoom = (data.roomCode || currentRoom || '').toUpperCase().trim();
    if (rooms.has(targetRoom)) {
      socket.to(targetRoom).emit('admin_reaction', {
        type: data.type || 'info',
        message: data.message || '',
        from: 'Admin',
        timestamp: Date.now()
      });
      console.log(`[ADMIN REACTION] Terkirim ke ruangan ${targetRoom}: ${data.message || data.type}`);
    }
  });

  // Handle Disconnect
  socket.on('disconnect', () => {
    if (currentRoom && rooms.has(currentRoom)) {
      const roomData = rooms.get(currentRoom);
      if (userRole === 'host') {
        console.log(`[HOST DISCONNECTED] Room ${currentRoom} closed`);
        socket.to(currentRoom).emit('host_disconnected');
        
        if (roomData.ownerUsername) {
          const act = activePresentations.get(roomData.ownerUsername.toLowerCase());
          if (act) {
            act.isOnline = false;
            act.roomCode = null;
            act.controllerConnected = false;
            act.lastUpdated = Date.now();
            broadcastActivityToAdmin();
          }
          auth.recordActivityLog({
            username: roomData.ownerUsername,
            classCode: roomData.classCode || 'Umum',
            roomCode: currentRoom,
            event: 'room_closed',
            details: `Host menyelesaikan sesi presentasi`
          }).catch(() => {});
        }
        rooms.delete(currentRoom);
      } else if (userRole === 'controller') {
        console.log(`[CONTROLLER DISCONNECTED] Room ${currentRoom}`);
        roomData.controllerSocketId = null;
        if (roomData.ownerUsername) {
          const act = activePresentations.get(roomData.ownerUsername.toLowerCase());
          if (act) {
            act.controllerConnected = false;
            act.lastUpdated = Date.now();
            broadcastActivityToAdmin();
          }
        }
        socket.to(currentRoom).emit('controller_disconnected');
      }
    }
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n⚠️  PORT ${PORT} SEDANG DIGUNAKAN!`);
    console.error(`Ada proses Node.js lain yang sedang aktif di port ${PORT}.`);
    console.error(`Untuk menghentikannya di PowerShell, Anda dapat menjalankan perintah:`);
    console.error(`   Stop-Process -Id (Get-NetTCPConnection -LocalPort ${PORT}).OwningProcess -Force\n`);
    process.exit(1);
  } else {
    console.error('[SERVER ERROR]', err);
  }
});

async function startServer() {
  await auth.initDatabase();

  // Jalankan pembersihan berkas tugas kedaluwarsa (> 3 hari) secara otomatis setiap 1 jam
  setInterval(async () => {
    try {
      const result = await auth.cleanupExpiredFiles();
      const cleaned = typeof result === 'object' ? result.deletedCount : result;
      if (cleaned > 0) {
        console.log(`[AUTO-CLEANUP] Berhasil membersihkan ${cleaned} berkas kedaluwarsa (> 3 hari).`);
      }
    } catch (cleanupErr) {
      console.error('[AUTO-CLEANUP ERROR]', cleanupErr.message);
    }
  }, 60 * 60 * 1000);

  server.listen(PORT, '0.0.0.0', () => {
    const dbStatus = auth.getDbStatus();
    console.log(`=======================================================`);
    console.log(`🚀 VirtualClicker Server Running!`);
    console.log(`💾 Database Mode   : ${dbStatus.label}`);
    console.log(`🌐 1 Link Utama    : http://localhost:${PORT}`);
    console.log(`🖥️  Host (Laptop)  : http://localhost:${PORT}/?role=host`);
    console.log(`📱 Controller (HP) : http://${localIp}:${PORT}/controller.html`);
    console.log(`👑 Admin Dashboard : http://localhost:${PORT}/admin.html`);
    console.log(`=======================================================`);
  });
}

startServer();
