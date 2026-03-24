/**
 * ============================================================
 * LoyalPoin — app.js
 * Sistem Member & Reward berbasis Firebase Realtime Database
 * ============================================================
 */

// ============================================================
// SECTION 1: FIREBASE INITIALIZATION
// ============================================================

let db = null; // Firebase Realtime Database reference

/** Muat konfigurasi Firebase dari localStorage jika ada */
function loadFirebaseConfig() {
  const saved = localStorage.getItem('loyalpoin_firebase_config');
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (e) {
      return null;
    }
  }
  return null;
}

/** Simpan konfigurasi Firebase ke localStorage */
function saveFirebaseConfig(config) {
  localStorage.setItem('loyalpoin_firebase_config', JSON.stringify(config));
}

/** Inisialisasi Firebase dengan config yang diberikan */
function initFirebase(config) {
  try {
    // Hapus app yang sudah ada jika ada
    if (firebase.apps.length > 0) {
      firebase.apps.forEach(app => app.delete());
    }
    const app = firebase.initializeApp(config);
    db = firebase.database(app);
    return true;
  } catch (err) {
    console.error('Firebase init error:', err);
    return false;
  }
}

// ============================================================
// SECTION 2: UTILITY FUNCTIONS
// ============================================================

/** Generate ID unik untuk member */
function generateMemberId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let id = 'MBR';
  for (let i = 0; i < 6; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

/** Format angka sebagai mata uang Rupiah */
function formatRupiah(amount) {
  return 'Rp ' + parseInt(amount).toLocaleString('id-ID');
}

/** Format tanggal ISO ke format lokal Indonesia */
function formatDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

/** Ambil inisial dari nama untuk avatar */
function getInitials(name) {
  return name ? name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : '?';
}

/** Hitung poin berdasarkan nominal dan rasio */
function hitungPoin(nominal, rasio) {
  return Math.floor(parseInt(nominal) / parseInt(rasio));
}

// ============================================================
// SECTION 3: TOAST NOTIFICATION
// ============================================================

let toastTimeout = null;

/**
 * Tampilkan notifikasi toast
 * @param {string} message - Pesan notifikasi
 * @param {'success'|'error'|'info'} type - Jenis notifikasi
 */
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-message');
  const toastIcon = document.getElementById('toast-icon');

  const icons = { success: '✓', error: '✕', info: '◈' };

  toast.className = `toast ${type}`;
  toastMsg.textContent = message;
  toastIcon.textContent = icons[type] || '✓';
  toast.classList.remove('hidden');

  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3500);
}

// ============================================================
// SECTION 4: FIREBASE DATABASE OPERATIONS
// ============================================================

// --- Pengaturan ---
async function getSettings() {
  const snap = await db.ref('settings').once('value');
  return snap.val() || { rasio_poin: 10000 };
}

async function saveSettings(settings) {
  await db.ref('settings').set(settings);
}

// --- Member CRUD ---
async function getAllMembers() {
  const snap = await db.ref('members').once('value');
  const data = snap.val() || {};
  return Object.entries(data).map(([id, val]) => ({ ...val, id }));
}

async function getMemberById(id) {
  const snap = await db.ref(`members/${id}`).once('value');
  return snap.val() ? { ...snap.val(), id } : null;
}

async function createMember(id, nama) {
  const member = { nama, poin: 0, created_at: new Date().toISOString() };
  await db.ref(`members/${id}`).set(member);
  return { ...member, id };
}

async function updateMemberPoints(id, newPoin) {
  await db.ref(`members/${id}/poin`).set(newPoin);
}

async function deleteMember(id) {
  await db.ref(`members/${id}`).remove();
}

// --- Reward CRUD ---
async function getAllRewards() {
  const snap = await db.ref('rewards').once('value');
  const data = snap.val() || {};
  return Object.entries(data).map(([id, val]) => ({ ...val, id }));
}

async function createOrUpdateReward(id, data) {
  const ref = id ? db.ref(`rewards/${id}`) : db.ref('rewards').push();
  await ref.set(data);
  return ref.key || id;
}

async function deleteReward(id) {
  await db.ref(`rewards/${id}`).remove();
}

