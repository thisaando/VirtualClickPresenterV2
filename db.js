require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
if (!globalThis.crypto && crypto.webcrypto) {
  globalThis.crypto = crypto.webcrypto;
}
const bcrypt = require('bcryptjs');

const USERS_FILE = path.join(__dirname, 'users.json');
const CODES_FILE = path.join(__dirname, 'access_codes.json');
const LOGS_FILE = path.join(__dirname, 'activity_logs.json');
const ASSIGNMENTS_FILE = path.join(__dirname, 'assignments.json');
const ROOMS_FILE = path.join(__dirname, 'rooms.json');
const QUIZZES_FILE = path.join(__dirname, 'quizzes.json');
const ATTENDANCE_FILE = path.join(__dirname, 'attendance.json');
const QUESTIONS_FILE = path.join(__dirname, 'questions.json');
const CERTIFICATES_FILE = path.join(__dirname, 'certificates.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Legacy PBKDF2 Password Hashing (kept for backward compatibility)
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
}

// Bcrypt Password Hashing (Campus RBAC Standard)
async function bcryptHashPassword(password) {
  const saltRounds = 10;
  return await bcrypt.hash(String(password), saltRounds);
}

function bcryptHashPasswordSync(password) {
  return bcrypt.hashSync(String(password), 10);
}

// Verify password supporting both bcrypt passwordHash & legacy PBKDF2 salt/hash
async function verifyUserPassword(plainPassword, user) {
  if (!user || !plainPassword) return false;
  if (user.passwordHash) {
    return await bcrypt.compare(String(plainPassword), user.passwordHash);
  }
  if (user.salt && user.hash) {
    return hashPassword(plainPassword, user.salt) === user.hash;
  }
  return false;
}

function normalizeRole(role) {
  const r = (role || 'mahasiswa').toString().trim().toLowerCase();
  if (r === 'student') return 'mahasiswa';
  if (['admin', 'dosen', 'mahasiswa'].includes(r)) return r;
  return 'mahasiswa';
}

// Global DB Connection State
const dbState = {
  mode: 'local', // 'mongodb' | 'local'
  isConnected: false,
  mongoUri: process.env.MONGODB_URI || '',
  errorMessage: null
};

// ==========================================
// MONGOOSE SCHEMAS & MODELS (RELATIONAL RBAC)
// ==========================================
const UserSchema = new mongoose.Schema({
  usernameKey: { type: String, required: true, unique: true }, // lowercase
  username: { type: String, required: true },
  fullName: { type: String, default: '' },
  email: { type: String, default: null },
  emailKey: { type: String, default: null },
  nimOrNidn: { type: String, default: null },
  resetCode: { type: String, default: null },
  resetCodeExpires: { type: Date, default: null },
  passwordHash: { type: String, default: null }, // bcrypt
  salt: { type: String, default: null },         // legacy PBKDF2 fallback
  hash: { type: String, default: null },         // legacy PBKDF2 fallback
  role: { type: String, enum: ['admin', 'dosen', 'mahasiswa', 'student'], default: 'mahasiswa' },
  classCode: { type: String, default: null },
  avatarUrl: { type: String, default: null },
  isActive: { type: Boolean, default: true },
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

const RoomSchema = new mongoose.Schema({
  roomId: { type: String, required: true, unique: true },
  dosenId: { type: String, required: true, index: true }, // Links to User id / usernameKey
  dosenUsername: { type: String, required: true },
  dosenName: { type: String, default: '' },
  courseName: { type: String, required: true },
  className: { type: String, required: true },
  accessCode: { type: String, required: true, unique: true, uppercase: true },
  currentSlide: { type: Number, default: 1 },
  totalSlides: { type: Number, default: 1 },
  activeFileId: { type: String, default: null },
  slideDurations: { type: mongoose.Schema.Types.Mixed, default: {} },
  lastSlideKey: { type: String, default: 'slide:1' },
  lastSlideStartedAt: { type: Date, default: Date.now },
  annotations: { type: mongoose.Schema.Types.Mixed, default: {} },
  isLocked: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  closedBy: { type: String, default: null }, // 'dosen' | 'admin' | null
  closedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});

const FileAssignmentSchema = new mongoose.Schema({
  fileId: { type: String, required: true, unique: true },
  roomId: { type: String, default: null, index: true }, // Relates to Room.roomId
  uploadedBy: { type: String, default: null },           // User id
  username: { type: String, required: true },
  uploaderRole: { type: String, default: 'mahasiswa' },
  category: { type: String, enum: ['materi', 'tugas'], default: 'tugas' },
  classCode: { type: String, default: null },
  originalName: { type: String, required: true },
  storedName: { type: String, required: true },
  filePath: { type: String, required: true },
  fileType: { type: String, default: 'pdf' }, // 'pdf' | 'pptx' | 'docx' | 'xlsx' | 'other'
  mimeType: { type: String, default: 'application/octet-stream' },
  fileSize: { type: Number, default: 0 },
  isDownloadableByMahasiswa: { type: Boolean, default: false },
  uploadedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true }
});

const QuizSchema = new mongoose.Schema({
  quizId: { type: String, required: true, unique: true },
  roomId: { type: String, required: true, index: true },
  createdBy: { type: String, required: true },
  question: { type: String, required: true },
  options: [{ type: String, required: true }],
  correctOptionIndex: { type: Number, default: null },
  isOpen: { type: Boolean, default: true },
  responses: [{
    mahasiswaId: { type: String, required: true },
    mahasiswaUsername: { type: String, required: true },
    fullName: { type: String, default: '' },
    selectedOptionIndex: { type: Number, required: true },
    isCorrect: { type: Boolean, default: false },
    answeredAt: { type: Date, default: Date.now }
  }],
  createdAt: { type: Date, default: Date.now }
});

const AttendanceSchema = new mongoose.Schema({
  roomId: { type: String, required: true, index: true },
  mahasiswaId: { type: String, required: true },
  mahasiswaUsername: { type: String, required: true },
  fullName: { type: String, default: '' },
  nimOrNidn: { type: String, default: null },
  joinedAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
  status: { type: String, enum: ['hadir', 'izin', 'keluar'], default: 'hadir' }
});
AttendanceSchema.index({ roomId: 1, mahasiswaId: 1 }, { unique: true });

const QuestionSchema = new mongoose.Schema({
  questionId: { type: String, required: true, unique: true },
  roomId: { type: String, required: true, index: true },
  mahasiswaId: { type: String, required: true },
  mahasiswaUsername: { type: String, required: true },
  fullName: { type: String, default: '' },
  text: { type: String, required: true },
  status: { type: String, enum: ['pending', 'approved', 'answered', 'dismissed'], default: 'approved' },
  createdAt: { type: Date, default: Date.now }
});

const CertificateSchema = new mongoose.Schema({
  certificateId: { type: String, required: true, unique: true },
  verificationCode: { type: String, required: true, unique: true, uppercase: true, index: true },
  roomId: { type: String, required: true, index: true },
  mahasiswaId: { type: String, required: true, index: true },
  mahasiswaUsername: { type: String, required: true },
  studentName: { type: String, default: '' },
  nimOrNidn: { type: String, default: null },
  courseName: { type: String, required: true },
  className: { type: String, required: true },
  dosenName: { type: String, default: '' },
  accessCode: { type: String, default: '' },
  joinedAt: { type: Date, default: null },
  quizzesAnswered: { type: Number, default: 0 },
  quizzesCorrect: { type: Number, default: 0 },
  quizScorePercent: { type: Number, default: null },
  issuedAt: { type: Date, default: Date.now }
});
CertificateSchema.index({ roomId: 1, mahasiswaId: 1 }, { unique: true });

const ActivityLogSchema = new mongoose.Schema({
  username: { type: String, required: true },
  classCode: { type: String, default: null },
  roomCode: { type: String, default: null },
  event: { type: String, default: 'info' },
  mode: { type: String, default: 'default' },
  materialTitle: { type: String, default: '' },
  currentSlide: { type: Number, default: 1 },
  totalSlides: { type: Number, default: 1 },
  details: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now }
});

