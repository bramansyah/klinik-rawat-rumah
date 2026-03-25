/* ============================================================
   SERVER.JS - Backend Klinik Rawat di Rumah
   Node.js + Express + SQLite (sql.js — pure JavaScript, no native compile)

   Struktur:
   1. Setup & Konfigurasi
   2. Inisialisasi Database SQLite
   3. Middleware
   4. Helper Functions
   5. API Routes - Autentikasi
   6. API Routes - Pasien (CRUD)
   7. API Routes - Kunjungan / Riwayat
   8. API Routes - Dashboard & Statistik
   9. API Routes - Export
   10. Validasi
   11. Start Server
   ============================================================ */

const express = require('express');
const initSqlJs = require('sql.js');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// ============================================================
// 1. SETUP & KONFIGURASI
// ============================================================

const app = express();
const PORT = process.env.PORT || 3000;

// Path file database SQLite
const DB_PATH = path.join(__dirname, 'klinik.db');

// Kredensial login (hardcoded)
const AUTH = { username: 'admin', password: 'admin123' };

// Database instance (diisi saat init)
let db = null;

// ============================================================
// 2. INISIALISASI DATABASE
// ============================================================

/**
 * Inisialisasi sql.js dan buka/buat database
 * sql.js = SQLite di-compile ke WebAssembly, murni JavaScript
 * Tidak butuh Python, node-gyp, atau native compilation
 */
async function initDatabase() {
    const SQL = await initSqlJs();

    // Cek apakah file database sudah ada
    if (fs.existsSync(DB_PATH)) {
        const fileBuffer = fs.readFileSync(DB_PATH);
        db = new SQL.Database(fileBuffer);
        console.log('✅ Database dimuat dari:', DB_PATH);
    } else {
        db = new SQL.Database();
        console.log('✅ Database baru dibuat');
    }

    // Buat tabel jika belum ada
    db.run(`
        CREATE TABLE IF NOT EXISTS patients (
            id TEXT PRIMARY KEY,
            nama_lengkap TEXT NOT NULL,
            umur INTEGER NOT NULL,
            jenis_kelamin TEXT NOT NULL,
            nomor_hp TEXT NOT NULL,
            alamat TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'aktif',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS visits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_id TEXT NOT NULL,
            tanggal_kunjungan TEXT NOT NULL,
            keluhan TEXT NOT NULL,
            diagnosa TEXT NOT NULL,
            tindakan TEXT NOT NULL,
            obat TEXT DEFAULT '',
            catatan TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'aktif',
            created_at TEXT NOT NULL,
            FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
        )
    `);

    // Buat index jika belum ada
    db.run('CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patient_id)');
    db.run('CREATE INDEX IF NOT EXISTS idx_visits_tanggal ON visits(tanggal_kunjungan)');
    db.run('CREATE INDEX IF NOT EXISTS idx_patients_status ON patients(status)');

    saveDatabase();
    console.log('✅ Tabel & index siap');
}

/**
 * Simpan database ke file disk
 * sql.js bekerja di memori, jadi perlu di-flush ke disk secara manual
 */
function saveDatabase() {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
}

/**
 * Helper untuk query SELECT (return array of objects)
 */
function queryAll(sql, params = []) {
    const stmt = db.prepare(sql);
    stmt.bind(params);

    const results = [];
    while (stmt.step()) {
        results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
}

/**
 * Helper untuk query SELECT satu baris
 */
function queryOne(sql, params = []) {
    const results = queryAll(sql, params);
    return results.length > 0 ? results[0] : null;
}

/**
 * Helper untuk INSERT/UPDATE/DELETE
 */
function execute(sql, params = []) {
    db.run(sql, params);
    saveDatabase(); // Auto-save ke disk setiap ada perubahan
}

// ============================================================
// 3. MIDDLEWARE
// ============================================================

app.use(cors());
app.use(express.json());

// Serve file statis (index.html, style.css, script.js)
app.use(express.static(__dirname));

// Logging
app.use((req, res, next) => {
    if (req.path.startsWith('/api')) {
        console.log(`[${new Date().toLocaleTimeString('id-ID')}] ${req.method} ${req.path}`);
    }
    next();
});

// ============================================================
// 4. HELPER: GENERATE ID PASIEN
// ============================================================

function generatePatientId() {
    const now = new Date();
    const dateStr = now.getFullYear().toString() +
        String(now.getMonth() + 1).padStart(2, '0') +
        String(now.getDate()).padStart(2, '0');

    const prefix = `KRR-${dateStr}-`;

    // Cari counter tertinggi hari ini
    const row = queryOne(
        `SELECT id FROM patients WHERE id LIKE ? ORDER BY id DESC LIMIT 1`,
        [prefix + '%']
    );

    let counter = 1;
    if (row) {
        const lastNum = parseInt(row.id.split('-')[2], 10);
        if (!isNaN(lastNum)) counter = lastNum + 1;
    }

    return prefix + String(counter).padStart(4, '0');
}

function getNow() {
    return new Date().toISOString().replace('T', ' ').split('.')[0];
}

// ============================================================
// 5. API ROUTES - AUTENTIKASI
// ============================================================

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    if (username === AUTH.username && password === AUTH.password) {
        res.json({ success: true, user: username });
    } else {
        res.status(401).json({ success: false, message: 'Username atau password salah!' });
    }
});