// --- Transaksi ---
async function addTransaction(memberId, nominal, poin) {
  const txnRef = db.ref('transactions').push();
  await txnRef.set({
    memberId,
    nominal: parseInt(nominal),
    poin,
    created_at: new Date().toISOString()
  });
}

async function getAllTransactions() {
  const snap = await db.ref('transactions').orderByChild('created_at').once('value');
  const data = snap.val() || {};
  return Object.entries(data).map(([id, val]) => ({ ...val, id })).reverse();
}

async function getMemberTransactions(memberId) {
  const snap = await db.ref('transactions').orderByChild('memberId').equalTo(memberId).once('value');
  const data = snap.val() || {};
  return Object.entries(data).map(([id, val]) => ({ ...val, id })).reverse();
}

// --- Penukaran (Redemption) ---
async function addRedemption(memberId, rewardId, rewardName, poin) {
  const redRef = db.ref('redemptions').push();
  await redRef.set({
    memberId,
    rewardId,
    rewardName,
    poin,
    created_at: new Date().toISOString()
  });
}

async function getAllRedemptions() {
  const snap = await db.ref('redemptions').orderByChild('created_at').once('value');
  const data = snap.val() || {};
  return Object.entries(data).map(([id, val]) => ({ ...val, id })).reverse();
}

async function getMemberRedemptions(memberId) {
  const snap = await db.ref('redemptions').orderByChild('memberId').equalTo(memberId).once('value');
  const data = snap.val() || {};
  return Object.entries(data).map(([id, val]) => ({ ...val, id })).reverse();
}

// ============================================================
// SECTION 5: NAVIGATION
// ============================================================

let currentPage = 'scan';

function navigateTo(pageId) {
  // Sembunyikan semua halaman
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  // Tampilkan halaman yang dipilih
  const targetPage = document.getElementById(`page-${pageId}`);
  if (targetPage) targetPage.classList.add('active');

  const targetNav = document.querySelector(`.nav-item[data-page="${pageId}"]`);
  if (targetNav) targetNav.classList.add('active');

  currentPage = pageId;

  // Tutup sidebar di mobile
  closeMobileSidebar();

  // Load data sesuai halaman
  loadPageData(pageId);
}

function loadPageData(pageId) {
  switch (pageId) {
    case 'admin-members': loadMembersTable(); break;
    case 'admin-rewards': loadAdminRewards(); break;
    case 'admin-transactions': loadTransactionsPage(); break;
    case 'admin-settings': loadSettingsPage(); break;
  }
}

// ============================================================
// SECTION 6: QR CODE SCANNER
// ============================================================

let html5QrCode = null;
let scannerRunning = false;

function initScanner() {
  html5QrCode = new Html5Qrcode('qr-reader');
}

async function startScanner() {
  if (scannerRunning) return;
  try {
    await html5QrCode.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 250, height: 250 } },
      onScanSuccess,
      () => {} // Silent error
    );
    scannerRunning = true;
    document.getElementById('start-scan-btn').classList.add('hidden');
    document.getElementById('stop-scan-btn').classList.remove('hidden');
  } catch (err) {
    showToast('Gagal membuka kamera: ' + err, 'error');
    console.error('Scanner error:', err);
  }
}

async function stopScanner() {
  if (!scannerRunning) return;
  try {
    await html5QrCode.stop();
    scannerRunning = false;
    document.getElementById('start-scan-btn').classList.remove('hidden');
    document.getElementById('stop-scan-btn').classList.add('hidden');
  } catch (err) {
    console.error('Stop scanner error:', err);
  }
}

async function onScanSuccess(decodedText) {
  await stopScanner();
  showToast('QR Code berhasil dibaca!', 'info');
  await loadMemberCard(decodedText.trim());
}

// ============================================================
// SECTION 7: MEMBER CARD (Scan Result)
// ============================================================

let activeMemberId = null;