let UserModel = null;
let AccessCodeModel = null;
let RoomModel = null;
let FileAssignmentModel = null;
let QuizModel = null;
let AttendanceModel = null;
let QuestionModel = null;
let CertificateModel = null;
let ActivityLogModel = null;

function registerModel(name, schema) {
  return mongoose.models[name] || mongoose.model(name, schema);
}

UserModel = registerModel('User', UserSchema);
AccessCodeModel = registerModel('AccessCode', AccessCodeSchema);
RoomModel = registerModel('Room', RoomSchema);
FileAssignmentModel = registerModel('FileAssignment', FileAssignmentSchema);
QuizModel = registerModel('Quiz', QuizSchema);
AttendanceModel = registerModel('Attendance', AttendanceSchema);
QuestionModel = registerModel('Question', QuestionSchema);
CertificateModel = registerModel('Certificate', CertificateSchema);
ActivityLogModel = registerModel('ActivityLog', ActivityLogSchema);

// ==========================================
// LOCAL JSON HELPERS (FALLBACK)
// ==========================================
function readJsonSafe(filePath, fallbackValue) {
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(fallbackValue, null, 2));
    return JSON.parse(JSON.stringify(fallbackValue));
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.error(`Error reading ${path.basename(filePath)}:`, err.message);
    return JSON.parse(JSON.stringify(fallbackValue));
  }
}

