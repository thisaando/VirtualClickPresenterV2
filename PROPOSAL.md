# PROPOSAL MINI PROJECT IT
## VIRTUALCLICKER: Web-Based Presentation Controller with Adaptive Virtual Pointer

---

### 1. Identitas & Gambaran Umum Proyek
* **Nama Proyek:** VirtualClicker
* **Kategori:** Web Application, Real-Time Networking (IoT/Software-Defined Peripheral), Human-Computer Interaction (HCI).
* **Target Pengguna:** Mahasiswa, dosen, pembicara seminar, dan profesional yang sering melakukan presentasi.
* **Deskripsi Singkat:** Aplikasi web pengendali presentasi nirkabel yang mengubah smartphone biasa menjadi laser pointer dan remote slide tanpa perlu memasang aplikasi native (`.exe` / `.apk`) dan tanpa perangkat keras tambahan (dongle USB). Dilengkapi sistem kontrol adaptif (*Air-Pointer via Gyroscope* dan *Virtual Touchpad*) sehingga dapat bekerja di 100% jenis smartphone.

---

### 2. Latar Belakang & Masalah Nyata
1. **Ketergantungan Hardware Tambahan:** Alat presenter clicker USB fisik harganya relatif mahal bagi mahasiswa (Rp100.000 – Rp400.000), mudah tertinggal, baterainya sering habis mendadak, atau dongle USB-nya hilang.
2. **Keterbatasan Laser Fisik di Layar Modern:** Sinar laser merah fisik konvensional hampir tidak terlihat di layar proyektor tipe TV LCD/LED modern yang banyak digunakan di ruang kelas saat ini.
3. **Kendala Aplikasi Remote Tradisional:** Aplikasi remote presentasi di Play Store mewajibkan instalasi server (`.exe`) di laptop serta konfigurasi IP/Bluetooth yang rumit. Hal ini tidak dapat dilakukan di laptop proyektor kampus yang hak aksesnya dikunci oleh administrator (*restricted admin*).
4. **Variasi Spesifikasi Smartphone Mahasiswa:** Tidak semua mahasiswa memiliki HP kelas menengah-atas yang dilengkapi sensor gyroscope fisik. Dibutuhkan solusi inklusif yang tetap dapat berjalan di HP kelas entry-level.

---

### 3. Riset Proyek Sejenis (Analisis Komparasi)

| Parameter | Hardware Presenter USB (cth: Logitech R400) | Mobile Remote Apps (cth: PPT Remote, Unified Remote) | VirtualClicker (Proyek Ini) |
| :--- | :--- | :--- | :--- |
| **Instalasi** | Butuh colok USB Receiver | Wajib install file `.exe` di laptop dan `.apk` di HP | **100% Zero-Install** (Cukup buka URL browser & scan QR) |
| **Kompatibilitas Layar** | Laser fisik buram di TV LCD/LED | Biasanya hanya ganti slide (tanpa laser) | **Titik laser digital tajam & glowing** di proyektor & TV LED |
| **Kemudahan Koneksi** | Pasang dongle fisik | Setup IP Address / Pairing Bluetooth manual | **Otomatis via WebSockets Room (Scan QR)** |
| **Dukungan Hardware HP**| Tidak relevan (alat terpisah) | Wajib instalasi OS & arsitektur tertentu | **Adaptif: Berjalan di 100% HP** (Touchpad / Gyro) |
| **Biaya** | Rp100.000 – Rp400.000 | Gratis / Berbayar (Freemium dengan iklan) | **Rp 0 (100% Gratis & Open-Web)** |

---

### 4. Nilai Kebaruan (Novelty)
1. **Zero-Install Web-to-Web Handshake:** Tidak ada instalasi software di kedua sisi. Laptop proyektor menampilkan QR Code unik, HP memindai dengan kamera bawaan, dan koneksi terjalin otomatis melalui ruangan privat (*WebSockets room*).
2. **Adaptive Dual-Mode Input (Graceful Degradation):**
   * **Mode A (Air Pointer):** Untuk smartphone yang memiliki sensor gyroscope, presenter dapat mengayunkan HP di udara seperti *magic wand* untuk mengarahkan titik laser digital dengan filter *smoothing*.
   * **Mode B (Virtual Trackpad):** Untuk smartphone yang tidak memiliki sensor gyroscope atau izin sensor dibatasi, layar HP otomatis menjadi bidang sentuh (*touchpad*) halus untuk menggeser laser dengan usapan jempol.