async function loadMemberCard(memberId) {
  const member = await getMemberById(memberId);

  if (!member) {
    showToast('Member tidak ditemukan: ' + memberId, 'error');
    return;
  }

  activeMemberId = memberId;

  // Update UI
  document.getElementById('card-name').textContent = member.nama;
  document.getElementById('card-id').textContent = `ID: ${memberId}`;
  document.getElementById('card-points').textContent = member.poin;
  document.getElementById('card-avatar').textContent = getInitials(member.nama);

  document.getElementById('member-card').classList.remove('hidden');
  document.getElementById('scan-empty').classList.add('hidden');

  // Reset form transaksi
  document.getElementById('txn-amount').value = '';
  document.getElementById('preview-points').textContent = '0';
}

/** Update preview poin saat nominal diketik */
async function updatePoinPreview() {
  const nominal = document.getElementById('txn-amount').value;
  if (!nominal || nominal <= 0) {
    document.getElementById('preview-points').textContent = '0';
    return;
  }
  const settings = await getSettings();
  const poin = hitungPoin(nominal, settings.rasio_poin);
  document.getElementById('preview-points').textContent = poin;
}

/** Proses tambah poin dari transaksi */
async function processTransaction() {
  if (!activeMemberId) return;

  const nominal = parseInt(document.getElementById('txn-amount').value);
  if (!nominal || nominal <= 0) {
    showToast('Masukkan nominal transaksi yang valid!', 'error');
    return;
  }

  const settings = await getSettings();
  const poin = hitungPoin(nominal, settings.rasio_poin);

  if (poin === 0) {
    showToast(`Nominal terlalu kecil. Minimum Rp ${formatRupiah(settings.rasio_poin)} untuk 1 poin.`, 'error');
    return;
  }

  const member = await getMemberById(activeMemberId);
  const newPoin = (member.poin || 0) + poin;

  await updateMemberPoints(activeMemberId, newPoin);
  await addTransaction(activeMemberId, nominal, poin);

  // Update tampilan
  document.getElementById('card-points').textContent = newPoin;
  document.getElementById('txn-amount').value = '';
  document.getElementById('preview-points').textContent = '0';

  showToast(`Berhasil! +${poin} poin ditambahkan ke ${member.nama}`, 'success');
}

// ============================================================
// SECTION 8: MEMBER VIEW PAGE
// ============================================================

let mvCurrentMemberId = null;
let mvQrInstance = null;
let pendingRedeemData = null;

async function loadMemberView(memberId) {
  const member = await getMemberById(memberId);
  if (!member) {
    showToast('Member tidak ditemukan!', 'error');
    return;
  }

  mvCurrentMemberId = memberId;

  // Profile bar
  document.getElementById('mv-name').textContent = member.nama;
  document.getElementById('mv-id').textContent = `ID: ${memberId}`;
  document.getElementById('mv-points').textContent = member.poin || 0;
  document.getElementById('mv-avatar').textContent = getInitials(member.nama);

  document.getElementById('mv-content').classList.remove('hidden');
  document.getElementById('mv-empty').classList.add('hidden');

  // Load rewards
  await renderMvRewards(member.poin || 0);

  // Load history
  await renderMvHistory(memberId);

  // Generate QR
  renderMvQr(memberId, member.nama);
}

async function renderMvRewards(memberPoin) {
  const grid = document.getElementById('mv-rewards-grid');
  const rewards = await getAllRewards();
  grid.innerHTML = '';

  if (rewards.length === 0) {
    grid.innerHTML = '<p style="color:var(--text-2);font-size:0.88rem;">Belum ada hadiah tersedia.</p>';
    return;
  }

  rewards.forEach(reward => {
    const canRedeem = memberPoin >= reward.poin_dibutuhkan;
    const card = document.createElement('div');
    card.className = `reward-card ${canRedeem ? 'can-redeem' : 'cannot-redeem'}`;
    card.innerHTML = `
      <div class="reward-icon">◆</div>
      <div class="reward-name">${reward.nama}</div>
      ${reward.deskripsi ? `<div class="reward-desc">${reward.deskripsi}</div>` : ''}
      <div class="reward-points-req">◈ ${reward.poin_dibutuhkan.toLocaleString('id-ID')} Poin</div>
      <div class="reward-status ${canRedeem ? 'status-ok' : 'status-no'}">
        ${canRedeem ? '✓ Bisa Ditukar' : '✕ Belum Cukup Poin'}
      </div>
      ${canRedeem ? `<button class="btn btn-primary btn-sm redeem-btn" data-id="${reward.id}" data-nama="${reward.nama}" data-poin="${reward.poin_dibutuhkan}">Tukar Hadiah</button>` : ''}
    `;
    grid.appendChild(card);
  });

  // Event listener tombol tukar
  grid.querySelectorAll('.redeem-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      openConfirmRedeem(
        btn.dataset.id,
        btn.dataset.nama,
        parseInt(btn.dataset.poin)
      );
    });
  });
}