function writeJsonSafe(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function localLoadUsers() {
  if (!fs.existsSync(USERS_FILE)) {
    localResetToAdminOnly();
  }
  return readJsonSafe(USERS_FILE, {});
}
function localSaveUsers(users) { writeJsonSafe(USERS_FILE, users); }
function localLoadCodes() { return readJsonSafe(CODES_FILE, {}); }
function localSaveCodes(codes) { writeJsonSafe(CODES_FILE, codes); }
function localLoadLogs() { return readJsonSafe(LOGS_FILE, []); }
function localSaveLog(logEntry) {
  try {
    const logs = localLoadLogs();
    logs.unshift(logEntry);
    if (logs.length > 200) logs.pop();
    writeJsonSafe(LOGS_FILE, logs);
  } catch (err) {
    console.warn('Error saving local log:', err.message);
  }
}
function localLoadAssignments() { return readJsonSafe(ASSIGNMENTS_FILE, []); }
function localSaveAssignments(list) { writeJsonSafe(ASSIGNMENTS_FILE, list); }
function localLoadRooms() { return readJsonSafe(ROOMS_FILE, []); }
function localSaveRooms(list) { writeJsonSafe(ROOMS_FILE, list); }
function localLoadQuizzes() { return readJsonSafe(QUIZZES_FILE, []); }
function localSaveQuizzes(list) { writeJsonSafe(QUIZZES_FILE, list); }
function localLoadAttendance() { return readJsonSafe(ATTENDANCE_FILE, []); }
function localSaveAttendance(list) { writeJsonSafe(ATTENDANCE_FILE, list); }
function localLoadQuestions() { return readJsonSafe(QUESTIONS_FILE, []); }
function localSaveQuestions(list) { writeJsonSafe(QUESTIONS_FILE, list); }
function localLoadCertificates() { return readJsonSafe(CERTIFICATES_FILE, []); }
function localSaveCertificates(list) { writeJsonSafe(CERTIFICATES_FILE, list); }

function formatUserObject(raw, fallbackKey = '') {
  if (!raw) return null;
  const cleanKey = (raw.usernameKey || raw.username || fallbackKey || '').trim().toLowerCase();
  const id = raw._id ? raw._id.toString() : (raw.id || cleanKey);
  return {
    id,
    usernameKey: cleanKey,
    username: raw.username,
    fullName: raw.fullName || raw.username,
    email: raw.email || null,
    emailKey: raw.emailKey || (raw.email ? raw.email.toLowerCase() : null),
    nimOrNidn: raw.nimOrNidn || null,
    resetCode: raw.resetCode || null,
    resetCodeExpires: raw.resetCodeExpires || null,
    passwordHash: raw.passwordHash || null,
    salt: raw.salt || null,
    hash: raw.hash || null,
    role: normalizeRole(raw.role),
    classCode: raw.classCode || null,
    avatarUrl: raw.avatarUrl || null,
    isActive: raw.isActive !== false,
    createdAt: raw.createdAt instanceof Date ? raw.createdAt.toISOString() : (raw.createdAt || new Date().toISOString()),
    lastLogin: raw.lastLogin instanceof Date ? raw.lastLogin.toISOString() : (raw.lastLogin || null)
  };
}

function localResetToAdminOnly() {
  const adminPasswordHash = bcryptHashPasswordSync('Siddiq310808');
  const initialUsers = {
    admin: {
      id: 'admin',
      usernameKey: 'admin',
      username: 'ADMIN',
      fullName: 'Administrator Kampus',
      email: 'admin@virtualclicker.local',
      emailKey: 'admin@virtualclicker.local',
      passwordHash: adminPasswordHash,
      role: 'admin',
      classCode: null,
      isActive: true,
      createdAt: new Date().toISOString()
    }
  };
  localSaveUsers(initialUsers);

  const initialCodes = {
    'KELAS-32-DEMO': {
      code: 'KELAS-32-DEMO',
      name: 'Kelas Presentasi TI (32 Mahasiswa)',
      quota: 32,
      usedCount: 0,
      createdAt: new Date().toISOString(),
      students: []
    }
  };
  localSaveCodes(initialCodes);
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

      await seedAndMigrateToMongo();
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
  }

  if (!fs.existsSync(USERS_FILE)) {
    localResetToAdminOnly();
  }
  await cleanupExpiredFiles();
}

async function seedAndMigrateToMongo() {
  if (dbState.mode !== 'mongodb') return;

  try {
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

    const adminPasswordHash = await bcryptHashPassword('Siddiq310808');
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
        fullName: 'Administrator Kampus',
        email: 'admin@virtualclicker.local',
        emailKey: 'admin@virtualclicker.local',
        passwordHash: adminPasswordHash,
        role: 'admin',
        classCode: null,
        isActive: true,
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
            fullName: existingAdmin.fullName || 'Administrator Kampus',
            passwordHash: adminPasswordHash,
            role: 'admin',
            isActive: true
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
          name: 'Kelas Presentasi TI (32 Mahasiswa)',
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
// USER OPERATIONS
// ==========================================
async function getUser(usernameOrKey) {
  const cleanKey = (usernameOrKey || '').trim().toLowerCase();
  if (!cleanKey) return null;

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await UserModel.findOne({ usernameKey: cleanKey }).lean();
      if (doc) return formatUserObject(doc, cleanKey);
    } catch (e) {
      console.warn('MongoDB getUser error, fallback local:', e.message);
    }
  }
  const users = localLoadUsers();
  return users[cleanKey] ? formatUserObject(users[cleanKey], cleanKey) : null;
}

async function getUserById(userId) {
  if (!userId) return null;
  const cleanId = String(userId).trim();

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      if (mongoose.Types.ObjectId.isValid(cleanId)) {
        const doc = await UserModel.findById(cleanId).lean();
        if (doc) return formatUserObject(doc);
      }
      const docByKey = await UserModel.findOne({ usernameKey: cleanId.toLowerCase() }).lean();
      if (docByKey) return formatUserObject(docByKey);
    } catch (e) {
      console.warn('MongoDB getUserById error:', e.message);
    }
  }

  const users = localLoadUsers();
  const direct = users[cleanId.toLowerCase()];
  if (direct) return formatUserObject(direct, cleanId.toLowerCase());
  for (const k of Object.keys(users)) {
    if (users[k].id === cleanId) return formatUserObject(users[k], k);
  }
  return null;
}

