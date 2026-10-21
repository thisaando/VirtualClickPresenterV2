const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const os = require('os');
const QRCode = require('qrcode');
const { exec } = require('child_process');
const crypto = require('crypto');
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

// 1. Registrasi Akun Siswa (Wajib memasukkan kode akses dari Admin!)
app.post('/api/auth/register', async (req, res) => {
  const { username, password, accessCode } = req.body;
  const result = await auth.registerStudent(username, password, accessCode);
  res.json(result);
});

// 2. Login Akun (Admin & Siswa)
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  const result = await auth.loginUser(username, password);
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
// ADMIN DASHBOARD REST API (KHUSUS ADMIN TRICKSTER)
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
    act.lastUpdated = Date.now();

    activePresentations.set(key, act);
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

  // 9. Sinkronisasi Slide
  socket.on('sync_slide', (data) => {
    if (!currentRoom) return;
    const roomData = rooms.get(currentRoom);
    if (roomData) {
      roomData.slideIndex = data.current;
      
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
