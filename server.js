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
let mongoose = null;
try {
  mongoose = require('mongoose');
} catch (e) {}
const auth = require('./auth');
const db = require('./db');
const {
  verifyToken,
  authorizeRoles,
  isAdmin,
  isDosen,
  isMahasiswa,
  verifyRoomOwnership,
  verifyRoomParticipant,
  verifySocketToken
} = require('./middleware/rbac');

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 5 * 1024 * 1024,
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
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Cloud Healthcheck Endpoint
app.get('/healthz', (req, res) => {
  res.status(200).json({ ok: true, status: 'healthy' });
});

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

// ==========================================
// PERSISTENT ROOM ANNOTATIONS SNAPSHOT STORE
// (MongoDB + Fallback JSON Lokal room_annotations.json)
// ==========================================
const ROOM_ANNOTATIONS_FILE = path.join(__dirname, 'room_annotations.json');
const snapshotSaveTimers = new Map();

const RoomAnnotationSnapshotSchema = mongoose ? new mongoose.Schema({
  snapshotKey: { type: String, required: true, unique: true },
  roomId: { type: String, default: null, index: true },
  roomCode: { type: String, default: null, index: true },
  linkedCampusRoomId: { type: String, default: null, index: true },
  ownerUsername: { type: String, default: null },
  classCode: { type: String, default: null },
  courseName: { type: String, default: null },
  className: { type: String, default: null },
  mode: { type: String, default: 'default' },
  currentSlide: { type: Number, default: 0 },
  totalSlides: { type: Number, default: 1 },
  activeFileId: { type: String, default: null },
  annotations: { type: mongoose.Schema.Types.Mixed, default: {} },
  slideSnapshots: { type: mongoose.Schema.Types.Mixed, default: {} },
  updatedAt: { type: Date, default: Date.now }
}) : null;

const RoomAnnotationSnapshotModel = (mongoose && RoomAnnotationSnapshotSchema)
  ? (mongoose.models.RoomAnnotationSnapshot || mongoose.model('RoomAnnotationSnapshot', RoomAnnotationSnapshotSchema))
  : null;

function clamp01(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function normalizeStrokeForExport(stroke) {
  if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) return null;
  const tool = stroke.tool === 'highlighter' ? 'highlighter' : 'pen';
  const rawWidth = Number(stroke.width);
  const rawAlpha = Number(stroke.alpha);
  return {
    id: String(stroke.id || ''),
    author: String(stroke.author || 'presenter'),
    tool,
    color: String(stroke.color || '#ef4444'),
    width: Number.isFinite(rawWidth) ? Math.max(0.001, Math.min(0.1, rawWidth)) : (tool === 'highlighter' ? 0.022 : 0.0042),
    alpha: Number.isFinite(rawAlpha) ? Math.max(0.05, Math.min(1, rawAlpha)) : (tool === 'highlighter' ? 0.36 : 1),
    points: stroke.points.map(p => ({ x: clamp01(p && p.x), y: clamp01(p && p.y) }))
  };
}

function normalizeAnnotationsMap(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  for (const [slideKey, list] of Object.entries(rawMap)) {
    if (!Array.isArray(list)) continue;
    const cleaned = list.map(normalizeStrokeForExport).filter(Boolean);
    if (cleaned.length > 0) {
      out[String(slideKey)] = cleaned;
    }
  }
  return out;
}

function loadAnnotationSnapshotsLocal() {
  try {
    if (!fs.existsSync(ROOM_ANNOTATIONS_FILE)) return {};
    const raw = fs.readFileSync(ROOM_ANNOTATIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (e) {
    return {};
  }
}

function saveAnnotationSnapshotsLocal(allMap) {
  try {
    fs.writeFileSync(ROOM_ANNOTATIONS_FILE, JSON.stringify(allMap || {}, null, 2), 'utf8');
  } catch (e) {
    console.error('[ANNOTATIONS LOCAL SAVE ERROR]', e.message);
  }
}

function sanitizeSlideSnapshotsMap(rawSlides) {
  const out = {};
  if (!rawSlides || typeof rawSlides !== 'object') return out;
  for (const [k, s] of Object.entries(rawSlides)) {
    if (!s || typeof s !== 'object') continue;
    out[String(k)] = {
      slideKey: String(s.slideKey || k),
      mode: String(s.mode || 'default'),
      current: Number.isFinite(Number(s.current)) ? Number(s.current) : 0,
      total: Number.isFinite(Number(s.total)) ? Number(s.total) : 1,
      aspectRatio: Number.isFinite(Number(s.aspectRatio)) ? Number(s.aspectRatio) : (16 / 9),
      title: s.title ? String(s.title) : null,
      isPptx: Boolean(s.isPptx),
      isBlank: Boolean(s.isBlank),
      html: typeof s.html === 'string' ? s.html.slice(0, 80000) : null,
      imageDataUrl: typeof s.imageDataUrl === 'string' ? s.imageDataUrl : null,
      updatedAt: s.updatedAt || new Date().toISOString()
    };
  }
  return out;
}

function buildSnapshotRecord(roomCode, roomData) {
  const cleanCode = String(roomCode || (roomData && roomData.roomCode) || '').toUpperCase().trim() || null;
  const linkedCampusRoomId = (roomData && roomData.linkedCampusRoomId) ? String(roomData.linkedCampusRoomId) : null;
  const snapshotKey = linkedCampusRoomId ? `campus:${linkedCampusRoomId}` : `live:${cleanCode || 'unknown'}`;
  const act = (roomData && roomData.ownerUsername)
    ? activePresentations.get(roomData.ownerUsername.toLowerCase())
    : null;

  return {
    snapshotKey,
    roomId: linkedCampusRoomId || cleanCode,
    roomCode: cleanCode,
    linkedCampusRoomId,
    ownerUsername: (roomData && roomData.ownerUsername) || null,
    classCode: (roomData && roomData.classCode) || null,
    courseName: (roomData && roomData.courseName) || (act && act.materialTitle) || null,
    className: (roomData && roomData.className) || null,
    mode: (act && act.mode) || (roomData && roomData.mode) || 'default',
    currentSlide: (roomData && typeof roomData.slideIndex === 'number') ? roomData.slideIndex : 0,
    totalSlides: (act && typeof act.totalSlides === 'number') ? act.totalSlides : ((roomData && roomData.totalSlides) || 1),
    activeFileId: (act && act.fileId) || (roomData && roomData.activeFileId) || null,
    annotations: normalizeAnnotationsMap(roomData && roomData.annotations),
    slideSnapshots: sanitizeSlideSnapshotsMap(roomData && roomData.slideSnapshots),
    updatedAt: new Date().toISOString()
  };
}

async function persistRoomAnnotationSnapshot(roomCode, roomData) {
  if (!roomData) return null;
  const record = buildSnapshotRecord(roomCode, roomData);

  // 1. Selalu simpan ke JSON lokal (fallback utama agar coretan tidak pernah hilang)
  const localAll = loadAnnotationSnapshotsLocal();
  localAll[record.snapshotKey] = record;
  if (record.roomCode && `live:${record.roomCode}` !== record.snapshotKey) {
    localAll[`live:${record.roomCode}`] = record;
  }
  saveAnnotationSnapshotsLocal(localAll);

  // 2. Jika MongoDB aktif, simpan juga ke MongoDB
  if (mongoose && mongoose.connection && mongoose.connection.readyState === 1 && RoomAnnotationSnapshotModel) {
    try {
      await RoomAnnotationSnapshotModel.findOneAndUpdate(
        { snapshotKey: record.snapshotKey },
        { $set: { ...record, updatedAt: new Date(record.updatedAt) } },
        { upsert: true, new: true }
      );
    } catch (e) {
      console.error('[ANNOTATIONS MONGO SAVE ERROR]', e.message);
    }
  }

  // 3. Sinkronkan ke data Campus Room jika terhubung (MongoDB + rooms.json)
  if (record.linkedCampusRoomId) {
    try {
      await auth.updateRoom(record.linkedCampusRoomId, {
        annotations: record.annotations
      });
    } catch (e) {}
  }

  return record;
}

function scheduleRoomSnapshotSave(roomCode, roomData) {
  if (!roomCode || !roomData) return;
  const key = String(roomCode).toUpperCase().trim();
  if (snapshotSaveTimers.has(key)) {
    clearTimeout(snapshotSaveTimers.get(key));
  }
  const timer = setTimeout(() => {
    snapshotSaveTimers.delete(key);
    persistRoomAnnotationSnapshot(key, roomData).catch(() => {});
  }, 500);
  snapshotSaveTimers.set(key, timer);
}

async function saveRoomSnapshotImmediate(roomCode, roomData) {
  if (!roomCode || !roomData) return null;
  const key = String(roomCode).toUpperCase().trim();
  if (snapshotSaveTimers.has(key)) {
    clearTimeout(snapshotSaveTimers.get(key));
    snapshotSaveTimers.delete(key);
  }
  return await persistRoomAnnotationSnapshot(key, roomData);
}

async function findPersistedRoomSnapshot(identifier) {
  const raw = String(identifier || '').trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();

  // 1. Cek live room aktif di memory
  if (rooms.has(upper)) {
    return buildSnapshotRecord(upper, rooms.get(upper));
  }
  for (const [rCode, rData] of rooms.entries()) {
    if (rData && rData.linkedCampusRoomId && String(rData.linkedCampusRoomId) === raw) {
      return buildSnapshotRecord(rCode, rData);
    }
  }

  // 2. Cek MongoDB jika terhubung
  if (mongoose && mongoose.connection && mongoose.connection.readyState === 1 && RoomAnnotationSnapshotModel) {
    try {
      const doc = await RoomAnnotationSnapshotModel.findOne({
        $or: [
          { snapshotKey: `campus:${raw}` },
          { snapshotKey: `live:${upper}` },
          { roomId: raw },
          { linkedCampusRoomId: raw },
          { roomCode: upper }
        ]
      }).sort({ updatedAt: -1 }).lean();
      if (doc) return doc;
    } catch (e) {}
  }

  // 3. Fallback JSON lokal (room_annotations.json)
  const localAll = loadAnnotationSnapshotsLocal();
  const direct = localAll[`campus:${raw}`] || localAll[`live:${upper}`] || localAll[raw];
  if (direct) return direct;

  let best = null;
  for (const item of Object.values(localAll)) {
    if (!item || typeof item !== 'object') continue;
    const match =
      item.roomId === raw ||
      item.linkedCampusRoomId === raw ||
      (item.roomCode && item.roomCode.toUpperCase() === upper);
    if (match) {
      if (!best || new Date(item.updatedAt || 0) > new Date(best.updatedAt || 0)) {
        best = item;
      }
    }
  }
  return best;
}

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

function generateCampusAccessCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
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

// 1. Registrasi Akun Mahasiswa (Wajib email & kode akses dari Admin!)
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password, accessCode, fullName, nimOrNidn } = req.body || {};
    const result = await auth.registerStudent(username, email, password, accessCode, fullName, nimOrNidn);
    res.json(result);
  } catch (err) {
    console.error('[AUTH REGISTER ERROR]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan internal server saat registrasi.' });
  }
});

// 2. Login Akun (Admin, Dosen & Mahasiswa)
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const result = await auth.loginUser(username, password);
    res.json(result);
  } catch (err) {
    console.error('[AUTH LOGIN ERROR]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan internal server saat login.' });
  }
});

// 2.1 Permintaan Kode Reset Kata Sandi (Lupa Kata Sandi)
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    const result = await auth.requestPasswordReset(email);
    res.json(result);
  } catch (err) {
    console.error('[AUTH FORGOT ERROR]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan internal server saat memproses permintaan reset.' });
  }
});

// 2.2 Verifikasi Kode & Simpan Kata Sandi Baru
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body || {};
    const result = await auth.resetPasswordWithCode(email, code, newPassword);
    res.json(result);
  } catch (err) {
    console.error('[AUTH RESET ERROR]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan internal server saat mereset kata sandi.' });
  }
});

// 3. Verifikasi Status Sesi Aktif (JWT RBAC)
app.get('/api/auth/me', verifyToken, (req, res) => {
  res.json({
    success: true,
    user: req.user
  });
});

// 3B. Perbarui Profil & Foto Profil Mandiri
app.patch('/api/auth/profile', verifyToken, async (req, res) => {
  try {
    const result = await auth.updateSelfProfile(req.user.username, req.body || {});
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    console.error('[PROFILE UPDATE ERROR]', err);
    res.status(500).json({ success: false, message: 'Gagal memperbarui profil akun.' });
  }
});

// 3C. Ubah Kata Sandi Mandiri (Wajib Verifikasi Kata Sandi Lama)
app.post('/api/auth/change-password', verifyToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const result = await auth.changeOwnPassword(req.user.username, currentPassword, newPassword);
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    console.error('[CHANGE PASSWORD ERROR]', err);
    res.status(500).json({ success: false, message: 'Gagal mengubah kata sandi.' });
  }
});

