/* ============================================================
   SCRIPT.JS - Klinik Rawat di Rumah
   Sistem Manajemen Data Pasien (DATABASE MODE)

   Semua data tersimpan di SQLite melalui REST API.
   localStorage hanya untuk sesi login & preferensi dark mode.

   Struktur:
   1. Konfigurasi & Konstanta
   2. Utilitas (API helper, format, dll)
   3. Autentikasi (Login/Logout)
   4. Navigasi & UI
   5. CRUD Pasien (via API)
   6. Validasi Form
   7. Pencarian & Filter
   8. Riwayat Kunjungan (via API)
   9. Dashboard (via API)
   10. Export Excel
   11. Dark Mode
   12. Notifikasi (Toast)
   13. Dialog Konfirmasi
   14. Inisialisasi
   ============================================================ */

// ============================================================
// 1. KONFIGURASI & KONSTANTA
// ============================================================

/** Base URL API backend */
const API_BASE = '/api';

/** Key localStorage (hanya untuk sesi & preferensi, BUKAN data pasien) */
const STORAGE_KEYS = {
    AUTH: 'klinik_auth',
    DARK_MODE: 'klinik_dark_mode'
};

// ============================================================
// 2. UTILITAS
// ============================================================

/**
 * Helper untuk panggil API backend
 * @param {string} endpoint - Path API (contoh: '/patients')
 * @param {object} options - fetch options (method, body, dll)
 * @returns {Promise<any>} Response JSON
 */
async function api(endpoint, options = {}) {
    try {
        const config = {
            headers: { 'Content-Type': 'application/json' },
            ...options
        };
        if (config.body && typeof config.body === 'object') {
            config.body = JSON.stringify(config.body);
        }

        const res = await fetch(API_BASE + endpoint, config);
        const data = await res.json();

        if (!res.ok) {
            throw new Error(data.error || data.message || `HTTP ${res.status}`);
        }
        return data;
    } catch (err) {
        console.error(`API Error [${endpoint}]:`, err.message);
        throw err;
    }
}

/**
 * Format tanggal ke format Indonesia (dd/mm/yyyy)
 */
function formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });
}

/**
 * Format tanggal panjang (contoh: 25 Maret 2026)
 */
function formatDateLong(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

/** Escape HTML untuk mencegah XSS */
function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

/** Potong teks jika terlalu panjang */
function truncate(str, max = 40) {
    if (!str) return '-';
    return str.length > max ? str.substring(0, max) + '...' : str;
}

// ============================================================
// 3. AUTENTIKASI (LOGIN / LOGOUT)
// ============================================================

/**
 * Handle submit form login
 * Kirim ke API server untuk verifikasi
 */
async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('loginUser').value.trim();
    const password = document.getElementById('loginPass').value;
    const errorEl = document.getElementById('loginError');

    try {
        const result = await api('/login', {
            method: 'POST',
            body: { username, password }
        });

        if (result.success) {
            localStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify({
                loggedIn: true,
                user: result.user,
                time: new Date().toISOString()
            }));

            errorEl.style.display = 'none';
            document.getElementById('currentUser').textContent = result.user;
            showApp();
            showToast('Login berhasil! Selamat datang.', 'success');
        }
    } catch (err) {
        errorEl.style.display = 'block';
        showToast('Username atau password salah!', 'error');
    }
    return false;
}

/** Toggle tampilkan/sembunyikan password */
function togglePassword() {
    const input = document.getElementById('loginPass');
    const btn = document.querySelector('.toggle-pass');
    if (input.type === 'password') {
        input.type = 'text';
        btn.textContent = '🙈';
    } else {
        input.type = 'password';
        btn.textContent = '👁';
    }
}

/** Logout */
function handleLogout() {
    localStorage.removeItem(STORAGE_KEYS.AUTH);
    document.getElementById('mainApp').style.display = 'none';
    document.getElementById('loginPage').style.display = '';
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
    showToast('Berhasil logout.', 'info');
}

/** Tampilkan aplikasi utama */
function showApp() {
    document.getElementById('loginPage').style.display = 'none';
    document.getElementById('mainApp').style.display = '';
    navigateTo('dashboard');
}

/** Cek sesi login */
function checkAuth() {
    const auth = localStorage.getItem(STORAGE_KEYS.AUTH);
    if (auth) {
        const parsed = JSON.parse(auth);
        if (parsed.loggedIn) {
            document.getElementById('currentUser').textContent = parsed.user;
            showApp();
            return;
        }
    }
    document.getElementById('loginPage').style.display = '';
    document.getElementById('mainApp').style.display = 'none';
}