async function getUserByEmail(email) {
  const cleanEmailKey = (email || '').trim().toLowerCase();
  if (!cleanEmailKey) return null;

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await UserModel.findOne({ emailKey: cleanEmailKey }).lean();
      if (doc) return formatUserObject(doc);
    } catch (e) {
      console.warn('MongoDB getUserByEmail error, fallback local:', e.message);
    }
  }

  const users = localLoadUsers();
  for (const k of Object.keys(users)) {
    const u = users[k];
    if (u.emailKey === cleanEmailKey || (u.email && u.email.trim().toLowerCase() === cleanEmailKey)) {
      return formatUserObject(u, k);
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
  const role = normalizeRole(userData.role || 'mahasiswa');
  let mongoId = null;

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const created = await UserModel.create({
        usernameKey: cleanKey,
        username: userData.username,
        fullName: userData.fullName || userData.username,
        email: cleanEmail || null,
        emailKey: cleanEmailKey || null,
        nimOrNidn: userData.nimOrNidn || null,
        passwordHash: userData.passwordHash || null,
        salt: userData.salt || null,
        hash: userData.hash || null,
        role,
        classCode: userData.classCode || null,
        isActive: userData.isActive !== false,
        createdAt: userData.createdAt ? new Date(userData.createdAt) : new Date()
      });
      mongoId = created._id.toString();
    } catch (e) {
      console.warn('MongoDB createUser error, fallback local:', e.message);
    }
  }

  const users = localLoadUsers();
  users[cleanKey] = {
    id: mongoId || cleanKey,
    usernameKey: cleanKey,
    username: userData.username,
    fullName: userData.fullName || userData.username,
    email: cleanEmail || null,
    emailKey: cleanEmailKey || null,
    nimOrNidn: userData.nimOrNidn || null,
    passwordHash: userData.passwordHash || null,
    salt: userData.salt || null,
    hash: userData.hash || null,
    role,
    classCode: userData.classCode || null,
    isActive: userData.isActive !== false,
    createdAt: userData.createdAt || new Date().toISOString(),
    lastLogin: null
  };
  localSaveUsers(users);
  return formatUserObject(users[cleanKey], cleanKey);
}

async function getAllUsers() {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await UserModel.find({}).lean();
      const map = {};
      docs.forEach(d => {
        map[d.usernameKey] = formatUserObject(d, d.usernameKey);
      });
      return map;
    } catch (e) {
      console.warn('MongoDB getAllUsers error, fallback local:', e.message);
    }
  }
  const local = localLoadUsers();
  const map = {};
  for (const k of Object.keys(local)) {
    map[k] = formatUserObject(local[k], k);
  }
  return map;
}

async function updateUserLastLogin(username) {
  const cleanKey = (username || '').trim().toLowerCase();
  const now = new Date();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await UserModel.updateOne({ usernameKey: cleanKey }, { $set: { lastLogin: now } });
    } catch (e) {}
  }
  const users = localLoadUsers();
  if (users[cleanKey]) {
    users[cleanKey].lastLogin = now.toISOString();
    localSaveUsers(users);
  }
}

async function updateUserAccount(identifier, updates = {}) {
  const existing = (await getUserById(identifier)) || (await getUser(identifier));
  if (!existing) return null;

  const cleanKey = existing.usernameKey;
  const setFields = {};
  if (typeof updates.fullName === 'string' && updates.fullName.trim()) {
    setFields.fullName = updates.fullName.trim();
  }
  if (typeof updates.email === 'string') {
    const cleanEmail = updates.email.trim();
    setFields.email = cleanEmail || null;
    setFields.emailKey = cleanEmail ? cleanEmail.toLowerCase() : null;
  }
  if (typeof updates.nimOrNidn === 'string') {
    setFields.nimOrNidn = updates.nimOrNidn.trim() || null;
  }
  if (typeof updates.role === 'string' && cleanKey !== 'admin') {
    setFields.role = normalizeRole(updates.role);
  }
  if (typeof updates.isActive === 'boolean' && cleanKey !== 'admin') {
    setFields.isActive = updates.isActive;
  }
  if (updates.classCode !== undefined) {
    setFields.classCode = updates.classCode ? String(updates.classCode).toUpperCase().trim() : null;
  }
  if (updates.avatarUrl !== undefined) {
    setFields.avatarUrl = updates.avatarUrl ? String(updates.avatarUrl) : null;
  }

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await UserModel.updateOne({ usernameKey: cleanKey }, { $set: setFields });
    } catch (e) {
      console.warn('MongoDB updateUserAccount error:', e.message);
    }
  }

  const users = localLoadUsers();
  if (users[cleanKey]) {
    users[cleanKey] = { ...users[cleanKey], ...setFields };
    localSaveUsers(users);
    return formatUserObject(users[cleanKey], cleanKey);
  }
  return await getUser(cleanKey);
}

// Edit / Reset password user menggunakan Bcrypt Hash (tidak pernah plain-text)
async function updateUserPassword(identifier, newPassword) {
  const existing = (await getUserById(identifier)) || (await getUser(identifier));
  if (!existing) return false;

  const cleanKey = existing.usernameKey;
  const newPasswordHash = await bcryptHashPassword(newPassword);

  let success = false;
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const res = await UserModel.updateOne(
        { usernameKey: cleanKey },
        { $set: { passwordHash: newPasswordHash, salt: null, hash: null } }
      );
      if (res.matchedCount > 0) success = true;
    } catch (e) {
      console.warn('MongoDB updateUserPassword error:', e.message);
    }
  }

  const users = localLoadUsers();
  if (users[cleanKey]) {
    users[cleanKey].passwordHash = newPasswordHash;
    users[cleanKey].salt = null;
    users[cleanKey].hash = null;
    localSaveUsers(users);
    success = true;
  }

  return success;
}

async function deleteUser(identifier) {
  const user = (await getUserById(identifier)) || (await getUser(identifier));
  if (!user) {
    return { success: false, message: 'Pengguna tidak ditemukan.' };
  }
  const cleanKey = user.usernameKey;
  if (cleanKey === 'admin') {
    return { success: false, message: 'Akun Administrator Utama (ADMIN) tidak dapat dihapus!' };
  }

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

  await deleteAllUserFiles(user.username);

  return { success: true, message: `Akun ${user.username} berhasil dihapus beserta seluruh filenya.` };
}

