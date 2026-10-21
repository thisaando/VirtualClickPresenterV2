# 🎯 VirtualClicker

> **Web-Based Presentation Controller with Adaptive Virtual Pointer & Multi-User Classroom Admin System**  
> Mengubah smartphone biasa menjadi laser pointer dan remote slide tanpa install aplikasi native (.exe / .apk) & tanpa dongle USB fisik.  
> **Creator:** © 21/10/2026 - Siddiq Wijaya

---

## 📋 Fitur Utama

1. **100% Zero-Install:** Cukup buka browser di laptop dan scan QR Code di smartphone.
2. **Keamanan Anti-Hijacking & Anti-Brute Force:**
   - Token rahasia per sesi ruangan.
   - Sesi otomatis **DIKUNCI (`🔒`)** setelah remote smartphone terhubung sehingga tidak dapat dibajak peserta lain.
   - Proteksi rate limiting & blokir otomatis jika ada tebakan kode salah berulang.
3. **Sistem Akun & Dashboard Admin Kelas:**
   - **Admin Tunggal:** Username `TRICKSTER` | Password `tahunbaru2025`.
   - **Generator Kode Akses Kelas:** Admin dapat membuat kode pendaftaran berkuota (misal kuota 32 siswa). Siswa tidak bisa mendaftar tanpa kode yang dibuat admin.
   - **Folder Database Siswa:** Setiap kode menjadi folder database untuk melihat daftar akun siswa yang mendaftar dan memantau sisa kuota.
   - **Live Monitoring Real-Time:** Admin dapat memantau status online/offline siswa dan melihat langsung apa yang sedang dipresentasikan siswanya (nomor slide, judul PDF / Google Slides, status remote HP).
4. **Adaptive Dual-Mode Pointer:**
   - **Mode A (Air Pointer / Gyroscope):** Mengayunkan HP di udara layaknya remote presenter fisik (menggunakan koordinat sensor moncong atas HP).
   - **Mode B (Virtual Trackpad):** Fallback presisi tinggi menggunakan usapan jempol untuk smartphone tanpa sensor gyroscope.
5. **Dukungan Berbagai Materi Presentasi:**
   - **File PDF Presentasi:** Drag & drop PDF langsung ke browser dengan rendering High-DPI crystal-clear.
   - **Google Slides / Google Drive:** Cukup tempel link presentasi.
   - **PowerPoint (.exe):** Terintegrasi dengan OS Native Keyboard Bridge (otomatis menekan tombol panah keyboard saat remote HP dipencet).
6. **Zen Mode (Layar Bersih):**
   - Menghilangkan tampilan website, navbar, dan kontrol saat presentasi dimulai agar layar laptop/proyektor bersih seutuhnya (tekan tombol `H` untuk memunculkan kembali).

---

## 🚀 Panduan Menjalankan Aplikasi (Local Run)

