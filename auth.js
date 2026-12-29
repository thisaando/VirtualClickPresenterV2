const jwt = require('jsonwebtoken');
const db = require('./db');
const mailer = require('./mailer');

const JWT_SECRET = process.env.JWT_SECRET || 'virtualclicker-campus-rbac-jwt-secret-2026';

// Blacklist token yang sudah logout sebelum masa berlaku JWT habis
const revokedTokens = new Set();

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
    return { success: false, message: 'Jumlah kuota minimal 1 mahasiswa!' };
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
    message: `Kode akses ${cleanCode} untuk ${numQuota} mahasiswa berhasil dibuat!`,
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
// REGISTRATION (MAHASISWA VIA KODE AKSES)
// ==========================================

async function registerStudent(username, email, password, accessCode, fullName = '', nimOrNidn = '') {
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
    return { success: false, message: 'Username sudah digunakan oleh pengguna lain! Gunakan username unik Anda.' };
  }

  // Enkripsi password dengan Bcrypt
  const passwordHash = await db.bcryptHashPassword(password);

  const createdUser = await db.createUser({
    username: cleanUsername,
    fullName: (fullName || cleanUsername).trim(),
    email: cleanEmail,
    nimOrNidn: (nimOrNidn || '').trim() || null,
    passwordHash,
    role: 'mahasiswa',
    classCode: cleanCode,
    isActive: true,
    createdAt: new Date().toISOString()
  });

  await db.addStudentToCode(cleanCode, {
    username: cleanUsername,
    registeredAt: new Date().toISOString()
  });

  const token = signJwtToken(createdUser);

  await db.recordActivityLog({
    username: cleanUsername,
    classCode: cleanCode,
    event: 'register',
    details: `Mahasiswa baru (${cleanEmail}) terdaftar di kelas ${codeData.name} (${cleanCode})`
  });

  return {
    success: true,
    message: `Registrasi mahasiswa berhasil! Terdaftar di "${codeData.name}"`,
    token,
    user: {
      id: createdUser.id,
      username: createdUser.username,
      fullName: createdUser.fullName,
      email: createdUser.email,
      nimOrNidn: createdUser.nimOrNidn,
      role: 'mahasiswa',
      classCode: cleanCode
    }
  };
}

// ==========================================
// JWT TOKEN HELPER
// ==========================================

