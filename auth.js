const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const USERS_FILE = path.join(__dirname, 'users.json');
const CODES_FILE = path.join(__dirname, 'access_codes.json');

// Memory sessions store: token -> { username, role, classCode, createdAt }
const activeSessions = new Map();

// PBKDF2 Password Hashing
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

// Inisialisasi Database: HANYA ada Akun Admin TRICKSTER / tahunbaru2025
function resetDatabaseToAdminOnly() {
  const adminSalt = crypto.randomBytes(16).toString('hex');
  const adminHash = hashPassword('tahunbaru2025', adminSalt);

  const initialUsers = {
    trickster: {
      username: 'TRICKSTER',
      salt: adminSalt,
      hash: adminHash,
      role: 'admin',
      classCode: null,
      createdAt: new Date().toISOString()
    }
  };

  fs.writeFileSync(USERS_FILE, JSON.stringify(initialUsers, null, 2));

  // Inisialisasi berkas kode akses dengan contoh 1 kelas 32 siswa bersih
  const initialCodes = {
    'KELAS-32-DEMO': {
      code: 'KELAS-32-DEMO',
      name: 'Kelas Presentasi TI (32 Siswa)',
      quota: 32,
      usedCount: 0,
      createdAt: new Date().toISOString(),
      students: []
    }
  };
  fs.writeFileSync(CODES_FILE, JSON.stringify(initialCodes, null, 2));

  console.log('[AUTH RESET] Database di-reset: Hanya ada akun Admin TRICKSTER & Kode Demo Bersih!');
}

// Helper load users
function loadUsers() {
  if (!fs.existsSync(USERS_FILE)) {
    resetDatabaseToAdminOnly();
  }
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading users.json:', err);
    return {};
  }
}

// Helper save users
function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

// Helper load access codes
function loadAccessCodes() {
  if (!fs.existsSync(CODES_FILE)) {
    fs.writeFileSync(CODES_FILE, JSON.stringify({}, null, 2));
    return {};
  }
  try {
    const raw = fs.readFileSync(CODES_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading access_codes.json:', err);
    return {};
  }
}

// Helper save access codes
function saveAccessCodes(codes) {
  fs.writeFileSync(CODES_FILE, JSON.stringify(codes, null, 2));
}

// ==========================================
// ACCESS CODES MANAGEMENT (KHUSUS ADMIN)
// ==========================================

function createAccessCode(code, name, quota) {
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

  const codes = loadAccessCodes();
  if (codes[cleanCode]) {
    return { success: false, message: 'Kode akses ini sudah digunakan! Buat kode lain.' };
  }

  codes[cleanCode] = {
    code: cleanCode,
    name: cleanName,
    quota: numQuota,
    usedCount: 0,
    createdAt: new Date().toISOString(),
    students: []
  };

  saveAccessCodes(codes);
  return { success: true, message: `Kode akses ${cleanCode} untuk ${numQuota} siswa berhasil dibuat!`, data: codes[cleanCode] };
}

function getAccessCodesList() {
  const codes = loadAccessCodes();
  return Object.values(codes);
}

function deleteAccessCode(code) {
  const cleanCode = (code || '').toUpperCase().trim();
  const codes = loadAccessCodes();
  if (codes[cleanCode]) {
    delete codes[cleanCode];
    saveAccessCodes(codes);
    return { success: true, message: `Kode ${cleanCode} berhasil dihapus.` };
  }
  return { success: false, message: 'Kode tidak ditemukan.' };
}

// ==========================================
// REGISTRATION (WAJIB MENGGUNAKAN KODE AKSES)
// ==========================================

function registerStudent(username, password, accessCode) {
  if (!username || !password) {
    return { success: false, message: 'Username dan password wajib diisi!' };
  }
  if (!accessCode) {
    return { success: false, message: 'Kode Akses Pendaftaran wajib dimasukkan! Minta kode kepada Admin/Dosen.' };
  }

  const cleanUsername = username.trim().toLowerCase();
  if (cleanUsername.length < 3) {
    return { success: false, message: 'Username minimal 3 karakter!' };
  }
  if (password.length < 6) {
    return { success: false, message: 'Password minimal 6 karakter!' };
  }

  const cleanCode = accessCode.toUpperCase().trim();
  const codes = loadAccessCodes();
  const codeData = codes[cleanCode];

  if (!codeData) {
    return { success: false, message: 'Kode akses tidak valid atau tidak ditemukan! Periksa kembali kode dari Admin.' };
  }

  if (codeData.usedCount >= codeData.quota) {
    return { success: false, message: `Kuota pendaftaran untuk kode "${codeData.name}" sudah penuh (${codeData.usedCount}/${codeData.quota})!` };
  }

  const users = loadUsers();
  if (users[cleanUsername]) {
    return { success: false, message: 'Username sudah digunakan oleh siswa lain! Gunakan username unik Anda.' };
  }

  // Buat akun siswa
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);

  users[cleanUsername] = {
    username: username.trim(),
    salt,
    hash,
    role: 'student',
    classCode: cleanCode,
    createdAt: new Date().toISOString()
  };
  saveUsers(users);

  // Update kuota kode akses (tambahkan ke folder database kelas)
  codeData.usedCount++;
  codeData.students.push({
    username: username.trim(),
    registeredAt: new Date().toISOString()
  });
  saveAccessCodes(codes);

  // Buat sesi
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, {
    username: username.trim(),
    role: 'student',
    classCode: cleanCode,
    createdAt: Date.now()
  });

  return {
    success: true,
    message: `Registrasi siswa berhasil! Terdaftar di "${codeData.name}"`,
    token,
    user: {
      username: username.trim(),
      role: 'student',
      classCode: cleanCode
    }
  };
}

// ==========================================
// LOGIN
// ==========================================

function loginUser(username, password) {
  if (!username || !password) {
    return { success: false, message: 'Username dan password wajib diisi!' };
  }
  const cleanKey = username.trim().toLowerCase();
  const users = loadUsers();
  const user = users[cleanKey];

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

// Verify Session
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

function initDatabase() {
  if (!fs.existsSync(USERS_FILE)) {
    resetDatabaseToAdminOnly();
  }
}
initDatabase();

module.exports = {
  resetDatabaseToAdminOnly,
  createAccessCode,
  getAccessCodesList,
  deleteAccessCode,
  registerStudent,
  loginUser,
  verifySession,
  logoutUser,
  loadUsers,
  loadAccessCodes
};