// 4. Logout
app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  auth.logoutUser(token);
  res.json({ success: true, message: 'Logout berhasil.' });
});

// ==========================================
// AI ASSISTANT & CONTEXTUAL CHATBOT ENGINE (/api/ai/chat)
// ==========================================
const AI_KNOWLEDGE_MODULES = [
  {
    id: 'qr_pairing',
    title: 'Scan QR & Masuk Room Presentasi',
    keywords: ['qr', 'scan', 'barcode', 'kamera', 'camera', 'pairing', 'room', 'kode ruangan', 'hubung', 'konek', 'remote', 'mulai presentasi'],
    summary: 'Fitur Scan QR menghubungkan HP sebagai remote presenter ke layar laptop secara instan dan terkunci aman.',
    howTo: [
      'Buka Layar Host di laptop (`index.html?role=host`) agar muncul QR Code & kode room 4 karakter.',
      'Di HP, masuk ke menu **Mulai Presentasi**, lalu arahkan kamera ke QR Code di layar laptop.',
      'Alternatif jika kamera diblokir di HTTP lokal: pilih **Scan dari Foto / Galeri** atau ketik kode ruangan secara manual.'
    ],
    troubleshoot: 'Jika kamera tidak terbuka saat mengakses IP lokal (`http://192.168.x.x`), itu pembatasan keamanan browser untuk non-HTTPS. Gunakan alamat HTTPS online, tunnel HTTPS, tombol **Scan dari Foto / Galeri**, atau input kode room manual.',
    links: [{ label: '📷 Buka Scan QR', page: 'mobile.html', view: 'scan' }]
  },
  {
    id: 'pointer_mirror',
    title: 'Air Pointer (Gyroscope), Virtual Trackpad & Live Slide Mirror',
    keywords: ['pointer', 'laser', 'gyro', 'gyroscope', 'sensor', 'trackpad', 'mirror', 'zoom', 'pan', 'geser', 'sentuh', 'spotlight', 'ping', 'blank', 'layar gelap', 'sensitivitas', 'recenter'],
    summary: 'HP bekerja sebagai laser pointer udara (Gyroscope) maupun trackpad langsung di atas tampilan slide proyektor.',
    howTo: [
      'Gunakan tab **Air Pointer (Gyro)** lalu tahan tombol bidik (atau aktifkan Lock Mode) dan arahkan ujung atas HP ke layar. Tekan **Recenter** jika titik tengah bergeser.',
      'Pindah ke tab **Layar Slide & Coret** untuk melihat mirror slide asli dari laptop di layar HP.',
      'Gunakan tombol `−`, `1x`, `+` atau pinch 2 jari untuk zoom **1x–4x**, dan mode **Geser/Zoom** untuk memfokuskan area slide sebelum mengarahkan laser.'
    ],
    troubleshoot: 'Jika sensor Gyroscope tidak bergerak di iPhone/Safari atau Android pada HTTP lokal, browser mewajibkan HTTPS untuk `DeviceOrientationEvent`. Solusinya: akses via link HTTPS online atau langsung pakai tab **Layar Slide & Coret** (Sentuh Langsung / Trackpad) yang bekerja 100% di HTTP maupun HTTPS.',
    links: [{ label: '🎛️ Buka Remote Controller', page: 'controller.html' }]
  },
  {
    id: 'annotations_export',
    title: 'Anotasi Pena/Stabilo & Export PNG/PDF',
    keywords: ['anotasi', 'coret', 'gambar', 'pena', 'stabilo', 'undo', 'hapus coretan', 'export', 'png', 'pdf', 'cetak', 'simpan slide'],
    summary: 'Coretan digital Pena & Stabilo tersinkron real-time per slide antara HP dan proyektor, tersimpan persisten di server, serta bisa diekspor menjadi PNG maupun PDF.',
    howTo: [
      'Pilih alat **Pena** atau **Stabilo** dan warna tinta di bilah anotasi controller HP (atau tekan tombol `A` di layar Host laptop).',
      'Saat HP sedang di-zoom 1x–4x, koordinat coretan tetap dihitung presisi agar sesuai posisi asli pada layar proyektor.',
      'Untuk menyimpan hasil presentasi: klik tombol **Export PNG** (1 slide aktif + coretan) atau **Export PDF** (semua slide beranotasi siap cetak).'
    ],
    troubleshoot: 'Coretan otomatis tersimpan per `slideKey` ke penyimpanan persisten server (`room_annotations.json` / MongoDB), sehingga tidak hilang meskipun room ditutup atau dibuka ulang.',
    links: []
  },
  {
    id: 'notes_timer',
    title: 'Speaker Notes Privat & Timer Segmen',
    keywords: ['notes', 'catatan', 'speaker', 'pembicara', 'privat', 'rahasia', 'timer', 'durasi', 'menit', 'waktu', 'overtime'],
    summary: 'Speaker Notes memungkinkan pembicara menulis catatan khusus per slide langsung di HP (tersimpan otomatis tiap 400ms) tanpa pernah tampil di proyektor, ditemani Timer Segmen.',
    howTo: [
      'Buka panel **Catatan Slide** di bawah area kontrol controller HP dan ketik poin presentasi Anda; catatan tersimpan otomatis setiap berganti slide.',
      'Pada **Timer Segmen**, atur target menit (1–180 menit atau preset 5m/10m/15m) lalu tekan **Mulai**.',
      'Timer memberi warna peringatan saat sisa waktu `< 2 menit` dan menghitung waktu lebih (`+MM:SS`) jika melewati batas.'
    ],
    troubleshoot: 'Server menyaring payload catatan pembicara agar hanya dikirim ke socket controller HP pemilik sesi, jadi audiens di layar proyektor tidak akan pernah melihat catatan Anda.',
    links: []
  },
  {
    id: 'subtitle_speech',
    title: 'Live Subtitle Otomatis (Web Speech API)',
    keywords: ['subtitle', 'teks', 'suara', 'mic', 'mikrofon', 'speech', 'id-id', 'en-us', 'bahasa', 'caption'],
    summary: 'Menampilkan transkrip ucapan pembicara secara langsung di bagian bawah layar proyektor (maksimal 2 baris kontras tinggi) menggunakan Web Speech API browser.',
    howTo: [
      'Klik tombol **Subtitle** di layar Host (`index.html`) atau ketuk tombol **🎙️ Subtitle** dari controller HP.',
      'Izinkan akses mikrofon saat browser meminta izin.',
      'Ganti bahasa antara **id-ID** (Indonesia) dan **en-US** (Inggris), serta atur ukuran teks `A-` / `A` / `A+` langsung di bar subtitle.'
    ],
    troubleshoot: 'Web Speech API (`SpeechRecognition`) didukung penuh di Google Chrome dan Microsoft Edge terbaru. Jika muncul pesan tidak didukung atau izin mikrofon ditolak, periksa izin situs browser atau beralih ke Chrome/Edge.',
    links: []
  },
  {
    id: 'files_upload',
    title: 'Upload Berkas, Multi-Format Viewer & Google Slides',
    keywords: ['upload', 'unggah', 'berkas', 'file', 'tugas', 'materi', 'pptx', 'powerpoint', 'docx', 'word', 'xlsx', 'excel', 'google slides', 'penyimpanan', 'hapus file', '3 hari'],
    summary: 'Mendukung PDF, PPTX, DOCX, XLSX (maks 60MB per file) serta Google Slides embed. File pribadi tersimpan di server selama 3 hari (72 jam) dan dapat dipanggil langsung dari HP.',
    howTo: [
      'Buka menu **Upload Berkas** di Mobile Portal untuk mengunggah PDF, PPTX, Word, atau Excel langsung dari HP atau laptop.',
      'Saat presentasi berlangsung, ketuk tombol **📁 File** di controller HP lalu pilih **Buka File di Website** (untuk menampilkan file terunggah) atau **Buka File di Laptop**.',
      'Untuk Google Slides, klik tombol **Google Slides** di layar Host dan tempelkan tautan *Publikasikan ke web*.'
    ],
    troubleshoot: 'Mengapa file terhapus setelah 3 hari? Berkas tugas pribadi memiliki masa simpan otomatis 72 jam (`auto-cleanup`) untuk menjaga kapasitas penyimpanan server tetap ringan.',
    links: [{ label: '📤 Buka Upload Berkas', page: 'mobile.html', view: 'files' }]
  },
  {
    id: 'profile_account',
    title: 'Profil Akun, Foto Profil & Lupa Kata Sandi',
    keywords: ['profil', 'profile', 'avatar', 'foto', 'gambar', 'email', 'password', 'kata sandi', 'sandi', 'lupa', 'otp', 'reset', 'daftar', 'register', 'login', 'akun', '405'],
    summary: 'Di menu Profil Saya, pengguna dapat melihat detail akun, tanggal dibuat, mengganti foto profil, mengubah email/nama/NIM-NIDN, dan memperbarui kata sandi.',
    howTo: [
      'Ketuk kartu profil atau tombol persegi **Profil Saya** untuk melihat username, role, kode kelas, waktu akun dibuat, dan login terakhir.',
      'Ketuk **📷 Ganti Foto Profil** untuk memilih gambar dari galeri/kamera (otomatis dipotong rapi 256×256 piksel).',
      'Jika lupa sandi sebelum login, klik **Lupa kata sandi?**, masukkan email terdaftar, lalu verifikasi kode OTP 6 digit.'
    ],
    troubleshoot: 'Jika pendaftaran ditolak, pastikan memasukkan **Kode Akses** yang masih memiliki kuota dari Admin/Dosen. Jika muncul error HTTP 405 saat login, pastikan membuka website melalui server Node.js (`http://localhost:3000` atau domain HTTPS online), bukan dari Live Server statis port 5500.',
    links: [{ label: '👤 Buka Profil Saya', page: 'mobile.html', view: 'profile' }]
  },
  {
    id: 'role_admin',
    title: 'Hak Akses & Menu Role ADMIN',
    keywords: ['admin', 'superuser', 'monitor room', 'observer', 'kode akses', 'kuota', 'log aktivitas', 'kelola user', 'reset password', 'hapus user', 'panel admin'],
    summary: 'ADMIN (Tingkat 1 - Superuser) mengawasi seluruh sistem, mengelola user & kode kelas berkuota, memantau room secara real-time, serta mengakses semua berkas.',
    howTo: [
      '**Kode Akses:** Buat kode kelas baru dengan kuota tertentu (misal 32 mahasiswa) sebagai syarat registrasi akun peserta.',
      '**Monitor Room & Observer:** Lihat semua room kelas aktif, masuk sebagai observer dengan **Admin Crown Pointer**, atau tutup room paksa bila diperlukan.',
      '**Panel Admin (`admin.html`):** Buat/edit/hapus akun, reset kata sandi pengguna dengan enkripsi Bcrypt, pantau Log Aktivitas, dan kelola semua berkas.'
    ],
    troubleshoot: 'Hanya akun dengan role `ADMIN` yang dapat membuka `admin.html` dan endpoint `/api/admin/*`.',
    links: [{ label: '👑 Buka Panel Admin', page: 'admin.html' }]
  },
  {
    id: 'role_dosen',
    title: 'Hak Akses & Menu Role DOSEN',
    keywords: ['dosen', 'pengajar', 'buat room', 'buat kelas', 'kuis', 'quiz', 'polling', 'q&a', 'pertanyaan', 'absensi', 'kehadiran', 'rekap', 'csv', 'analitik', 'izin unduh'],
    summary: 'DOSEN (Tingkat 2 - Pengelola Kelas & Presenter) membuat room kelas, mengendalikan slide real-time untuk mahasiswa, mengadakan kuis live, dan mengunduh rekap/analitik.',
    howTo: [
      'Pilih **Buat Room Kelas** untuk mendapatkan kode akses unik 6 karakter + QR Code kelas.',
      'Di **Portal Kampus (`campus.html`)**, unggah materi, atur izin unduh mahasiswa, lalu kendalikan Next/Prev/Jump slide agar layar semua mahasiswa berpindah sinkron.',
      'Gunakan fitur **Kuis Live**, moderasi **Tanya Jawab (Q&A)**, **Export Rekap CSV**, dan **Analitik Durasi Slide**.'
    ],
    troubleshoot: 'Demi keamanan anti-IDOR, setiap Dosen hanya dapat melihat, mengontrol, dan mengekspor data dari room miliknya sendiri.',
    links: [{ label: '🎓 Buka Portal Kampus', page: 'campus.html' }]
  },
  {
    id: 'role_mahasiswa',
    title: 'Hak Akses & Menu Role MAHASISWA',
    keywords: ['mahasiswa', 'siswa', 'peserta', 'gabung kelas', 'join', 'kode kelas', 'kumpul tugas', 'jawab kuis', 'tanya dosen', 'sertifikat', 'certificate', 'verifikasi qr'],
    summary: 'MAHASISWA (Tingkat 3 - Peserta Kelas) bergabung ke room dengan kode akses Dosen, mengikuti slide sinkron, menjawab kuis, mengumpulkan tugas, dan mengunduh sertifikat digital.',
    howTo: [
      'Buka **Gabung Kelas** lalu masukkan kode akses 6 karakter (atau scan QR kelas dari Dosen) — kehadiran Anda langsung tercatat otomatis.',
      'Slide materi di layar Anda akan berpindah mengikuti kendali Dosen; Anda dapat mengunduh materi jika diizinkan oleh Dosen.',
      'Anda bisa menjawab kuis live, mengirim pertanyaan ke Dosen, mengumpulkan berkas tugas, serta mencetak **Sertifikat Digital** lengkap dengan QR verifikasi.'
    ],
    troubleshoot: 'Jika tombol unduh materi terkunci (`🚫`), berarti Dosen belum mengaktifkan izin unduh mahasiswa pada berkas tersebut.',
    links: [{ label: '📚 Buka Portal Kelas', page: 'campus.html' }]
  }
];