async function renderMvHistory(memberId) {
  const list = document.getElementById('mv-history-list');
  const [txns, redeems] = await Promise.all([
    getMemberTransactions(memberId),
    getMemberRedemptions(memberId)
  ]);

  // Gabungkan dan urutkan
  const all = [
    ...txns.map(t => ({ ...t, type: 'txn' })),
    ...redeems.map(r => ({ ...r, type: 'redeem' }))
  ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  list.innerHTML = '';

  if (all.length === 0) {
    list.innerHTML = '<p style="color:var(--text-2);font-size:0.88rem;text-align:center;padding:24px;">Belum ada riwayat transaksi.</p>';
    return;
  }

  all.forEach(item => {
    const div = document.createElement('div');
    div.className = 'history-item';
    if (item.type === 'txn') {
      div.innerHTML = `
        <div class="history-badge badge-txn">◈</div>
        <div class="history-info">
          <p>Transaksi ${formatRupiah(item.nominal)}</p>
          <small>${formatDate(item.created_at)}</small>
        </div>
        <span class="history-points points-positive">+${item.poin} poin</span>
      `;
    } else {
      div.innerHTML = `
        <div class="history-badge badge-redeem">◆</div>
        <div class="history-info">
          <p>Tukar: ${item.rewardName || '—'}</p>
          <small>${formatDate(item.created_at)}</small>
        </div>
        <span class="history-points points-negative">−${item.poin} poin</span>
      `;
    }
    list.appendChild(div);
  });
}

function renderMvQr(memberId, nama) {
  const container = document.getElementById('mv-qr-code');
  container.innerHTML = '';
  mvQrInstance = new QRCode(container, {
    text: memberId,
    width: 200, height: 200,
    colorDark: '#000000', colorLight: '#ffffff'
  });
  document.getElementById('mv-qr-label').textContent = `${nama} — ${memberId}`;
}

// ============================================================
// SECTION 9: REDEEM HADIAH
// ============================================================

function openConfirmRedeem(rewardId, rewardName, rewardPoin) {
  pendingRedeemData = { rewardId, rewardName, rewardPoin };
  document.getElementById('confirm-redeem-text').textContent =
    `Tukar "${rewardName}" dengan ${rewardPoin.toLocaleString('id-ID')} poin?`;
  openModal('modal-confirm-redeem');
}

async function processRedeem() {
  if (!pendingRedeemData || !mvCurrentMemberId) return;

  const { rewardId, rewardName, rewardPoin } = pendingRedeemData;
  const member = await getMemberById(mvCurrentMemberId);

  if ((member.poin || 0) < rewardPoin) {
    showToast('Poin tidak mencukupi!', 'error');
    closeModal('modal-confirm-redeem');
    return;
  }

  const newPoin = (member.poin || 0) - rewardPoin;
  await updateMemberPoints(mvCurrentMemberId, newPoin);
  await addRedemption(mvCurrentMemberId, rewardId, rewardName, rewardPoin);

  // Update UI
  document.getElementById('mv-points').textContent = newPoin;
  await renderMvRewards(newPoin);
  await renderMvHistory(mvCurrentMemberId);

  closeModal('modal-confirm-redeem');
  showToast(`Berhasil menukar "${rewardName}"! 🎉`, 'success');
  pendingRedeemData = null;
}

// ============================================================
// SECTION 10: ADMIN — KELOLA MEMBER
// ============================================================

async function loadMembersTable(filter = '') {
  const tbody = document.getElementById('members-tbody');
  let members = await getAllMembers();

  if (filter) {
    filter = filter.toLowerCase();
    members = members.filter(m =>
      m.nama.toLowerCase().includes(filter) ||
      m.id.toLowerCase().includes(filter)
    );
  }

  tbody.innerHTML = '';

  if (members.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-3);padding:24px">Belum ada member</td></tr>`;
    return;
  }

  members.forEach(m => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><div class="table-avatar">${getInitials(m.nama)}</div></td>
      <td><strong>${m.nama}</strong></td>
      <td><code style="color:var(--text-2);font-size:0.8rem">${m.id}</code></td>
      <td><span class="badge-pill badge-points">${(m.poin || 0).toLocaleString('id-ID')} poin</span></td>
      <td style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-secondary btn-sm" onclick="showMemberQr('${m.id}', '${m.nama.replace(/'/g, "\\'")}')">QR</button>
        <button class="btn btn-secondary btn-sm" onclick="navigateToMemberView('${m.id}')">Detail</button>
        <button class="btn btn-danger btn-sm" onclick="confirmDeleteMember('${m.id}', '${m.nama.replace(/'/g, "\\'")}')">Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function handleAddMember(e) {
  e.preventDefault();
  const nama = document.getElementById('new-member-name').value.trim();
  let id = document.getElementById('new-member-id').value.trim().toUpperCase();

  if (!nama) return;
  if (!id) id = generateMemberId();

  // Cek duplikat ID
  const existing = await getMemberById(id);
  if (existing) {
    showToast('ID Member sudah digunakan!', 'error');
    return;
  }

  await createMember(id, nama);
  closeModal('modal-add-member');
  document.getElementById('form-add-member').reset();
  loadMembersTable();
  showToast(`Member "${nama}" (${id}) berhasil ditambahkan!`, 'success');
}