// ============================================================
// 6. API ROUTES - PASIEN (CRUD)
// ============================================================

/**
 * GET /api/patients — Daftar pasien + kunjungan terakhir
 * Query: ?search=&status=&dateFrom=&dateTo=
 */
app.get('/api/patients', (req, res) => {
    try {
        const { search, status, dateFrom, dateTo } = req.query;

        // Ambil semua pasien
        let patients = queryAll(`
            SELECT p.*,
                (SELECT COUNT(*) FROM visits WHERE patient_id = p.id) AS total_visits
            FROM patients p
            ORDER BY p.created_at DESC
        `);

        // Untuk setiap pasien, ambil kunjungan terakhir
        patients = patients.map(p => {
            const lastVisit = queryOne(
                `SELECT * FROM visits WHERE patient_id = ? ORDER BY tanggal_kunjungan DESC, created_at DESC LIMIT 1`,
                [p.id]
            );
            return {
                ...p,
                last_visit_date: lastVisit ? lastVisit.tanggal_kunjungan : null,
                last_keluhan: lastVisit ? lastVisit.keluhan : null,
                last_diagnosa: lastVisit ? lastVisit.diagnosa : null,
                last_tindakan: lastVisit ? lastVisit.tindakan : null,
                last_obat: lastVisit ? lastVisit.obat : null,
                last_catatan: lastVisit ? lastVisit.catatan : null,
                last_visit_status: lastVisit ? lastVisit.status : null
            };
        });

        // Filter pencarian
        if (search) {
            const s = search.toLowerCase();
            patients = patients.filter(p =>
                (p.nama_lengkap && p.nama_lengkap.toLowerCase().includes(s)) ||
                (p.last_keluhan && p.last_keluhan.toLowerCase().includes(s))
            );
        }

        // Filter status
        if (status) {
            patients = patients.filter(p => p.status === status);
        }

        // Filter tanggal
        if (dateFrom) {
            patients = patients.filter(p => p.last_visit_date && p.last_visit_date >= dateFrom);
        }
        if (dateTo) {
            patients = patients.filter(p => p.last_visit_date && p.last_visit_date <= dateTo);
        }

        res.json(patients);
    } catch (err) {
        console.error('Error GET /api/patients:', err.message);
        res.status(500).json({ error: err.message });
    }
});

/**
 * GET /api/patients/:id — Detail pasien + semua riwayat
 */