// ============================================================
// 4. NAVIGASI & UI
// ============================================================

function navigateTo(pageName) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

    const pageMap = {
        dashboard: 'pageDashboard',
        patients: 'pagePatients',
        add: 'pageAdd'
    };

    const pageEl = document.getElementById(pageMap[pageName]);
    if (pageEl) pageEl.classList.add('active');

    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.toggle('active', link.dataset.page === pageName);
    });

    document.getElementById('sidebar').classList.remove('open');

    if (pageName === 'dashboard') updateDashboard();
    if (pageName === 'patients') renderPatients();
    if (pageName === 'add') {
        resetForm();
        document.getElementById('formTitle').textContent = 'Tambah Pasien Baru';
        document.getElementById('btnSubmit').textContent = '💾 Simpan Data';
    }
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

// ============================================================
// 5. CRUD PASIEN (VIA API)
// ============================================================

/**
 * Handle submit form tambah pasien — kirim ke API
 */
async function handleSubmitPatient(e) {
    e.preventDefault();

    if (!validateForm()) return false;

    const formData = {
        namaLengkap: document.getElementById('namaLengkap').value.trim(),
        umur: parseInt(document.getElementById('umur').value),
        jenisKelamin: document.getElementById('jenisKelamin').value,
        nomorHP: document.getElementById('nomorHP').value.trim(),
        alamat: document.getElementById('alamat').value.trim(),
        tanggalKunjungan: document.getElementById('tanggalKunjungan').value,
        keluhan: document.getElementById('keluhan').value.trim(),
        diagnosa: document.getElementById('diagnosa').value.trim(),
        tindakan: document.getElementById('tindakan').value.trim(),
        obat: document.getElementById('obat').value.trim(),
        catatan: document.getElementById('catatan').value.trim(),
        status: document.getElementById('statusPasien').value
    };

    try {
        await api('/patients', { method: 'POST', body: formData });
        showToast('Pasien baru berhasil ditambahkan!', 'success');
        resetForm();
        navigateTo('patients');
    } catch (err) {
        showToast('Gagal menyimpan: ' + err.message, 'error');
    }
    return false;
}

/** Reset form */
function resetForm() {
    document.getElementById('patientForm').reset();
    document.getElementById('editId').value = '';
    document.getElementById('formTitle').textContent = 'Tambah Pasien Baru';
    document.getElementById('btnSubmit').textContent = '💾 Simpan Data';
    document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
    document.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
    document.getElementById('tanggalKunjungan').value = new Date().toISOString().split('T')[0];
}

// ----- READ: Render tabel dari API -----

/**
 * Render tabel data pasien — ambil dari database via API
 * Filter dan pencarian diproses di server
 */
