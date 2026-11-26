require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const USERS_FILE = path.join(__dirname, 'users.json');
const CODES_FILE = path.join(__dirname, 'access_codes.json');
const LOGS_FILE = path.join(__dirname, 'activity_logs.json');
const ASSIGNMENTS_FILE = path.join(__dirname, 'assignments.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// PBKDF2 Password Hashing
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

// Global DB Connection State
const dbState = {
  mode: 'local', // 'mongodb' | 'local'
  isConnected: false,
  mongoUri: process.env.MONGODB_URI || '',
  errorMessage: null
};

// ==========================================
// MONGOOSE SCHEMAS & MODELS
// ==========================================
const UserSchema = new mongoose.Schema({
  usernameKey: { type: String, required: true, unique: true }, // lowercase
  username: { type: String, required: true },
  email: { type: String, default: null },
  emailKey: { type: String, default: null },
  resetCode: { type: String, default: null },
  resetCodeExpires: { type: Date, default: null },
  salt: { type: String, required: true },
  hash: { type: String, required: true },
  role: { type: String, default: 'student' },
  classCode: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
  lastLogin: { type: Date, default: Date.now }
});

const AccessCodeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  quota: { type: Number, default: 32 },
  usedCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  students: [{
    username: { type: String, required: true },
    registeredAt: { type: Date, default: Date.now }
  }]
});

const ActivityLogSchema = new mongoose.Schema({
  username: { type: String, required: true },
  classCode: { type: String, default: null },
  roomCode: { type: String, default: null },
  event: { type: String, default: 'info' }, // 'room_created', 'controller_connected', 'slide_change', 'room_closed'
  mode: { type: String, default: 'default' },
  materialTitle: { type: String, default: '' },
  currentSlide: { type: Number, default: 1 },
  totalSlides: { type: Number, default: 1 },
  details: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now }
});

const FileAssignmentSchema = new mongoose.Schema({
  fileId: { type: String, required: true, unique: true },
  username: { type: String, required: true },
  classCode: { type: String, default: null },
  originalName: { type: String, required: true },
  storedName: { type: String, required: true },
  filePath: { type: String, required: true },
  fileType: { type: String, default: 'pdf' }, // 'pdf' | 'pptx' | 'docx' | 'xlsx' | 'other'
  fileSize: { type: Number, default: 0 },
  uploadedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true } // Otomatis kadaluarsa 3 hari setelah upload
});

let UserModel = null;
let AccessCodeModel = null;
let ActivityLogModel = null;
let FileAssignmentModel = null;

try {
  UserModel = mongoose.model('User', UserSchema);
  AccessCodeModel = mongoose.model('AccessCode', AccessCodeSchema);
  ActivityLogModel = mongoose.model('ActivityLog', ActivityLogSchema);
  FileAssignmentModel = mongoose.model('FileAssignment', FileAssignmentSchema);
} catch (e) {
  UserModel = mongoose.models.User;
  AccessCodeModel = mongoose.models.AccessCode;
  ActivityLogModel = mongoose.models.ActivityLog;
  FileAssignmentModel = mongoose.models.FileAssignment;
}

// ==========================================
// LOCAL FILE HELPERS (FALLBACK)
// ==========================================
function localLoadUsers() {
  if (!fs.existsSync(USERS_FILE)) {
    localResetToAdminOnly();
  }
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading users.json:', err);
    return {};
  }
}

function localSaveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function localLoadCodes() {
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

function localSaveCodes(codes) {
  fs.writeFileSync(CODES_FILE, JSON.stringify(codes, null, 2));
}

function localLoadLogs() {
  if (!fs.existsSync(LOGS_FILE)) {
    fs.writeFileSync(LOGS_FILE, JSON.stringify([], null, 2));
    return [];
  }
  try {
    const raw = fs.readFileSync(LOGS_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return [];
  }
}

function localSaveLog(logEntry) {
  try {
    const logs = localLoadLogs();
    logs.unshift(logEntry);
    if (logs.length > 200) logs.pop();
    fs.writeFileSync(LOGS_FILE, JSON.stringify(logs, null, 2));
  } catch (err) {
    console.warn('Error saving local log:', err.message);
  }
}

function localLoadAssignments() {
  if (!fs.existsSync(ASSIGNMENTS_FILE)) {
    fs.writeFileSync(ASSIGNMENTS_FILE, JSON.stringify([], null, 2));
    return [];
  }
  try {
    return JSON.parse(fs.readFileSync(ASSIGNMENTS_FILE, 'utf8'));
  } catch (err) {
    return [];
  }
}

function localSaveAssignments(list) {
  fs.writeFileSync(ASSIGNMENTS_FILE, JSON.stringify(list, null, 2));
}

function localResetToAdminOnly() {
  const adminSalt = crypto.randomBytes(16).toString('hex');
  const adminHash = hashPassword('Siddiq310808', adminSalt);

  const initialUsers = {
    admin: {
      username: 'ADMIN',
      salt: adminSalt,
      hash: adminHash,
      role: 'admin',
      classCode: null,
      createdAt: new Date().toISOString()
    }
  };
  fs.writeFileSync(USERS_FILE, JSON.stringify(initialUsers, null, 2));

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
}

// ==========================================
// DATABASE CONNECTION & SEEDING / MIGRATION
// ==========================================
async function initDatabase() {
  const uri = process.env.MONGODB_URI ? process.env.MONGODB_URI.trim() : '';

  if (uri && uri.startsWith('mongodb')) {
    try {
      console.log('[DATABASE] 🔄 Menghubungkan ke MongoDB Atlas Online...');
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000
      });

      dbState.mode = 'mongodb';
      dbState.isConnected = true;
      dbState.errorMessage = null;
      console.log('[DATABASE] 🟢 Berhasil terhubung ke MongoDB Atlas Cloud Database!');

      // Pastikan Akun Admin TRICKSTER & Kode Demo Ada di Cloud MongoDB
      await seedAndMigrateToMongo();
      
      // Jalankan pembersihan berkas kadaluarsa (> 3 hari)
      await cleanupExpiredFiles();
      return;
    } catch (err) {
      dbState.mode = 'local';
      dbState.isConnected = false;
      dbState.errorMessage = err.message;
      console.warn(`[DATABASE] ⚠️ Gagal menghubungkan ke MongoDB (${err.message}). Otomatis beralih ke Mode File Lokal.`);
    }
  } else {
    dbState.mode = 'local';
    dbState.isConnected = false;
    console.log('[DATABASE] 🟡 Berjalan dalam Mode File Lokal (JSON).');
    console.log('[DATABASE] 💡 Tip: Tambahkan MONGODB_URI di file .env untuk mengaktifkan Database Cloud Gratis!');
  }

  // Inisialisasi file lokal jika belum ada
  if (!fs.existsSync(USERS_FILE)) {
    localResetToAdminOnly();
  }
  await cleanupExpiredFiles();
}

