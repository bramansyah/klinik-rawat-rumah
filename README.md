# 🏥 Klinik Rawat di Rumah — Sistem Manajemen Data Pasien

Aplikasi web sistem manajemen data pasien untuk klinik rawat di rumah. Dibangun dengan **HTML, CSS, JavaScript** untuk frontend dan **Node.js + Express + SQLite** untuk backend.

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

---

## 📋 Fitur Lengkap

| Fitur | Deskripsi |
|-------|-----------|
| 🔐 **Login** | Autentikasi sederhana (username & password) |
| 📊 **Dashboard** | Statistik total pasien, aktif, selesai, kunjungan hari ini |
| ➕ **Tambah Pasien** | Form input lengkap dengan validasi |
| ✏️ **Edit Pasien** | Edit via modal popup tanpa reload halaman |
| 🗑 **Hapus Pasien** | Hapus dengan dialog konfirmasi |
| 🔍 **Pencarian Real-time** | Cari berdasarkan nama atau keluhan |
| 📅 **Filter** | Filter berdasarkan status (aktif/selesai) dan rentang tanggal |
| 📋 **Riwayat Kunjungan** | Catat dan lihat semua riwayat kunjungan per pasien |
| 📥 **Export Excel** | Export data ke file .xlsx dengan 6 sheet terstruktur |
| 🌙 **Dark Mode** | Toggle tema gelap/terang |
| 📱 **Responsive** | Tampilan optimal di desktop dan mobile |
| 💾 **Database SQLite** | Data tersimpan permanen di file `klinik.db` |

### Data yang Dicatat
- Nama lengkap, umur, jenis kelamin, alamat, nomor HP
- Tanggal kunjungan, keluhan, diagnosa, tindakan/perawatan
- Obat yang diberikan, catatan tambahan
- Status pasien (aktif/selesai)
- ID pasien otomatis (format: `KRR-YYYYMMDD-XXXX`)

### Export Excel (6 Sheet)
1. **Data Pasien** — Seluruh data lengkap
2. **Riwayat Kunjungan** — Semua kunjungan dari semua pasien
3. **Rekap Bulanan** — Statistik per bulan (gender, umur, status)
4. **Rekap Tahunan** — Statistik per tahun
5. **Rekap Umur** — Distribusi kelompok umur
6. **Gender per Bulan** — Perbandingan L/P per bulan

---

## 🚀 Cara Penggunaan