function getContextualPageSummary(currentPage, currentMenu) {
  const page = String(currentPage || '').toLowerCase();
  const menu = String(currentMenu || '').toLowerCase();

  if (page.includes('controller')) {
    return 'Saat ini Anda berada di **Controller Presentasi HP**, yaitu pusat kendali real-time untuk menggeser slide, mengarahkan laser (Gyroscope / Sentuh Langsung + Zoom 1x–4x), mencoret Pena/Stabilo, menulis Catatan Pembicara privat, mengatur Timer, dan menyalakan Live Subtitle.';
  }
  if (page.includes('campus')) {
    return 'Saat ini Anda berada di **Portal Kampus RBAC**, tempat Dosen mengelola room kelas, slide sinkron, kuis live, Q&A, absensi, analitik & rekap CSV; sedangkan Mahasiswa mengikuti kelas, menjawab kuis, kumpul tugas, dan mencetak sertifikat.';
  }
  if (page.includes('admin')) {
    return 'Saat ini Anda berada di **Panel Kontrol Admin**, tempat Superuser mengelola akun pengguna (reset sandi Bcrypt), membuat kode akses kelas berkuota, memantau room aktif (Live Spectator/Observer), dan memeriksa log aktivitas.';
  }
  if (page.includes('index') || page === '/' || menu.includes('host')) {
    return 'Saat ini Anda berada di **Layar Proyektor Host**, tampilan presentasi utama di laptop yang menampilkan slide (PDF/PPTX/DOCX/XLSX/Google Slides), QR pairing anti-hijack, anotasi real-time, Live Subtitle, serta Export PNG/PDF.';
  }
  if (menu.includes('profile')) {
    return 'Anda sedang membuka menu **Profil Saya** untuk melihat informasi akun, waktu pembuatan, mengganti foto profil, mengubah email/nama/NIM-NIDN, dan memperbarui kata sandi.';
  }
  if (menu.includes('files')) {
    return 'Anda sedang membuka menu **Upload Berkas** untuk mengunggah file PDF/PPTX/DOCX/XLSX (maks 60MB, tersimpan 3 hari) agar bisa dibuka langsung saat presentasi.';
  }
  if (menu.includes('scan')) {
    return 'Anda sedang membuka menu **Mulai Presentasi (Scan QR)** untuk menghubungkan HP Anda ke layar presentasi laptop lewat kamera QR, foto galeri, atau kode room manual.';
  }
  if (menu.includes('admin-rooms')) {
    return 'Anda sedang melihat menu **Monitor Room** khusus Admin untuk memantau daftar room kampus dan masuk sebagai observer.';
  }
  if (menu.includes('admin-codes')) {
    return 'Anda sedang melihat menu **Kode Akses** khusus Admin untuk membuat dan memantau kuota kode pendaftaran kelas.';
  }
  if (menu.includes('admin-logs')) {
    return 'Anda sedang melihat menu **Log Aktivitas** khusus Admin untuk memeriksa riwayat login, unggah file, dan aktivitas presentasi.';
  }
  if (menu.includes('dosen')) {
    return 'Anda sedang membuka menu **Kelas Dosen** untuk membuat room baru dengan kode akses/QR otomatis dan mengelola materi, kuis, serta kehadiran.';
  }
  if (menu.includes('mhs')) {
    return 'Anda sedang membuka menu **Kelas Mahasiswa** untuk bergabung ke room Dosen memakai kode akses dan mengikuti materi serta kuis live.';
  }
  return 'Anda berada di **Beranda Mobile Portal VirtualClicker**. Dari sini Anda dapat memilih tombol persegi **Profil Saya**, **Mulai Presentasi (Scan QR)**, **Upload Berkas**, maupun menu khusus sesuai role akun Anda (`ADMIN`, `DOSEN`, atau `MAHASISWA`).';
}

function buildLogicalAiReply({ message, currentPage, currentMenu, role, history }) {
  const rawMsg = String(message || '').trim();
  const q = rawMsg.toLowerCase();
  const userRole = String(role || 'guest').toLowerCase();
  const ctxSummary = getContextualPageSummary(currentPage, currentMenu);

  // 1. Sapaan / perkenalan
  if (/^(hai|halo|hi|hello|pagi|siang|sore|malam|permisi|tes|test|p)\b[!.? ]*$/i.test(q)) {
    return {
      reply: `Halo! Saya **Vee**, asisten AI VirtualClicker.\n\n${ctxSummary}\n\nAnda bebas bertanya apa saja tentang cara menggunakan website ini — misalnya *"Bagaimana cara menghubungkan HP ke laptop?"*, *"Kenapa kamera QR tidak muncul?"*, atau *"Apa saja fitur Dosen dan Mahasiswa?"*.`,
      suggestions: ['Bagaimana cara mulai presentasi?', 'Jelaskan halaman ini', 'Apa beda Admin, Dosen, Mahasiswa?'],
      actions: []
    };
  }

  // 2. Ucapan terima kasih / penutup
  if (/^(makasih|terima kasih|thanks|thank you|oke|ok|sip|mantap|paham)\b/i.test(q) && q.length < 35) {
    return {
      reply: 'Sama-sama! Jika nanti ada kendala atau ingin bertanya soal fitur lain (seperti Scan QR, anotasi, kuis, atau sertifikat), ketuk ikon saya kapan saja ya. Saya tidak akan mengganggu aktivitas Anda.',
      suggestions: ['Jelaskan semua fitur web', 'Tips presentasi pakai HP'],
      actions: []
    };
  }

  // 3. Pertanyaan tentang halaman/menu yang sedang dibuka sekarang
  if (/(halaman ini|menu ini|sedang di mana|fungsi halaman|fungsi menu|lagi buka apa|jelaskan di sini|ini apa)/i.test(q)) {
    return {
      reply: `${ctxSummary}\n\nJika ingin tahu tombol atau langkah spesifik di halaman ini, sebutkan saja nama fiturnya dan saya jelaskan langkah demi langkah.`,
      suggestions: ['Apa yang bisa saya lakukan di sini?', 'Cara mulai presentasi', 'Fitur sesuai akun saya'],
      actions: []
    };
  }

  // 4. Penjelasan lengkap seluruh website
  if (/(semua fitur|fitur apa saja|jelaskan website|tentang website|cara kerja web|ringkasan|fitur lengkap)/i.test(q)) {
    return {
      reply:
        '**VirtualClicker** adalah sistem kendali presentasi nirkabel & manajemen kelas kampus berbasis web (tanpa install aplikasi). Ringkasan modul utamanya:\n' +
        '1. **Remote & Scan QR (`mobile.html` → `controller.html`):** Hubungkan HP ke proyektor laptop via QR Code, gerakkan laser dengan **Air Pointer (Gyroscope)** atau **Sentuh Langsung** (support Zoom & Pan 1x–4x).\n' +
        '2. **Anotasi, Catatan Privat & Subtitle:** Coret Pena/Stabilo sinkron per slide (tersimpan persisten & bisa Export PNG/PDF), tulis **Speaker Notes** privat yang hanya tampil di HP, **Timer Segmen**, dan **Live Subtitle** suara-ke-teks.\n' +
        '3. **Upload & Multi-Format Viewer:** Unggah PDF, PPTX, DOCX, XLSX (simpan 3 hari) atau tautkan Google Slides dan panggil langsung dari HP.\n' +
        '4. **Portal Kampus 3 Role (`campus.html` / `admin.html`):** **ADMIN** (kelola user, kode akses kuota, monitor & observer), **DOSEN** (room kelas, kuis live, Q&A, rekap CSV & analitik slide), dan **MAHASISWA** (gabung kode kelas, absen otomatis, tugas, kuis, & sertifikat QR).',
      suggestions: ['Cara scan QR ke laptop', 'Cara coret & export PDF', 'Menu untuk role saya'],
      actions: []
    };
  }

  // 5. Deteksi intent logis (troubleshoot / howto / comparison / capability / permission)
  const isTroubleshoot = /(kenapa|mengapa|gagal|error|tidak bisa|tak bisa|nggak bisa|ga bisa|gak bisa|blokir|hilang|susah|macet|405|bug|masalah|kendala)/i.test(q);
  const isCompare = /(beda|perbedaan|banding|vs|atau|lebih baik|mana yang)/i.test(q);
  const isHowTo = /(cara|bagaimana|gimana|langkah|tutorial|panduan|step|mulai)/i.test(q);

  // Resolusi konteks lanjutan jika pertanyaan singkat ("kalau gagal gimana?", "terus cara bukanya?")
  let queryForMatch = q;
  if (Array.isArray(history) && history.length > 0 && q.split(/\s+/).length <= 7) {
    const lastTurn = [...history].reverse().find(h => h && h.role === 'user' && h.text && h.text.toLowerCase() !== q);
    if (lastTurn && /(kalau|jika|terus|lalu|kenapa|gimana|itu|nya|lanjut)/.test(q)) {
      queryForMatch = `${q} ${String(lastTurn.text).toLowerCase()}`;
    }
  }

  // Hitung skor kecocokan modul pengetahuan
  const scored = AI_KNOWLEDGE_MODULES.map(mod => {
    let score = 0;
    for (const kw of mod.keywords) {
      if (queryForMatch.includes(kw)) {
        score += kw.includes(' ') ? 4 : 2;
      }
      if (q.includes(kw)) {
        score += kw.includes(' ') ? 5 : 3;
      }
    }
    return { mod, score };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score);

  // Perbandingan khusus Gyro vs Trackpad atau 3 Role
  if (isCompare && (q.includes('role') || (q.includes('admin') && (q.includes('dosen') || q.includes('mahasiswa'))))) {
    return {
      reply:
        'Perbedaan hak akses 3 role di VirtualClicker:\n' +
        '• **ADMIN (Tingkat 1):** Mengelola seluruh akun (buat/edit/hapus/reset sandi), membuat Kode Akses kelas berkuota, memantau seluruh room sebagai Observer, dan mengelola semua file.\n' +
        '• **DOSEN (Tingkat 2):** Membuat room kelas (kode 6 karakter + QR), mengendalikan perpindahan slide ke mahasiswa, membuat Kuis live, memoderasi Q&A, serta melihat Rekap CSV & Analitik slide (terisolasi dari room Dosen lain).\n' +
        '• **MAHASISWA (Tingkat 3):** Bergabung room dengan kode akses (absen otomatis), mengikuti slide sinkron, mengunduh materi bila diizinkan Dosen, menjawab Kuis, mengirim Q&A, upload tugas, dan mengunduh Sertifikat QR.',
      suggestions: ['Menu apa saja untuk akun saya?', 'Cara buat atau gabung kelas'],
      actions: []
    };
  }

  if (isCompare && (q.includes('gyro') || q.includes('trackpad') || q.includes('sentuh'))) {
    return {
      reply:
        'Perbedaan 2 mode pointer di Controller HP:\n' +
        '• **Air Pointer (Gyroscope):** Menggerakkan pointer dengan mengayunkan ujung atas HP di udara layaknya laser presenter fisik. Membutuhkan izin sensor gerak (di iOS/beberapa HP wajib akses HTTPS).\n' +
        '• **Layar Slide & Coret (Sentuh Langsung / Trackpad):** Menampilkan pratinjau slide asli dari laptop langsung di layar HP. Anda bisa zoom 1x–4x lalu menyentuh tepat pada teks/grafik untuk mengarahkan laser atau mencoret Pena/Stabilo — bekerja di HTTP maupun HTTPS.',
      suggestions: ['Kenapa gyroscope tidak gerak?', 'Cara zoom slide di HP'],
      actions: []
    };
  }

  // Pertanyaan khusus akun/role user saat ini
  if (/(role saya|akun saya|menu saya|hak akses saya|saya bisa apa)/i.test(q)) {
    const roleModuleId = userRole === 'admin' ? 'role_admin' : (userRole === 'dosen' ? 'role_dosen' : 'role_mahasiswa');
    const mod = AI_KNOWLEDGE_MODULES.find(m => m.id === roleModuleId);
    if (mod) {
      return {
        reply: `Akun Anda saat ini berstatus **${userRole.toUpperCase()}**.\n\n${mod.summary}\n\nYang dapat Anda lakukan:\n${mod.howTo.map(s => `• ${s}`).join('\n')}`,
        suggestions: ['Bagaimana cara mulai presentasi?', 'Cara upload berkas & ganti foto profil'],
        actions: mod.links
      };
    }
  }

  if (scored.length > 0) {
    const topMatches = scored.slice(0, scored.length > 1 && scored[1].score >= 3 ? 2 : 1).map(s => s.mod);
    const parts = [];
    const actions = [];
    const seenLinks = new Set();

    topMatches.forEach(mod => {
      let block = `**${mod.title}**\n${mod.summary}`;
      if (isTroubleshoot) {
        block += `\n\n**Solusi / Penjelasan:** ${mod.troubleshoot}`;
        if (isHowTo) {
          block += `\n\n**Langkah penggunaan:**\n${mod.howTo.map((s, idx) => `${idx + 1}. ${s}`).join('\n')}`;
        }
      } else {
        block += `\n\n**Cara menggunakan:**\n${mod.howTo.map((s, idx) => `${idx + 1}. ${s}`).join('\n')}`;
        if (mod.troubleshoot && topMatches.length === 1) {
          block += `\n\n💡 *Catatan:* ${mod.troubleshoot}`;
        }
      }
      parts.push(block);
      (mod.links || []).forEach(lk => {
        const key = `${lk.page}:${lk.view || ''}`;
        if (!seenLinks.has(key)) {
          seenLinks.add(key);
          actions.push(lk);
        }
      });
    });

    // Penjelasan RBAC logis bila mahasiswa bertanya fitur dosen/admin
    let roleNote = '';
    if (userRole === 'mahasiswa' && topMatches.some(m => m.id === 'role_dosen' || m.id === 'role_admin')) {
      roleNote = '\n\n⚠️ *Info Akun:* Saat ini Anda login sebagai **MAHASISWA**, sehingga menu pembuatan kelas/panel admin khusus untuk Dosen/Admin tidak aktif di akun Anda.';
    }

    return {
      reply: parts.join('\n\n---\n\n') + roleNote,
      suggestions: isTroubleshoot
        ? ['Jelaskan fitur halaman ini', 'Bagaimana cara pakai Trackpad jika sensor diblokir?']
        : ['Bagaimana jika ada kendala?', 'Jelaskan fitur lainnya'],
      actions
    };
  }

  // Fallback logis ketika pertanyaan umum/di luar kata kunci persis
  return {
    reply:
      `Pertanyaan Anda mengenai *"${rawMsg}"* sudah saya terima. Agar jawaban saya tepat dengan konteks VirtualClicker:\n\n` +
      `${ctxSummary}\n\n` +
      `Jika Anda bertanya tentang penggunaan website ini, coba sebutkan salah satu topik berikut:\n` +
      `• **Presentasi & QR:** scan QR, remote HP, gyroscope, trackpad, zoom 1x–4x\n` +
      `• **Slide & Alat:** anotasi pena/stabilo, export PNG/PDF, catatan pembicara, timer, live subtitle\n` +
      `• **Berkas & Akun:** upload PDF/PPTX/DOCX/XLSX, ganti foto profil, lupa kata sandi OTP\n` +
      `• **Kelas Kampus:** role Admin, Dosen (buat kelas/kuis/analitik), Mahasiswa (gabung kode/sertifikat)`,
    suggestions: ['Jelaskan semua fitur website', 'Bagaimana cara scan QR?', 'Jelaskan halaman ini'],
    actions: []
  };
}

app.post('/api/ai/chat', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const session = token ? auth.verifySession(token) : null;

    const { message, currentPage, currentMenu, role, history } = req.body || {};
    const cleanMessage = String(message || '').trim();
    if (!cleanMessage) {
      return res.status(400).json({ success: false, message: 'Pesan pertanyaan wajib diisi.' });
    }
    if (cleanMessage.length > 1000) {
      return res.status(400).json({ success: false, message: 'Pesan maksimal 1000 karakter.' });
    }

    const effectiveRole = (session && session.role) || role || 'guest';

    // Opsional: jika server dikonfigurasi GEMINI_API_KEY, gunakan Gemini sambil menyertakan konteks halaman & fakta website
    const geminiKey = process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.trim() : '';
    if (geminiKey && typeof fetch === 'function') {
      try {
        const ctxNote = getContextualPageSummary(currentPage, currentMenu);
        const knowledgeText = AI_KNOWLEDGE_MODULES.map(m =>
          `- ${m.title}: ${m.summary} Cara: ${m.howTo.join(' ')} Catatan: ${m.troubleshoot}`
        ).join('\n');
        const historyText = Array.isArray(history)
          ? history.slice(-6).map(h => `${h.role === 'user' ? 'User' : 'Vee'}: ${h.text}`).join('\n')
          : '';

        const prompt =
          `Kamu adalah "Vee", maskot asisten AI ramah, ringkas, dan logis di dalam aplikasi web VirtualClicker.\n` +
          `Jawab dalam bahasa Indonesia yang jelas, logis, dan HANYA berdasarkan fitur nyata VirtualClicker di bawah ini (jangan mengarang fitur yang tidak ada).\n` +
          `Konteks User Saat Ini: Halaman=${currentPage || '-'}, Menu=${currentMenu || '-'}, Role=${effectiveRole.toUpperCase()}.\n` +
          `Ringkasan Konteks: ${ctxNote}\n\n` +
          `Fakta Fitur VirtualClicker:\n${knowledgeText}\n\n` +
          (historyText ? `Riwayat Chat:\n${historyText}\n\n` : '') +
          `Pertanyaan User: ${cleanMessage}`;

        const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 450 }
          })
        });
        if (gRes.ok) {
          const gJson = await gRes.json();
          const candidateText = gJson?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText && candidateText.trim()) {
            const fallbackStruct = buildLogicalAiReply({
              message: cleanMessage,
              currentPage,
              currentMenu,
              role: effectiveRole,
              history
            });
            return res.json({
              success: true,
              mode: 'llm',
              reply: candidateText.trim(),
              suggestions: fallbackStruct.suggestions,
              actions: fallbackStruct.actions
            });
          }
        }
      } catch (llmErr) {
        console.warn('[AI CHAT LLM FALLBACK]', llmErr.message);
      }
    }

    const result = buildLogicalAiReply({
      message: cleanMessage,
      currentPage,
      currentMenu,
      role: effectiveRole,
      history
    });

    return res.json({
      success: true,
      mode: 'contextual_engine',
      ...result
    });
  } catch (err) {
    console.error('[AI CHAT ERROR]', err);
    return res.status(500).json({ success: false, message: 'Gagal memproses pertanyaan asisten AI.' });
  }
});