async function confirmDeleteMember(id, nama) {
  if (!confirm(`Hapus member "${nama}" (${id})? Tindakan ini tidak dapat dibatalkan.`)) return;
  await deleteMember(id);
  loadMembersTable();
  showToast(`Member "${nama}" dihapus.`, 'info');
}

function navigateToMemberView(memberId) {
  navigateTo('member-view');
  setTimeout(() => {
    document.getElementById('mv-search-input').value = memberId;
    loadMemberView(memberId);
  }, 100);
}

// ============================================================
// SECTION 11: ADMIN — KELOLA HADIAH
// ============================================================

async function loadAdminRewards() {
  const grid = document.getElementById('admin-rewards-grid');
  const rewards = await getAllRewards();
  grid.innerHTML = '';

  if (rewards.length === 0) {
    grid.innerHTML = '<p style="color:var(--text-2);font-size:0.88rem;">Belum ada hadiah. Klik "+ Tambah Hadiah" untuk mulai.</p>';
    return;
  }

  rewards.forEach(reward => {
    const card = document.createElement('div');
    card.className = 'reward-card';
    card.innerHTML = `
      <div class="reward-icon">◆</div>
      <div class="reward-name">${reward.nama}</div>
      ${reward.deskripsi ? `<div class="reward-desc">${reward.deskripsi}</div>` : ''}
      <div class="reward-points-req">◈ ${reward.poin_dibutuhkan.toLocaleString('id-ID')} Poin</div>
      <div class="admin-rewards-grid reward-card-admin-actions">
        <button class="btn btn-secondary btn-sm" onclick="openEditReward('${reward.id}', '${reward.nama.replace(/'/g, "\\'")}', ${reward.poin_dibutuhkan}, '${(reward.deskripsi || '').replace(/'/g, "\\'")}')">Edit</button>
        <button class="btn btn-danger btn-sm" onclick="confirmDeleteReward('${reward.id}', '${reward.nama.replace(/'/g, "\\'")}')">Hapus</button>
      </div>
    `;
    grid.appendChild(card);
  });
}

async function handleAddReward(e) {
  e.preventDefault();
  const id = document.getElementById('edit-reward-id').value;
  const nama = document.getElementById('reward-name').value.trim();
  const poin = parseInt(document.getElementById('reward-points').value);
  const deskripsi = document.getElementById('reward-desc').value.trim();

  if (!nama || !poin) return;

  await createOrUpdateReward(id || null, {
    nama, poin_dibutuhkan: poin, deskripsi: deskripsi || ''
  });

  closeModal('modal-add-reward');
  document.getElementById('form-add-reward').reset();
  document.getElementById('edit-reward-id').value = '';
  document.getElementById('reward-modal-title').textContent = 'Tambah Hadiah';
  loadAdminRewards();
  showToast(id ? 'Hadiah berhasil diperbarui!' : 'Hadiah berhasil ditambahkan!', 'success');
}

