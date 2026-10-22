const crypto = require('crypto');
const db = require('./db');

// Memory sessions store: token -> { username, role, classCode, createdAt }
const activeSessions = new Map();

// PBKDF2 Password Hashing
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

// ==========================================
// ACCESS CODES MANAGEMENT (KHUSUS ADMIN)
// ==========================================

async function createAccessCode(code, name, quota) {
  const cleanCode = (code || '').toUpperCase().trim();
  const cleanName = (name || '').trim();
  const numQuota = parseInt(quota, 10) || 30;

  if (!cleanCode || cleanCode.length < 3) {
    return { success: false, message: 'Kode akses minimal 3 karakter!' };
  }
  if (!cleanName) {
    return { success: false, message: 'Nama kelas/kelompok wajib diisi!' };
  }
  if (numQuota < 1) {
    return { success: false, message: 'Jumlah kuota minimal 1 siswa!' };
  }

  const existing = await db.getAccessCode(cleanCode);
  if (existing) {
    return { success: false, message: 'Kode akses ini sudah digunakan! Buat kode lain.' };
  }

  const newCodeData = {
    code: cleanCode,
    name: cleanName,
    quota: numQuota,
    usedCount: 0,
    createdAt: new Date().toISOString(),
    students: []
  };

  const saved = await db.saveAccessCode(newCodeData);
  return {
    success: true,
    message: `Kode akses ${cleanCode} untuk ${numQuota} siswa berhasil dibuat!`,
    data: saved
  };
}

async function getAccessCodesList() {
  return await db.getAllAccessCodes();
}

async function deleteAccessCode(code) {
  const cleanCode = (code || '').toUpperCase().trim();
  const deleted = await db.deleteAccessCode(cleanCode);
  if (deleted) {
    return { success: true, message: `Kode ${cleanCode} berhasil dihapus.` };
  }
  return { success: false, message: 'Kode tidak ditemukan.' };
}

// ==========================================
// REGISTRATION (WAJIB MENGGUNAKAN KODE AKSES)
// ==========================================

async function registerStudent(username, password, accessCode) {
  if (!username || !password) {
    return { success: false, message: 'Username dan password wajib diisi!' };
  }
  if (!accessCode) {
    return { success: false, message: 'Kode Akses Pendaftaran wajib dimasukkan! Minta kode kepada Admin/Dosen.' };
  }

  const cleanUsername = username.trim();
  if (cleanUsername.length < 3) {
    return { success: false, message: 'Username minimal 3 karakter!' };
  }
  if (password.length < 6) {
    return { success: false, message: 'Password minimal 6 karakter!' };
  }

  const cleanCode = accessCode.toUpperCase().trim();
  const codeData = await db.getAccessCode(cleanCode);

  if (!codeData) {
    return { success: false, message: 'Kode akses tidak valid atau tidak ditemukan! Periksa kembali kode dari Admin.' };
  }

  if (codeData.usedCount >= codeData.quota) {
    return { success: false, message: `Kuota pendaftaran untuk kode "${codeData.name}" sudah penuh (${codeData.usedCount}/${codeData.quota})!` };
  }

  const existingUser = await db.getUser(cleanUsername);
  if (existingUser) {
    return { success: false, message: 'Username sudah digunakan oleh siswa lain! Gunakan username unik Anda.' };
  }

  // Buat akun siswa
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);

  const newUser = {
    username: cleanUsername,
    salt,
    hash,
    role: 'student',
    classCode: cleanCode,
    createdAt: new Date().toISOString()
  };
  await db.createUser(newUser);

  // Update kuota kode akses & siswa dalam folder
  await db.addStudentToCode(cleanCode, {
    username: cleanUsername,
    registeredAt: new Date().toISOString()
  });

  // Buat sesi aktif
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, {
    username: cleanUsername,
    role: 'student',
    classCode: cleanCode,
    createdAt: Date.now()
  });

  // Catat log pendaftaran
  await db.recordActivityLog({
    username: cleanUsername,
    classCode: cleanCode,
    event: 'register',
    details: `Siswa baru terdaftar di kelas ${codeData.name} (${cleanCode})`
  });

  return {
    success: true,
    message: `Registrasi siswa berhasil! Terdaftar di "${codeData.name}"`,
    token,
    user: {
      username: cleanUsername,
      role: 'student',
      classCode: cleanCode
    }
  };
}

// ==========================================
// LOGIN
// ==========================================