// ==========================================
// ADMIN DASHBOARD REST API (TINGKAT 1 - SUPERUSER)
// ==========================================

// 1. Ambil Semua Folder / Kode Akses Kelas
app.get('/api/admin/codes', verifyToken, isAdmin, async (req, res) => {
  const list = await auth.getAccessCodesList();
  res.json({ success: true, data: list });
});

// 2. Buat Kode Akses Baru dengan Kuota
app.post('/api/admin/codes', verifyToken, isAdmin, async (req, res) => {
  const { code, name, quota } = req.body || {};
  const result = await auth.createAccessCode(code, name, quota);
  res.json(result);
});

// 3. Hapus Kode Akses
app.delete('/api/admin/codes/:code', verifyToken, isAdmin, async (req, res) => {
  const result = await auth.deleteAccessCode(req.params.code);
  res.json(result);
});

// 4. Pantau Seluruh Akun Mahasiswa/Dosen & Status Live Presentasi
app.get('/api/admin/students', verifyToken, isAdmin, async (req, res) => {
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
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      role: u.role,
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
app.get('/api/admin/live-activity', verifyToken, isAdmin, (req, res) => {
  const list = Array.from(activePresentations.values());
  res.json({ success: true, data: list });
});

// 6. Status Database Online (MongoDB Atlas / File Lokal)
app.get('/api/admin/db-status', verifyToken, isAdmin, (req, res) => {
  res.json({ success: true, data: auth.getDbStatus() });
});

// 7. Riwayat Log Aktivitas Presentasi di Database
app.get('/api/admin/activity-logs', verifyToken, isAdmin, async (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  const logs = await auth.getActivityLogs(limit);
  res.json({ success: true, data: logs });
});

// 8. Ambil Seluruh Pengguna (Admin, Dosen, Mahasiswa)
app.get('/api/admin/users', verifyToken, isAdmin, async (req, res) => {
  try {
    const list = await auth.getAllUsersDetailed();
    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 8B. Admin Membuat Akun Baru (Dosen / Mahasiswa / Admin) dengan Bcrypt
app.post('/api/admin/users', verifyToken, isAdmin, async (req, res) => {
  try {
    const result = await auth.adminCreateUser(req.body || {});
    if (!result.success) return res.status(400).json(result);
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 8C. Admin Mengedit Profil / Role / Status Aktif Pengguna
app.put('/api/admin/users/:identifier', verifyToken, isAdmin, async (req, res) => {
  try {
    const result = await auth.adminUpdateUser(req.params.identifier, req.body || {});
    if (!result.success) return res.status(404).json(result);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 9. Admin Mengubah / Reset Kata Sandi Pengguna (Bcrypt Hash, Tanpa Plain-Text)
app.put('/api/admin/users/:username/password', verifyToken, isAdmin, async (req, res) => {
  const { newPassword } = req.body || {};
  const result = await auth.editUserPassword(req.params.username, newPassword);
  res.json(result);
});

app.put('/api/admin/users/:identifier/reset-password', verifyToken, isAdmin, async (req, res) => {
  const { newPassword } = req.body || {};
  const result = await auth.editUserPassword(req.params.identifier, newPassword);
  if (!result.success) return res.status(400).json(result);
  res.json(result);
});

// 10. Admin Menghapus Akun Pengguna
app.delete('/api/admin/users/:username', verifyToken, isAdmin, async (req, res) => {
  const result = await auth.deleteUser(req.params.username);
  res.json(result);
});

// 11. Admin Memicu Pembersihan Berkas Kedaluwarsa (> 3 hari)
app.post('/api/admin/files/cleanup', verifyToken, isAdmin, async (req, res) => {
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

// 12. Admin Monitoring Semua Room Kelas (Dosen Rooms + Participant Count)
app.get('/api/admin/rooms', verifyToken, isAdmin, async (req, res) => {
  try {
    const campusRooms = await auth.getAllRooms();
    const enriched = await Promise.all(
      campusRooms.map(async (r) => {
        const attendanceList = await auth.getAttendanceByRoom(r.roomId);
        const roomFiles = await auth.getFilesByRoom(r.roomId);
        const roomQuizzes = await auth.getQuizzesByRoom(r.roomId);
        return {
          ...r,
          participantCount: attendanceList.length,
          fileCount: roomFiles.length,
          quizCount: roomQuizzes.length
        };
      })
    );
    res.json({ success: true, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 13. Admin Menutup Room Secara Paksa
app.post('/api/admin/rooms/:roomId/force-close', verifyToken, isAdmin, async (req, res) => {
  try {
    const room = await auth.getRoomById(req.params.roomId);
    if (!room) {
      return res.status(404).json({ success: false, message: 'Room kelas tidak ditemukan.' });
    }

    const updated = await auth.updateRoom(room.roomId, {
      isActive: false,
      isLocked: true,
      closedBy: 'admin',
      closedAt: new Date()
    });

    io.to(`class_room:${room.roomId}`).emit('room_force_closed', {
      roomId: room.roomId,
      message: 'Room kelas ditutup paksa oleh Administrator.'
    });

    await auth.recordActivityLog({
      username: req.user.username,
      roomCode: room.accessCode,
      event: 'admin_force_close_room',
      details: `Admin menutup paksa room ${room.courseName} (${room.accessCode})`
    });

    res.json({
      success: true,
      message: `Room ${room.courseName} (${room.accessCode}) berhasil ditutup paksa.`,
      data: updated
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 14. Admin Melihat & Mengunduh Semua File (Materi Dosen & Tugas Mahasiswa)
app.get('/api/admin/files', verifyToken, isAdmin, async (req, res) => {
  try {
    const files = await auth.getAllFiles();
    const roomsList = await auth.getAllRooms();
    const roomMap = new Map(roomsList.map(r => [r.roomId, r]));

    const enriched = files.map(f => {
      const rm = f.roomId ? roomMap.get(f.roomId) : null;
      return {
        ...f,
        courseName: rm ? rm.courseName : '-',
        className: rm ? rm.className : (f.classCode || 'Umum'),
        accessCode: rm ? rm.accessCode : '-'
      };
    });

    res.json({ success: true, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/admin/files/:fileId/download', verifyToken, isAdmin, async (req, res) => {
  const file = await auth.getFileById(req.params.fileId);
  if (!file || !fs.existsSync(file.filePath)) {
    return res.status(404).json({ success: false, message: 'Berkas tidak ditemukan di server.' });
  }
  res.download(file.filePath, file.originalName);
});

// ==========================================
// DOSEN REST API (TINGKAT 2 - PENGELOLA KELAS & PRESENTER)
// ==========================================

// 1. Dosen Membuat Room Kelas + Kode Akses 6 Karakter + QR Code
app.post('/api/dosen/rooms', verifyToken, isDosen, async (req, res) => {
  try {
    const { courseName, className } = req.body || {};
    if (!courseName || !className) {
      return res.status(400).json({ success: false, message: 'Nama mata kuliah dan kelas wajib diisi!' });
    }

    let accessCode = generateCampusAccessCode();
    while (await auth.getRoomByCode(accessCode)) {
      accessCode = generateCampusAccessCode();
    }

    const room = await auth.createRoom({
      dosenId: req.user.id,
      dosenUsername: req.user.username,
      dosenName: req.user.fullName,
      courseName: courseName.trim(),
      className: className.trim(),
      accessCode
    });

    const reqHost = req.headers['x-forwarded-host'] || req.get('host') || `${localIp}:${PORT}`;
    const protocol = req.headers['x-forwarded-proto'] || req.protocol;
    const joinUrl = `${protocol}://${reqHost}/campus.html?code=${accessCode}`;
    const qrDataUrl = await QRCode.toDataURL(joinUrl, { width: 260, margin: 2 });

    await auth.recordActivityLog({
      username: req.user.username,
      classCode: room.className,
      roomCode: accessCode,
      event: 'dosen_create_room',
      details: `Dosen membuat room ${room.courseName} (${room.className}) dengan kode ${accessCode}`
    });

    res.status(201).json({
      success: true,
      message: `Room ${room.courseName} berhasil dibuat dengan kode ${accessCode}!`,
      data: { room, joinUrl, qrDataUrl }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 2. Dosen Melihat Daftar Room Miliknya Sendiri (Terisolasi dari Dosen Lain)
app.get('/api/dosen/rooms', verifyToken, isDosen, async (req, res) => {
  try {
    const myRooms = await auth.getRoomsByDosen(req.user.id, req.user.username);
    const enriched = await Promise.all(
      myRooms.map(async (r) => {
        const attendance = await auth.getAttendanceByRoom(r.roomId);
        const files = await auth.getFilesByRoom(r.roomId);
        const quizzes = await auth.getQuizzesByRoom(r.roomId);
        const reqHost = req.headers['x-forwarded-host'] || req.get('host') || `${localIp}:${PORT}`;
        const protocol = req.headers['x-forwarded-proto'] || req.protocol;
        const joinUrl = `${protocol}://${reqHost}/campus.html?code=${r.accessCode}`;
        return {
          ...r,
          joinUrl,
          participantCount: attendance.length,
          materiCount: files.filter(f => f.category === 'materi').length,
          tugasCount: files.filter(f => f.category === 'tugas').length,
          quizCount: quizzes.length
        };
      })
    );
    res.json({ success: true, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 3. Detail Room Milik Dosen (Dilindungi verifyRoomOwnership!)
app.get('/api/dosen/rooms/:roomId', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const attendance = await auth.getAttendanceByRoom(req.room.roomId);
  const files = await auth.getFilesByRoom(req.room.roomId);
  const quizzes = await auth.getQuizzesByRoom(req.room.roomId);
  const questions = await auth.getQuestionsByRoom(req.room.roomId);

  const reqHost = req.headers['x-forwarded-host'] || req.get('host') || `${localIp}:${PORT}`;
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const joinUrl = `${protocol}://${reqHost}/campus.html?code=${req.room.accessCode}`;
  const qrDataUrl = await QRCode.toDataURL(joinUrl, { width: 240, margin: 2 });

  res.json({
    success: true,
    data: {
      room: req.room,
      joinUrl,
      qrDataUrl,
      attendance,
      files,
      quizzes,
      questions
    }
  });
});

// 4. Dosen Mengunci / Membuka / Menutup Room Miliknya
app.patch('/api/dosen/rooms/:roomId/status', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const { isLocked, isActive } = req.body || {};
  const updates = {};
  if (typeof isLocked === 'boolean') updates.isLocked = isLocked;
  if (typeof isActive === 'boolean') {
    updates.isActive = isActive;
    if (!isActive) {
      updates.closedBy = 'dosen';
      updates.closedAt = new Date();
      io.to(`class_room:${req.room.roomId}`).emit('room_closed', {
        roomId: req.room.roomId,
        message: 'Sesi kelas telah ditutup oleh Dosen.'
      });
    } else {
      updates.closedBy = null;
      updates.closedAt = null;
    }
  }
  const updated = await auth.updateRoom(req.room.roomId, updates);
  io.to(`class_room:${req.room.roomId}`).emit('room_status_updated', updated);
  res.json({ success: true, data: updated });
});

// 5. Dosen Mengunggah Materi Presentasi (PDF/PPTX/DOCX/XLSX) ke Room Miliknya
app.post('/api/dosen/rooms/:roomId/files', verifyToken, isDosen, verifyRoomOwnership, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message });
    if (!req.file) return res.status(400).json({ success: false, message: 'Pilih berkas materi terlebih dahulu!' });

    try {
      const ext = path.extname(req.file.originalname).toLowerCase().replace('.', '');
      let fileType = 'other';
      if (ext === 'pdf') fileType = 'pdf';
      else if (['pptx', 'ppt'].includes(ext)) fileType = 'pptx';
      else if (['docx', 'doc'].includes(ext)) fileType = 'docx';
      else if (['xlsx', 'xls'].includes(ext)) fileType = 'xlsx';

      const downloadable = String(req.body?.isDownloadableByMahasiswa) === 'true' || req.body?.isDownloadableByMahasiswa === true;

      const savedFile = await auth.saveUserFile({
        roomId: req.room.roomId,
        uploadedBy: req.user.id,
        username: req.user.username,
        uploaderRole: 'dosen',
        category: 'materi',
        classCode: req.room.accessCode,
        originalName: req.file.originalname,
        storedName: req.file.filename,
        filePath: req.file.path,
        fileType,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        isDownloadableByMahasiswa: downloadable
      });

      await auth.updateRoom(req.room.roomId, { activeFileId: savedFile.fileId });
      io.to(`class_room:${req.room.roomId}`).emit('material_synced', {
        roomId: req.room.roomId,
        file: savedFile
      });

      res.status(201).json({ success: true, message: 'Materi berhasil diunggah ke room.', data: savedFile });
    } catch (e) {
      res.status(500).json({ success: false, message: e.message });
    }
  });
});

// 6. Dosen Mengatur Izin Unduh Materi / Menjadikan Materi Aktif
app.patch('/api/dosen/rooms/:roomId/files/:fileId', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const file = await auth.getFileById(req.params.fileId);
  if (!file || file.roomId !== req.room.roomId) {
    return res.status(404).json({ success: false, message: 'File tidak ditemukan di room milik Anda.' });
  }

  const updates = {};
  if (typeof req.body?.isDownloadableByMahasiswa === 'boolean') {
    updates.isDownloadableByMahasiswa = req.body.isDownloadableByMahasiswa;
  }
  const updated = Object.keys(updates).length > 0 ? await auth.updateFileMeta(file.fileId, updates) : file;

  if (req.body?.setActive) {
    await auth.updateRoom(req.room.roomId, { activeFileId: file.fileId, currentSlide: 1 });
    io.to(`class_room:${req.room.roomId}`).emit('material_synced', { roomId: req.room.roomId, file: updated });
  } else {
    io.to(`class_room:${req.room.roomId}`).emit('file_permissions_updated', updated);
  }

  res.json({ success: true, data: updated });
});

// 7. Dosen Melihat & Mengunduh File (Tugas Mahasiswa & Materi) Khusus Room Miliknya
app.get('/api/dosen/rooms/:roomId/files', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const files = await auth.getFilesByRoom(req.room.roomId);
  res.json({ success: true, data: files });
});

app.get('/api/dosen/rooms/:roomId/files/:fileId/download', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  // Validasi Ganda (Compound Scoping): File harus berada di dalam roomId milik Dosen ini!
  const file = await auth.getFileById(req.params.fileId);
  if (!file || file.roomId !== req.room.roomId || !fs.existsSync(file.filePath)) {
    return res.status(404).json({
      success: false,
      message: 'Berkas tidak ditemukan di dalam room milik Anda.'
    });
  }
  res.download(file.filePath, file.originalName);
});

// 8. Dosen Melihat Kehadiran Mahasiswa Khusus Room Miliknya
app.get('/api/dosen/rooms/:roomId/attendance', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const list = await auth.getAttendanceByRoom(req.room.roomId);
  res.json({ success: true, data: list });
});

// 9. Dosen Membuat, Melihat, dan Menutup Kuis Live
app.post('/api/dosen/rooms/:roomId/quizzes', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const { question, options, correctOptionIndex } = req.body || {};
  if (!question || !Array.isArray(options) || options.length < 2) {
    return res.status(400).json({ success: false, message: 'Pertanyaan kuis dan minimal 2 pilihan wajib diisi!' });
  }
  const quiz = await auth.createQuiz({
    roomId: req.room.roomId,
    createdBy: req.user.id,
    question,
    options,
    correctOptionIndex
  });

  io.to(`class_room:${req.room.roomId}`).emit('quiz_launched', quiz);
  res.status(201).json({ success: true, data: quiz });
});

app.get('/api/dosen/rooms/:roomId/quizzes', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const quizzes = await auth.getQuizzesByRoom(req.room.roomId);
  res.json({ success: true, data: quizzes });
});

app.patch('/api/dosen/rooms/:roomId/quizzes/:quizId/close', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const quiz = await auth.closeQuiz(req.params.quizId, req.room.roomId);
  if (!quiz) return res.status(404).json({ success: false, message: 'Kuis tidak ditemukan.' });
  io.to(`class_room:${req.room.roomId}`).emit('quiz_closed', quiz);
  res.json({ success: true, data: quiz });
});

// 10. Dosen Export Rekap Kehadiran, Tugas & Hasil Kuis (CSV) Khusus Room Miliknya
app.get('/api/dosen/rooms/:roomId/recap/export', verifyToken, isDosen, verifyRoomOwnership, async (req, res) => {
  const attendance = await auth.getAttendanceByRoom(req.room.roomId);
  const quizzes = await auth.getQuizzesByRoom(req.room.roomId);
  const files = await auth.getFilesByRoom(req.room.roomId, 'tugas');

  const header = 'NIM,Nama Lengkap,Username,Waktu Hadir,Jumlah Tugas Diunggah,Jawaban Kuis Benar,Total Kuis\n';
  const rows = attendance.map(att => {
    const taskCount = files.filter(f => f.uploadedBy === att.mahasiswaId || f.username.toLowerCase() === att.mahasiswaUsername.toLowerCase()).length;
    let correctCount = 0;
    quizzes.forEach(q => {
      const resp = (q.responses || []).find(r => r.mahasiswaId === att.mahasiswaId || r.mahasiswaUsername.toLowerCase() === att.mahasiswaUsername.toLowerCase());
      if (resp && resp.isCorrect) correctCount++;
    });
    const esc = (v) => `"${String(v || '-').replace(/"/g, '""')}"`;
    return [
      esc(att.nimOrNidn || '-'),
      esc(att.fullName || att.mahasiswaUsername),
      esc(att.mahasiswaUsername),
      esc(att.joinedAt),
      taskCount,
      correctCount,
      quizzes.length
    ].join(',');
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="rekap-${req.room.accessCode}.csv"`);
  res.send('\uFEFF' + header + rows.join('\n'));
});

// ==========================================
// MAHASISWA REST API (TINGKAT 3 - PESERTA KELAS)
// ==========================================

// 1. Mahasiswa Bergabung ke Room Dosen Menggunakan Kode Akses (Sekaligus Catat Kehadiran)
app.post('/api/mahasiswa/rooms/join', verifyToken, isMahasiswa, async (req, res) => {
  try {
    const code = String(req.body?.accessCode || '').toUpperCase().trim();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Kode akses kelas wajib diisi!' });
    }

    const room = await auth.getRoomByCode(code);
    if (!room || !room.isActive) {
      return res.status(404).json({ success: false, message: 'Room kelas tidak ditemukan atau sudah ditutup.' });
    }
    if (room.isLocked) {
      return res.status(403).json({ success: false, message: 'Room sedang dikunci oleh Dosen!' });
    }

    const attendance = await auth.upsertAttendance({
      roomId: room.roomId,
      mahasiswaId: req.user.id,
      mahasiswaUsername: req.user.username,
      fullName: req.user.fullName,
      nimOrNidn: req.user.nimOrNidn
    });

    io.to(`class_room:${room.roomId}`).emit('attendance_updated', attendance);

    await auth.recordActivityLog({
      username: req.user.username,
      classCode: room.className,
      roomCode: room.accessCode,
      event: 'mahasiswa_join_room',
      details: `Mahasiswa ${req.user.username} bergabung ke kelas ${room.courseName} (${room.accessCode})`
    });

    res.json({
      success: true,
      message: `Berhasil bergabung ke kelas ${room.courseName}!`,
      data: { room, attendance }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 2. Mahasiswa Melihat Daftar Room yang Pernah Diikuti
app.get('/api/mahasiswa/rooms', verifyToken, isMahasiswa, async (req, res) => {
  const joined = await auth.getRoomsJoinedByMahasiswa(req.user.id);
  res.json({ success: true, data: joined });
});

// 3. Mahasiswa Mengambil State Lengkap Room (Slide Saat Ini, Materi, Kuis, Tanya Jawab)
app.get('/api/mahasiswa/rooms/:roomId/state', verifyToken, isMahasiswa, verifyRoomParticipant, async (req, res) => {
  const files = await auth.getFilesByRoom(req.room.roomId);
  const materials = files.filter(f => f.category === 'materi');
  const myTasks = files.filter(f => f.category === 'tugas' && (f.uploadedBy === req.user.id || f.username.toLowerCase() === req.user.username.toLowerCase()));
  const quizzes = await auth.getQuizzesByRoom(req.room.roomId);
  const questions = await auth.getQuestionsByRoom(req.room.roomId);

  res.json({
    success: true,
    data: {
      room: req.room,
      materials,
      myTasks,
      quizzes: quizzes.map(q => ({
        ...q,
        myResponse: (q.responses || []).find(r => r.mahasiswaId === req.user.id) || null,
        totalResponses: (q.responses || []).length,
        responses: undefined
      })),
      questions
    }
  });
});

// 4. Mahasiswa Mengunduh Materi (Hanya Jika Diizinkan Dosen) atau Tugas Sendiri
app.get('/api/mahasiswa/rooms/:roomId/files/:fileId/download', verifyToken, isMahasiswa, verifyRoomParticipant, async (req, res) => {
  const file = await auth.getFileById(req.params.fileId);
  if (!file || file.roomId !== req.room.roomId || !fs.existsSync(file.filePath)) {
    return res.status(404).json({ success: false, message: 'Berkas tidak ditemukan di room ini.' });
  }

  if (file.category === 'materi') {
    if (!file.isDownloadableByMahasiswa) {
      return res.status(403).json({ success: false, message: 'Dosen belum mengizinkan mahasiswa mengunduh materi ini.' });
    }
    return res.download(file.filePath, file.originalName);
  }

  if (file.category === 'tugas' && (file.uploadedBy === req.user.id || file.username.toLowerCase() === req.user.username.toLowerCase())) {
    return res.download(file.filePath, file.originalName);
  }

  return res.status(403).json({ success: false, message: 'Akses ditolak!' });
});

// 5. Mahasiswa Mengunggah File Tugas ke dalam Room
app.post('/api/mahasiswa/rooms/:roomId/tasks', verifyToken, isMahasiswa, verifyRoomParticipant, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message });
    if (!req.file) return res.status(400).json({ success: false, message: 'Pilih berkas tugas terlebih dahulu!' });

    try {
      const ext = path.extname(req.file.originalname).toLowerCase().replace('.', '');
      let fileType = 'other';
      if (ext === 'pdf') fileType = 'pdf';
      else if (['pptx', 'ppt'].includes(ext)) fileType = 'pptx';
      else if (['docx', 'doc'].includes(ext)) fileType = 'docx';
      else if (['xlsx', 'xls'].includes(ext)) fileType = 'xlsx';

      const savedTask = await auth.saveUserFile({
        roomId: req.room.roomId,
        uploadedBy: req.user.id,
        username: req.user.username,
        uploaderRole: 'mahasiswa',
        category: 'tugas',
        classCode: req.room.accessCode,
        originalName: req.file.originalname,
        storedName: req.file.filename,
        filePath: req.file.path,
        fileType,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        isDownloadableByMahasiswa: false
      });

      io.to(`class_room:${req.room.roomId}`).emit('task_submitted', savedTask);
      res.status(201).json({ success: true, message: 'Tugas berhasil dikumpulkan ke room!', data: savedTask });
    } catch (e) {
      res.status(500).json({ success: false, message: e.message });
    }
  });
});

// 6. Mahasiswa Menjawab Kuis Live via REST API
app.post('/api/mahasiswa/rooms/:roomId/quizzes/:quizId/answer', verifyToken, isMahasiswa, verifyRoomParticipant, async (req, res) => {
  const result = await auth.submitQuizAnswer({
    quizId: req.params.quizId,
    roomId: req.room.roomId,
    mahasiswaId: req.user.id,
    mahasiswaUsername: req.user.username,
    fullName: req.user.fullName,
    selectedOptionIndex: req.body?.selectedOptionIndex
  });

  if (!result.success) return res.status(400).json(result);

  io.to(`class_room:${req.room.roomId}`).emit('quiz_stats_updated', result.quiz);
  res.json({ success: true, isCorrect: result.isCorrect, message: 'Jawaban kuis berhasil dikirim!' });
});

// 7. Stream Berkas untuk Viewer (Admin / Pemilik / Dosen Room / Mahasiswa Peserta Room)
app.get('/api/campus/rooms/:roomId/files/:fileId/view', verifyToken, verifyRoomParticipant, async (req, res) => {
  const file = await auth.getFileById(req.params.fileId);
  if (!file || file.roomId !== req.room.roomId || !fs.existsSync(file.filePath)) {
    return res.status(404).send('Berkas tidak ditemukan.');
  }
  res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.originalName)}"`);
  fs.createReadStream(file.filePath).pipe(res);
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

// 2B. Ambil Daftar File Presentasi Website yang Berhak Diakses Room Aktif (JWT atau Token Controller Room)
app.get('/api/presentations', async (req, res) => {
  const ALLOWED_PRESENTATION_FORMATS = new Set(['pdf', 'pptx', 'ppt', 'docx', 'doc', 'xlsx', 'xls']);

  function isPresentationFile(f) {
    if (!f || !f.filePath || !fs.existsSync(f.filePath)) return false;
    const ext = path.extname(f.originalName || '').toLowerCase().replace('.', '');
    const fmt = (f.fileType || '').toLowerCase();
    return ALLOWED_PRESENTATION_FORMATS.has(fmt) || ALLOWED_PRESENTATION_FORMATS.has(ext);
  }

  function mapPresentationList(files) {
    const seen = new Set();
    const result = [];
    for (const f of files) {
      if (!f || seen.has(f.fileId) || !isPresentationFile(f)) continue;
      seen.add(f.fileId);
      const ext = path.extname(f.originalName || '').toLowerCase().replace('.', '');
      const format = (f.fileType && f.fileType !== 'other') ? f.fileType : ext;
      result.push({
        id: f.fileId,
        title: f.originalName,
        format,
        url: `/api/files/raw/${f.fileId}`,
        size: f.fileSize || 0,
        uploadedAt: f.uploadedAt || null
      });
    }
    return result;
  }

  async function resolveFilesForRoom(roomData, jwtUser) {
    if (!roomData) {
      if (jwtUser && jwtUser.role === 'admin') {
        return mapPresentationList(await auth.getAllFiles());
      }
      if (jwtUser) {
        return mapPresentationList(await auth.getUserFiles(jwtUser.username));
      }
      return [];
    }

    const combined = [];
    if (roomData.ownerUsername) {
      combined.push(...(await auth.getUserFiles(roomData.ownerUsername)));
    }
    if (roomData.classCode) {
      const allFiles = await auth.getAllFiles();
      allFiles.forEach(f => {
        if (f.classCode === roomData.classCode && f.category === 'materi') {
          combined.push(f);
        }
      });
    }
    return mapPresentationList(combined);
  }

  try {
    const roomCodeParam = String(req.query.roomCode || req.query.room || '').toUpperCase().trim();
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const providedToken = String(req.query.token || req.headers['x-controller-token'] || bearerToken || '').trim();

    const roomData = roomCodeParam && rooms.has(roomCodeParam) ? rooms.get(roomCodeParam) : null;

    // Jalur 1: Token controller room aktif (QR pairing)
    if (roomData && roomData.secretToken && providedToken && providedToken === roomData.secretToken) {
      const data = await resolveFilesForRoom(roomData, null);
      return res.json({ success: true, data });
    }

    // Jalur 2: JWT Token via middleware verifyToken
    return verifyToken(req, res, async () => {
      if (roomCodeParam && !roomData) {
        return res.status(404).json({ success: false, message: 'Room presentasi tidak ditemukan atau sudah berakhir.' });
      }
      if (roomData) {
        const isOwner = (roomData.ownerUsername || '').toLowerCase() === req.user.username.toLowerCase();
        if (req.user.role !== 'admin' && !isOwner) {
          return res.status(403).json({ success: false, message: 'Akses ditolak untuk daftar file room ini.' });
        }
      }
      const data = await resolveFilesForRoom(roomData, req.user);
      return res.json({ success: true, data });
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar presentasi.' });
  }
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

// 5. Export Data Slide + Anotasi Ternormalisasi (0..1) per Room (Host / Campus / Admin / Peserta)
app.get('/api/rooms/:roomId/export-annotated', verifyToken, async (req, res) => {
  try {
    const rawId = String(req.params.roomId || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, message: 'Parameter roomId wajib diisi.' });
    }

    let campusRoom = await auth.getRoomById(rawId);
    if (!campusRoom) {
      campusRoom = await auth.getRoomByCode(rawId.toUpperCase());
    }

    const snapshot = await findPersistedRoomSnapshot(campusRoom ? campusRoom.roomId : rawId);
    if (!campusRoom && !snapshot) {
      return res.status(404).json({ success: false, message: 'Room atau snapshot anotasi tidak ditemukan.' });
    }

    // Validasi akses: Admin / Pemilik Room / Peserta Kelas
    const isAdminUser = req.user.role === 'admin';
    let hasAccess = isAdminUser;

    if (!hasAccess && campusRoom) {
      const isCampusOwner =
        String(campusRoom.dosenId) === String(req.user.id) ||
        (campusRoom.dosenUsername || '').toLowerCase() === req.user.username.toLowerCase();
      const isParticipant = req.user.role === 'mahasiswa'
        ? Boolean(await auth.getAttendanceRecord(campusRoom.roomId, req.user.id))
        : false;
      hasAccess = isCampusOwner || isParticipant;
    }

    if (!hasAccess && snapshot) {
      const isLiveOwner = (snapshot.ownerUsername || '').toLowerCase() === req.user.username.toLowerCase();
      let isLinkedAccess = false;
      if (snapshot.linkedCampusRoomId) {
        const linkedRoom = await auth.getRoomById(snapshot.linkedCampusRoomId);
        if (linkedRoom) {
          const isOwner = String(linkedRoom.dosenId) === String(req.user.id) ||
            (linkedRoom.dosenUsername || '').toLowerCase() === req.user.username.toLowerCase();
          const isJoined = req.user.role === 'mahasiswa'
            ? Boolean(await auth.getAttendanceRecord(linkedRoom.roomId, req.user.id))
            : false;
          isLinkedAccess = isOwner || isJoined;
        }
      }
      const isSameClass = Boolean(
        snapshot.classCode && req.user.classCode &&
        String(snapshot.classCode).toLowerCase() === String(req.user.classCode).toLowerCase()
      );
      hasAccess = isLiveOwner || isLinkedAccess || isSameClass;
    }

    if (!hasAccess) {
      return res.status(403).json({ success: false, message: 'Akses ditolak! Anda bukan pemilik atau peserta room ini.' });
    }

    const mergedAnnotations = normalizeAnnotationsMap({
      ...(campusRoom && campusRoom.annotations ? campusRoom.annotations : {}),
      ...(snapshot && snapshot.annotations ? snapshot.annotations : {})
    });
    const slideSnapshots = (snapshot && snapshot.slideSnapshots && typeof snapshot.slideSnapshots === 'object')
      ? snapshot.slideSnapshots
      : {};

    let activeFile = null;
    const activeFileId = (campusRoom && campusRoom.activeFileId) || (snapshot && snapshot.activeFileId) || null;
    if (activeFileId) {
      const f = await auth.getFileById(activeFileId);
      if (f) {
        activeFile = {
          fileId: f.fileId,
          originalName: f.originalName,
          fileType: f.fileType,
          viewUrl: campusRoom
            ? `/api/campus/rooms/${encodeURIComponent(campusRoom.roomId)}/files/${encodeURIComponent(f.fileId)}/view`
            : `/api/files/raw/${encodeURIComponent(f.fileId)}`
        };
      }
    }

    // Susun daftar slide + anotasi ternormalisasi (0..1)
    const keysSet = new Set([
      ...Object.keys(slideSnapshots),
      ...Object.keys(mergedAnnotations)
    ]);

    const slidesByKey = new Map();
    for (const key of keysSet) {
      const snap = slideSnapshots[key] || {};
      const parts = String(key).split(':');
      const inferredIdx = parts.length > 1 && !isNaN(Number(parts[parts.length - 1]))
        ? Number(parts[parts.length - 1])
        : (typeof snap.current === 'number' ? snap.current : 0);

      slidesByKey.set(key, {
        slideKey: key,
        slideIndex: inferredIdx,
        slideNumber: inferredIdx + 1,
        mode: snap.mode || (parts.length > 1 ? parts[0] : (snapshot && snapshot.mode) || 'default'),
        title: snap.title || null,
        aspectRatio: snap.aspectRatio || (16 / 9),
        isBlank: Boolean(snap.isBlank),
        isPptx: Boolean(snap.isPptx),
        html: snap.html || null,
        imageDataUrl: snap.imageDataUrl || null,
        annotations: mergedAnnotations[key] || []
      });
    }

    const totalSlides = Math.max(
      1,
      Number((campusRoom && campusRoom.totalSlides) || (snapshot && snapshot.totalSlides) || slidesByKey.size || 1)
    );
    const defaultMode = (activeFile && activeFile.fileType && activeFile.fileType !== 'other')
      ? activeFile.fileType
      : ((snapshot && snapshot.mode) || 'default');

    if (campusRoom || slidesByKey.size === 0) {
      for (let idx = 0; idx < totalSlides; idx++) {
        const expectedKey = `${defaultMode}:${idx}`;
        const hasAnyForIdx = Array.from(slidesByKey.values()).some(s => s.slideIndex === idx);
        if (!hasAnyForIdx) {
          slidesByKey.set(expectedKey, {
            slideKey: expectedKey,
            slideIndex: idx,
            slideNumber: idx + 1,
            mode: defaultMode,
            title: campusRoom ? `${campusRoom.courseName} — Slide ${idx + 1}` : `Slide ${idx + 1}`,
            aspectRatio: 16 / 9,
            isBlank: false,
            isPptx: defaultMode === 'pptx',
            html: null,
            imageDataUrl: null,
            annotations: mergedAnnotations[expectedKey] || mergedAnnotations[`default:${idx}`] || mergedAnnotations[String(idx)] || []
          });
        }
      }
    }

    const slides = Array.from(slidesByKey.values()).sort((a, b) => a.slideIndex - b.slideIndex);

    return res.json({
      success: true,
      data: {
        room: {
          roomId: campusRoom ? campusRoom.roomId : ((snapshot && snapshot.roomId) || rawId),
          roomCode: (snapshot && snapshot.roomCode) || (campusRoom && campusRoom.accessCode) || null,
          accessCode: campusRoom ? campusRoom.accessCode : null,
          courseName: campusRoom ? campusRoom.courseName : ((snapshot && snapshot.courseName) || 'Presentasi VirtualClicker'),
          className: campusRoom ? campusRoom.className : ((snapshot && snapshot.className) || null),
          ownerUsername: campusRoom ? campusRoom.dosenUsername : ((snapshot && snapshot.ownerUsername) || null),
          mode: defaultMode,
          currentSlide: campusRoom ? (campusRoom.currentSlide || 1) : (((snapshot && snapshot.currentSlide) || 0) + 1),
          totalSlides,
          activeFileId
        },
        activeFile,
        slides,
        annotationsBySlide: mergedAnnotations,
        exportedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error('[EXPORT ANNOTATED ERROR]', err);
    return res.status(500).json({ success: false, message: 'Gagal mengekspor data slide dan anotasi room.' });
  }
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
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.json({
    localIp,
    port: PORT,
    roomsCount: rooms.size
  });
});

// ==========================================
// WEBSOCKETS ENGINE (LIVE MONITOR & SLIDE CONTROL)
// ==========================================

io.use(verifySocketToken);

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
  socket.on('create_room', async ({ authToken, campusRoomId } = {}, callback) => {
    const session = auth.verifySession(authToken);
    if (!session) {
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Harap login terlebih dahulu untuk memulai presentasi!' });
      }
      return;
    }

    loggedUsername = session.username;

    let linkedCampusRoom = null;
    if (campusRoomId) {
      const candidate = await auth.getRoomById(String(campusRoomId).trim());
      if (candidate) {
        const canLink = session.role === 'admin' ||
          String(candidate.dosenId) === String(session.id) ||
          (candidate.dosenUsername || '').toLowerCase() === session.username.toLowerCase();
        if (canLink) linkedCampusRoom = candidate;
      }
    }

    let restoredAnnotations = {};
    let restoredSlideSnapshots = {};
    if (linkedCampusRoom) {
      const existingSnap = await findPersistedRoomSnapshot(linkedCampusRoom.roomId);
      if (existingSnap && existingSnap.annotations) {
        restoredAnnotations = normalizeAnnotationsMap(existingSnap.annotations);
      } else if (linkedCampusRoom.annotations) {
        restoredAnnotations = normalizeAnnotationsMap(linkedCampusRoom.annotations);
      }
      if (existingSnap && existingSnap.slideSnapshots) {
        restoredSlideSnapshots = sanitizeSlideSnapshotsMap(existingSnap.slideSnapshots);
      }
    }

    let roomCode = generateRoomCode();
    while (rooms.has(roomCode)) {
      roomCode = generateRoomCode();
    }

    const secretToken = crypto.randomBytes(8).toString('hex');

    currentRoom = roomCode;
    userRole = 'host';
    socket.join(roomCode);

    const newRoomData = {
      roomCode,
      hostSocketId: socket.id,
      controllerSocketId: null,
      secretToken,
      isLocked: false,
      ownerUsername: session.username,
      classCode: (linkedCampusRoom && linkedCampusRoom.className) || session.classCode || null,
      linkedCampusRoomId: linkedCampusRoom ? linkedCampusRoom.roomId : null,
      courseName: linkedCampusRoom ? linkedCampusRoom.courseName : null,
      className: linkedCampusRoom ? linkedCampusRoom.className : null,
      activeFileId: linkedCampusRoom ? linkedCampusRoom.activeFileId : null,
      slideIndex: 0,
      annotations: restoredAnnotations,
      slideSnapshots: restoredSlideSnapshots,
      speakerNotes: {},
      createdAt: Date.now()
    };
    rooms.set(roomCode, newRoomData);
    saveRoomSnapshotImmediate(roomCode, newRoomData).catch(() => {});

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
        role: session.role,
        linkedCampusRoomId: newRoomData.linkedCampusRoomId || null,
        annotations: restoredAnnotations || {}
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
        currentSlide: roomData.slideIndex,
        slideKey: roomData.currentSlideKey || null,
        lastSlidePreview: roomData.lastSlidePreview || null,
        annotations: roomData.annotations || {},
        speakerNotes: roomData.speakerNotes || {}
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
    scheduleRoomSnapshotSave(code, roomData);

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
    scheduleRoomSnapshotSave(code, roomData);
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
    saveRoomSnapshotImmediate(code, roomData).catch(() => {});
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
    saveRoomSnapshotImmediate(code, roomData).catch(() => {});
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
    saveRoomSnapshotImmediate(code, roomData).catch(() => {});
    socket.to(code).emit('draw_clear', { slideKey });
  });

  function emitRoomEventWithPrivateNotes(roomCode, senderSocketId, eventName, data) {
    const roomData = rooms.get(roomCode);
    const publicPayload = data && typeof data === 'object' ? { ...data } : data;
    if (publicPayload && typeof publicPayload === 'object') {
      delete publicPayload.speakerNote;
      delete publicPayload.speakerNotes;
    }
    const slideKey = (publicPayload && publicPayload.slideKey) || (roomData && roomData.currentSlideKey) || 'default:0';
    const roomSockets = io.sockets.adapter.rooms.get(roomCode);
    if (!roomSockets) return;

    for (const sid of roomSockets) {
      if (sid === senderSocketId) continue;
      const targetSocket = io.sockets.sockets.get(sid);
      if (!targetSocket) continue;
      if (roomData && sid === roomData.controllerSocketId) {
        const notesMap = roomData.speakerNotes || {};
        targetSocket.emit(eventName, {
          ...publicPayload,
          slideKey,
          speakerNote: notesMap[slideKey] || '',
          speakerNotes: notesMap
        });
      } else {
        targetSocket.emit(eventName, publicPayload);
      }
    }
  }

  // 9. Sinkronisasi Slide
  socket.on('sync_slide', (data) => {
    if (!currentRoom) return;
    const roomData = rooms.get(currentRoom);
    if (roomData && data) {
      roomData.slideIndex = data.current;
      roomData.mode = data.mode || roomData.mode || 'default';
      if (typeof data.total === 'number') roomData.totalSlides = data.total;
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
      scheduleRoomSnapshotSave(currentRoom, roomData);
    }
    emitRoomEventWithPrivateNotes(currentRoom, socket.id, 'sync_slide', data);
  });

  // 9B. Mirror Preview Slide / PPT / PDF / Word / Excel dari Host ke Controller HP
  socket.on('slide_preview', (data) => {
    if (!currentRoom || !data) return;
    const publicPreview = { ...data };
    delete publicPreview.speakerNote;
    delete publicPreview.speakerNotes;
    const roomData = rooms.get(currentRoom);
    if (roomData) {
      roomData.lastSlidePreview = publicPreview;
      if (publicPreview.slideKey) roomData.currentSlideKey = publicPreview.slideKey;
      if (publicPreview.mode) roomData.mode = publicPreview.mode;
      if (typeof publicPreview.total === 'number') roomData.totalSlides = publicPreview.total;
      if (!roomData.slideSnapshots) roomData.slideSnapshots = {};
      const sKey = String(publicPreview.slideKey || `${publicPreview.mode || 'default'}:${publicPreview.current || 0}`);
      roomData.slideSnapshots[sKey] = {
        slideKey: sKey,
        mode: publicPreview.mode || 'default',
        current: publicPreview.current || 0,
        total: publicPreview.total || 1,
        aspectRatio: publicPreview.aspectRatio || (16 / 9),
        title: publicPreview.title || null,
        isPptx: Boolean(publicPreview.isPptx),
        isBlank: Boolean(publicPreview.isBlank),
        html: typeof publicPreview.html === 'string' ? publicPreview.html.slice(0, 80000) : null,
        imageDataUrl: typeof publicPreview.imageDataUrl === 'string' ? publicPreview.imageDataUrl : null,
        updatedAt: new Date().toISOString()
      };
      scheduleRoomSnapshotSave(currentRoom, roomData);
    }
    emitRoomEventWithPrivateNotes(currentRoom, socket.id, 'slide_preview', publicPreview);
  });

  socket.on('request_slide_preview', () => {
    if (!currentRoom) return;
    const roomData = rooms.get(currentRoom);
    if (roomData && roomData.lastSlidePreview) {
      if (socket.id === roomData.controllerSocketId) {
        const notesMap = roomData.speakerNotes || {};
        const slideKey = roomData.lastSlidePreview.slideKey || roomData.currentSlideKey || 'default:0';
        socket.emit('slide_preview', {
          ...roomData.lastSlidePreview,
          slideKey,
          speakerNote: notesMap[slideKey] || '',
          speakerNotes: notesMap
        });
      } else {
        const publicPreview = { ...roomData.lastSlidePreview };
        delete publicPreview.speakerNote;
        delete publicPreview.speakerNotes;
        socket.emit('slide_preview', publicPreview);
      }
    }
    socket.to(currentRoom).emit('request_slide_preview');
  });

  // 9B-2. Simpan Catatan Pembicara (Speaker Notes) Privat per slideKey dari Controller HP
  socket.on('save_speaker_note', (payload, callback) => {
    try {
      const targetRoom = String((payload && payload.roomCode) || currentRoom || '').toUpperCase().trim();
      const providedToken = payload && payload.token ? String(payload.token).trim() : '';

      if (!targetRoom || !rooms.has(targetRoom)) {
        return typeof callback === 'function' && callback({ success: false, message: 'Ruangan presentasi tidak ditemukan atau belum aktif.' });
      }

      const roomData = rooms.get(targetRoom);
      const hasValidControllerToken = Boolean(roomData.secretToken && providedToken && providedToken === roomData.secretToken);
      const isAllowedControllerSocket = !roomData.controllerSocketId || socket.id === roomData.controllerSocketId;

      if (!hasValidControllerToken || !isAllowedControllerSocket) {
        return typeof callback === 'function' && callback({ success: false, message: 'Akses ditolak! Token controller tidak valid.' });
      }

      const rawSlideKey = payload && payload.slideKey ? String(payload.slideKey).trim() : (roomData.currentSlideKey || 'default:0');
      const cleanSlideKey = (rawSlideKey || 'default:0').slice(0, 120);
      const cleanNote = typeof (payload && payload.note) === 'string' ? payload.note.slice(0, 8000) : '';

      if (!roomData.speakerNotes || typeof roomData.speakerNotes !== 'object') {
        roomData.speakerNotes = {};
      }
      roomData.speakerNotes[cleanSlideKey] = cleanNote;

      if (typeof callback === 'function') {
        callback({
          success: true,
          slideKey: cleanSlideKey,
          note: cleanNote,
          savedAt: Date.now()
        });
      }
    } catch (err) {
      console.error('Error save_speaker_note:', err);
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Gagal menyimpan catatan pembicara.' });
      }
    }
  });

  // 9C. Buka File Presentasi dari Penyimpanan Website Melalui Controller HP
  socket.on('open_cloud_presentation', async (payload, callback) => {
    try {
      const targetRoom = String((payload && payload.roomCode) || currentRoom || '').toUpperCase().trim();
      const fileId = payload && payload.fileId ? String(payload.fileId).trim() : '';
      const providedToken = payload && payload.token ? String(payload.token).trim() : '';

      if (!targetRoom || !rooms.has(targetRoom)) {
        return typeof callback === 'function' && callback({ success: false, message: 'Ruangan presentasi tidak ditemukan atau belum aktif.' });
      }
      if (!fileId) {
        return typeof callback === 'function' && callback({ success: false, message: 'ID berkas presentasi tidak valid.' });
      }

      const roomData = rooms.get(targetRoom);

      // Validasi token controller atau sesi JWT pemilik/admin
      const hasValidControllerToken = Boolean(roomData.secretToken && providedToken && providedToken === roomData.secretToken);
      const isActiveRoomController = Boolean(socket.id === roomData.controllerSocketId && currentRoom === targetRoom);
      const hasValidUserSession = Boolean(
        socket.user && (socket.user.role === 'admin' || socket.user.username.toLowerCase() === (roomData.ownerUsername || '').toLowerCase())
      );

      if (!hasValidControllerToken && !isActiveRoomController && !hasValidUserSession) {
        return typeof callback === 'function' && callback({ success: false, message: 'Akses ditolak! Token controller tidak valid.' });
      }

      const file = await auth.getFileById(fileId);
      if (!file || !fs.existsSync(file.filePath)) {
        return typeof callback === 'function' && callback({ success: false, message: 'Berkas presentasi tidak ditemukan di penyimpanan.' });
      }

      const ext = path.extname(file.originalName || '').toLowerCase().replace('.', '');
      const allowedFormats = new Set(['pdf', 'pptx', 'ppt', 'docx', 'doc', 'xlsx', 'xls']);
      const format = (file.fileType && file.fileType !== 'other') ? file.fileType : ext;
      if (!allowedFormats.has(format) && !allowedFormats.has(ext)) {
        return typeof callback === 'function' && callback({ success: false, message: 'Format berkas tidak didukung untuk presentasi.' });
      }

      // Validasi kepemilikan / hak akses berkas terhadap room
      const isOwnerFile = file.username && roomData.ownerUsername &&
        file.username.toLowerCase() === roomData.ownerUsername.toLowerCase();
      const isClassMateri = Boolean(roomData.classCode && file.classCode === roomData.classCode && file.category === 'materi');
      const isAdminRequester = Boolean(socket.user && socket.user.role === 'admin');

      if (!isOwnerFile && !isClassMateri && !isAdminRequester) {
        return typeof callback === 'function' && callback({ success: false, message: 'Akses ditolak! Berkas tidak termasuk hak akses room ini.' });
      }

      if (!roomData.hostSocketId) {
        return typeof callback === 'function' && callback({ success: false, message: 'Host laptop sedang tidak terhubung.' });
      }

      io.to(roomData.hostSocketId).emit('load_presentation', {
        fileId: file.fileId,
        title: file.originalName,
        originalName: file.originalName,
        format,
        fileType: format,
        url: `/api/files/raw/${file.fileId}`
      });

      if (typeof callback === 'function') {
        callback({ success: true, fileId: file.fileId, title: file.originalName });
      }
    } catch (err) {
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Gagal memproses permintaan buka presentasi.' });
      }
    }
  });

  // 9D. Permintaan dari HP untuk Membuka Dialog Pilih File Lokal di Laptop Host
  socket.on('open_laptop_file_picker', (payload, callback) => {
    try {
      const targetRoom = String((payload && payload.roomCode) || currentRoom || '').toUpperCase().trim();
      const providedToken = payload && payload.token ? String(payload.token).trim() : '';

      if (!targetRoom || !rooms.has(targetRoom)) {
        return typeof callback === 'function' && callback({ success: false, message: 'Ruangan presentasi tidak ditemukan atau belum aktif.' });
      }

      const roomData = rooms.get(targetRoom);
      const hasValidControllerToken = Boolean(roomData.secretToken && providedToken && providedToken === roomData.secretToken);
      const isActiveRoomController = Boolean(socket.id === roomData.controllerSocketId && currentRoom === targetRoom);
      const hasValidUserSession = Boolean(
        socket.user && (socket.user.role === 'admin' || socket.user.username.toLowerCase() === (roomData.ownerUsername || '').toLowerCase())
      );

      if (!hasValidControllerToken && !isActiveRoomController && !hasValidUserSession) {
        return typeof callback === 'function' && callback({ success: false, message: 'Akses ditolak! Token controller tidak valid.' });
      }

      if (!roomData.hostSocketId) {
        return typeof callback === 'function' && callback({ success: false, message: 'Host laptop sedang tidak terhubung.' });
      }

      io.to(roomData.hostSocketId).emit('request_laptop_file_picker', {
        roomCode: targetRoom,
        timestamp: Date.now()
      });

      if (typeof callback === 'function') {
        callback({ success: true, message: 'Permintaan pilih file lokal dikirim ke layar Laptop Host.' });
      }
    } catch (err) {
      if (typeof callback === 'function') {
        callback({ success: false, message: 'Gagal mengirim permintaan ke laptop Host.' });
      }
    }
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

  // ==========================================
  // 14. CAMPUS RBAC SOCKET EVENTS (ADMIN / DOSEN / MAHASISWA)
  // ==========================================

  // Helper resolver untuk mendapatkan user yang terautentikasi di socket
  function resolveSocketUser(payload) {
    if (socket.user) return socket.user;
    if (payload && payload.token) {
      const s = auth.verifySession(payload.token);
      if (s) return s;
    }
    return null;
  }

  // A. Masuk ke Room Kelas Kampus (Admin Observer / Dosen Pemilik / Mahasiswa Terdaftar)
  socket.on('join_class_room', async (payload, callback) => {
    try {
      const user = resolveSocketUser(payload);
      if (!user) {
        return typeof callback === 'function' && callback({ success: false, message: 'Autentikasi JWT wajib ada.' });
      }

      const roomId = payload && payload.roomId;
      const room = await auth.getRoomById(roomId);
      if (!room || (!room.isActive && user.role !== 'admin')) {
        return typeof callback === 'function' && callback({ success: false, message: 'Room kelas tidak ditemukan atau sudah ditutup.' });
      }

      if (user.role === 'dosen') {
        const isOwner = String(room.dosenId) === String(user.id) ||
          (room.dosenUsername || '').toLowerCase() === user.username.toLowerCase();
        if (!isOwner) {
          return typeof callback === 'function' && callback({ success: false, message: 'Ditolak: Anda tidak memiliki akses ke room milik Dosen lain.' });
        }
      } else if (user.role === 'mahasiswa') {
        const attended = await auth.getAttendanceRecord(room.roomId, user.id);
        if (!attended) {
          return typeof callback === 'function' && callback({ success: false, message: 'Ditolak: Harap gabung menggunakan kode akses kelas terlebih dahulu.' });
        }
      }

      socket.user = user;
      socket.join(`class_room:${room.roomId}`);
      if (typeof callback === 'function') {
        callback({
          success: true,
          roleInRoom: user.role === 'admin' ? 'observer' : user.role,
          room
        });
      }
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, message: 'Gagal bergabung ke room socket.' });
    }
  });

  // B. Kontrol Slide Virtual Clicker Real-Time (HANYA DOSEN PEMILIK ROOM)
  socket.on('dosen:slide_change', async (payload, callback) => {
    try {
      const user = resolveSocketUser(payload);
      if (!user || user.role !== 'dosen') {
        return typeof callback === 'function' && callback({ success: false, message: 'Akses ditolak! Hanya Dosen yang dapat mengendalikan slide.' });
      }

      const { roomId, action, targetSlide, totalSlides } = payload || {};
      const room = await auth.getRoomById(roomId);
      if (!room || !room.isActive) {
        return typeof callback === 'function' && callback({ success: false, message: 'Room tidak ditemukan atau sudah ditutup.' });
      }

      const isOwner = String(room.dosenId) === String(user.id) ||
        (room.dosenUsername || '').toLowerCase() === user.username.toLowerCase();
      if (!isOwner) {
        return typeof callback === 'function' && callback({ success: false, message: 'Akses ditolak! Anda tidak bisa mengontrol room Dosen lain.' });
      }

      const maxSlides = Number.isInteger(totalSlides) && totalSlides > 0 ? totalSlides : (room.totalSlides || 1);
      let nextSlide = room.currentSlide || 1;
      if (action === 'next') nextSlide = Math.min(maxSlides, nextSlide + 1);
      else if (action === 'prev') nextSlide = Math.max(1, nextSlide - 1);
      else if (action === 'jump' && Number.isInteger(Number(targetSlide))) {
        nextSlide = Math.max(1, Math.min(maxSlides, Number(targetSlide)));
      }

      const updated = await auth.updateRoom(room.roomId, {
        currentSlide: nextSlide,
        totalSlides: maxSlides
      });

      io.to(`class_room:${room.roomId}`).emit('slide_synced', {
        roomId: room.roomId,
        currentSlide: updated.currentSlide,
        totalSlides: updated.totalSlides,
        activeFileId: updated.activeFileId
      });

      if (typeof callback === 'function') {
        callback({ success: true, currentSlide: updated.currentSlide, totalSlides: updated.totalSlides });
      }
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, message: 'Gagal memindahkan slide.' });
    }
  });

  // C. Mahasiswa Mengirim Pertanyaan ke Moderasi Dosen
  socket.on('mahasiswa:ask_question', async (payload, callback) => {
    try {
      const user = resolveSocketUser(payload);
      if (!user || user.role !== 'mahasiswa') {
        return typeof callback === 'function' && callback({ success: false, message: 'Hanya Mahasiswa yang dapat mengirim pertanyaan.' });
      }
      const { roomId, text } = payload || {};
      if (!text || !text.trim()) {
        return typeof callback === 'function' && callback({ success: false, message: 'Pertanyaan tidak boleh kosong.' });
      }
      const attended = await auth.getAttendanceRecord(roomId, user.id);
      if (!attended) {
        return typeof callback === 'function' && callback({ success: false, message: 'Anda belum terdaftar di room ini.' });
      }

      const q = await auth.createQuestion({
        roomId,
        mahasiswaId: user.id,
        mahasiswaUsername: user.username,
        fullName: user.fullName,
        text: text.trim()
      });

      io.to(`class_room:${roomId}`).emit('question_added', q);
      if (typeof callback === 'function') callback({ success: true, data: q });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, message: 'Gagal mengirim pertanyaan.' });
    }
  });

  // D. Dosen Memoderasi Pertanyaan Mahasiswa (Tandai Terjawab / Hapus)
  socket.on('dosen:moderate_question', async (payload, callback) => {
    try {
      const user = resolveSocketUser(payload);
      if (!user || user.role !== 'dosen') {
        return typeof callback === 'function' && callback({ success: false, message: 'Hanya Dosen yang dapat memoderasi pertanyaan.' });
      }
      const { roomId, questionId, status } = payload || {};
      const room = await auth.getRoomById(roomId);
      if (!room || (String(room.dosenId) !== String(user.id) && room.dosenUsername.toLowerCase() !== user.username.toLowerCase())) {
        return typeof callback === 'function' && callback({ success: false, message: 'Akses ditolak! Bukan room milik Anda.' });
      }

      const allowedStatus = ['approved', 'answered', 'dismissed'].includes(status) ? status : 'answered';
      const updated = await auth.updateQuestionStatus(questionId, room.roomId, allowedStatus);
      io.to(`class_room:${room.roomId}`).emit('question_updated', { questionId, status: allowedStatus });
      if (typeof callback === 'function') callback({ success: true, data: updated });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, message: 'Gagal memoderasi pertanyaan.' });
    }
  });

  // Handle Disconnect
  socket.on('disconnect', async () => {
    if (currentRoom && rooms.has(currentRoom)) {
      const roomData = rooms.get(currentRoom);
      if (userRole === 'host') {
        console.log(`[HOST DISCONNECTED] Room ${currentRoom} closed`);
        await saveRoomSnapshotImmediate(currentRoom, roomData).catch(() => {});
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