function openEditReward(id, nama, poin, deskripsi) {
  document.getElementById('reward-modal-title').textContent = 'Edit Hadiah';
  document.getElementById('edit-reward-id').value = id;
  document.getElementById('reward-name').value = nama;
  document.getElementById('reward-points').value = poin;
  document.getElementById('reward-desc').value = deskripsi;
  openModal('modal-add-reward');
}

async function confirmDeleteReward(id, nama) {
  if (!confirm(`Hapus hadiah "${nama}"?`)) return;
  await deleteReward(id);
  loadAdminRewards();
  showToast(`Hadiah "${nama}" dihapus.`, 'info');
}

// ============================================================
// SECTION 12: ADMIN — RIWAYAT TRANSAKSI
// ============================================================

async function loadTransactionsPage() {
  const [txns, redeems, members] = await Promise.all([
    getAllTransactions(),
    getAllRedemptions(),
    getAllMembers()
  ]);

  // Map member ID -> nama
  const memberMap = {};
  members.forEach(m => { memberMap[m.id] = m.nama; });

  // Transaksi
  const txnTbody = document.getElementById('txn-tbody');
  txnTbody.innerHTML = '';
  if (txns.length === 0) {
    txnTbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-3);padding:24px">Belum ada transaksi</td></tr>`;
  } else {
    txns.forEach(t => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="color:var(--text-2);font-size:0.82rem">${formatDate(t.created_at)}</td>
        <td>${memberMap[t.memberId] || t.memberId}</td>
        <td>${formatRupiah(t.nominal)}</td>
        <td><span class="badge-pill badge-points">+${t.poin} poin</span></td>
      `;
      txnTbody.appendChild(tr);
    });
  }

  // Penukaran
  const redeemTbody = document.getElementById('redeem-tbody');
  redeemTbody.innerHTML = '';
  if (redeems.length === 0) {
    redeemTbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-3);padding:24px">Belum ada penukaran</td></tr>`;
  } else {
    redeems.forEach(r => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="color:var(--text-2);font-size:0.82rem">${formatDate(r.created_at)}</td>
        <td>${memberMap[r.memberId] || r.memberId}</td>
        <td>${r.rewardName || '—'}</td>
        <td><span class="badge-pill" style="background:rgba(232,85,71,0.12);color:var(--danger)">−${r.poin} poin</span></td>
      `;
      redeemTbody.appendChild(tr);
    });
  }
}

// ============================================================
// SECTION 13: ADMIN — SETTINGS
// ============================================================

async function loadSettingsPage() {
  const settings = await getSettings();
  const input = document.getElementById('settings-ratio');
  input.value = settings.rasio_poin;
  updateSettingsPreview();

  // Statistik
  const [members, txns, rewards, redeems] = await Promise.all([
    getAllMembers(),
    getAllTransactions(),
    getAllRewards(),
    getAllRedemptions()
  ]);

  document.getElementById('stat-total-members').textContent = members.length;
  document.getElementById('stat-total-txn').textContent = txns.length;
  document.getElementById('stat-total-rewards').textContent = rewards.length;
  document.getElementById('stat-total-redeem').textContent = redeems.length;
}

function updateSettingsPreview() {
  const ratio = parseInt(document.getElementById('settings-ratio').value) || 10000;
  const preview = Math.floor(150000 / ratio);
  document.getElementById('settings-preview').textContent = preview;
}

async function saveSettingsHandler() {
  const ratio = parseInt(document.getElementById('settings-ratio').value);
  if (!ratio || ratio < 1) {
    showToast('Masukkan rasio poin yang valid!', 'error');
    return;
  }
  await saveSettings({ rasio_poin: ratio });
  showToast('Pengaturan berhasil disimpan!', 'success');
}

// ============================================================
// SECTION 14: QR CODE GENERATION (Admin View per Member)
// ============================================================

let modalQrInstance = null;
let currentModalQrMemberId = null;

function showMemberQr(memberId, nama) {
  currentModalQrMemberId = memberId;
  const container = document.getElementById('modal-qr-container');
  container.innerHTML = '';

  modalQrInstance = new QRCode(container, {
    text: memberId,
    width: 220, height: 220,
    colorDark: '#000000', colorLight: '#ffffff'
  });

  document.getElementById('qr-modal-name').textContent = `QR — ${nama}`;
  document.getElementById('qr-modal-id').textContent = memberId;
  openModal('modal-member-qr');
}

function downloadQrCode(containerId, filename) {
  const canvas = document.querySelector(`#${containerId} canvas`);
  if (!canvas) {
    showToast('QR Code belum siap. Coba lagi.', 'error');
    return;
  }
  const link = document.createElement('a');
  link.download = `${filename || 'qrcode'}.png`;
  link.href = canvas.toDataURL();
  link.click();
}

// ============================================================
// SECTION 15: MODAL MANAGEMENT
// ============================================================

function openModal(modalId) {
  document.getElementById(modalId).classList.remove('hidden');
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.add('hidden');
}

// Tutup modal dengan klik luar atau tombol close
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.add('hidden');
  }
  if (e.target.classList.contains('modal-close')) {
    e.target.closest('.modal-overlay').classList.add('hidden');
  }
});