function signJwtToken(user) {
  const payload = {
    id: user.id || user.usernameKey,
    username: user.username,
    fullName: user.fullName || user.username,
    role: db.normalizeRole(user.role),
    classCode: user.classCode || null
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
}

// ==========================================
// LOGIN (ADMIN, DOSEN, MAHASISWA)
// ==========================================

async function loginUser(username, password) {
  if (!username || !password) {
    return { success: false, message: 'Username dan password wajib diisi!' };
  }
  const cleanKey = username.trim().toLowerCase();
  const user = await db.getUser(cleanKey);

  if (!user) {
    return { success: false, message: 'Akun tidak ditemukan! Silakan daftar atau hubungi Admin.' };
  }

  if (user.isActive === false) {
    return { success: false, message: 'Akun Anda sedang dinonaktifkan oleh Administrator.' };
  }

  const isPasswordValid = await db.verifyUserPassword(password, user);
  if (!isPasswordValid) {
    return { success: false, message: 'Password salah!' };
  }

  await db.updateUserLastLogin(user.username);

  const userRole = cleanKey === 'admin' ? 'admin' : db.normalizeRole(user.role);
  const token = signJwtToken({ ...user, role: userRole });

  await db.recordActivityLog({
    username: user.username,
    classCode: user.classCode || null,
    event: 'login',
    details: `User login sebagai ${userRole.toUpperCase()}`
  });

  return {
    success: true,
    message: 'Login berhasil!',
    token,
    user: {
      id: user.id || user.usernameKey,
      username: user.username,
      fullName: user.fullName || user.username,
      email: user.email || null,
      nimOrNidn: user.nimOrNidn || null,
      role: userRole,
      classCode: user.classCode || null,
      avatarUrl: user.avatarUrl || null,
      createdAt: user.createdAt || null,
      lastLogin: user.lastLogin || null
    }
  };
}

// Verify JWT Session
function verifySession(token) {
  if (!token || revokedTokens.has(token)) {
    return null;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return {
      id: decoded.id,
      username: decoded.username,
      fullName: decoded.fullName || decoded.username,
      role: db.normalizeRole(decoded.role),
      classCode: decoded.classCode || null
    };
  } catch (err) {
    return null;
  }
}

// Logout (Revoke JWT until expiry)
function logoutUser(token) {
  if (token) {
    revokedTokens.add(token);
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

  const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
  const expires = new Date(Date.now() + 15 * 60 * 1000);

  await db.savePasswordResetCode(user.username, resetCode, expires);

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

  if (new Date() > new Date(user.resetCodeExpires)) {
    return { success: false, message: 'Kode verifikasi sudah kadaluarsa (lebih dari 15 menit). Silakan minta kode reset baru.' };
  }

  if (user.resetCode !== cleanCode) {
    return { success: false, message: 'Kode verifikasi salah! Periksa kembali 6 digit angka di email Anda.' };
  }

  const updated = await db.updateUserPassword(user.username, newPassword);
  if (!updated) {
    return { success: false, message: 'Gagal memperbarui kata sandi di database.' };
  }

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
// ADMIN USER MANAGEMENT (CREATE, EDIT, RESET PASSWORD, DELETE)
// ==========================================

async function adminCreateUser({ username, fullName, email, password, role, nimOrNidn, classCode }) {
  const cleanUsername = (username || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  const targetRole = db.normalizeRole(role || 'mahasiswa');

  if (!cleanUsername || cleanUsername.length < 3) {
    return { success: false, message: 'Username minimal 3 karakter!' };
  }
  if (!password || password.length < 6) {
    return { success: false, message: 'Password minimal 6 karakter!' };
  }
  if (!['admin', 'dosen', 'mahasiswa'].includes(targetRole)) {
    return { success: false, message: 'Role tidak valid! Pilih: admin, dosen, atau mahasiswa.' };
  }

  const existingUser = await db.getUser(cleanUsername);
  if (existingUser) {
    return { success: false, message: `Username "${cleanUsername}" sudah digunakan!` };
  }

  if (cleanEmail) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return { success: false, message: 'Format email tidak valid!' };
    }
    const existingEmail = await db.getUserByEmail(cleanEmail);
    if (existingEmail) {
      return { success: false, message: 'Alamat email sudah digunakan oleh akun lain!' };
    }
  }

  const passwordHash = await db.bcryptHashPassword(password);
  const created = await db.createUser({
    username: cleanUsername,
    fullName: (fullName || cleanUsername).trim(),
    email: cleanEmail || null,
    nimOrNidn: (nimOrNidn || '').trim() || null,
    passwordHash,
    role: targetRole,
    classCode: classCode ? String(classCode).toUpperCase().trim() : null,
    isActive: true,
    createdAt: new Date().toISOString()
  });

  await db.recordActivityLog({
    username: 'ADMIN',
    classCode: created.classCode,
    event: 'admin_create_user',
    details: `Admin membuat akun baru ${created.username} dengan role ${targetRole.toUpperCase()}`
  });

  return {
    success: true,
    message: `Akun ${created.username} (${targetRole.toUpperCase()}) berhasil dibuat dengan enkripsi Bcrypt!`,
    data: {
      id: created.id,
      username: created.username,
      fullName: created.fullName,
      email: created.email,
      nimOrNidn: created.nimOrNidn,
      role: created.role,
      classCode: created.classCode,
      isActive: created.isActive,
      createdAt: created.createdAt
    }
  };
}

async function adminUpdateUser(identifier, updates) {
  const existing = (await db.getUserById(identifier)) || (await db.getUser(identifier));
  if (!existing) {
    return { success: false, message: 'Akun pengguna tidak ditemukan.' };
  }
  const updated = await db.updateUserAccount(identifier, updates);
  await db.recordActivityLog({
    username: 'ADMIN',
    event: 'admin_update_user',
    details: `Admin memperbarui profil/role akun ${updated.username} (Role: ${updated.role})`
  });
  return {
    success: true,
    message: `Data akun ${updated.username} berhasil diperbarui.`,
    data: {
      id: updated.id,
      username: updated.username,
      fullName: updated.fullName,
      email: updated.email,
      nimOrNidn: updated.nimOrNidn,
      role: updated.role,
      classCode: updated.classCode,
      isActive: updated.isActive
    }
  };
}

async function editUserPassword(identifier, newPassword) {
  if (!identifier || !newPassword || newPassword.length < 6) {
    return { success: false, message: 'Password baru minimal 6 karakter!' };
  }
  const existing = (await db.getUserById(identifier)) || (await db.getUser(identifier));
  if (!existing) {
    return { success: false, message: 'Pengguna tidak ditemukan.' };
  }

  const ok = await db.updateUserPassword(existing.username, newPassword);
  if (ok) {
    await db.recordActivityLog({
      username: 'ADMIN',
      event: 'password_reset',
      details: `Admin mereset kata sandi (bcrypt) untuk akun ${existing.username} (${existing.role})`
    });
    return { success: true, message: `Kata sandi akun ${existing.username} berhasil direset secara terenkripsi!` };
  }
  return { success: false, message: 'Gagal memperbarui password.' };
}

async function deleteUser(identifier) {
  const result = await db.deleteUser(identifier);
  if (result.success) {
    await db.recordActivityLog({
      username: 'ADMIN',
      event: 'user_deleted',
      details: `Admin menghapus akun ${identifier}`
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
      id: u.id || key,
      username: u.username,
      fullName: u.fullName || u.username,
      email: u.email || '-',
      nimOrNidn: u.nimOrNidn || '-',
      role: db.normalizeRole(u.role),
      classCode: u.classCode || null,
      className: u.classCode && codeMap[u.classCode] ? codeMap[u.classCode] : (u.classCode || 'Umum'),
      isActive: u.isActive !== false,
      createdAt: u.createdAt,
      lastLogin: u.lastLogin || null,
      fileCount: userFiles.length
    });
  }
  return list;
}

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

// ==========================================
// SELF-SERVICE PROFILE, AVATAR & PASSWORD (MOBILE/WEB)
// ==========================================

async function updateSelfProfile(identifier, updates = {}) {
  const existing = (await db.getUserById(identifier)) || (await db.getUser(identifier));
  if (!existing) {
    return { success: false, message: 'Akun pengguna tidak ditemukan.' };
  }

  const cleanUpdates = {};
  if (typeof updates.fullName === 'string') {
    const cleanName = updates.fullName.trim();
    if (cleanName.length < 2) {
      return { success: false, message: 'Nama lengkap minimal 2 karakter.' };
    }
    cleanUpdates.fullName = cleanName.slice(0, 80);
  }

  if (typeof updates.email === 'string') {
    const cleanEmail = updates.email.trim().toLowerCase();
    if (cleanEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        return { success: false, message: 'Format email tidak valid!' };
      }
      const ownerByEmail = await db.getUserByEmail(cleanEmail);
      if (ownerByEmail && ownerByEmail.usernameKey !== existing.usernameKey) {
        return { success: false, message: 'Alamat email sudah digunakan oleh akun lain!' };
      }
    }
    cleanUpdates.email = cleanEmail;
  }

  if (typeof updates.nimOrNidn === 'string') {
    cleanUpdates.nimOrNidn = updates.nimOrNidn.trim().slice(0, 40);
  }

  if (updates.avatarUrl !== undefined) {
    if (updates.avatarUrl === null || updates.avatarUrl === '') {
      cleanUpdates.avatarUrl = null;
    } else if (typeof updates.avatarUrl === 'string') {
      const val = updates.avatarUrl.trim();
      const isValidDataImage = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val);
      if (!isValidDataImage) {
        return { success: false, message: 'Format foto profil harus berupa gambar PNG, JPG, WEBP, atau GIF.' };
      }
      if (val.length > 650000) {
        return { success: false, message: 'Ukuran foto profil terlalu besar setelah kompresi. Pilih foto lain yang lebih kecil.' };
      }
      cleanUpdates.avatarUrl = val;
    }
  }

  const updated = await db.updateUserAccount(existing.usernameKey, cleanUpdates);
  if (!updated) {
    return { success: false, message: 'Gagal menyimpan pembaruan profil.' };
  }

  await db.recordActivityLog({
    username: existing.username,
    classCode: existing.classCode || null,
    event: 'profile_updated',
    details: `${existing.username} memperbarui profil akun${cleanUpdates.avatarUrl !== undefined ? ' & foto profil' : ''}`
  });

  return {
    success: true,
    message: 'Profil akun berhasil diperbarui!',
    user: {
      id: updated.id || updated.usernameKey,
      username: updated.username,
      fullName: updated.fullName || updated.username,
      email: updated.email || null,
      nimOrNidn: updated.nimOrNidn || null,
      role: updated.usernameKey === 'admin' ? 'admin' : db.normalizeRole(updated.role),
      classCode: updated.classCode || null,
      avatarUrl: updated.avatarUrl || null,
      createdAt: updated.createdAt || null,
      lastLogin: updated.lastLogin || null
    }
  };
}