app.get('/api/patients/:id', (req, res) => {
    try {
        const patient = queryOne('SELECT * FROM patients WHERE id = ?', [req.params.id]);
        if (!patient) return res.status(404).json({ error: 'Pasien tidak ditemukan' });

        const visits = queryAll(
            'SELECT * FROM visits WHERE patient_id = ? ORDER BY tanggal_kunjungan DESC, created_at DESC',
            [req.params.id]
        );

        res.json({ ...patient, riwayat: visits });
    } catch (err) {
        console.error('Error GET /api/patients/:id:', err.message);
        res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/patients — Tambah pasien baru + kunjungan pertama
 */
app.post('/api/patients', (req, res) => {
    try {
        const { namaLengkap, umur, jenisKelamin, nomorHP, alamat,
                tanggalKunjungan, keluhan, diagnosa, tindakan, obat, catatan, status } = req.body;

        // Validasi
        const errors = validatePatientData(req.body);
        if (errors.length > 0) {
            return res.status(400).json({ error: errors.join(', ') });
        }

        const id = generatePatientId();
        const now = getNow();

        // Insert pasien
        execute(
            `INSERT INTO patients (id, nama_lengkap, umur, jenis_kelamin, nomor_hp, alamat, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, namaLengkap.trim(), umur, jenisKelamin, nomorHP.trim(), alamat.trim(), status || 'aktif', now, now]
        );

        // Insert kunjungan pertama
        execute(
            `INSERT INTO visits (patient_id, tanggal_kunjungan, keluhan, diagnosa, tindakan, obat, catatan, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, tanggalKunjungan, keluhan.trim(), diagnosa.trim(), tindakan.trim(), (obat || '').trim(), (catatan || '').trim(), status || 'aktif', now]
        );

        const newPatient = queryOne('SELECT * FROM patients WHERE id = ?', [id]);
        console.log(`✅ Pasien baru: ${id} - ${namaLengkap}`);
        res.status(201).json(newPatient);
    } catch (err) {
        console.error('Error POST /api/patients:', err.message);
        res.status(500).json({ error: err.message });
    }
});

/**
 * PUT /api/patients/:id — Update data pasien + kunjungan terakhir
 */
app.put('/api/patients/:id', (req, res) => {
    try {
        const patient = queryOne('SELECT * FROM patients WHERE id = ?', [req.params.id]);
        if (!patient) return res.status(404).json({ error: 'Pasien tidak ditemukan' });

        const { namaLengkap, umur, jenisKelamin, nomorHP, alamat, status,
                tanggalKunjungan, keluhan, diagnosa, tindakan, obat, catatan } = req.body;

        const now = getNow();

        // Update pasien
        execute(
            `UPDATE patients SET nama_lengkap=?, umur=?, jenis_kelamin=?, nomor_hp=?, alamat=?, status=?, updated_at=? WHERE id=?`,
            [namaLengkap.trim(), umur, jenisKelamin, nomorHP.trim(), alamat.trim(), status || 'aktif', now, req.params.id]
        );

        // Update kunjungan terakhir jika ada data kunjungan
        if (tanggalKunjungan && keluhan && diagnosa && tindakan) {
            const lastVisit = queryOne(
                'SELECT id FROM visits WHERE patient_id = ? ORDER BY tanggal_kunjungan DESC, created_at DESC LIMIT 1',
                [req.params.id]
            );

            if (lastVisit) {
                execute(
                    `UPDATE visits SET tanggal_kunjungan=?, keluhan=?, diagnosa=?, tindakan=?, obat=?, catatan=?, status=? WHERE id=?`,
                    [tanggalKunjungan, keluhan.trim(), diagnosa.trim(), tindakan.trim(), (obat || '').trim(), (catatan || '').trim(), status || 'aktif', lastVisit.id]
                );
            }
        }

        const updated = queryOne('SELECT * FROM patients WHERE id = ?', [req.params.id]);
        console.log(`✏️ Pasien diupdate: ${req.params.id}`);
        res.json(updated);
    } catch (err) {
        console.error('Error PUT /api/patients/:id:', err.message);
        res.status(500).json({ error: err.message });
    }
});

/**
 * DELETE /api/patients/:id — Hapus pasien + semua riwayat
 */
app.delete('/api/patients/:id', (req, res) => {
    try {
        const patient = queryOne('SELECT * FROM patients WHERE id = ?', [req.params.id]);
        if (!patient) return res.status(404).json({ error: 'Pasien tidak ditemukan' });

        // Hapus semua kunjungan terkait
        execute('DELETE FROM visits WHERE patient_id = ?', [req.params.id]);
        // Hapus pasien
        execute('DELETE FROM patients WHERE id = ?', [req.params.id]);

        console.log(`🗑 Pasien dihapus: ${req.params.id} - ${patient.nama_lengkap}`);
        res.json({ success: true, message: 'Pasien berhasil dihapus' });
    } catch (err) {
        console.error('Error DELETE /api/patients/:id:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// 7. API ROUTES - KUNJUNGAN / RIWAYAT
// ============================================================

/**
 * POST /api/patients/:id/visits — Tambah kunjungan baru
 */
app.post('/api/patients/:id/visits', (req, res) => {
    try {
        const patient = queryOne('SELECT * FROM patients WHERE id = ?', [req.params.id]);
        if (!patient) return res.status(404).json({ error: 'Pasien tidak ditemukan' });

        const { tanggalKunjungan, keluhan, diagnosa, tindakan, obat, catatan, status } = req.body;

        if (!tanggalKunjungan || !keluhan || !diagnosa || !tindakan) {
            return res.status(400).json({ error: 'Field wajib belum diisi' });
        }

        const now = getNow();

        execute(
            `INSERT INTO visits (patient_id, tanggal_kunjungan, keluhan, diagnosa, tindakan, obat, catatan, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.params.id, tanggalKunjungan, keluhan.trim(), diagnosa.trim(), tindakan.trim(), (obat || '').trim(), (catatan || '').trim(), status || 'aktif', now]
        );

        // Update status pasien
        execute(
            'UPDATE patients SET status=?, updated_at=? WHERE id=?',
            [status || 'aktif', now, req.params.id]
        );

        console.log(`📅 Kunjungan baru untuk: ${req.params.id}`);
        res.status(201).json({ success: true });
    } catch (err) {
        console.error('Error POST visits:', err.message);
        res.status(500).json({ error: err.message });
    }
});

/**
 * DELETE /api/visits/:visitId — Hapus satu kunjungan
 */
app.delete('/api/visits/:visitId', (req, res) => {
    try {
        const visit = queryOne('SELECT * FROM visits WHERE id = ?', [parseInt(req.params.visitId)]);
        if (!visit) return res.status(404).json({ error: 'Kunjungan tidak ditemukan' });

        execute('DELETE FROM visits WHERE id = ?', [parseInt(req.params.visitId)]);
        console.log(`🗑 Kunjungan dihapus: #${req.params.visitId}`);
        res.json({ success: true });
    } catch (err) {
        console.error('Error DELETE visit:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// 8. API ROUTES - DASHBOARD
// ============================================================

app.get('/api/dashboard', (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];

        const total = queryOne('SELECT COUNT(*) AS c FROM patients').c;
        const aktif = queryOne("SELECT COUNT(*) AS c FROM patients WHERE status = 'aktif'").c;
        const selesai = queryOne("SELECT COUNT(*) AS c FROM patients WHERE status = 'selesai'").c;
        const hariIni = queryOne(
            'SELECT COUNT(DISTINCT patient_id) AS c FROM visits WHERE tanggal_kunjungan = ?',
            [today]
        ).c;

        // 5 pasien terbaru
        let recent = queryAll(`SELECT * FROM patients ORDER BY created_at DESC LIMIT 5`);
        recent = recent.map(p => {
            const lastVisit = queryOne(
                'SELECT * FROM visits WHERE patient_id = ? ORDER BY tanggal_kunjungan DESC, created_at DESC LIMIT 1',
                [p.id]
            );
            return {
                ...p,
                last_visit_date: lastVisit ? lastVisit.tanggal_kunjungan : null,
                last_keluhan: lastVisit ? lastVisit.keluhan : null,
                last_visit_status: lastVisit ? lastVisit.status : null
            };
        });

        res.json({ total, aktif, selesai, hariIni, recent });
    } catch (err) {
        console.error('Error GET /api/dashboard:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// 9. API ROUTES - EXPORT
// ============================================================

app.get('/api/export', (req, res) => {
    try {
        const patients = queryAll(`SELECT * FROM patients ORDER BY created_at DESC`);

        const result = patients.map(p => {
            const visits = queryAll(
                'SELECT * FROM visits WHERE patient_id = ? ORDER BY tanggal_kunjungan DESC, created_at DESC',
                [p.id]
            );
            return { ...p, riwayat: visits };
        });

        res.json(result);
    } catch (err) {
        console.error('Error GET /api/export:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ============================================================
// 10. VALIDASI
// ============================================================

function validatePatientData(data) {
    const errors = [];
    if (!data.namaLengkap || data.namaLengkap.trim().length < 3) errors.push('Nama minimal 3 karakter');
    if (data.umur === undefined || data.umur < 0 || data.umur > 150) errors.push('Umur harus 0-150');
    if (!['Laki-laki', 'Perempuan'].includes(data.jenisKelamin)) errors.push('Jenis kelamin tidak valid');
    if (!data.nomorHP || !/^08[0-9]{8,13}$/.test(data.nomorHP.trim())) errors.push('Format HP: 08xxxxxxxxxx');
    if (!data.alamat || !data.alamat.trim()) errors.push('Alamat wajib');
    if (!data.tanggalKunjungan) errors.push('Tanggal wajib');
    if (!data.keluhan || !data.keluhan.trim()) errors.push('Keluhan wajib');
    if (!data.diagnosa || !data.diagnosa.trim()) errors.push('Diagnosa wajib');
    if (!data.tindakan || !data.tindakan.trim()) errors.push('Tindakan wajib');
    return errors;
}

// ============================================================
// 11. START SERVER
// ============================================================

// Fallback: serve index.html
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Init database lalu start server
initDatabase().then(() => {
    app.listen(PORT, () => {
        console.log('');
        console.log('╔══════════════════════════════════════════════╗');
        console.log('║   Klinik Rawat di Rumah - Server Started     ║');
        console.log('╠══════════════════════════════════════════════╣');
        console.log(`║   🌐 http://localhost:${PORT}                   ║`);
        console.log('║   📁 Database: klinik.db (SQLite)            ║');
        console.log('║   🔑 Login: admin / admin123                 ║');
        console.log('╚══════════════════════════════════════════════╝');
        console.log('');
    });
}).catch(err => {
    console.error('❌ Gagal inisialisasi database:', err.message);
    process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Menyimpan & menutup database...');
    if (db) {
        saveDatabase();
        db.close();
    }
    process.exit(0);
});
