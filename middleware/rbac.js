const auth = require('../auth');
const db = require('../db');

/**
 * Extract bearer token from Authorization header or query parameter (?token=...)
 */
function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.query && typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return '';
}

/**
 * Middleware: Verifikasi JWT Token dan validasi status akun aktif di database
 */
async function verifyToken(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Token autentikasi tidak ditemukan. Harap login terlebih dahulu.'
      });
    }

    const decoded = auth.verifySession(token);
    if (!decoded) {
      return res.status(401).json({
        success: false,
        message: 'Sesi atau token JWT tidak valid maupun telah kedaluwarsa.'
      });
    }

    // Pastikan user masih ada dan aktif di database
    const user = (await db.getUserById(decoded.id)) || (await db.getUser(decoded.username));
    if (!user || user.isActive === false) {
      return res.status(401).json({
        success: false,
        message: 'Akun tidak ditemukan atau telah dinonaktifkan oleh Admin.'
      });
    }

    req.authToken = token;
    req.user = {
      id: user.id || user.usernameKey,
      username: user.username,
      fullName: user.fullName || user.username,
      email: user.email || null,
      nimOrNidn: user.nimOrNidn || null,
      role: user.usernameKey === 'admin' ? 'admin' : db.normalizeRole(user.role),
      classCode: user.classCode || null,
      avatarUrl: user.avatarUrl || null,
      createdAt: user.createdAt || null,
      lastLogin: user.lastLogin || null
    };

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Gagal memverifikasi token autentikasi.'
    });
  }
}

/**
 * Factory Middleware Otorisasi RBAC berdasarkan daftar role
 */
function authorizeRoles(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map(r => db.normalizeRole(r));
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Autentikasi diperlukan.'
      });
    }

    const userRole = db.normalizeRole(req.user.role);
    if (!normalizedAllowed.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Akses ditolak! Fitur ini hanya diizinkan untuk role: ${normalizedAllowed.map(r => r.toUpperCase()).join(', ')}.`
      });
    }

    next();
  };
}

const isAdmin = authorizeRoles('admin');
const isDosen = authorizeRoles('dosen');
const isMahasiswa = authorizeRoles('mahasiswa');
const isAdminOrDosen = authorizeRoles('admin', 'dosen');

/**
 * Validasi Keamanan Kepemilikan Room (Anti-IDOR Lintas-Dosen)
 * Memastikan Dosen A TIDAK BISA mengakses/mengubah/mengunduh data dari room milik Dosen B.
 * Admin (Superuser) tetap memiliki akses penuh.
 */
async function verifyRoomOwnership(req, res, next) {
  try {
    const roomId = req.params.roomId;
    if (!roomId) {
      return res.status(400).json({ success: false, message: 'Parameter roomId wajib disertakan.' });
    }

    const room = await db.getRoomById(roomId);
    if (!room) {
      return res.status(404).json({ success: false, message: 'Room kelas tidak ditemukan.' });
    }

    if (req.user.role === 'admin') {
      req.room = room;
      return next();
    }

    if (req.user.role === 'dosen') {
      const isOwnerById = room.dosenId && String(room.dosenId) === String(req.user.id);
      const isOwnerByUsername = room.dosenUsername &&
        room.dosenUsername.toLowerCase() === req.user.username.toLowerCase();

      if (!isOwnerById && !isOwnerByUsername) {
        return res.status(403).json({
          success: false,
          message: 'Akses ditolak! Anda tidak memiliki izin untuk mengakses room milik Dosen lain.'
        });
      }

      req.room = room;
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Akses ditolak! Hanya Admin atau Dosen pemilik room yang diizinkan.'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat memvalidasi kepemilikan room.'
    });
  }
}

/**
 * Validasi Peserta Room (Mahasiswa harus sudah join room via kode akses)
 */
async function verifyRoomParticipant(req, res, next) {
  try {
    const roomId = req.params.roomId;
    const room = await db.getRoomById(roomId);
    if (!room) {
      return res.status(404).json({ success: false, message: 'Room kelas tidak ditemukan.' });
    }

    if (req.user.role === 'admin') {
      req.room = room;
      return next();
    }

    if (req.user.role === 'dosen') {
      const isOwner = (room.dosenId && String(room.dosenId) === String(req.user.id)) ||
        (room.dosenUsername && room.dosenUsername.toLowerCase() === req.user.username.toLowerCase());
      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message: 'Akses ditolak! Ini bukan room milik Anda.'
        });
      }
      req.room = room;
      return next();
    }

    if (req.user.role === 'mahasiswa') {
      const attendance = await db.getAttendanceRecord(room.roomId, req.user.id);
      if (!attendance) {
        return res.status(403).json({
          success: false,
          message: 'Akses ditolak! Anda belum bergabung ke room kelas ini dengan kode akses.'
        });
      }
      req.room = room;
      req.attendance = attendance;
      return next();
    }

    return res.status(403).json({ success: false, message: 'Akses ditolak.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Gagal memvalidasi keanggotaan room.' });
  }
}

/**
 * Socket.io Handshake Middleware
 * Membaca JWT token jika tersedia dan melampirkan socket.user.
 * Tetap mengizinkan koneksi controller QR legacy yang menggunakan secretToken per-room.
 */
async function verifySocketToken(socket, next) {
  try {
    const authPayload = socket.handshake.auth || {};
    const headerAuth = socket.handshake.headers?.authorization || '';
    const token = authPayload.token ||
      (headerAuth.toLowerCase().startsWith('bearer ') ? headerAuth.slice(7).trim() : '');

    if (!token) {
      socket.user = null;
      return next();
    }

    const decoded = auth.verifySession(token);
    if (!decoded) {
      socket.user = null;
      return next();
    }

    const user = (await db.getUserById(decoded.id)) || (await db.getUser(decoded.username));
    if (!user || user.isActive === false) {
      return next(new Error('UNAUTHORIZED: Akun tidak aktif.'));
    }

    socket.user = {
      id: user.id || user.usernameKey,
      username: user.username,
      fullName: user.fullName || user.username,
      role: user.usernameKey === 'admin' ? 'admin' : db.normalizeRole(user.role),
      classCode: user.classCode || null
    };
    next();
  } catch (err) {
    socket.user = null;
    next();
  }
}

module.exports = {
  extractToken,
  verifyToken,
  authorizeRoles,
  isAdmin,
  isDosen,
  isMahasiswa,
  isAdminOrDosen,
  verifyRoomOwnership,
  verifyRoomParticipant,
  verifySocketToken
};