async function seedAndMigrateToMongo() {
  if (dbState.mode !== 'mongodb') return;

  try {
    // Hapus akun lama TRICKSTER jika ada di MongoDB
    try {
      await UserModel.deleteMany({
        $or: [
          { usernameKey: 'trickster' },
          { username: { $regex: /^trickster$/i } }
        ]
      });
    } catch (e) {
      console.warn('MongoDB remove old trickster admin notice:', e.message);
    }

    // Pastikan Akun Admin ADMIN dengan password Siddiq310808 ada dan selalu sinkron
    const adminSalt = crypto.randomBytes(16).toString('hex');
    const adminHash = hashPassword('Siddiq310808', adminSalt);

    const existingAdmin = await UserModel.findOne({
      $or: [
        { usernameKey: 'admin' },
        { username: { $regex: /^admin$/i } }
      ]
    });

    if (!existingAdmin) {
      await UserModel.create({
        usernameKey: 'admin',
        username: 'ADMIN',
        salt: adminSalt,
        hash: adminHash,
        role: 'admin',
        classCode: null,
        createdAt: new Date()
      });
      console.log('[DATABASE] 👤 Akun Admin ADMIN otomatis dibuat di MongoDB Atlas!');
    } else {
      await UserModel.updateOne(
        { _id: existingAdmin._id },
        {
          $set: {
            username: 'ADMIN',
            usernameKey: 'admin',
            salt: adminSalt,
            hash: adminHash,
            role: 'admin'
          }
        }
      );
      console.log('[DATABASE] 👤 Akun Admin ADMIN disinkronkan di MongoDB Atlas!');
    }

    const codeCount = await AccessCodeModel.countDocuments();
    if (codeCount === 0) {
      const localCodes = localLoadCodes();
      const codeKeys = Object.keys(localCodes);
      if (codeKeys.length > 0) {
        for (const k of codeKeys) {
          const item = localCodes[k];
          await AccessCodeModel.create({
            code: item.code.toUpperCase(),
            name: item.name,
            quota: item.quota || 32,
            usedCount: item.usedCount || 0,
            createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
            students: item.students || []
          });
        }
      } else {
        await AccessCodeModel.create({
          code: 'KELAS-32-DEMO',
          name: 'Kelas Presentasi TI (32 Siswa)',
          quota: 32,
          usedCount: 0,
          createdAt: new Date(),
          students: []
        });
      }
    }
  } catch (err) {
    console.error('[DATABASE MIGRATION ERROR]', err);
  }
}

// ==========================================
// UNIFIED DATA OPERATIONS (ASYNC)
// ==========================================

async function getUser(username) {
  const cleanKey = (username || '').trim().toLowerCase();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await UserModel.findOne({ usernameKey: cleanKey });
      if (!doc) return null;
      return {
        usernameKey: doc.usernameKey,
        username: doc.username,
        email: doc.email || null,
        emailKey: doc.emailKey || null,
        resetCode: doc.resetCode || null,
        resetCodeExpires: doc.resetCodeExpires || null,
        salt: doc.salt,
        hash: doc.hash,
        role: doc.role,
        classCode: doc.classCode,
        createdAt: doc.createdAt
      };
    } catch (e) {
      console.warn('MongoDB getUser error, fallback local:', e.message);
    }
  }
  const users = localLoadUsers();
  return users[cleanKey] || null;
}

async function getUserByEmail(email) {
  const cleanEmailKey = (email || '').trim().toLowerCase();
  if (!cleanEmailKey) return null;

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await UserModel.findOne({ emailKey: cleanEmailKey });
      if (!doc) return null;
      return {
        usernameKey: doc.usernameKey,
        username: doc.username,
        email: doc.email || null,
        emailKey: doc.emailKey || null,
        resetCode: doc.resetCode || null,
        resetCodeExpires: doc.resetCodeExpires || null,
        salt: doc.salt,
        hash: doc.hash,
        role: doc.role,
        classCode: doc.classCode,
        createdAt: doc.createdAt
      };
    } catch (e) {
      console.warn('MongoDB getUserByEmail error, fallback local:', e.message);
    }
  }

  const users = localLoadUsers();
  for (const k of Object.keys(users)) {
    const u = users[k];
    if (u.emailKey === cleanEmailKey || (u.email && u.email.trim().toLowerCase() === cleanEmailKey)) {
      return u;
    }
  }
  return null;
}

async function savePasswordResetCode(username, code, expires) {
  const cleanKey = (username || '').trim().toLowerCase();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await UserModel.updateOne(
        { usernameKey: cleanKey },
        { $set: { resetCode: code, resetCodeExpires: expires } }
      );
    } catch (e) {
      console.warn('MongoDB savePasswordResetCode error:', e.message);
    }
  }

  const users = localLoadUsers();
  if (users[cleanKey]) {
    users[cleanKey].resetCode = code;
    users[cleanKey].resetCodeExpires = expires instanceof Date ? expires.toISOString() : expires;
    localSaveUsers(users);
  }
  return true;
}