### Persyaratan:
- Komputer / Laptop dengan **Node.js** terpasang (versi 16 atau lebih baru). Unduh di [nodejs.org](https://nodejs.org) jika belum ada.

### Langkah-Langkah:
1. **Buka Terminal / PowerShell** di direktori proyek:
   ```powershell
   cd "d:\Project Web\VirtualClicker"
   ```

2. **Pasang Dependensi (hanya pertama kali):**
   ```bash
   npm install
   ```

3. **Jalankan Server:**
   ```bash
   npm start
   # atau
   node server.js
   ```

4. **Akses Aplikasi Melalui 1 Alamat Link Saja:**
   - Cukup buka 1 link website utama (misal: `http://localhost:3000` atau domain online Anda).
   - Pengunjung akan langsung disambut layar pemilihan mode:
     - 💻 **Host (Laptop User):** Masuk ke tampilan desktop proyektor / slide presentasi.
     - 📱 **Handphone User:** Masuk ke tampilan controller remote dan virtual laser pointer.
   - Terminal server:
     ```
     =======================================================
     🚀 VirtualClicker Server Running!
     💾 Database Mode   : Database File Lokal (JSON) / MongoDB Atlas Cloud
     🌐 1 Link Utama    : http://localhost:3000
     🖥️  Host (Laptop)  : http://localhost:3000/?role=host
     📱 Controller (HP) : http://192.168.x.x:3000/controller.html
     👑 Admin Dashboard : http://localhost:3000/admin.html
     =======================================================
     ```

---

## 💾 Integrasi Database Online Gratis (MongoDB Atlas M0)

Aplikasi VirtualClicker dilengkapi arsitektur **Hybrid Cloud Database**:
- **Offline / Default:** Menggunakan database file lokal (`users.json`, `access_codes.json`, `activity_logs.json`) tanpa perlu koneksi internet.
- **Online Cloud (Gratis Selamanya):** Terhubung ke **MongoDB Atlas (M0 Free Tier, 512MB)** tanpa perlu kartu kredit. Seluruh akun siswa, folder kelas, dan audit log presentasi tersimpan aman di cloud.

### Cara Menghubungkan ke MongoDB Atlas Gratis:
1. Buka [cloud.mongodb.com](https://cloud.mongodb.com) dan buat akun gratis.
2. Buat database cluster baru dengan memilih opsi **M0 Sandbox (Free)**.
3. Di tab **Security -> Database Access**, buat username & password database.
4. Di tab **Security -> Network Access**, klik **Add IP Address** -> pilih **Allow Access from Anywhere (0.0.0.0/0)**.
5. Klik **Connect** -> pilih **Drivers** -> Salin connection string yang diberikan.
6. Buat/buka file `.env` di folder proyek dan tempel connection string:
   ```env
   MONGODB_URI=mongodb+srv://admin:PASSWORD_ANDA@cluster0.xxx.mongodb.net/virtualclicker?retryWrites=true&w=majority
   ```
7. Jalankan server kembali (`npm start`). VirtualClicker akan otomatis mendeteksi MongoDB Atlas dan memigrasikan akun serta folder kelas Anda ke cloud!

---

## 👑 Panduan Penggunaan Akun & Panel Admin

1. **Masuk Sebagai Admin:**
   - Buka `http://localhost:3000`
   - Masukkan kredensial:
     - **Username:** `TRICKSTER`
     - **Password:** `tahunbaru2025`
   - Setelah masuk, klik tombol ungu **👑 Panel Admin** di pojok kiri atas untuk membuka dashboard administrator (`http://localhost:3000/admin.html`).

2. **Membuat Kode Akses Kelas untuk Siswa:**
   - Di dashboard admin, masukkan nama kelas (misal: `Kelas TI-A Presentasi`).
   - Tentukan kuota (misal: `32` siswa).
   - Kode unik akan digenerate otomatis (atau Anda dapat mengetik kode kustom).
   - Klik **"Buat Kode Akses"**.
   - Klik tombol **"Salin Kode"** dan bagikan kode tersebut ke siswa di kelas.

3. **Pendaftaran Siswa:**
   - Siswa membuka `http://localhost:3000` dan mengklik tab **"Daftar Akun"**.
   - Siswa memasukkan username, password mereka, dan **Kode Akses** yang diberikan admin.
   - Jika kuota 32 siswa sudah habis, sistem akan menolak pendaftaran tambahan.

4. **Memantau Folder Database & Siswa:**
   - Di panel admin, klik folder kelas yang dibuat untuk melihat daftar lengkap siswa yang telah mendaftar, waktu pendaftaran, dan sisa kuota yang tersedia.

5. **Live Monitoring Presentasi Siswa:**
   - Di bagian bawah dashboard admin terdapat tabel **"Live Activity Monitor"**.
   - Admin dapat melihat secara real-time:
     - Siapa siswa yang sedang login.
     - Status koneksi (Online / Offline).
     - Ruangan presentasi & status pairing HP (`Terkunci Aman 🔒`).
     - Mode materi yang sedang dibuka (`PDF`, `Google Slides`, atau slide bawaan).
     - Judul file materi yang sedang dipresentasikan.
     - Posisi halaman slide saat ini (contoh: `Slide 4 / 28`).

---

## 🌐 Menjalankan Melalui HTTPS untuk Sensor Gyroscope di Smartphone

Sensor Gyroscope (*DeviceOrientationEvent*) pada beberapa browser mobile (seperti Safari di iPhone) mewajibkan koneksi aman (HTTPS). Untuk menghubungkan HP melalui internet/HTTPS tanpa perlu router khusus:

Gunakan salah satu tool tunnel gratis berikut di terminal terpisah:
```bash
# Opsi 1: Menggunakan Cloudflare Tunnel (Disarankan)
npx cloudflared tunnel --url http://localhost:3000

# Opsi 2: Menggunakan Localtunnel
npx localtunnel --port 3000
```
Buka link HTTPS yang dihasilkan di laptop Anda, lalu scan QR Code menggunakan HP.

---

## 📤 Panduan Mengunggah ke Repositori GitHub

Berikut adalah langkah-langkah lengkap untuk mengunggah proyek ini ke repositori GitHub Anda agar bisa diakses, disimpan, dan dibagikan ke orang lain:

### Langkah 1: Buat Repositori Baru di GitHub
1. Buka [github.com](https://github.com) dan login ke akun GitHub Anda.
2. Klik tombol **"+"** di pojok kanan atas, lalu pilih **"New repository"**.
3. Beri nama repositori, contoh: `VirtualClicker`.
4. Pilih **Public** (atau **Private** sesuai keinginan).
5. **Jangan centang** "Add a README file" (karena kita sudah memiliki README di proyek ini).
6. Klik **"Create repository"**.
7. Salin URL repositori Anda (contoh: `https://github.com/USERNAME_ANDA/VirtualClicker.git`).

### Langkah 2: Inisialisasi Git dan Push dari Komputer Anda
Buka PowerShell atau Command Prompt di folder proyek `d:\Project Web\VirtualClicker`, lalu jalankan urutan perintah berikut:

```powershell
# 1. Masuk ke folder proyek
cd "d:\Project Web\VirtualClicker"

# 2. Inisialisasi git repository lokal
git init

# 3. Ubah nama branch utama menjadi main
git branch -M main

# 4. Tambahkan seluruh file proyek ke git staging (.gitignore otomatis mengecualikan node_modules)
git add .

# 5. Buat commit pertama
git commit -m "feat: inisialisasi VirtualClicker dengan sistem pointer adaptif, panel admin, kuota kelas, dan live monitoring"

# 6. Hubungkan git lokal dengan repository GitHub Anda
# (Ganti USERNAME_ANDA dan REPO_ANDA dengan link repository GitHub Anda)
git remote add origin https://github.com/USERNAME_ANDA/VirtualClicker.git

# 7. Unggah (push) seluruh kode ke GitHub
git push -u origin main
```

> **Tips Saat Melakukan Pembaruan (Update) di Kemudian Hari:**  
> Jika Anda melakukan perubahan kode di waktu berikutnya dan ingin memperbarui repository GitHub, cukup jalankan:
> ```powershell
> git add .
> git commit -m "update: penjelasan perubahan yang dibuat"
> git push
> ```

---

## ⌨️ Pintasan Keyboard di Layar Laptop (Host)

| Tombol | Fungsi |
| :--- | :--- |
| `Panah Kanan` / `Spasi` / `PageDown` | Slide Berikutnya |
| `Panah Kiri` / `PageUp` | Slide Sebelumnya |
| `B` | Blank Screen (Layar Hitam untuk sesi tanya jawab) |
| `F` | Fullscreen Layar Penuh |
| `H` | Toggle Zen Mode (Bersihkan / Munculkan Navigasi Website) |
| `Q` | Tampilkan / Sembunyikan Floating QR Code Pairing |
| `Esc` | Keluar dari Fullscreen / Layar Hitam |

---

## 📂 Struktur Berkas Proyek

```
VirtualClicker/
├── server.js              # Server Express, Socket.io, API Admin & Live Broadcasting
├── auth.js                # Sistem autentikasi, enkripsi PBKDF2, & manajemen kode kuota
├── users.json             # Basis data akun (Admin: TRICKSTER)
├── access_codes.json      # Basis data folder kode kelas & kuota
├── package.json           # Dependensi & konfigurasi npm
├── .gitignore             # Mengabaikan node_modules dan file temporary
├── PROPOSAL.md            # Proposal Lengkap Mini Project IT (UAS)
├── README.md              # Dokumentasi lengkap & panduan penggunaan
└── public/
    ├── index.html         # Layar Presentasi Utama Host
    ├── controller.html    # Antarmuka Pengendali Smartphone (Air Pointer & Trackpad)
    ├── admin.html         # Dashboard Panel Administrator Kelas
    ├── css/
    │   ├── host.css       # Styling presentasi & Zen Mode
    │   ├── controller.css # Styling mobile dark mode (100dvh safe-area)
    │   └── admin.css      # Styling dashboard admin & monitoring live
    └── js/
        ├── host.js        # Engine rendering laser High-DPI & slide presenter
        ├── controller.js  # Sensor Gyroscope, Virtual Trackpad, Haptic & Timer
        └── admin.js       # Manajemen kode kelas, quota tracking, & live stream
```