// ==========================================
// CAMPUS ROOMS (DOSEN ROOMS & ADMIN MONITOR)
// ==========================================
function formatRoomObject(doc) {
  if (!doc) return null;
  return {
    id: doc.roomId || (doc._id ? doc._id.toString() : ''),
    roomId: doc.roomId || (doc._id ? doc._id.toString() : ''),
    dosenId: doc.dosenId,
    dosenUsername: doc.dosenUsername,
    dosenName: doc.dosenName || doc.dosenUsername,
    courseName: doc.courseName,
    className: doc.className,
    accessCode: doc.accessCode,
    currentSlide: doc.currentSlide || 1,
    totalSlides: doc.totalSlides || 1,
    activeFileId: doc.activeFileId || null,
    slideDurations: (doc.slideDurations && typeof doc.slideDurations === 'object') ? doc.slideDurations : {},
    lastSlideKey: doc.lastSlideKey || `slide:${doc.currentSlide || 1}`,
    lastSlideStartedAt: doc.lastSlideStartedAt instanceof Date
      ? doc.lastSlideStartedAt.toISOString()
      : (doc.lastSlideStartedAt || null),
    annotations: (doc.annotations && typeof doc.annotations === 'object') ? doc.annotations : {},
    isLocked: !!doc.isLocked,
    isActive: doc.isActive !== false,
    closedBy: doc.closedBy || null,
    closedAt: doc.closedAt instanceof Date ? doc.closedAt.toISOString() : (doc.closedAt || null),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : (doc.createdAt || new Date().toISOString())
  };
}

async function createRoom(roomData) {
  const entry = {
    roomId: roomData.roomId || ('room_' + crypto.randomBytes(6).toString('hex')),
    dosenId: String(roomData.dosenId),
    dosenUsername: roomData.dosenUsername,
    dosenName: roomData.dosenName || roomData.dosenUsername,
    courseName: roomData.courseName,
    className: roomData.className,
    accessCode: String(roomData.accessCode).toUpperCase().trim(),
    currentSlide: 1,
    totalSlides: roomData.totalSlides || 1,
    activeFileId: null,
    slideDurations: {},
    lastSlideKey: 'slide:1',
    lastSlideStartedAt: new Date(),
    annotations: {},
    isLocked: false,
    isActive: true,
    closedBy: null,
    closedAt: null,
    createdAt: new Date()
  };

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await RoomModel.create(entry);
    } catch (e) {
      console.warn('MongoDB createRoom error:', e.message);
    }
  }

  const rooms = localLoadRooms();
  rooms.unshift({ ...entry, createdAt: entry.createdAt.toISOString() });
  localSaveRooms(rooms);
  return formatRoomObject(entry);
}

async function getRoomById(roomId) {
  const cleanId = String(roomId || '').trim();
  if (!cleanId) return null;

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      let doc = await RoomModel.findOne({ roomId: cleanId }).lean();
      if (!doc && mongoose.Types.ObjectId.isValid(cleanId)) {
        doc = await RoomModel.findById(cleanId).lean();
      }
      if (doc) return formatRoomObject(doc);
    } catch (e) {}
  }

  const rooms = localLoadRooms();
  const found = rooms.find(r => r.roomId === cleanId || r.accessCode === cleanId.toUpperCase());
  return formatRoomObject(found);
}

async function getRoomByCode(accessCode) {
  const code = String(accessCode || '').toUpperCase().trim();
  if (!code) return null;

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await RoomModel.findOne({ accessCode: code }).lean();
      if (doc) return formatRoomObject(doc);
    } catch (e) {}
  }

  const rooms = localLoadRooms();
  const found = rooms.find(r => r.accessCode === code);
  return formatRoomObject(found);
}

async function getRoomsByDosen(dosenId, dosenUsername) {
  const cleanId = String(dosenId || '');
  const cleanUser = String(dosenUsername || '').toLowerCase();

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await RoomModel.find({
        $or: [{ dosenId: cleanId }, { dosenUsername: { $regex: new RegExp(`^${cleanUser}$`, 'i') } }]
      }).sort({ createdAt: -1 }).lean();
      return docs.map(formatRoomObject);
    } catch (e) {}
  }

  const rooms = localLoadRooms();
  return rooms
    .filter(r => r.dosenId === cleanId || (r.dosenUsername || '').toLowerCase() === cleanUser)
    .map(formatRoomObject);
}

async function getAllRooms() {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await RoomModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map(formatRoomObject);
    } catch (e) {}
  }
  return localLoadRooms().map(formatRoomObject);
}

async function updateRoom(roomId, updates) {
  const cleanId = String(roomId || '').trim();
  if (!cleanId) return null;

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await RoomModel.updateOne({ roomId: cleanId }, { $set: updates });
    } catch (e) {}
  }

  const rooms = localLoadRooms();
  const idx = rooms.findIndex(r => r.roomId === cleanId);
  if (idx !== -1) {
    const serialized = { ...updates };
    if (serialized.closedAt instanceof Date) serialized.closedAt = serialized.closedAt.toISOString();
    rooms[idx] = { ...rooms[idx], ...serialized };
    localSaveRooms(rooms);
    return formatRoomObject(rooms[idx]);
  }
  return await getRoomById(cleanId);
}