async function clearPasswordResetCode(username) {
  const cleanKey = (username || '').trim().toLowerCase();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await UserModel.updateOne(
        { usernameKey: cleanKey },
        { $set: { resetCode: null, resetCodeExpires: null } }
      );
    } catch (e) {
      console.warn('MongoDB clearPasswordResetCode error:', e.message);
    }
  }

  const users = localLoadUsers();
  if (users[cleanKey]) {
    users[cleanKey].resetCode = null;
    users[cleanKey].resetCodeExpires = null;
    localSaveUsers(users);
  }
  return true;
}

async function createUser(userData) {
  const cleanKey = userData.username.trim().toLowerCase();
  const cleanEmail = (userData.email || '').trim();
  const cleanEmailKey = cleanEmail.toLowerCase();

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await UserModel.create({
        usernameKey: cleanKey,
        username: userData.username,
        email: cleanEmail || null,
        emailKey: cleanEmailKey || null,
        salt: userData.salt,
        hash: userData.hash,
        role: userData.role || 'student',
        classCode: userData.classCode || null,
        createdAt: userData.createdAt ? new Date(userData.createdAt) : new Date()
      });
    } catch (e) {
      console.warn('MongoDB createUser error, fallback local:', e.message);
    }
  }
  const users = localLoadUsers();
  users[cleanKey] = {
    username: userData.username,
    email: cleanEmail || null,
    emailKey: cleanEmailKey || null,
    salt: userData.salt,
    hash: userData.hash,
    role: userData.role || 'student',
    classCode: userData.classCode || null,
    createdAt: userData.createdAt || new Date().toISOString()
  };
  localSaveUsers(users);
  return users[cleanKey];
}

async function getAllUsers() {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await UserModel.find({}).lean();
      const map = {};
      docs.forEach(d => {
        map[d.usernameKey] = {
          username: d.username,
          email: d.email || null,
          salt: d.salt,
          hash: d.hash,
          role: d.role,
          classCode: d.classCode,
          createdAt: d.createdAt ? d.createdAt.toISOString() : new Date().toISOString()
        };
      });
      return map;
    } catch (e) {
      console.warn('MongoDB getAllUsers error, fallback local:', e.message);
    }
  }
  return localLoadUsers();
}

// Edit kata sandi pengguna oleh Admin
async function updateUserPassword(username, newPassword) {
  const cleanKey = (username || '').trim().toLowerCase();
  const newSalt = crypto.randomBytes(16).toString('hex');
  const newHash = hashPassword(newPassword, newSalt);

  let success = false;
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const res = await UserModel.updateOne(
        { usernameKey: cleanKey },
        { $set: { salt: newSalt, hash: newHash } }
      );
      if (res.matchedCount > 0) success = true;
    } catch (e) {
      console.warn('MongoDB updateUserPassword error:', e.message);
    }
  }

  const users = localLoadUsers();
  if (users[cleanKey]) {
    users[cleanKey].salt = newSalt;
    users[cleanKey].hash = newHash;
    localSaveUsers(users);
    success = true;
  }

  return success;
}