// ============================================================
// SECTION 16: MOBILE SIDEBAR
// ============================================================

function openMobileSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebar-overlay').classList.add('active');
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  const overlay = document.getElementById('sidebar-overlay');
  if (overlay) overlay.classList.remove('active');
}

// ============================================================
// SECTION 17: TABS
// ============================================================

function initTabs(container) {
  container.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.dataset.tab;
      const parent = btn.closest('.page') || document.body;

      parent.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      parent.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      const tabContent = parent.querySelector(`#${tabId}`);
      if (tabContent) tabContent.classList.add('active');
    });
  });
}

// ============================================================
// SECTION 18: APPLICATION STARTUP
// ============================================================

function showApp() {
  document.getElementById('app').classList.remove('hidden');
  initScanner();
  initTabs(document.body);
  setupEventListeners();
  loadPageData(currentPage);
}

function setupEventListeners() {
  // Sidebar navigation
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(item.dataset.page);
    });
  });

  // Mobile sidebar toggle
  document.getElementById('menu-toggle')?.addEventListener('click', openMobileSidebar);

  // Sidebar overlay (untuk menutup)
  const overlay = document.createElement('div');
  overlay.id = 'sidebar-overlay';
  overlay.className = 'sidebar-overlay';
  overlay.addEventListener('click', closeMobileSidebar);
  document.body.appendChild(overlay);

  // Scanner buttons
  document.getElementById('start-scan-btn')?.addEventListener('click', startScanner);
  document.getElementById('stop-scan-btn')?.addEventListener('click', stopScanner);

  // Manual member search
  document.getElementById('manual-search-btn')?.addEventListener('click', () => {
    const id = document.getElementById('manual-member-id').value.trim().toUpperCase();
    if (id) loadMemberCard(id);
  });
  document.getElementById('manual-member-id')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('manual-search-btn').click();
  });

  // Close member card
  document.getElementById('close-member-card')?.addEventListener('click', () => {
    document.getElementById('member-card').classList.add('hidden');
    document.getElementById('scan-empty').classList.remove('hidden');
    activeMemberId = null;
  });

  // Transaction amount preview
  document.getElementById('txn-amount')?.addEventListener('input', updatePoinPreview);

  // Add transaction
  document.getElementById('add-transaction-btn')?.addEventListener('click', processTransaction);

  // Member View search
  document.getElementById('mv-search-btn')?.addEventListener('click', () => {
    const q = document.getElementById('mv-search-input').value.trim();
    if (q) findAndLoadMemberView(q);
  });
  document.getElementById('mv-search-input')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('mv-search-btn').click();
  });

  // Add member modal
  document.getElementById('open-add-member-btn')?.addEventListener('click', () => openModal('modal-add-member'));
  document.getElementById('form-add-member')?.addEventListener('submit', handleAddMember);

  // Add reward modal
  document.getElementById('open-add-reward-btn')?.addEventListener('click', () => {
    document.getElementById('reward-modal-title').textContent = 'Tambah Hadiah';
    document.getElementById('edit-reward-id').value = '';
    document.getElementById('form-add-reward').reset();
    openModal('modal-add-reward');
  });
  document.getElementById('form-add-reward')?.addEventListener('submit', handleAddReward);

  // Confirm redeem
  document.getElementById('confirm-redeem-yes')?.addEventListener('click', processRedeem);
  document.getElementById('confirm-redeem-no')?.addEventListener('click', () => closeModal('modal-confirm-redeem'));

  // Settings
  document.getElementById('settings-ratio')?.addEventListener('input', updateSettingsPreview);
  document.getElementById('save-settings-btn')?.addEventListener('click', saveSettingsHandler);

  // Member search filter (admin)
  document.getElementById('member-search')?.addEventListener('input', (e) => {
    loadMembersTable(e.target.value);
  });

  // Download QR (member view)
  document.getElementById('mv-download-qr')?.addEventListener('click', () => {
    downloadQrCode('mv-qr-code', `QR-${mvCurrentMemberId}`);
  });

  // Download QR (modal)
  document.getElementById('modal-download-qr')?.addEventListener('click', () => {
    downloadQrCode('modal-qr-container', `QR-${currentModalQrMemberId}`);
  });

  // Reset Firebase
  document.getElementById('reset-firebase-btn')?.addEventListener('click', () => {
    if (confirm('Reset konfigurasi Firebase? Anda perlu memasukkan ulang config.')) {
      localStorage.removeItem('loyalpoin_firebase_config');
      location.reload();
    }
  });
}