// ==========================================
// FILE STORAGE (MATERI DOSEN & TUGAS MAHASISWA)
// ==========================================
function formatFileObject(d) {
  if (!d) return null;
  return {
    fileId: d.fileId,
    roomId: d.roomId || null,
    uploadedBy: d.uploadedBy || d.username,
    username: d.username,
    uploaderRole: normalizeRole(d.uploaderRole || 'mahasiswa'),
    category: d.category === 'materi' ? 'materi' : 'tugas',
    classCode: d.classCode || null,
    originalName: d.originalName,
    storedName: d.storedName,
    filePath: d.filePath,
    fileType: d.fileType || 'pdf',
    mimeType: d.mimeType || 'application/octet-stream',
    fileSize: d.fileSize || 0,
    isDownloadableByMahasiswa: !!d.isDownloadableByMahasiswa,
    uploadedAt: d.uploadedAt instanceof Date ? d.uploadedAt.toISOString() : (d.uploadedAt || new Date().toISOString()),
    expiresAt: d.expiresAt instanceof Date ? d.expiresAt.toISOString() : (d.expiresAt || new Date().toISOString())
  };
}

async function saveUserFile(fileData) {
  const cleanUsername = fileData.username.trim();
  const now = new Date();
  const ttlDays = fileData.category === 'materi' ? 30 : 3;
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);

  const entry = {
    fileId: fileData.fileId || ('file_' + crypto.randomBytes(8).toString('hex')),
    roomId: fileData.roomId || null,
    uploadedBy: fileData.uploadedBy || cleanUsername,
    username: cleanUsername,
    uploaderRole: normalizeRole(fileData.uploaderRole || 'mahasiswa'),
    category: fileData.category === 'materi' ? 'materi' : 'tugas',
    classCode: fileData.classCode || null,
    originalName: fileData.originalName,
    storedName: fileData.storedName,
    filePath: fileData.filePath,
    fileType: fileData.fileType || 'pdf',
    mimeType: fileData.mimeType || 'application/octet-stream',
    fileSize: fileData.fileSize || 0,
    isDownloadableByMahasiswa: !!fileData.isDownloadableByMahasiswa,
    uploadedAt: now,
    expiresAt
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

  return formatFileObject(entry);
}

async function getUserFiles(username) {
  const cleanUsername = (username || '').trim().toLowerCase();
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await FileAssignmentModel.find({
        username: { $regex: new RegExp(`^${cleanUsername}$`, 'i') }
      }).sort({ uploadedAt: -1 }).lean();
      return docs.map(formatFileObject);
    } catch (e) {}
  }

  const localList = localLoadAssignments();
  return localList.filter(f => f.username.toLowerCase() === cleanUsername).map(formatFileObject);
}

async function getFilesByRoom(roomId, category = null) {
  const query = { roomId: String(roomId) };
  if (category) query.category = category;

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await FileAssignmentModel.find(query).sort({ uploadedAt: -1 }).lean();
      return docs.map(formatFileObject);
    } catch (e) {}
  }

  const localList = localLoadAssignments();
  return localList
    .filter(f => f.roomId === String(roomId) && (!category || f.category === category))
    .map(formatFileObject);
}

async function getAllFiles() {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await FileAssignmentModel.find({}).sort({ uploadedAt: -1 }).lean();
      return docs.map(formatFileObject);
    } catch (e) {}
  }
  return localLoadAssignments().map(formatFileObject);
}

async function getFileById(fileId) {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await FileAssignmentModel.findOne({ fileId }).lean();
      if (doc) return formatFileObject(doc);
    } catch (e) {}
  }

  const localList = localLoadAssignments();
  const found = localList.find(f => f.fileId === fileId);
  return formatFileObject(found);
}

async function updateFileMeta(fileId, updates) {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await FileAssignmentModel.updateOne({ fileId }, { $set: updates });
    } catch (e) {}
  }

  const localList = localLoadAssignments();
  const idx = localList.findIndex(f => f.fileId === fileId);
  if (idx !== -1) {
    localList[idx] = { ...localList[idx], ...updates };
    localSaveAssignments(localList);
    return formatFileObject(localList[idx]);
  }
  return await getFileById(fileId);
}

async function deleteUserFile(fileId, username) {
  const file = await getFileById(fileId);
  if (!file) return false;

  if (username && username.toLowerCase() !== 'admin' && file.username.toLowerCase() !== username.toLowerCase()) {
    return false;
  }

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
    console.log(`[CLEANUP] 🧹 Berhasil membersihkan ${deletedCount} file yang telah melewati batas masa simpan!`);
  }

  return { deletedCount, deletedFiles };
}

// ==========================================
// QUIZZES & POLLING LIVE
// ==========================================
function formatQuizObject(q) {
  if (!q) return null;
  return {
    quizId: q.quizId,
    roomId: q.roomId,
    createdBy: q.createdBy,
    question: q.question,
    options: q.options || [],
    correctOptionIndex: typeof q.correctOptionIndex === 'number' ? q.correctOptionIndex : null,
    isOpen: q.isOpen !== false,
    responses: (q.responses || []).map(r => ({
      mahasiswaId: r.mahasiswaId,
      mahasiswaUsername: r.mahasiswaUsername,
      fullName: r.fullName || r.mahasiswaUsername,
      selectedOptionIndex: r.selectedOptionIndex,
      isCorrect: !!r.isCorrect,
      answeredAt: r.answeredAt instanceof Date ? r.answeredAt.toISOString() : r.answeredAt
    })),
    createdAt: q.createdAt instanceof Date ? q.createdAt.toISOString() : (q.createdAt || new Date().toISOString())
  };
}

