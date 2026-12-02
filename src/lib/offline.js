// Penyimpanan lokal untuk mode offline (IndexedDB, tanpa pustaka tambahan).
//   antrean : draft yang belum terunggah (setoran panen, petani baru, lahan baru)
//   cache   : salinan data terakhir agar halaman tetap bisa dibuka tanpa sinyal
const NAMA_DB = 'kakaokita-offline';
const VERSI = 1;

let dbPromise = null;

function buka() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Penyimpanan offline tidak didukung di browser ini.'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAMA_DB, VERSI);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('antrean')) db.createObjectStore('antrean', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbPromise = null; reject(req.error || new Error('Gagal membuka penyimpanan offline.')); };
    });
  }
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await buka();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let hasil;
    const r = fn(s);
    if (r) r.onsuccess = () => { hasil = r.result; };
    t.oncomplete = () => resolve(hasil);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Penyimpanan offline gagal.'));
  });
}

// ID unik untuk draft (cadangan untuk browser lama tanpa crypto.randomUUID).
export function idBaru() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

// ---- Antrean draft -------------------------------------------------------
export const antrean = {
  semua: async () => ((await tx('antrean', 'readonly', (s) => s.getAll())) || []).sort((a, b) => a.dibuat - b.dibuat),
  tambah: (item) => tx('antrean', 'readwrite', (s) => s.put(item)),
  ubah: async (id, patch) => {
    const db = await buka();
    return new Promise((resolve, reject) => {
      const t = db.transaction('antrean', 'readwrite');
      const s = t.objectStore('antrean');
      const g = s.get(id);
      g.onsuccess = () => { if (g.result) s.put({ ...g.result, ...patch }); };
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
  },
  hapus: (id) => tx('antrean', 'readwrite', (s) => s.delete(id)),
};

// ---- Cache data ----------------------------------------------------------
export async function simpanCache(key, value) {
  try { await tx('cache', 'readwrite', (s) => s.put({ key, value, waktu: Date.now() })); } catch { /* cache bersifat tambahan */ }
}
export async function bacaCache(key) {
  try { return (await tx('cache', 'readonly', (s) => s.get(key))) || null; } catch { return null; }
}

// Dipanggil saat keluar akun: cache data dihapus (privasi di perangkat bersama).
// Draft yang belum terunggah TIDAK dihapus; ia hanya diunggah oleh akun pemiliknya.
export async function bersihkanSesiLokal() {
  try { await tx('cache', 'readwrite', (s) => s.clear()); } catch { /* abaikan */ }
  try { localStorage.removeItem('kk_profil'); localStorage.removeItem('kk_siap_offline'); } catch { /* abaikan */ }
}

// Kesalahan karena tidak ada jaringan (bukan kesalahan data).
export function errorJaringan(err) {
  if (!err) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const m = String(err.message || err);
  return err.name === 'AuthRetryableFetchError' || err instanceof TypeError || /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(m);
}

// Ambil data dari server; bila tidak ada jaringan, pakai salinan terakhir.
// fetcher() mengembalikan { data, error } seperti query Supabase.
export async function ambilDenganCache(key, fetcher) {
  let res;
  try {
    res = await fetcher();
  } catch (e) {
    res = { data: null, error: e };
  }
  if (!res.error) {
    simpanCache(key, res.data);
    return { data: res.data, error: null, dariCache: false };
  }
  if (errorJaringan(res.error)) {
    const c = await bacaCache(key);
    if (c) return { data: c.value, error: null, dariCache: true, waktu: c.waktu };
    return { data: null, error: new Error('Tidak ada sinyal dan belum ada data tersimpan. Buka halaman ini sekali saat online.'), dariCache: false };
  }
  return { ...res, dariCache: false };
}

// Pesan yang ramah untuk kesalahan jaringan; selain itu pesan aslinya.
export function pesanError(err) {
  if (errorJaringan(err)) return 'Sedang offline, data terbaru belum bisa dimuat. Data yang kamu input tetap tersimpan sebagai draft.';
  return err?.message || String(err);
}

// Dipanggil sebelum keluar akun: ingatkan bila masih ada draft yang belum terunggah.
export async function konfirmasiKeluar() {
  try {
    const sisa = (await antrean.semua()).filter((i) => i.status !== 'gagal').length;
    if (sisa === 0) return true;
    return confirm(
      `Masih ada ${sisa} draft yang belum terunggah. Draft tetap tersimpan di perangkat ini dan diunggah saat akun ini masuk lagi dengan koneksi internet. ` +
      'Perhatian: tanpa internet kamu tidak bisa masuk lagi. Tetap keluar?'
    );
  } catch { return true; }
}