3. **Haptic & Visual Presentation Assistant:**
   * Getaran fisik singkat di HP (*vibration feedback*) saat slide berhasil berganti.
   * Timer hitung mundur durasi presentasi di layar HP yang berubah warna adaptif (Hijau $\to$ Kuning $\to$ Merah) dengan getaran peringatan pada 2 menit dan 0 menit tersisa.
   * Mode *Spotlight* dan efek *Ping / Ripple Highlight* untuk menarik fokus audiens ke poin penting.
4. **Universal Presentation Engine & OS Keyboard Bridge:**
   * **Dukungan Berkas PDF & Google Drive:** Terintegrasi langsung dengan engine Mozilla PDF.js (*drag-and-drop* berkas presentasi PDF dari hasil export PowerPoint/Canva) serta penyematan *Google Slides* dengan pointer menyala di atas slide.
   * **Native OS Keyboard Bridge:** Server Node.js di laptop dapat memancarkan sinyal keyboard sistem (`SendKeys {RIGHT}` / `{LEFT}`) ke aplikasi desktop yang sedang aktif, sehingga presenter tetap dapat menggunakan smartphone untuk mengontrol aplikasi desktop seperti **Microsoft PowerPoint (.exe)** atau **Adobe Acrobat** yang berjalan di luar browser!

---

### 5. Arsitektur Sistem & Alur Data

#### 5.1 Arsitektur Tingkat Tinggi (High-Level Architecture)
Sistem VirtualClicker dibangun atas arsitektur *Client-Server Full-Duplex Event-Driven*. Sistem terdiri dari tiga komponen utama:
1. **Host Display (Laptop Proyektor):** Bertindak sebagai kanvas presentasi utama, merender slide, mengelola state tampilan, dan menggambar titik laser digital pada lapisan *HTML5 Canvas overlay* di atas slide.
2. **Signaling & Relay Broker (Node.js & Socket.io Server):** Mengelola siklus hidup *room* dinamis, menghasilkan QR code, dan menjadi perantara transmisi data latensi rendah antara HP dan Laptop.
3. **Mobile Controller (Smartphone):** Antarmuka web ramah jempol (*thumb-ergonomic dark mode*) yang mengonversi input sensor inersia (*DeviceOrientation*) atau event sentuh (*TouchEvents*) menjadi koordinat relatif ternormalisasi.

```mermaid
flowchart TB
    subgraph ClientMobile["Smartphone Controller (Client A)"]
        UI["Mobile UI (Dark Mode)"]
        SensorEngine["Sensor Engine (DeviceOrientation API)"]
        TouchEngine["Virtual Trackpad (TouchEvents)"]
        HapticEngine["Haptic Engine (navigator.vibrate)"]
        TimerEngine["Presentation Timer Module"]
        SocketClientA["Socket.io Client"]
    end

    subgraph ServerBackend["Node.js & Express Server"]
        HTTPServer["Express Static & REST Server"]
        QRGen["QR Code Generator (toDataURL)"]
        RoomManager["Dynamic Room Manager (In-Memory Map)"]
        SocketServer["Socket.io WebSocket Engine"]
    end

    subgraph ClientHost["Host Display / Laptop (Client B)"]
        SlideDeck["HTML5 Slide Deck Engine"]
        CanvasOverlay["HTML5 Canvas 2D (Laser Overlay)"]
        LerpFilter["Smooth Lerp / EMA Filter (60 FPS)"]
        SocketClientB["Socket.io Client"]
    end

    %% Hubungan
    HTTPServer -->|1. Sajikan Web App| UI
    HTTPServer -->|1. Sajikan Slide Host| SlideDeck
    QRGen -->|Encode Host LAN IP & Room| ClientHost
    UI -.->|Scan QR Code| ServerBackend

    SensorEngine -->|Deviasi Beta/Gamma| SocketClientA
    TouchEngine -->|Delta X/Y Sentuh| SocketClientA

    SocketClientA <==>|WebSockets (Sub-50ms)| SocketServer
    SocketServer <==>|WebSockets (Sub-50ms)| SocketClientB

    SocketClientB -->|Target Normalisasi (x, y)| LerpFilter
    LerpFilter -->|Render Glow & Ripple| CanvasOverlay
    SocketClientB -->|Next / Prev / Blank| SlideDeck

    SlideDeck -->|Sinkronisasi Nomor Slide| SocketServer
    SocketServer -->|Status Feedback| HapticEngine
```