// Hapus akun pengguna oleh Admin
async function deleteUser(username) {
  const cleanKey = (username || '').trim().toLowerCase();
  if (cleanKey === 'admin') {
    return { success: false, message: 'Akun Administrator Utama (ADMIN) tidak dapat dihapus!' };
  }

  const user = await getUser(cleanKey);
  if (!user) {
    return { success: false, message: 'Pengguna tidak ditemukan.' };
  }

  // 1. Hapus dari database user
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await UserModel.deleteOne({ usernameKey: cleanKey });
    } catch (e) {}
  }
  const users = localLoadUsers();
  if (users[cleanKey]) {
    delete users[cleanKey];
    localSaveUsers(users);
  }

  // 2. Hapus siswa dari AccessCode students array jika ada classCode
  if (user.classCode) {
    const cleanCode = user.classCode.toUpperCase().trim();
    if (dbState.mode === 'mongodb' && dbState.isConnected) {
      try {
        await AccessCodeModel.updateOne(
          { code: cleanCode },
          {
            $pull: { students: { username: user.username } },
            $inc: { usedCount: -1 }
          }
        );
      } catch (e) {}
    }
    const codes = localLoadCodes();
    if (codes[cleanCode]) {
      codes[cleanCode].students = (codes[cleanCode].students || []).filter(s => s.username.toLowerCase() !== cleanKey);
      codes[cleanCode].usedCount = Math.max(0, (codes[cleanCode].usedCount || 1) - 1);
      localSaveCodes(codes);
    }
  }

  // 3. Hapus semua file tugas pengguna
  await deleteAllUserFiles(user.username);

  return { success: true, message: `Akun ${user.username} berhasil dihapus beserta seluruh filenya.` };
}

// ==========================================
// FILE STORAGE & AUTO-CLEANUP (3 HARI / 72 JAM)
// ==========================================

async function saveUserFile(fileData) {
  const cleanUsername = fileData.username.trim();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000); // 3 hari / 72 jam

  const entry = {
    fileId: fileData.fileId || crypto.randomBytes(12).toString('hex'),
    username: cleanUsername,
    classCode: fileData.classCode || null,
    originalName: fileData.originalName,
    storedName: fileData.storedName,
    filePath: fileData.filePath,
    fileType: fileData.fileType || 'pdf',
    fileSize: fileData.fileSize || 0,
    uploadedAt: now,
    expiresAt: expiresAt
  };

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await FileAssignmentModel.create(entry);
    } catch (e) {
      console.warn('MongoDB saveUserFile error:', e.message);
    }
  }

  const localList = localLoadAssignments();
  localList.unshift({
    ...entry,
    uploadedAt: entry.uploadedAt.toISOString(),
    expiresAt: entry.expiresAt.toISOString()
  });
  localSaveAssignments(localList);

  return entry;
}

async function getUserFiles(username) {
  const cleanUsername = (username || '').trim().toLowerCase();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await FileAssignmentModel.find({
        username: { $regex: new RegExp(`^${cleanUsername}$`, 'i') }
      }).sort({ uploadedAt: -1 }).lean();
      return docs.map(d => ({
        ...d,
        uploadedAt: d.uploadedAt ? d.uploadedAt.toISOString() : new Date().toISOString(),
        expiresAt: d.expiresAt ? d.expiresAt.toISOString() : new Date().toISOString()
      }));
    } catch (e) {
      console.warn('MongoDB getUserFiles error:', e.message);
    }
  }

  const localList = localLoadAssignments();
  return localList.filter(f => f.username.toLowerCase() === cleanUsername);
}

async function getFileById(fileId) {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await FileAssignmentModel.findOne({ fileId }).lean();
      if (doc) {
        return {
          ...doc,
          uploadedAt: doc.uploadedAt ? doc.uploadedAt.toISOString() : new Date().toISOString(),
          expiresAt: doc.expiresAt ? doc.expiresAt.toISOString() : new Date().toISOString()
        };
      }
    } catch (e) {}
  }

  const localList = localLoadAssignments();
  return localList.find(f => f.fileId === fileId) || null;
}

async function deleteUserFile(fileId, username) {
  const file = await getFileById(fileId);
  if (!file) return false;

  // Jika bukan admin dan bukan pemilik file
  if (username && username.toLowerCase() !== 'admin' && file.username.toLowerCase() !== username.toLowerCase()) {
    return false;
  }

  // Hapus fisik file di disk
  if (file.filePath && fs.existsSync(file.filePath)) {
    try { fs.unlinkSync(file.filePath); } catch (e) {}
  }

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await FileAssignmentModel.deleteOne({ fileId });
    } catch (e) {}
  }

  const localList = localLoadAssignments();
  const filtered = localList.filter(f => f.fileId !== fileId);
  localSaveAssignments(filtered);
  return true;
}

