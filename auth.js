const crypto = require('crypto');
const db = require('./db');
const mailer = require('./mailer');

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

async function registerStudent(username, email, password, accessCode) {
  if (!username || !password) {
    return { success: false, message: 'Username dan password wajib diisi!' };
  }
  if (!email || !email.trim()) {
    return { success: false, message: 'Alamat email wajib dicantumkan untuk pemulihan kata sandi!' };
  }
  const cleanEmail = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(cleanEmail)) {
    return { success: false, message: 'Format alamat email tidak valid! Gunakan format contoh: nama@gmail.com' };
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

  // Cek apakah email sudah terdaftar pada pengguna lain
  const existingEmail = await db.getUserByEmail(cleanEmail);
  if (existingEmail) {
    return { success: false, message: 'Alamat email ini sudah terdaftar! Gunakan email lain atau gunakan fitur Lupa Kata Sandi.' };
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
    email: cleanEmail,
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
    email: cleanEmail,
    role: 'student',
    classCode: cleanCode,
    createdAt: Date.now()
  });

  // Catat log pendaftaran
  await db.recordActivityLog({
    username: cleanUsername,
    classCode: cleanCode,
    event: 'register',
    details: `Siswa baru (${cleanEmail}) terdaftar di kelas ${codeData.name} (${cleanCode})`
  });

  return {
    success: true,
    message: `Registrasi siswa berhasil! Terdaftar di "${codeData.name}"`,
    token,
    user: {
      username: cleanUsername,
      email: cleanEmail,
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
  const userRole = user.role || (cleanKey === 'admin' ? 'admin' : 'student');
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
// PASSWORD RESET VIA EMAIL (MANDIRI OLEH USER)
// ==========================================

async function requestPasswordReset(email) {
  if (!email || !email.trim()) {
    return { success: false, message: 'Silakan masukkan alamat email akun Anda!' };
  }
  const cleanEmail = email.trim().toLowerCase();
  const user = await db.getUserByEmail(cleanEmail);

  if (!user) {
    return { 
      success: false, 
      message: 'Alamat email tidak ditemukan dalam database! Pastikan email yang dimasukkan sama dengan saat mendaftar.' 
    };
  }

  // Buat kode verifikasi 6 digit numerik
  const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
  // Berlaku 15 menit
  const expires = new Date(Date.now() + 15 * 60 * 1000);

  await db.savePasswordResetCode(user.username, resetCode, expires);

  // Kirim email (SMTP nyata atau fallback mode dev di console)
  const mailResult = await mailer.sendPasswordResetCode(user.email || cleanEmail, user.username, resetCode);

  await db.recordActivityLog({
    username: user.username,
    classCode: user.classCode || null,
    event: 'forgot_password_request',
    details: `Permintaan kode reset kata sandi dikirim ke ${cleanEmail}`
  });

  return {
    success: true,
    message: `Kode verifikasi 6 digit telah dikirim ke ${cleanEmail}. Periksa kotak masuk atau spam email Anda!`,
    email: cleanEmail,
    mode: mailResult.mode,
    previewCode: mailResult.previewCode || null
  };
}

async function resetPasswordWithCode(email, code, newPassword) {
  if (!email || !email.trim()) {
    return { success: false, message: 'Alamat email wajib diisi!' };
  }
  if (!code || !code.trim()) {
    return { success: false, message: 'Kode verifikasi wajib dimasukkan!' };
  }
  if (!newPassword || newPassword.length < 6) {
    return { success: false, message: 'Kata sandi baru minimal 6 karakter!' };
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = code.trim();
  const user = await db.getUserByEmail(cleanEmail);

  if (!user) {
    return { success: false, message: 'Pengguna dengan email ini tidak ditemukan!' };
  }

  if (!user.resetCode || !user.resetCodeExpires) {
    return { success: false, message: 'Tidak ada permintaan reset sandi aktif untuk akun ini. Silakan minta kode baru.' };
  }

  const now = new Date();
  const expiryDate = new Date(user.resetCodeExpires);
  if (now > expiryDate) {
    return { success: false, message: 'Kode verifikasi sudah kadaluarsa (lebih dari 15 menit). Silakan minta kode reset baru.' };
  }

  if (user.resetCode !== cleanCode) {
    return { success: false, message: 'Kode verifikasi salah! Periksa kembali 6 digit angka di email Anda.' };
  }

  // Update password baru
  const updated = await db.updateUserPassword(user.username, newPassword);
  if (!updated) {
    return { success: false, message: 'Gagal memperbarui kata sandi di database.' };
  }

  // Bersihkan reset code agar tidak bisa dipakai ulang
  await db.clearPasswordResetCode(user.username);

  await db.recordActivityLog({
    username: user.username,
    classCode: user.classCode || null,
    event: 'password_reset_success',
    details: `Pengguna berhasil mereset kata sandi mandiri via email`
  });

  return {
    success: true,
    message: 'Kata sandi berhasil diperbarui! Silakan masuk dengan kata sandi baru Anda.'
  };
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
      username: 'ADMIN',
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
      username: 'ADMIN',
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
  requestPasswordReset,
  resetPasswordWithCode,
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