---

#### 5.2 Alur Data & Siklus Hidup Ruangan (Lifecycle & Data Flow)
Alur interaksi dari inisialisasi hingga presentasi berlangsung digambarkan dalam diagram sekuensial berikut:

```mermaid
sequenceDiagram
    autonumber
    actor Presenter as Presenter (Mahasiswa)
    participant Laptop as Laptop Host (Browser)
    participant Server as Node.js Server
    participant HP as Smartphone (Browser)

    Presenter->>Laptop: Buka http://localhost:3000
    Laptop->>Server: socket.emit('create_room')
    Server-->>Laptop: return { room: "VCLK", ip: "192.168.18.73" }
    Laptop->>Server: GET /api/qr?room=VCLK
    Server-->>Laptop: QR Code Data URL (http://192.168.18.73:3000/controller.html?room=VCLK)
    Laptop->>Laptop: Tampilkan QR Code di Layar

    Presenter->>HP: Pindai QR Code via Kamera HP
    HP->>Server: Buka URL Controller & socket.emit('join_room', { room: "VCLK" })
    Server->>Server: Validasi & Daftarkan HP ke Room "VCLK"
    Server-->>Laptop: socket.emit('controller_connected')
    Laptop->>Laptop: Sembunyikan QR Code & Ubah Status "Online"
    Server-->>HP: return { success: true }

    Note over HP,Laptop: Sesi Kontrol Presentasi Aktif

    alt Kontrol Slide (Next / Prev)
        Presenter->>HP: Tekan Tombol "Next Slide"
        HP->>HP: Trigger Haptic Feedback (vibrate 35ms)
        HP->>Server: socket.emit('slide_action', { action: 'next' })
        Server->>Laptop: socket.emit('slide_action', { action: 'next' })
        Laptop->>Laptop: Ganti Slide Aktif (CSS Transform 60fps)
    else Kontrol Laser Pointer (Air Pointer / Trackpad)
        Presenter->>HP: Gerakkan HP di Udara / Usap Trackpad
        HP->>HP: Hitung delta sudut / sentuh & normalisasi [0.0 - 1.0]
        HP->>Server: socket.volatile.emit('pointer_move', { x, y, active: true })
        Server->>Laptop: socket.volatile.emit('pointer_move', { x, y, active: true })
        Laptop->>Laptop: Smoothing Lerp (EMA) & Render Titik Glowing di Canvas
    else Sorotan Khusus (Ping / Ripple Effect)
        Presenter->>HP: Tekan "Ping" / Ketuk Trackpad 1x
        HP->>Server: socket.emit('pointer_click', { x, y })
        Server->>Laptop: socket.emit('pointer_click', { x, y })
        Laptop->>Laptop: Render Animasi Gelombang Melingkar (Ripple Rings)
    end
```

---

#### 5.3 Spesifikasi Protokol & Skema Payload Event WebSockets