async function deleteAllUserFiles(username) {
  const files = await getUserFiles(username);
  for (const f of files) {
    await deleteUserFile(f.fileId, 'admin');
  }
}

// Auto-cleanup file yang umurnya melewati 3 hari (72 jam)
async function cleanupExpiredFiles() {
  const now = new Date();
  let deletedCount = 0;
  const deletedFiles = [];

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const expiredDocs = await FileAssignmentModel.find({ expiresAt: { $lte: now } }).lean();
      for (const doc of expiredDocs) {
        if (doc.filePath && fs.existsSync(doc.filePath)) {
          try { fs.unlinkSync(doc.filePath); } catch (e) {}
        }
        await FileAssignmentModel.deleteOne({ _id: doc._id });
        deletedCount++;
        deletedFiles.push(doc.originalName);
      }
    } catch (e) {
      console.warn('MongoDB cleanup error:', e.message);
    }
  }

  const localList = localLoadAssignments();
  const kept = [];
  for (const item of localList) {
    const expDate = new Date(item.expiresAt);
    if (expDate <= now) {
      if (item.filePath && fs.existsSync(item.filePath)) {
        try { fs.unlinkSync(item.filePath); } catch (e) {}
      }
      deletedCount++;
      deletedFiles.push(item.originalName);
    } else {
      kept.push(item);
    }
  }
  localSaveAssignments(kept);

  if (deletedCount > 0) {
    console.log(`[CLEANUP] 🧹 Berhasil membersihkan ${deletedCount} file tugas yang telah melewati batas 3 hari!`);
  }

  return { deletedCount, deletedFiles };
}

// ==========================================
// ACCESS CODES MANAGEMENT
// ==========================================

async function getAccessCode(code) {
  const cleanCode = (code || '').toUpperCase().trim();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await AccessCodeModel.findOne({ code: cleanCode });
      if (!doc) return null;
      return {
        code: doc.code,
        name: doc.name,
        quota: doc.quota,
        usedCount: doc.usedCount,
        createdAt: doc.createdAt,
        students: (doc.students || []).map(s => ({
          username: s.username,
          registeredAt: s.registeredAt ? s.registeredAt.toISOString() : new Date().toISOString()
        }))
      };
    } catch (e) {
      console.warn('MongoDB getAccessCode error, fallback local:', e.message);
    }
  }
  const codes = localLoadCodes();
  return codes[cleanCode] || null;
}

async function getAllAccessCodes() {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await AccessCodeModel.find({}).lean();
      return docs.map(d => ({
        code: d.code,
        name: d.name,
        quota: d.quota,
        usedCount: d.usedCount,
        createdAt: d.createdAt ? d.createdAt.toISOString() : new Date().toISOString(),
        students: (d.students || []).map(s => ({
          username: s.username,
          registeredAt: s.registeredAt ? s.registeredAt.toISOString() : new Date().toISOString()
        }))
      }));
    } catch (e) {
      console.warn('MongoDB getAllAccessCodes error, fallback local:', e.message);
    }
  }
  const codes = localLoadCodes();
  return Object.values(codes);
}

async function saveAccessCode(codeData) {
  const cleanCode = codeData.code.toUpperCase().trim();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await AccessCodeModel.create({
        code: cleanCode,
        name: codeData.name,
        quota: codeData.quota,
        usedCount: codeData.usedCount || 0,
        createdAt: codeData.createdAt ? new Date(codeData.createdAt) : new Date(),
        students: codeData.students || []
      });
    } catch (e) {
      console.warn('MongoDB saveAccessCode error, fallback local:', e.message);
    }
  }
  const codes = localLoadCodes();
  codes[cleanCode] = {
    code: cleanCode,
    name: codeData.name,
    quota: codeData.quota,
    usedCount: codeData.usedCount || 0,
    createdAt: codeData.createdAt || new Date().toISOString(),
    students: codeData.students || []
  };
  localSaveCodes(codes);
  return codes[cleanCode];
}