/** Cari member berdasarkan ID atau nama (untuk member view) */
async function findAndLoadMemberView(query) {
  query = query.trim();

  // Coba sebagai ID langsung
  let member = await getMemberById(query.toUpperCase());

  // Jika tidak ketemu, cari berdasarkan nama
  if (!member) {
    const all = await getAllMembers();
    member = all.find(m => m.nama.toLowerCase() === query.toLowerCase());
    if (member) member = await getMemberById(member.id);
  }

  if (!member) {
    showToast('Member tidak ditemukan!', 'error');
    return;
  }

  loadMemberView(member.id);
}

// ============================================================
// SECTION 19: FIREBASE SETUP FORM
// ============================================================

document.getElementById('firebase-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const config = {
    apiKey:      document.getElementById('fb-apiKey').value.trim(),
    authDomain:  document.getElementById('fb-authDomain').value.trim(),
    databaseURL: document.getElementById('fb-databaseURL').value.trim(),
    projectId:   document.getElementById('fb-projectId').value.trim()
  };

  const ok = initFirebase(config);
  if (ok) {
    // Test koneksi
    try {
      await db.ref('settings').once('value');
      saveFirebaseConfig(config);
      closeModal('firebase-modal');
      showApp();
      showToast('Firebase berhasil terhubung! 🎉', 'success');
    } catch (err) {
      showToast('Gagal terhubung ke Firebase. Cek konfigurasi Anda.', 'error');
    }
  } else {
    showToast('Konfigurasi Firebase tidak valid!', 'error');
  }
});

// ============================================================
// SECTION 20: MAIN INIT
// ============================================================

window.addEventListener('DOMContentLoaded', () => {
  // Hapus loading screen setelah animasi selesai
  setTimeout(() => {
    const ls = document.getElementById('loading-screen');
    if (ls) ls.remove();
  }, 1800);

  // Cek apakah sudah ada config Firebase tersimpan
  setTimeout(() => {
    const savedConfig = loadFirebaseConfig();
    if (savedConfig) {
      const ok = initFirebase(savedConfig);
      if (ok) {
        // Verifikasi koneksi
        db.ref('settings').once('value')
          .then(() => {
            showApp();
          })
          .catch(() => {
            openModal('firebase-modal');
          });
      } else {
        openModal('firebase-modal');
      }
    } else {
      openModal('firebase-modal');
    }
  }, 1600);
});