### Prasyarat
- **Node.js** versi 18 atau lebih baru — [Download Node.js](https://nodejs.org/)
- **Git** (opsional, untuk clone) — [Download Git](https://git-scm.com/)

### 1. Clone Repository

```bash
git clone https://github.com/USERNAME/klinik-rawat-rumah.git
cd klinik-rawat-rumah
```

### 2. Install Dependencies

```bash
npm install
```

Ini akan menginstall 3 package:
- `express` — Web server
- `sql.js` — SQLite database (pure JavaScript, tanpa perlu compile)
- `cors` — Cross-Origin Resource Sharing

### 3. Jalankan Server

```bash
node server.js
```

Akan muncul:
```
╔══════════════════════════════════════════════╗
║   Klinik Rawat di Rumah - Server Started     ║
╠══════════════════════════════════════════════╣
║   🌐 http://localhost:3000                   ║
║   📁 Database: klinik.db (SQLite)            ║
║   🔑 Login: admin / admin123                 ║
╚══════════════════════════════════════════════╝
```

### 4. Buka di Browser

Buka **http://localhost:3000** di browser.

### 5. Login

| Field | Nilai |
|-------|-------|
| Username | `admin` |
| Password | `admin123` |

---

## 📂 Struktur File

```
klinik-rawat-rumah/
├── index.html       # Halaman utama (HTML)
├── style.css        # Styling (CSS)
├── script.js        # Logika frontend (JavaScript)
├── server.js        # Backend API (Node.js + Express)
├── package.json     # Dependencies
├── klinik.db        # Database SQLite (auto-generated)
├── .gitignore       # File yang diabaikan Git
└── README.md        # Dokumentasi ini
```

---

## 🗄 Struktur Database

### Tabel `patients`
| Kolom | Tipe | Keterangan |
|-------|------|-----------|
| id | TEXT | Primary key, format KRR-YYYYMMDD-XXXX |
| nama_lengkap | TEXT | Nama lengkap pasien |
| umur | INTEGER | Umur dalam tahun |
| jenis_kelamin | TEXT | Laki-laki / Perempuan |
| nomor_hp | TEXT | Format 08xxxxxxxxxx |
| alamat | TEXT | Alamat lengkap |
| status | TEXT | aktif / selesai |
| created_at | TEXT | Tanggal dibuat |
| updated_at | TEXT | Tanggal terakhir diupdate |

### Tabel `visits`
| Kolom | Tipe | Keterangan |
|-------|------|-----------|
| id | INTEGER | Auto-increment |
| patient_id | TEXT | Foreign key ke patients |
| tanggal_kunjungan | TEXT | Tanggal kunjungan |
| keluhan | TEXT | Keluhan pasien |
| diagnosa | TEXT | Hasil diagnosa |
| tindakan | TEXT | Tindakan/perawatan |
| obat | TEXT | Obat yang diberikan |
| catatan | TEXT | Catatan tambahan |
| status | TEXT | aktif / selesai |
| created_at | TEXT | Tanggal kunjungan dicatat |

---

## 🔌 API Endpoints

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| POST | `/api/login` | Login autentikasi |
| GET | `/api/dashboard` | Data statistik dashboard |
| GET | `/api/patients` | Daftar semua pasien (+ filter) |
| GET | `/api/patients/:id` | Detail pasien + riwayat |
| POST | `/api/patients` | Tambah pasien baru |
| PUT | `/api/patients/:id` | Update data pasien |
| DELETE | `/api/patients/:id` | Hapus pasien |
| POST | `/api/patients/:id/visits` | Tambah kunjungan baru |
| DELETE | `/api/visits/:visitId` | Hapus satu kunjungan |
| GET | `/api/export` | Data lengkap untuk export |

**Query Parameters untuk GET `/api/patients`:**
- `search` — Cari nama atau keluhan
- `status` — Filter: `aktif` atau `selesai`
- `dateFrom` — Filter tanggal mulai (YYYY-MM-DD)
- `dateTo` — Filter tanggal sampai (YYYY-MM-DD)

---

## 🌐 Cara Deploy / Mengoperasikan di Server

### Opsi 1: Jalankan di Komputer Lokal (LAN)

Jika ingin diakses dari perangkat lain dalam satu jaringan WiFi/LAN:

```bash
node server.js
```

Cari IP komputer Anda:
```bash
# Windows
ipconfig

# Mac/Linux
ifconfig
```

Buka dari perangkat lain: `http://192.168.x.x:3000`

### Opsi 2: Deploy ke VPS (Virtual Private Server)

1. **Sewa VPS** (contoh: DigitalOcean, Vultr, Linode — mulai Rp 50rb/bulan)

2. **Install Node.js di server:**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

3. **Upload file ke server:**
   ```bash
   scp -r ./* user@ip-server:/var/www/klinik/
   ```

4. **Install & jalankan:**
   ```bash
   cd /var/www/klinik
   npm install
   node server.js
   ```

5. **Jalankan permanen dengan PM2:**
   ```bash
   npm install -g pm2
   pm2 start server.js --name "klinik"
   pm2 save
   pm2 startup
   ```

6. **Setup Nginx (opsional, untuk domain):**
   ```nginx
   server {
       listen 80;
       server_name klinik.domainanda.com;

       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
       }
   }
   ```

### Opsi 3: Deploy ke Railway (Gratis/Murah, Paling Mudah)

1. Push kode ke GitHub
2. Buka [railway.app](https://railway.app/)
3. Klik **"New Project"** → **"Deploy from GitHub Repo"**
4. Pilih repository ini
5. Railway akan otomatis mendeteksi Node.js dan menjalankan `npm start`
6. Selesai! Dapat URL publik otomatis

### Opsi 3: Deploy ke Render.com (Gratis)

1. Push kode ke GitHub
2. Buka [render.com](https://render.com/)
3. Klik **"New Web Service"** → sambungkan GitHub
4. Pilih repository, set:
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
5. Klik Deploy

---

## ⚙️ Konfigurasi

### Ganti Port
Edit di `server.js` atau set environment variable:
```bash
PORT=8080 node server.js
```

### Ganti Username & Password
Edit di `server.js` baris:
```javascript
const AUTH = { username: 'admin', password: 'admin123' };
```

---

## 🛠 Teknologi

| Layer | Teknologi |
|-------|-----------|
| Frontend | HTML5, CSS3 (Flexbox/Grid), Vanilla JavaScript |
| Backend | Node.js, Express.js |
| Database | SQLite (via sql.js — pure WebAssembly) |
| Export | SheetJS (xlsx) — CDN |
| Font | Google Fonts (Inter) |

---

## 📝 Lisensi

MIT License — bebas digunakan, dimodifikasi, dan didistribusikan.