async function addStudentToCode(code, student) {
  const cleanCode = (code || '').toUpperCase().trim();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await AccessCodeModel.updateOne(
        { code: cleanCode },
        {
          $inc: { usedCount: 1 },
          $push: {
            students: {
              username: student.username,
              registeredAt: new Date()
            }
          }
        }
      );
    } catch (e) {
      console.warn('MongoDB addStudentToCode error, fallback local:', e.message);
    }
  }
  const codes = localLoadCodes();
  if (codes[cleanCode]) {
    codes[cleanCode].usedCount = (codes[cleanCode].usedCount || 0) + 1;
    if (!codes[cleanCode].students) codes[cleanCode].students = [];
    codes[cleanCode].students.push({
      username: student.username,
      registeredAt: new Date().toISOString()
    });
    localSaveCodes(codes);
  }
}

async function deleteAccessCode(code) {
  const cleanCode = (code || '').toUpperCase().trim();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await AccessCodeModel.deleteOne({ code: cleanCode });
    } catch (e) {
      console.warn('MongoDB deleteAccessCode error, fallback local:', e.message);
    }
  }
  const codes = localLoadCodes();
  if (codes[cleanCode]) {
    delete codes[cleanCode];
    localSaveCodes(codes);
    return true;
  }
  return false;
}

// ==========================================
// ACTIVITY LOGS
// ==========================================

async function recordActivityLog(logData) {
  const entry = {
    username: logData.username || 'Anonymous',
    classCode: logData.classCode || null,
    roomCode: logData.roomCode || null,
    event: logData.event || 'info',
    mode: logData.mode || 'default',
    materialTitle: logData.materialTitle || '',
    currentSlide: logData.currentSlide || 1,
    totalSlides: logData.totalSlides || 1,
    details: logData.details || '',
    timestamp: new Date()
  };

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await ActivityLogModel.create(entry);
    } catch (e) {}
  }
  localSaveLog({
    ...entry,
    timestamp: entry.timestamp.toISOString()
  });
}

async function getActivityLogs(limit = 60) {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await ActivityLogModel.find({}).sort({ timestamp: -1 }).limit(limit).lean();
      return docs.map(d => ({
        ...d,
        timestamp: d.timestamp ? d.timestamp.toISOString() : new Date().toISOString()
      }));
    } catch (e) {
      console.warn('MongoDB getActivityLogs error, fallback local:', e.message);
    }
  }
  const logs = localLoadLogs();
  return logs.slice(0, limit);
}

function getDbStatus() {
  return {
    mode: dbState.mode,
    isConnected: dbState.isConnected,
    label: dbState.mode === 'mongodb' && dbState.isConnected ? 'MongoDB Atlas (Online Cloud)' : 'Database File Lokal (JSON)',
    isOnline: dbState.mode === 'mongodb' && dbState.isConnected,
    errorMessage: dbState.errorMessage
  };
}

module.exports = {
  initDatabase,
  getUser,
  getUserByEmail,
  savePasswordResetCode,
  clearPasswordResetCode,
  createUser,
  getAllUsers,
  updateUserPassword,
  deleteUser,
  getAccessCode,
  getAllAccessCodes,
  saveAccessCode,
  addStudentToCode,
  deleteAccessCode,
  recordActivityLog,
  getActivityLogs,
  getDbStatus,
  hashPassword,
  localResetToAdminOnly,
  saveUserFile,
  getUserFiles,
  getFileById,
  deleteUserFile,
  cleanupExpiredFiles,
  UPLOADS_DIR
};