| Nama Event | Arah Transmisi | Payload Contoh | Deskripsi |
| :--- | :--- | :--- | :--- |
| `create_room` | Host $\to$ Server | `callback(res)` | Host meminta alokasi 4-karakter kode ruangan unik. |
| `join_room` | HP $\to$ Server | `{ room: "VCLK" }` | HP meminta bergabung ke ruangan sesi host. |
| `controller_connected` | Server $\to$ Host | `{ controllerId: "..." }` | Server memberitahu Host bahwa HP telah terhubung. |
| `slide_action` | HP $\to$ Host | `{ action: "next" \| "prev" \| "blank" }` | Perintah navigasi pergantian slide atau layar hitam. |
| `pointer_move` | HP $\to$ Host | `{ x: 0.542, y: 0.318, active: true }` | Koordinat ternormalisasi ($0.0 \le x, y \le 1.0$) laser pointer. Dikirim dengan `socket.volatile` untuk mencegah lag antrean. |
| `pointer_toggle` | HP $\to$ Host | `{ active: true \| false }` | Mengaktifkan/menonaktifkan laser (mekanisme *hold-to-aim*). |
| `pointer_click` | HP $\to$ Host | `{ x: 0.5, y: 0.5 }` | Menimbulkan efek ripple highlight (ping visual). |
| `pointer_style` | HP $\to$ Host | `{ color: "#10b981", mode: "spotlight" }` | Mengubah warna laser atau mengaktifkan mode sorotan panggung (*spotlight*). |
| `sync_slide` | Host $\to$ HP | `{ current: 2, total: 7 }` | Sinkronisasi nomor slide aktif ke layar HP. |

---

#### 5.4 Formulasi Matematis & Algoritma Adaptive Pointer

##### 1. Algoritma Mode A (Air Pointer via DeviceOrientation)
Sensor smartphone membaca rotasi Euler tiga sumbu: $\alpha$ (yaw), $\beta$ (pitch), dan $\gamma$ (roll). Untuk keperluan pointer 2D:
* Sumbu Horizontal $X$ dipetakan dari sudut Roll ($\gamma \in [-90^\circ, 90^\circ]$).
* Sumbu Vertikal $Y$ dipetakan dari sudut Pitch ($\beta \in [-180^\circ, 180^\circ]$).

**Langkah Kalibrasi Nol (*Recenter Baseline*):**
Saat presenter menekan tombol *Recenter* atau memulai penekanan tombol laser, sudut saat itu disimpan sebagai titik acuan tengah:
$$\beta_0 = \beta_{current}, \quad \gamma_0 = \gamma_{current}$$

**Deviasi Sudut & Deadzone Filtering:**
Untuk meredam mikrogemetar (*physiological tremor*) tangan manusia:
$$\Delta \gamma = \gamma - \gamma_0, \quad \Delta \beta = \beta - \beta_0$$
$$\Delta \gamma_{filtered} = \begin{cases} 0, & \text{jika } |\Delta \gamma| < \epsilon \\ \Delta \gamma, & \text{lainnya} \end{cases} \quad (\text{dengan } \epsilon = 0.35^\circ)$$

**Normalisasi Koordinat Kartesian:**
Dengan rentang ayunan tangan nyaman $\theta_{span} = 45^\circ$ dan faktor sensitivitas $S \approx 2.4$:
$$X_{raw} = 0.5 + \frac{\Delta \gamma_{filtered} \cdot S}{\theta_{span}}$$
$$Y_{raw} = 0.5 + \frac{\Delta \beta_{filtered} \cdot S}{\theta_{span}}$$
$$X_{target} = \text{clamp}(X_{raw}, 0.01, 0.99), \quad Y_{target} = \text{clamp}(Y_{raw}, 0.01, 0.99)$$

##### 2. Host-Side Smoothing Engine (Exponential Moving Average / Lerp)
Untuk menghasilkan pergerakan laser pointer yang setara dengan laser fisik pada frekuensi 60 FPS tanpa efek *jitter*:
$$X_{curr}(t) = X_{curr}(t-1) + \alpha \cdot \left(X_{target}(t) - X_{curr}(t-1)\right)$$
$$Y_{curr}(t) = Y_{curr}(t-1) + \alpha \cdot \left(Y_{target}(t) - Y_{curr}(t-1)\right)$$
Nilai $\alpha = 0.32$ memberikan kompromi optimal antara respon seketika (*near-zero latency*) dan kelembutan visual pergerakan (*silkiness*).