async function changeOwnPassword(identifier, currentPassword, newPassword) {
  const existing = (await db.getUserById(identifier)) || (await db.getUser(identifier));
  if (!existing) {
    return { success: false, message: 'Akun pengguna tidak ditemukan.' };
  }
  if (!currentPassword) {
    return { success: false, message: 'Masukkan kata sandi saat ini terlebih dahulu!' };
  }
  if (!newPassword || String(newPassword).length < 6) {
    return { success: false, message: 'Kata sandi baru minimal 6 karakter!' };
  }

  const isMatch = await db.verifyUserPassword(currentPassword, existing);
  if (!isMatch) {
    return { success: false, message: 'Kata sandi saat ini tidak cocok!' };
  }

  const updated = await db.updateUserPassword(existing.usernameKey, String(newPassword));
  if (!updated) {
    return { success: false, message: 'Gagal memperbarui kata sandi.' };
  }

  await db.recordActivityLog({
    username: existing.username,
    classCode: existing.classCode || null,
    event: 'password_changed',
    details: `${existing.username} mengubah kata sandi akun`
  });

  return { success: true, message: 'Kata sandi berhasil diubah!' };
}

module.exports = {
  JWT_SECRET,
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
  adminCreateUser,
  adminUpdateUser,
  editUserPassword,
  deleteUser,
  updateSelfProfile,
  changeOwnPassword,
  getAllUsersDetailed,
  getUserById: db.getUserById,
  getUser: db.getUser,
  createRoom: db.createRoom,
  getRoomById: db.getRoomById,
  getRoomByCode: db.getRoomByCode,
  getRoomsByDosen: db.getRoomsByDosen,
  getAllRooms: db.getAllRooms,
  updateRoom: db.updateRoom,
  saveUserFile: db.saveUserFile,
  getUserFiles: db.getUserFiles,
  getFilesByRoom: db.getFilesByRoom,
  getAllFiles: db.getAllFiles,
  getFileById: db.getFileById,
  updateFileMeta: db.updateFileMeta,
  deleteUserFile: db.deleteUserFile,
  cleanupExpiredFiles: db.cleanupExpiredFiles,
  createQuiz: db.createQuiz,
  getQuizzesByRoom: db.getQuizzesByRoom,
  getQuizById: db.getQuizById,
  submitQuizAnswer: db.submitQuizAnswer,
  closeQuiz: db.closeQuiz,
  upsertAttendance: db.upsertAttendance,
  getAttendanceRecord: db.getAttendanceRecord,
  getAttendanceByRoom: db.getAttendanceByRoom,
  getRoomsJoinedByMahasiswa: db.getRoomsJoinedByMahasiswa,
  createQuestion: db.createQuestion,
  getQuestionsByRoom: db.getQuestionsByRoom,
  updateQuestionStatus: db.updateQuestionStatus,
  getDbStatus: db.getDbStatus,
  recordActivityLog: db.recordActivityLog,
  getActivityLogs: db.getActivityLogs
};