async function renderPatients() {
    const tbody = document.getElementById('patientsTableBody');
    const emptyState = document.getElementById('emptyState');

    const search = (document.getElementById('searchInput').value || '').trim();
    const status = document.getElementById('filterStatus').value;
    const dateFrom = document.getElementById('filterDateFrom').value;
    const dateTo = document.getElementById('filterDateTo').value;

    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    try {
        const patients = await api('/patients?' + params.toString());

        if (patients.length === 0) {
            tbody.innerHTML = '';
            emptyState.style.display = '';
            return;
        }

        emptyState.style.display = 'none';
        tbody.innerHTML = patients.map(p => {
            const statusClass = p.status === 'aktif' ? 'badge-aktif' : 'badge-selesai';
            return `
                <tr>
                    <td><strong>${escapeHtml(p.id)}</strong></td>
                    <td>${escapeHtml(p.nama_lengkap)}</td>
                    <td>${formatDate(p.last_visit_date)}</td>
                    <td title="${escapeHtml(p.last_keluhan)}">${escapeHtml(truncate(p.last_keluhan, 30))}</td>
                    <td title="${escapeHtml(p.last_diagnosa)}">${escapeHtml(truncate(p.last_diagnosa, 30))}</td>
                    <td title="${escapeHtml(p.last_tindakan)}">${escapeHtml(truncate(p.last_tindakan, 30))}</td>
                    <td><span class="badge ${statusClass}">${escapeHtml(p.status)}</span></td>
                    <td>
                        <div class="actions">
                            <button class="btn btn-xs btn-primary" onclick="openDetailModal('${p.id}')" title="Detail">📋</button>
                            <button class="btn btn-xs btn-warning" onclick="openEditModal('${p.id}')" title="Edit">✏️</button>
                            <button class="btn btn-xs btn-danger" onclick="deletePatient('${p.id}')" title="Hapus">🗑</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        showToast('Gagal memuat data: ' + err.message, 'error');
    }
}

// Debounce pencarian real-time
let searchTimeout;
function handleSearchInput() {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => renderPatients(), 300);
}

// ----- DELETE via API -----

function deletePatient(id) {
    showConfirm(
        'Hapus Data Pasien',
        `Apakah Anda yakin ingin menghapus data pasien ${id}? Semua riwayat kunjungan juga akan dihapus.`,
        async () => {
            try {
                await api(`/patients/${id}`, { method: 'DELETE' });
                renderPatients();
                updateDashboard();
                showToast('Data pasien berhasil dihapus.', 'success');
            } catch (err) {
                showToast('Gagal menghapus: ' + err.message, 'error');
            }
        }
    );
}

// ----- EDIT via Modal Popup (API) -----

async function openEditModal(id) {
    try {
        const patient = await api(`/patients/${id}`);
        const visit = patient.riwayat && patient.riwayat.length > 0 ? patient.riwayat[0] : {};

        document.getElementById('modalEditId').value = patient.id;
        document.getElementById('modalNama').value = patient.nama_lengkap;
        document.getElementById('modalUmur').value = patient.umur;
        document.getElementById('modalJK').value = patient.jenis_kelamin;
        document.getElementById('modalHP').value = patient.nomor_hp;
        document.getElementById('modalAlamat').value = patient.alamat;
        document.getElementById('modalTgl').value = visit.tanggal_kunjungan || '';
        document.getElementById('modalStatus').value = patient.status;
        document.getElementById('modalKeluhan').value = visit.keluhan || '';
        document.getElementById('modalDiagnosa').value = visit.diagnosa || '';
        document.getElementById('modalTindakan').value = visit.tindakan || '';
        document.getElementById('modalObat').value = visit.obat || '';
        document.getElementById('modalCatatan').value = visit.catatan || '';

        document.getElementById('editModal').style.display = '';
        document.body.style.overflow = 'hidden';
    } catch (err) {
        showToast('Gagal memuat data: ' + err.message, 'error');
    }
}

async function handleEditSubmit(e) {
    e.preventDefault();

    const id = document.getElementById('modalEditId').value;
    const nama = document.getElementById('modalNama').value.trim();
    const hp = document.getElementById('modalHP').value.trim();

    if (!nama || !hp) {
        showToast('Harap isi semua field wajib!', 'error');
        return false;
    }
    if (!/^08[0-9]{8,13}$/.test(hp)) {
        showToast('Format nomor HP tidak valid! (08xxxxxxxxxx)', 'error');
        return false;
    }

    const updateData = {
        namaLengkap: nama,
        umur: parseInt(document.getElementById('modalUmur').value),
        jenisKelamin: document.getElementById('modalJK').value,
        nomorHP: hp,
        alamat: document.getElementById('modalAlamat').value.trim(),
        status: document.getElementById('modalStatus').value,
        tanggalKunjungan: document.getElementById('modalTgl').value,
        keluhan: document.getElementById('modalKeluhan').value.trim(),
        diagnosa: document.getElementById('modalDiagnosa').value.trim(),
        tindakan: document.getElementById('modalTindakan').value.trim(),
        obat: document.getElementById('modalObat').value.trim(),
        catatan: document.getElementById('modalCatatan').value.trim()
    };

    try {
        await api(`/patients/${id}`, { method: 'PUT', body: updateData });
        closeEditModal();
        renderPatients();
        updateDashboard();
        showToast('Data pasien berhasil diperbarui!', 'success');
    } catch (err) {
        showToast('Gagal mengupdate: ' + err.message, 'error');
    }
    return false;
}

function closeEditModal() {
    document.getElementById('editModal').style.display = 'none';
    document.body.style.overflow = '';
}

// ============================================================
// 6. VALIDASI FORM
// ============================================================

function validateForm() {
    let isValid = true;

    document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
    document.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));

    const nama = document.getElementById('namaLengkap');
    if (!nama.value.trim()) { setError('errNama', nama, 'Nama lengkap wajib diisi.'); isValid = false; }
    else if (nama.value.trim().length < 3) { setError('errNama', nama, 'Nama minimal 3 karakter.'); isValid = false; }

    const umur = document.getElementById('umur');
    const umurVal = parseInt(umur.value);
    if (!umur.value || isNaN(umurVal)) { setError('errUmur', umur, 'Umur wajib diisi.'); isValid = false; }
    else if (umurVal < 0 || umurVal > 150) { setError('errUmur', umur, 'Umur harus antara 0-150 tahun.'); isValid = false; }

    const jk = document.getElementById('jenisKelamin');
    if (!jk.value) { setError('errJK', jk, 'Pilih jenis kelamin.'); isValid = false; }

    const hp = document.getElementById('nomorHP');
    if (!hp.value.trim()) { setError('errHP', hp, 'Nomor HP wajib diisi.'); isValid = false; }
    else if (!/^08[0-9]{8,13}$/.test(hp.value.trim())) { setError('errHP', hp, 'Format: 08xxxxxxxxxx (10-15 digit).'); isValid = false; }

    const alamat = document.getElementById('alamat');
    if (!alamat.value.trim()) { setError('errAlamat', alamat, 'Alamat wajib diisi.'); isValid = false; }

    const tgl = document.getElementById('tanggalKunjungan');
    if (!tgl.value) { setError('errTgl', tgl, 'Tanggal kunjungan wajib diisi.'); isValid = false; }

    const keluhan = document.getElementById('keluhan');
    if (!keluhan.value.trim()) { setError('errKeluhan', keluhan, 'Keluhan wajib diisi.'); isValid = false; }

    const diagnosa = document.getElementById('diagnosa');
    if (!diagnosa.value.trim()) { setError('errDiagnosa', diagnosa, 'Diagnosa wajib diisi.'); isValid = false; }

    const tindakan = document.getElementById('tindakan');
    if (!tindakan.value.trim()) { setError('errTindakan', tindakan, 'Tindakan/perawatan wajib diisi.'); isValid = false; }

    return isValid;
}

function setError(errorId, inputEl, message) {
    document.getElementById(errorId).textContent = message;
    inputEl.classList.add('invalid');
}

// ============================================================
// 7. PENCARIAN & FILTER
// ============================================================

function clearFilters() {
    document.getElementById('searchInput').value = '';
    document.getElementById('filterStatus').value = '';
    document.getElementById('filterDateFrom').value = '';
    document.getElementById('filterDateTo').value = '';
    renderPatients();
    showToast('Filter direset.', 'info');
}

// ============================================================
// 8. RIWAYAT KUNJUNGAN (VIA API)
// ============================================================

/**
 * Buka modal detail — ambil data pasien + seluruh riwayat dari database
 */
async function openDetailModal(id) {
    try {
        const patient = await api(`/patients/${id}`);
        const statusClass = patient.status === 'aktif' ? 'badge-aktif' : 'badge-selesai';

        let html = `
            <div class="detail-section">
                <h4>👤 Identitas Pasien</h4>
                <div class="detail-grid">
                    <div class="detail-item">
                        <label>ID Pasien</label>
                        <span>${escapeHtml(patient.id)}</span>
                    </div>
                    <div class="detail-item">
                        <label>Nama Lengkap</label>
                        <span>${escapeHtml(patient.nama_lengkap)}</span>
                    </div>
                    <div class="detail-item">
                        <label>Umur</label>
                        <span>${patient.umur} tahun</span>
                    </div>
                    <div class="detail-item">
                        <label>Jenis Kelamin</label>
                        <span>${escapeHtml(patient.jenis_kelamin)}</span>
                    </div>
                    <div class="detail-item">
                        <label>Nomor HP</label>
                        <span>${escapeHtml(patient.nomor_hp)}</span>
                    </div>
                    <div class="detail-item">
                        <label>Status</label>
                        <span><span class="badge ${statusClass}">${escapeHtml(patient.status)}</span></span>
                    </div>
                    <div class="detail-item" style="grid-column: 1/-1;">
                        <label>Alamat</label>
                        <span>${escapeHtml(patient.alamat)}</span>
                    </div>
                </div>
            </div>

            <div class="detail-section">
                <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom: 10px;">
                    <h4 style="margin-bottom:0; border:0; padding:0;">📅 Riwayat Kunjungan (${patient.riwayat ? patient.riwayat.length : 0})</h4>
                    <button class="btn btn-sm btn-primary" onclick="openVisitModal('${patient.id}')">+ Tambah Kunjungan</button>
                </div>
        `;

        if (patient.riwayat && patient.riwayat.length > 0) {
            html += '<div class="visit-timeline">';
            patient.riwayat.forEach((visit, index) => {
                const vStatusClass = visit.status === 'aktif' ? 'badge-aktif' : 'badge-selesai';
                html += `
                    <div class="visit-entry">
                        <div class="visit-date">
                            ${formatDateLong(visit.tanggal_kunjungan)}
                            <span class="badge ${vStatusClass}" style="margin-left:8px;">${escapeHtml(visit.status || '-')}</span>
                            ${index > 0 ? `<button class="btn btn-xs btn-danger" style="float:right;" onclick="deleteVisit('${patient.id}', ${visit.id})" title="Hapus kunjungan ini">🗑</button>` : ''}
                        </div>
                        <div class="visit-detail-row"><strong>Keluhan:</strong> ${escapeHtml(visit.keluhan || '-')}</div>
                        <div class="visit-detail-row"><strong>Diagnosa:</strong> ${escapeHtml(visit.diagnosa || '-')}</div>
                        <div class="visit-detail-row"><strong>Tindakan:</strong> ${escapeHtml(visit.tindakan || '-')}</div>
                        <div class="visit-detail-row"><strong>Obat:</strong> ${escapeHtml(visit.obat || '-')}</div>
                        ${visit.catatan ? `<div class="visit-detail-row"><strong>Catatan:</strong> ${escapeHtml(visit.catatan)}</div>` : ''}
                    </div>
                `;
            });
            html += '</div>';
        } else {
            html += '<p style="color:var(--text-secondary); font-size:0.9rem;">Belum ada riwayat kunjungan.</p>';
        }

        html += '</div>';

        document.getElementById('detailContent').innerHTML = html;
        document.getElementById('detailModal').style.display = '';
        document.body.style.overflow = 'hidden';
    } catch (err) {
        showToast('Gagal memuat detail: ' + err.message, 'error');
    }
}

function closeDetailModal() {
    document.getElementById('detailModal').style.display = 'none';
    document.body.style.overflow = '';
}

/** Buka modal tambah kunjungan */
function openVisitModal(patientId) {
    document.getElementById('visitPatientId').value = patientId;
    document.getElementById('visitForm').reset();
    document.getElementById('visitTgl').value = new Date().toISOString().split('T')[0];
    document.getElementById('visitModal').style.display = '';
}

/** Tambah kunjungan baru via API */
async function handleAddVisit(e) {
    e.preventDefault();

    const patientId = document.getElementById('visitPatientId').value;
    const keluhan = document.getElementById('visitKeluhan').value.trim();
    const diagnosa = document.getElementById('visitDiagnosa').value.trim();
    const tindakan = document.getElementById('visitTindakan').value.trim();
    const tgl = document.getElementById('visitTgl').value;

    if (!keluhan || !diagnosa || !tindakan || !tgl) {
        showToast('Harap isi semua field wajib!', 'error');
        return false;
    }

    try {
        await api(`/patients/${patientId}/visits`, {
            method: 'POST',
            body: {
                tanggalKunjungan: tgl,
                keluhan, diagnosa, tindakan,
                obat: document.getElementById('visitObat').value.trim(),
                catatan: document.getElementById('visitCatatan').value.trim(),
                status: document.getElementById('visitStatus').value
            }
        });

        closeVisitModal();
        closeDetailModal();
        renderPatients();
        updateDashboard();
        await openDetailModal(patientId);
        showToast('Kunjungan baru berhasil ditambahkan!', 'success');
    } catch (err) {
        showToast('Gagal menyimpan kunjungan: ' + err.message, 'error');
    }
    return false;
}

/** Hapus kunjungan via API (berdasarkan visit ID dari database) */
function deleteVisit(patientId, visitId) {
    showConfirm(
        'Hapus Kunjungan',
        'Apakah Anda yakin ingin menghapus riwayat kunjungan ini?',
        async () => {
            try {
                await api(`/visits/${visitId}`, { method: 'DELETE' });
                closeDetailModal();
                await openDetailModal(patientId);
                renderPatients();
                updateDashboard();
                showToast('Kunjungan berhasil dihapus.', 'success');
            } catch (err) {
                showToast('Gagal menghapus: ' + err.message, 'error');
            }
        }
    );
}

function closeVisitModal() {
    document.getElementById('visitModal').style.display = 'none';
}

function closeModalOutside(e) {
    if (e.target.classList.contains('modal-overlay')) {
        e.target.style.display = 'none';
        document.body.style.overflow = '';
    }
}

// ============================================================
// 9. DASHBOARD (VIA API)
// ============================================================

async function updateDashboard() {
    try {
        const data = await api('/dashboard');

        document.getElementById('statTotal').textContent = data.total;
        document.getElementById('statAktif').textContent = data.aktif;
        document.getElementById('statSelesai').textContent = data.selesai;
        document.getElementById('statHariIni').textContent = data.hariIni;

        const tbody = document.getElementById('recentPatientsBody');

        if (!data.recent || data.recent.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-secondary); padding:20px;">Belum ada data pasien.</td></tr>';
            return;
        }

        tbody.innerHTML = data.recent.map(p => {
            const statusClass = p.status === 'aktif' ? 'badge-aktif' : 'badge-selesai';
            return `
                <tr style="cursor:pointer;" onclick="openDetailModal('${p.id}')">
                    <td><strong>${escapeHtml(p.id)}</strong></td>
                    <td>${escapeHtml(p.nama_lengkap)}</td>
                    <td>${formatDate(p.last_visit_date)}</td>
                    <td>${escapeHtml(truncate(p.last_keluhan, 25))}</td>
                    <td><span class="badge ${statusClass}">${escapeHtml(p.status)}</span></td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        showToast('Gagal memuat dashboard: ' + err.message, 'error');
    }
}

// ============================================================
// 10. EXPORT EXCEL (.XLSX) — DATA DARI DATABASE
// ============================================================

const NAMA_BULAN = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function getAgeGroup(umur) {
    if (umur <= 5) return '0-5 (Balita)';
    if (umur <= 12) return '6-12 (Anak)';
    if (umur <= 17) return '13-17 (Remaja)';
    if (umur <= 45) return '18-45 (Dewasa)';
    if (umur <= 60) return '46-60 (Paruh Baya)';
    return '60+ (Lansia)';
}

function autoFitColumns(data) {
    if (!data || data.length === 0) return [];
    const keys = Object.keys(data[0]);
    return keys.map(key => {
        const maxLen = Math.max(key.length, ...data.map(row => String(row[key] || '').length));
        return { wch: Math.min(Math.max(maxLen + 2, 10), 40) };
    });
}

/**
 * Export dari database ke Excel (.xlsx) — 6 sheet terstruktur
 */
async function exportToExcel() {
    try {
        showToast('Mengambil data dari database...', 'info');
        const patients = await api('/export');

        if (patients.length === 0) {
            showToast('Tidak ada data untuk di-export!', 'error');
            return;
        }

        const wb = XLSX.utils.book_new();

        // SHEET 1: Data Lengkap Pasien
        const dataLengkap = patients.map((p, i) => {
            const visit = p.riwayat && p.riwayat.length > 0 ? p.riwayat[0] : {};
            return {
                'No': i + 1,
                'ID Pasien': p.id,
                'Nama Lengkap': p.nama_lengkap,
                'Umur': p.umur,
                'Kelompok Umur': getAgeGroup(p.umur),
                'Jenis Kelamin': p.jenis_kelamin,
                'Nomor HP': p.nomor_hp,
                'Alamat': p.alamat,
                'Status': p.status === 'aktif' ? 'Aktif' : 'Selesai',
                'Jumlah Kunjungan': p.riwayat ? p.riwayat.length : 0,
                'Kunjungan Terakhir': visit.tanggal_kunjungan || '-',
                'Keluhan Terakhir': visit.keluhan || '-',
                'Diagnosa Terakhir': visit.diagnosa || '-',
                'Tindakan Terakhir': visit.tindakan || '-',
                'Obat Terakhir': visit.obat || '-',
                'Catatan': visit.catatan || '-'
            };
        });
        const ws1 = XLSX.utils.json_to_sheet(dataLengkap);
        ws1['!cols'] = autoFitColumns(dataLengkap);
        XLSX.utils.book_append_sheet(wb, ws1, 'Data Pasien');

        // SHEET 2: Semua Riwayat Kunjungan
        const allVisits = [];
        patients.forEach(p => {
            if (p.riwayat) {
                p.riwayat.forEach((v, idx) => {
                    allVisits.push({
                        'ID Pasien': p.id,
                        'Nama': p.nama_lengkap,
                        'Umur': p.umur,
                        'Jenis Kelamin': p.jenis_kelamin,
                        'Kunjungan Ke': p.riwayat.length - idx,
                        'Tanggal': v.tanggal_kunjungan || '-',
                        'Bulan': v.tanggal_kunjungan ? NAMA_BULAN[new Date(v.tanggal_kunjungan).getMonth()] : '-',
                        'Tahun': v.tanggal_kunjungan ? new Date(v.tanggal_kunjungan).getFullYear() : '-',
                        'Keluhan': v.keluhan || '-',
                        'Diagnosa': v.diagnosa || '-',
                        'Tindakan': v.tindakan || '-',
                        'Obat': v.obat || '-',
                        'Status': v.status === 'aktif' ? 'Aktif' : 'Selesai',
                        'Catatan': v.catatan || '-'
                    });
                });
            }
        });
        allVisits.sort((a, b) => (b['Tanggal'] || '').localeCompare(a['Tanggal'] || ''));
        const ws2 = XLSX.utils.json_to_sheet(allVisits.length > 0 ? allVisits : [{ 'Info': 'Belum ada riwayat' }]);
        ws2['!cols'] = autoFitColumns(allVisits.length > 0 ? allVisits : [{ 'Info': '---' }]);
        XLSX.utils.book_append_sheet(wb, ws2, 'Riwayat Kunjungan');

        // SHEET 3: Rekap Per Bulan
        const monthlyMap = {};
        allVisits.forEach(v => {
            if (v['Tanggal'] === '-') return;
            const key = `${v['Tahun']}-${String(NAMA_BULAN.indexOf(v['Bulan']) + 1).padStart(2, '0')}`;
            if (!monthlyMap[key]) {
                monthlyMap[key] = { tahun: v['Tahun'], bulan: v['Bulan'], total: 0, lakiLaki: 0, perempuan: 0, aktif: 0, selesai: 0, umurGroups: {} };
            }
            const m = monthlyMap[key];
            m.total++;
            if (v['Jenis Kelamin'] === 'Laki-laki') m.lakiLaki++; else m.perempuan++;
            if (v['Status'] === 'Aktif') m.aktif++; else m.selesai++;
            const ag = getAgeGroup(v['Umur']);
            m.umurGroups[ag] = (m.umurGroups[ag] || 0) + 1;
        });

        const rekapBulanan = Object.keys(monthlyMap).sort().map(key => {
            const m = monthlyMap[key];
            return {
                'Tahun': m.tahun, 'Bulan': m.bulan, 'Total Kunjungan': m.total,
                'Laki-laki': m.lakiLaki, 'Perempuan': m.perempuan, 'Aktif': m.aktif, 'Selesai': m.selesai,
                'Balita (0-5)': m.umurGroups['0-5 (Balita)'] || 0, 'Anak (6-12)': m.umurGroups['6-12 (Anak)'] || 0,
                'Remaja (13-17)': m.umurGroups['13-17 (Remaja)'] || 0, 'Dewasa (18-45)': m.umurGroups['18-45 (Dewasa)'] || 0,
                'Paruh Baya (46-60)': m.umurGroups['46-60 (Paruh Baya)'] || 0, 'Lansia (60+)': m.umurGroups['60+ (Lansia)'] || 0
            };
        });
        const ws3 = XLSX.utils.json_to_sheet(rekapBulanan.length > 0 ? rekapBulanan : [{ 'Info': 'Belum ada data' }]);
        ws3['!cols'] = autoFitColumns(rekapBulanan.length > 0 ? rekapBulanan : [{ 'Info': '---' }]);
        XLSX.utils.book_append_sheet(wb, ws3, 'Rekap Bulanan');

        // SHEET 4: Rekap Per Tahun
        const yearlyMap = {};
        allVisits.forEach(v => {
            if (v['Tahun'] === '-') return;
            const y = v['Tahun'];
            if (!yearlyMap[y]) { yearlyMap[y] = { total: 0, lakiLaki: 0, perempuan: 0, aktif: 0, selesai: 0, umurGroups: {}, ids: new Set() }; }
            const m = yearlyMap[y];
            m.total++; m.ids.add(v['ID Pasien']);
            if (v['Jenis Kelamin'] === 'Laki-laki') m.lakiLaki++; else m.perempuan++;
            if (v['Status'] === 'Aktif') m.aktif++; else m.selesai++;
            const ag = getAgeGroup(v['Umur']);
            m.umurGroups[ag] = (m.umurGroups[ag] || 0) + 1;
        });

        const rekapTahunan = Object.keys(yearlyMap).sort().map(y => {
            const m = yearlyMap[y];
            return {
                'Tahun': y, 'Total Kunjungan': m.total, 'Pasien Unik': m.ids.size,
                'Laki-laki': m.lakiLaki, 'Perempuan': m.perempuan, 'Aktif': m.aktif, 'Selesai': m.selesai,
                'Balita (0-5)': m.umurGroups['0-5 (Balita)'] || 0, 'Anak (6-12)': m.umurGroups['6-12 (Anak)'] || 0,
                'Remaja (13-17)': m.umurGroups['13-17 (Remaja)'] || 0, 'Dewasa (18-45)': m.umurGroups['18-45 (Dewasa)'] || 0,
                'Paruh Baya (46-60)': m.umurGroups['46-60 (Paruh Baya)'] || 0, 'Lansia (60+)': m.umurGroups['60+ (Lansia)'] || 0
            };
        });
        const ws4 = XLSX.utils.json_to_sheet(rekapTahunan.length > 0 ? rekapTahunan : [{ 'Info': 'Belum ada data' }]);
        ws4['!cols'] = autoFitColumns(rekapTahunan.length > 0 ? rekapTahunan : [{ 'Info': '---' }]);
        XLSX.utils.book_append_sheet(wb, ws4, 'Rekap Tahunan');

        // SHEET 5: Rekap Kelompok Umur
        const ageGroups = ['0-5 (Balita)', '6-12 (Anak)', '13-17 (Remaja)', '18-45 (Dewasa)', '46-60 (Paruh Baya)', '60+ (Lansia)'];
        const ageData = ageGroups.map(ag => {
            const pList = patients.filter(p => getAgeGroup(p.umur) === ag);
            return {
                'Kelompok Umur': ag, 'Jumlah Pasien': pList.length,
                'Laki-laki': pList.filter(p => p.jenis_kelamin === 'Laki-laki').length,
                'Perempuan': pList.filter(p => p.jenis_kelamin === 'Perempuan').length,
                'Aktif': pList.filter(p => p.status === 'aktif').length,
                'Selesai': pList.filter(p => p.status === 'selesai').length,
                'Persentase': patients.length > 0 ? ((pList.length / patients.length) * 100).toFixed(1) + '%' : '0%'
            };
        });
        const ws5 = XLSX.utils.json_to_sheet(ageData);
        ws5['!cols'] = autoFitColumns(ageData);
        XLSX.utils.book_append_sheet(wb, ws5, 'Rekap Umur');

        // SHEET 6: Gender per Bulan
        const genderMonthly = Object.keys(monthlyMap).sort().map(key => {
            const m = monthlyMap[key];
            return {
                'Tahun': m.tahun, 'Bulan': m.bulan, 'Total': m.total,
                'Laki-laki': m.lakiLaki, '% Laki-laki': m.total > 0 ? ((m.lakiLaki / m.total) * 100).toFixed(1) + '%' : '0%',
                'Perempuan': m.perempuan, '% Perempuan': m.total > 0 ? ((m.perempuan / m.total) * 100).toFixed(1) + '%' : '0%'
            };
        });
        const ws6 = XLSX.utils.json_to_sheet(genderMonthly.length > 0 ? genderMonthly : [{ 'Info': 'Belum ada data' }]);
        ws6['!cols'] = autoFitColumns(genderMonthly.length > 0 ? genderMonthly : [{ 'Info': '---' }]);
        XLSX.utils.book_append_sheet(wb, ws6, 'Gender per Bulan');

        // Download
        XLSX.writeFile(wb, `Data_Pasien_Klinik_${new Date().toISOString().split('T')[0]}.xlsx`);
        showToast('Data berhasil di-export ke Excel!', 'success');
    } catch (err) {
        showToast('Gagal export: ' + err.message, 'error');
    }
}

// ============================================================
// 11. DARK MODE
// ============================================================

function toggleDarkMode() {
    document.body.classList.toggle('dark');
    const isDark = document.body.classList.contains('dark');
    localStorage.setItem(STORAGE_KEYS.DARK_MODE, isDark ? 'true' : 'false');
    document.getElementById('darkModeIcon').textContent = isDark ? '☀️' : '🌙';
}

function applyDarkMode() {
    const isDark = localStorage.getItem(STORAGE_KEYS.DARK_MODE) === 'true';
    if (isDark) {
        document.body.classList.add('dark');
        document.getElementById('darkModeIcon').textContent = '☀️';
    }
}

// ============================================================
// 12. NOTIFIKASI (TOAST)
// ============================================================

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'slideOutRight 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ============================================================
// 13. DIALOG KONFIRMASI
// ============================================================

function showConfirm(title, message, onConfirm) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    document.getElementById('confirmDialog').style.display = '';
    const yesBtn = document.getElementById('confirmYes');
    const newBtn = yesBtn.cloneNode(true);
    yesBtn.parentNode.replaceChild(newBtn, yesBtn);
    newBtn.addEventListener('click', () => { closeConfirm(); onConfirm(); });
}

function closeConfirm() {
    document.getElementById('confirmDialog').style.display = 'none';
}

// ============================================================
// 14. INISIALISASI
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    applyDarkMode();
    document.getElementById('tanggalKunjungan').value = new Date().toISOString().split('T')[0];

    // Ganti oninput pencarian menjadi debounce
    const searchInput = document.getElementById('searchInput');
    searchInput.removeAttribute('oninput');
    searchInput.addEventListener('input', handleSearchInput);

    checkAuth();
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeEditModal();
        closeDetailModal();
        closeVisitModal();
        closeConfirm();
    }
});