async function loginUser(username, password) {
  if (!username || !password) {
    return { success: false, message: 'Username dan password wajib diisi!' };
  }
  const cleanKey = username.trim().toLowerCase();
  const user = await db.getUser(cleanKey);

  if (!user) {
    return { success: false, message: 'Akun tidak ditemukan! Silakan daftar dengan kode akses dari Admin.' };
  }

  const computedHash = hashPassword(password, user.salt);
  if (computedHash !== user.hash) {
    return { success: false, message: 'Password salah!' };
  }

  // Buat session token
  const token = crypto.randomBytes(32).toString('hex');
  const userRole = user.role || (cleanKey === 'trickster' ? 'admin' : 'student');
  activeSessions.set(token, {
    username: user.username,
    role: userRole,
    classCode: user.classCode || null,
    createdAt: Date.now()
  });

  // Catat aktivitas login
  await db.recordActivityLog({
    username: user.username,
    classCode: user.classCode || null,
    event: 'login',
    details: `User login sebagai ${userRole}`
  });

  return {
    success: true,
    message: 'Login berhasil!',
    token,
    user: {
      username: user.username,
      role: userRole,
      classCode: user.classCode || null
    }
  };
}

// Verify Session (Synchronous from Memory Map)
function verifySession(token) {
  if (!token || !activeSessions.has(token)) {
    return null;
  }
  const session = activeSessions.get(token);
  // Sesi berlaku 24 jam
  if (Date.now() - session.createdAt > 24 * 60 * 60 * 1000) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

// Logout
function logoutUser(token) {
  if (token && activeSessions.has(token)) {
    activeSessions.delete(token);
  }
  return { success: true };
}

// ==========================================
// ADMIN USER MANAGEMENT (EDIT, HAPUS, LIHAT)
// ==========================================

async function editUserPassword(username, newPassword) {
  if (!username || !newPassword || newPassword.length < 6) {
    return { success: false, message: 'Password baru minimal 6 karakter!' };
  }
  const cleanUsername = username.trim();
  const ok = await db.updateUserPassword(cleanUsername, newPassword);
  if (ok) {
    await db.recordActivityLog({
      username: 'ADMIN_TRICKSTER',
      event: 'password_reset',
      details: `Admin berhasil mengubah kata sandi untuk akun ${cleanUsername}`
    });
    return { success: true, message: `Kata sandi akun ${cleanUsername} berhasil diperbarui!` };
  }
  return { success: false, message: 'Pengguna tidak ditemukan atau gagal memperbarui password.' };
}

async function deleteUser(username) {
  const result = await db.deleteUser(username);
  if (result.success) {
    // Hapus sesi aktif jika user sedang online
    for (const [token, sess] of activeSessions.entries()) {
      if (sess.username.toLowerCase() === username.toLowerCase()) {
        activeSessions.delete(token);
      }
    }
    await db.recordActivityLog({
      username: 'ADMIN_TRICKSTER',
      event: 'user_deleted',
      details: `Admin menghapus akun ${username}`
    });
  }
  return result;
}

async function getAllUsersDetailed() {
  const users = await db.getAllUsers();
  const codes = await db.getAllAccessCodes();
  const codeMap = {};
  codes.forEach(c => codeMap[c.code] = c.name);

  const list = [];
  for (const key in users) {
    const u = users[key];
    const userFiles = await db.getUserFiles(u.username);
    list.push({
      username: u.username,
      role: u.role || 'student',
      classCode: u.classCode || null,
      className: u.classCode && codeMap[u.classCode] ? codeMap[u.classCode] : (u.classCode || 'Umum'),
      createdAt: u.createdAt,
      fileCount: userFiles.length
    });
  }
  return list;
}

// Backward compatibility loaders
async function loadUsers() {
  return await db.getAllUsers();
}

async function loadAccessCodes() {
  const list = await db.getAllAccessCodes();
  const map = {};
  list.forEach(c => {
    map[c.code] = c;
  });
  return map;
}

module.exports = {
  initDatabase: db.initDatabase,
  resetDatabaseToAdminOnly: db.localResetToAdminOnly,
  createAccessCode,
  getAccessCodesList,
  deleteAccessCode,
  registerStudent,
  loginUser,
  verifySession,
  logoutUser,
  loadUsers,
  loadAccessCodes,
  editUserPassword,
  deleteUser,
  getAllUsersDetailed,
  saveUserFile: db.saveUserFile,
  getUserFiles: db.getUserFiles,
  getFileById: db.getFileById,
  deleteUserFile: db.deleteUserFile,
  cleanupExpiredFiles: db.cleanupExpiredFiles,
  getDbStatus: db.getDbStatus,
  recordActivityLog: db.recordActivityLog,
  getActivityLogs: db.getActivityLogs
};
