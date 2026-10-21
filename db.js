require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const USERS_FILE = path.join(__dirname, 'users.json');
const CODES_FILE = path.join(__dirname, 'access_codes.json');
const LOGS_FILE = path.join(__dirname, 'activity_logs.json');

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

let UserModel = null;
let AccessCodeModel = null;
let ActivityLogModel = null;

try {
  UserModel = mongoose.model('User', UserSchema);
  AccessCodeModel = mongoose.model('AccessCode', AccessCodeSchema);
  ActivityLogModel = mongoose.model('ActivityLog', ActivityLogSchema);
} catch (e) {
  UserModel = mongoose.models.User;
  AccessCodeModel = mongoose.models.AccessCode;
  ActivityLogModel = mongoose.models.ActivityLog;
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
    if (logs.length > 200) logs.pop(); // keep last 200
    fs.writeFileSync(LOGS_FILE, JSON.stringify(logs, null, 2));
  } catch (err) {
    console.warn('Error saving local log:', err.message);
  }
}

function localResetToAdminOnly() {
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
}

// Sinkronisasi Admin default dan migrasi file lokal ke MongoDB
async function seedAndMigrateToMongo() {
  if (dbState.mode !== 'mongodb') return;

  try {
    // 1. Cek Admin TRICKSTER
    const adminExists = await UserModel.findOne({ usernameKey: 'trickster' });
    if (!adminExists) {
      const adminSalt = crypto.randomBytes(16).toString('hex');
      const adminHash = hashPassword('tahunbaru2025', adminSalt);

      await UserModel.create({
        usernameKey: 'trickster',
        username: 'TRICKSTER',
        salt: adminSalt,
        hash: adminHash,
        role: 'admin',
        classCode: null,
        createdAt: new Date()
      });
      console.log('[DATABASE] 👤 Akun Admin TRICKSTER otomatis dibuat di MongoDB Atlas!');
    }

    // 2. Cek Demo Class
    const codeCount = await AccessCodeModel.countDocuments();
    if (codeCount === 0) {
      // Migrasikan dari lokal jika ada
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
        console.log(`[DATABASE] 📁 Berhasil memigrasi ${codeKeys.length} folder kelas lokal ke MongoDB!`);
      } else {
        await AccessCodeModel.create({
          code: 'KELAS-32-DEMO',
          name: 'Kelas Presentasi TI (32 Siswa)',
          quota: 32,
          usedCount: 0,
          createdAt: new Date(),
          students: []
        });
        console.log('[DATABASE] 📁 Folder kelas KELAS-32-DEMO dibuat di MongoDB Atlas!');
      }
    }

    // 3. Migrasi User Lokal jika MongoDB masih kosong
    const userCount = await UserModel.countDocuments();
    if (userCount <= 1) { // Hanya ada admin
      const localUsers = localLoadUsers();
      for (const k of Object.keys(localUsers)) {
        if (k.toLowerCase() === 'trickster') continue;
        const u = localUsers[k];
        await UserModel.create({
          usernameKey: u.username.toLowerCase(),
          username: u.username,
          salt: u.salt,
          hash: u.hash,
          role: u.role || 'student',
          classCode: u.classCode || null,
          createdAt: u.createdAt ? new Date(u.createdAt) : new Date()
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

// Get user by username
async function getUser(username) {
  const cleanKey = (username || '').trim().toLowerCase();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await UserModel.findOne({ usernameKey: cleanKey });
      if (!doc) return null;
      return {
        usernameKey: doc.usernameKey,
        username: doc.username,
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

// Create new student or user
async function createUser(userData) {
  const cleanKey = userData.username.trim().toLowerCase();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await UserModel.create({
        usernameKey: cleanKey,
        username: userData.username,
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
  // Simpan juga di lokal sebagai cadangan
  const users = localLoadUsers();
  users[cleanKey] = {
    username: userData.username,
    salt: userData.salt,
    hash: userData.hash,
    role: userData.role || 'student',
    classCode: userData.classCode || null,
    createdAt: userData.createdAt || new Date().toISOString()
  };
  localSaveUsers(users);
  return users[cleanKey];
}

// Get all users (as key-value map for compatibility)
async function getAllUsers() {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await UserModel.find({}).lean();
      const map = {};
      docs.forEach(d => {
        map[d.usernameKey] = {
          username: d.username,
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

// Get access code by code string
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

// Get all access codes list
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

// Create new access code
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

// Add student to access code and increment usedCount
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

// Delete access code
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

// Record activity log for admin monitoring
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
    } catch (e) {
      // ignore
    }
  }
  // Local fallback log
  localSaveLog({
    ...entry,
    timestamp: entry.timestamp.toISOString()
  });
}

// Get activity logs (recent entries)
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

// Return DB connection health status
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
  createUser,
  getAllUsers,
  getAccessCode,
  getAllAccessCodes,
  saveAccessCode,
  addStudentToCode,
  deleteAccessCode,
  recordActivityLog,
  getActivityLogs,
  getDbStatus,
  hashPassword,
  localResetToAdminOnly
};