##### 3. Algoritma Mode B (Virtual Trackpad Fallback)
Pada smartphone yang tidak memiliki sensor gyroscope atau izin sensor dibatasi:
1. Membaca koordinat piksel sentuhan jari $P_t = (x_t, y_t)$ dari event `touchstart` dan `touchmove`.
2. Menghitung perpindahan delta relatif:
   $$\Delta x = (x_t - x_{t-1}) \cdot k_{sens}, \quad \Delta y = (y_t - y_{t-1}) \cdot k_{sens}$$
3. Memperbarui posisi koordinat global pointer secara inkremental:
   $$X_{new} = \text{clamp}(X_{prev} + \Delta x, 0.01, 0.99)$$
   $$Y_{new} = \text{clamp}(Y_{prev} + \Delta y, 0.01, 0.99)$$
4. Ketukan cepat (*tap* dengan durasi $< 180\text{ ms}$) otomatis memicu event `pointer_click` (*Ping Highlight*).

---

### 6. Spesifikasi Teknologi (Tech Stack)
* **Frontend Host (Laptop):** HTML5, Vanilla CSS3 (Glassmorphism & Flexbox/Grid), HTML5 Canvas 2D API (render glowing laser & spotlight), Socket.io Client.
* **Frontend Controller (HP):** HTML5 Mobile-first, Vanilla JavaScript (DeviceOrientation API, Touch Events, `navigator.vibrate`), Socket.io Client.
* **Backend Server:** Node.js, Express.js, Socket.io (mendukung multi-ruangan instan), QRCode library.
* **Protokol:** WebSockets (Dupleks penuh dengan latensi sub-50ms).
* **Deployment/Testing:** Localhost + Auto-detected LAN IP / Ngrok / Cloudflare Tunnel (HTTPS untuk pengujian sensor smartphone).

---

### 7. Rencana Tahapan Pengerjaan
* **Minggu 1 (Fondasi & Komunikasi):** Inisialisasi arsitektur Node.js, konfigurasi Socket.io room privat, deteksi adapter jaringan lokal otomatis, dan halaman Host dengan QR Code dinamis.
* **Minggu 2 (Fitur Remote & Sensor):** Integrasi pembacaan sudut `DeviceOrientationEvent`, kalibrasi recenter, pembuatan fallback Virtual Trackpad, dan smoothing canvas 60 FPS.
* **Minggu 3 (Penyempurnaan & Demo):** Integrasi getaran haptic feedback, smart countdown timer, spotlight mode, pengujian lintas perangkat (Android & iOS), serta penyusunan laporan akhir UAS.

---

### 8. Skenario Demonstrasi Pengujian Saat UAS
1. Mahasiswa membuka halaman Host di laptop proyektor penguji (`http://localhost:3000`). Layar langsung menampilkan slide pembuka dan kartu QR Code di pojok kanan bawah.
2. Mahasiswa memindai QR Code tersebut menggunakan kamera smartphone pribadi (terkoneksi ke Wi-Fi yang sama).
3. Seketika status di laptop berubah hijau (*Online*), QR Code otomatis terminimalisasi, dan layar HP membuka panel kendali.
4. Mahasiswa berdiri di depan kelas, menghadap dosen/audiens (menjauhi meja laptop):
   * **Demo Laser (Mode A):** Menahan tombol *"Tahan Untuk Mengarahkan"*; titik laser merah *glowing* bergerak di layar mengikuti gestur ayunan tangan mahasiswa di udara.
   * **Demo Spotlight & Ping:** Mengaktifkan mode *Spotlight* untuk menggelapkan layar kecuali area penting, serta menekan *Ping* untuk memunculkan efek gelombang visual melingkar.
   * **Demo Fallback Trackpad (Mode B):** Menggeser tab ke *Virtual Trackpad*, lalu menggeser laser dengan usapan jempol di layar HP untuk menunjukkan inklusivitas sistem bagi smartphone tanpa gyroscope.
   * **Demo Kontrol Slide & Haptic:** Menekan tombol *Next* di HP; slide di laptop berganti seketika dengan transisi mulus diiringi getaran konfirmasi di tangan presenter.
   * **Demo Timer Asisten:** Memperlihatkan hitung mundur durasi ujian yang berubah warna (Hijau $\to$ Kuning $\to$ Merah) dengan getaran peringatan sisa waktu.