async function createQuiz({ roomId, createdBy, question, options, correctOptionIndex }) {
  const entry = {
    quizId: 'quiz_' + crypto.randomBytes(6).toString('hex'),
    roomId: String(roomId),
    createdBy: String(createdBy),
    question: question.trim(),
    options: options.map(o => String(o).trim()).filter(Boolean),
    correctOptionIndex: (correctOptionIndex !== undefined && correctOptionIndex !== null && correctOptionIndex !== '') ? Number(correctOptionIndex) : null,
    isOpen: true,
    responses: [],
    createdAt: new Date()
  };

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await QuizModel.create(entry);
    } catch (e) {
      console.warn('MongoDB createQuiz error:', e.message);
    }
  }

  const list = localLoadQuizzes();
  list.unshift({ ...entry, createdAt: entry.createdAt.toISOString() });
  localSaveQuizzes(list);
  return formatQuizObject(entry);
}

async function getQuizzesByRoom(roomId) {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await QuizModel.find({ roomId: String(roomId) }).sort({ createdAt: -1 }).lean();
      return docs.map(formatQuizObject);
    } catch (e) {}
  }
  return localLoadQuizzes().filter(q => q.roomId === String(roomId)).map(formatQuizObject);
}

async function getQuizById(quizId) {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await QuizModel.findOne({ quizId }).lean();
      if (doc) return formatQuizObject(doc);
    } catch (e) {}
  }
  const found = localLoadQuizzes().find(q => q.quizId === quizId);
  return formatQuizObject(found);
}

async function submitQuizAnswer({ quizId, roomId, mahasiswaId, mahasiswaUsername, fullName, selectedOptionIndex }) {
  const quiz = await getQuizById(quizId);
  if (!quiz || quiz.roomId !== String(roomId)) {
    return { success: false, message: 'Kuis tidak ditemukan di room ini.' };
  }
  if (!quiz.isOpen) {
    return { success: false, message: 'Kuis sudah ditutup oleh Dosen.' };
  }

  const already = quiz.responses.some(r => r.mahasiswaId === String(mahasiswaId) || r.mahasiswaUsername.toLowerCase() === mahasiswaUsername.toLowerCase());
  if (already) {
    return { success: false, message: 'Anda sudah mengirimkan jawaban untuk kuis ini.' };
  }

  const idx = Number(selectedOptionIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= quiz.options.length) {
    return { success: false, message: 'Pilihan jawaban tidak valid.' };
  }

  const isCorrect = quiz.correctOptionIndex !== null && quiz.correctOptionIndex === idx;
  const respEntry = {
    mahasiswaId: String(mahasiswaId),
    mahasiswaUsername,
    fullName: fullName || mahasiswaUsername,
    selectedOptionIndex: idx,
    isCorrect,
    answeredAt: new Date()
  };

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await QuizModel.updateOne({ quizId }, { $push: { responses: respEntry } });
    } catch (e) {}
  }

  const list = localLoadQuizzes();
  const qIdx = list.findIndex(q => q.quizId === quizId);
  if (qIdx !== -1) {
    if (!list[qIdx].responses) list[qIdx].responses = [];
    list[qIdx].responses.push({ ...respEntry, answeredAt: respEntry.answeredAt.toISOString() });
    localSaveQuizzes(list);
  }

  return { success: true, isCorrect, quiz: await getQuizById(quizId) };
}

async function closeQuiz(quizId, roomId) {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await QuizModel.updateOne({ quizId, roomId: String(roomId) }, { $set: { isOpen: false } });
    } catch (e) {}
  }
  const list = localLoadQuizzes();
  const qIdx = list.findIndex(q => q.quizId === quizId && q.roomId === String(roomId));
  if (qIdx !== -1) {
    list[qIdx].isOpen = false;
    localSaveQuizzes(list);
    return formatQuizObject(list[qIdx]);
  }
  return await getQuizById(quizId);
}

// ==========================================
// ATTENDANCE (KEHADIRAN MAHASISWA)
// ==========================================
function formatAttendanceObject(a) {
  if (!a) return null;
  return {
    roomId: a.roomId,
    mahasiswaId: a.mahasiswaId,
    mahasiswaUsername: a.mahasiswaUsername,
    fullName: a.fullName || a.mahasiswaUsername,
    nimOrNidn: a.nimOrNidn || null,
    status: a.status || 'hadir',
    joinedAt: a.joinedAt instanceof Date ? a.joinedAt.toISOString() : (a.joinedAt || new Date().toISOString()),
    lastSeenAt: a.lastSeenAt instanceof Date ? a.lastSeenAt.toISOString() : (a.lastSeenAt || new Date().toISOString())
  };
}

async function upsertAttendance({ roomId, mahasiswaId, mahasiswaUsername, fullName, nimOrNidn }) {
  const cleanRoomId = String(roomId);
  const cleanMhsId = String(mahasiswaId);
  const now = new Date();

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await AttendanceModel.findOneAndUpdate(
        { roomId: cleanRoomId, mahasiswaId: cleanMhsId },
        {
          $set: {
            mahasiswaUsername,
            fullName: fullName || mahasiswaUsername,
            nimOrNidn: nimOrNidn || null,
            lastSeenAt: now,
            status: 'hadir'
          },
          $setOnInsert: { joinedAt: now }
        },
        { upsert: true, new: true }
      );
    } catch (e) {}
  }

  const list = localLoadAttendance();
  const idx = list.findIndex(a => a.roomId === cleanRoomId && (a.mahasiswaId === cleanMhsId || a.mahasiswaUsername.toLowerCase() === mahasiswaUsername.toLowerCase()));
  if (idx !== -1) {
    list[idx].lastSeenAt = now.toISOString();
    list[idx].status = 'hadir';
    list[idx].fullName = fullName || list[idx].fullName;
    list[idx].nimOrNidn = nimOrNidn || list[idx].nimOrNidn;
  } else {
    list.unshift({
      roomId: cleanRoomId,
      mahasiswaId: cleanMhsId,
      mahasiswaUsername,
      fullName: fullName || mahasiswaUsername,
      nimOrNidn: nimOrNidn || null,
      joinedAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
      status: 'hadir'
    });
  }
  localSaveAttendance(list);
  return await getAttendanceRecord(cleanRoomId, cleanMhsId);
}

async function getAttendanceRecord(roomId, mahasiswaId) {
  const cleanRoomId = String(roomId);
  const cleanMhsId = String(mahasiswaId);
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const doc = await AttendanceModel.findOne({ roomId: cleanRoomId, mahasiswaId: cleanMhsId }).lean();
      if (doc) return formatAttendanceObject(doc);
    } catch (e) {}
  }
  const found = localLoadAttendance().find(a => a.roomId === cleanRoomId && a.mahasiswaId === cleanMhsId);
  return formatAttendanceObject(found);
}

async function getAttendanceByRoom(roomId) {
  const cleanRoomId = String(roomId);
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await AttendanceModel.find({ roomId: cleanRoomId }).sort({ joinedAt: 1 }).lean();
      return docs.map(formatAttendanceObject);
    } catch (e) {}
  }
  return localLoadAttendance().filter(a => a.roomId === cleanRoomId).map(formatAttendanceObject);
}

async function getRoomsJoinedByMahasiswa(mahasiswaId) {
  const cleanMhsId = String(mahasiswaId);
  let records = [];
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await AttendanceModel.find({ mahasiswaId: cleanMhsId }).sort({ lastSeenAt: -1 }).lean();
      records = docs.map(formatAttendanceObject);
    } catch (e) {}
  } else {
    records = localLoadAttendance().filter(a => a.mahasiswaId === cleanMhsId).map(formatAttendanceObject);
  }
  const allRooms = await getAllRooms();
  const roomMap = new Map(allRooms.map(r => [r.roomId, r]));
  return records.map(att => ({
    attendance: att,
    room: roomMap.get(att.roomId) || null
  })).filter(item => item.room !== null);
}

// ==========================================
// Q&A PERTANYAAN KELAS (MODERASI DOSEN)
// ==========================================
async function createQuestion({ roomId, mahasiswaId, mahasiswaUsername, fullName, text }) {
  const entry = {
    questionId: 'q_' + crypto.randomBytes(6).toString('hex'),
    roomId: String(roomId),
    mahasiswaId: String(mahasiswaId),
    mahasiswaUsername,
    fullName: fullName || mahasiswaUsername,
    text: String(text).trim(),
    status: 'approved',
    createdAt: new Date()
  };

  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await QuestionModel.create(entry);
    } catch (e) {}
  }

  const list = localLoadQuestions();
  list.unshift({ ...entry, createdAt: entry.createdAt.toISOString() });
  localSaveQuestions(list);
  return { ...entry, createdAt: entry.createdAt.toISOString() };
}

async function getQuestionsByRoom(roomId) {
  const cleanRoomId = String(roomId);
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      const docs = await QuestionModel.find({ roomId: cleanRoomId, status: { $ne: 'dismissed' } }).sort({ createdAt: -1 }).lean();
      return docs.map(d => ({ ...d, createdAt: d.createdAt ? d.createdAt.toISOString() : new Date().toISOString() }));
    } catch (e) {}
  }
  return localLoadQuestions().filter(q => q.roomId === cleanRoomId && q.status !== 'dismissed');
}

async function updateQuestionStatus(questionId, roomId, status) {
  if (dbState.mode === 'mongodb' && dbState.isConnected) {
    try {
      await QuestionModel.updateOne({ questionId, roomId: String(roomId) }, { $set: { status } });
    } catch (e) {}
  }
  const list = localLoadQuestions();
  const idx = list.findIndex(q => q.questionId === questionId && q.roomId === String(roomId));
  if (idx !== -1) {
    list[idx].status = status;
    localSaveQuestions(list);
    return list[idx];
  }
  return null;
}

// ==========================================
// ACCESS CODES MANAGEMENT (LEGACY + CAMPUS)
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
    } catch (e) {}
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
    } catch (e) {}
  }
  return Object.values(localLoadCodes());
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
    } catch (e) {}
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
    } catch (e) {}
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
    } catch (e) {}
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
    } catch (e) {}
  }
  return localLoadLogs().slice(0, limit);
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
  normalizeRole,
  hashPassword,
  bcryptHashPassword,
  verifyUserPassword,
  getUser,
  getUserById,
  getUserByEmail,
  savePasswordResetCode,
  clearPasswordResetCode,
  createUser,
  getAllUsers,
  updateUserLastLogin,
  updateUserAccount,
  updateUserPassword,
  deleteUser,
  createRoom,
  getRoomById,
  getRoomByCode,
  getRoomsByDosen,
  getAllRooms,
  updateRoom,
  getAccessCode,
  getAllAccessCodes,
  saveAccessCode,
  addStudentToCode,
  deleteAccessCode,
  recordActivityLog,
  getActivityLogs,
  getDbStatus,
  localResetToAdminOnly,
  saveUserFile,
  getUserFiles,
  getFilesByRoom,
  getAllFiles,
  getFileById,
  updateFileMeta,
  deleteUserFile,
  cleanupExpiredFiles,
  createQuiz,
  getQuizzesByRoom,
  getQuizById,
  submitQuizAnswer,
  closeQuiz,
  upsertAttendance,
  getAttendanceRecord,
  getAttendanceByRoom,
  getRoomsJoinedByMahasiswa,
  createQuestion,
  getQuestionsByRoom,
  updateQuestionStatus,
  UPLOADS_DIR
};
