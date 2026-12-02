'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase, buatKlienSementara } from '@/lib/supabase';
import { antrean, errorJaringan, idBaru } from '@/lib/offline';
import { jalankanSinkron, kirimSatu } from '@/lib/sync';
import { useProfile } from '@/components/RoleGuard';
import { angka, tgl } from '@/lib/format';
import './sinkron.css';

const SyncContext = createContext(null);
export const useSync = () => useContext(SyncContext);

// Memanggil fungsi `muat` lagi setiap kali ada draft yang berhasil terunggah (agar tabel ikut segar).
export function useSetelahSinkron(muat) {
  const ref = useRef(muat);
  ref.current = muat;
  useEffect(() => {
    const h = () => ref.current?.();
    window.addEventListener('kk-sinkron', h);
    return () => window.removeEventListener('kk-sinkron', h);
  }, []);
}

export function ringkasDraft(i) {
  const d = i.data || {};
  if (i.tipe === 'panen') return `Setoran panen ${angka(d.berat_kg, 1)} kg (${tgl(d.tanggal)})${d.petani_nama ? ` · ${d.petani_nama}` : ''}`;
  if (i.tipe === 'petani') return `Petani baru: ${d.nama} (${d.email})`;
  if (i.tipe === 'lahan') return `Lahan "${d.nama}" ${angka(d.luas_ha, 2)} ha${d.petani_nama ? ` · ${d.petani_nama}` : ''}`;
  return 'Draft';
}

const RUTE = {
  admin: ['/admin', '/admin/anggota', '/admin/panen'],
  petani: ['/petani', '/petani/setor', '/petani/panen', '/petani/lahan'],
};

// Mengunduh halaman dan file JS/CSS-nya agar tetap bisa dibuka tanpa sinyal (disimpan service worker).
async function siapkanOffline(role) {
  try {
    // service worker belum mengendalikan halaman ini (kunjungan pertama): ulangi di kunjungan berikutnya
    if (!navigator.serviceWorker?.controller) return;
    const kunci = `kk_siap_offline_${role}`;
    const terakhir = Number(localStorage.getItem(kunci) || 0);
    if (Date.now() - terakhir < 6 * 3600 * 1000) return;
    const aset = new Set();
    for (const rute of RUTE[role] || []) {
      const res = await fetch(rute, { credentials: 'same-origin' });
      if (!res.ok) continue;
      const html = await res.text();
      for (const m of html.matchAll(/\/_next\/static\/[^"'\\\s)]+\.(?:js|css)/g)) aset.add(m[0]);
    }
    for (const url of aset) await fetch(url).catch(() => {});
    localStorage.setItem(kunci, String(Date.now()));
  } catch { /* penyiapan offline bersifat tambahan */ }
}

export default function SyncProvider({ children }) {
  const profile = useProfile();
  const userId = profile?.id;
  const role = profile?.role === 'petani' ? 'petani' : 'admin';
  const [online, setOnline] = useState(true);
  const [items, setItems] = useState([]);
  const [jalan, setJalan] = useState(false);
  const [info, setInfo] = useState('');
  const [buka, setBuka] = useState(false);
  const berjalan = useRef(false);

  const muat = useCallback(async () => {
    try {
      const semua = await antrean.semua();
      setItems(semua.filter((i) => i.userId === userId));
    } catch { setItems([]); }
  }, [userId]);

  const sinkronSekarang = useCallback(async () => {
    if (!userId || berjalan.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    berjalan.current = true;
    setJalan(true);
    try {
      const jalankan = () => jalankanSinkron({ db: antrean, supabase, buatKlienSementara, userId });
      // Kunci antar-tab: hanya satu tab yang mengunggah pada satu waktu.
      const hasil = navigator.locks
        ? await navigator.locks.request('kakaokita-sinkron', { ifAvailable: true }, (l) => (l ? jalankan() : null))
        : await jalankan();
      if (hasil) {
        if (hasil.berhasil > 0) {
          setInfo(`${hasil.berhasil} draft berhasil diunggah.`);
          window.dispatchEvent(new Event('kk-sinkron'));
        }
        if (hasil.berhenti && hasil.berhenti.jenis !== 'jaringan') setInfo(hasil.berhenti.pesan);
      }
    } catch (e) {
      if (!errorJaringan(e)) setInfo(e.message || 'Sinkronisasi gagal.');
    } finally {
      berjalan.current = false;
      setJalan(false);
      muat();
    }
  }, [userId, muat]);

  // Dipakai form: simpan sebagai draft, lalu kirim langsung bila ada sinyal.
  const kirim = useCallback(async ({ tipe, data, foto = null }) => {
    const item = {
      id: idBaru(), tipe, userId, dibuat: Date.now(), status: 'menunggu', pesan: null, data, foto,
    };
    const hasil = await kirimSatu({ db: antrean, supabase, buatKlienSementara, item });
    await muat();
    if (hasil.status === 'terkirim') window.dispatchEvent(new Event('kk-sinkron'));
    return hasil;
  }, [userId, muat]);

  const hapusDraft = useCallback(async (id) => {
    const semua = await antrean.semua();
    // draft lain yang bergantung pada petani draft ini ikut dihapus
    for (const x of semua) if (x.id === id || x.data?.petani_ref === id) await antrean.hapus(x.id);
    await muat();
  }, [muat]);

  const cobaLagi = useCallback(async (id) => {
    await antrean.ubah(id, { status: 'menunggu', pesan: null });
    await muat();
    sinkronSekarang();
  }, [muat, sinkronSekarang]);

  useEffect(() => { muat(); }, [muat]);

  useEffect(() => {
    setOnline(navigator.onLine !== false);
    const naik = () => { setOnline(true); sinkronSekarang(); siapkanOffline(role); };
    const turun = () => setOnline(false);
    const fokus = () => { if (document.visibilityState === 'visible') sinkronSekarang(); };
    window.addEventListener('online', naik);
    window.addEventListener('offline', turun);
    document.addEventListener('visibilitychange', fokus);
    const t = setInterval(sinkronSekarang, 45000);
    if (navigator.onLine !== false) { sinkronSekarang(); siapkanOffline(role); }
    return () => {
      window.removeEventListener('online', naik);
      window.removeEventListener('offline', turun);
      document.removeEventListener('visibilitychange', fokus);
      clearInterval(t);
    };
  }, [sinkronSekarang, role]);

  useEffect(() => { if (!info) return; const t = setTimeout(() => setInfo(''), 8000); return () => clearTimeout(t); }, [info]);

  const menunggu = items.filter((i) => i.status !== 'gagal');
  const gagal = items.filter((i) => i.status === 'gagal');
  const tampil = !online || items.length > 0 || info;

  const nilai = { online, items, menunggu, gagal, jalan, kirim, sinkronSekarang, hapusDraft, cobaLagi };

  return (
    <SyncContext.Provider value={nilai}>
      {children}
      {tampil && (
        <div className={`sk-bar${!online ? ' offline' : gagal.length ? ' gagal' : ''}`} role="status" aria-live="polite">
          <div className="sk-head">
            <span className="sk-dot" aria-hidden="true" />
            <span className="sk-teks">
              {!online && <b>Mode offline. </b>}
              {jalan && online ? 'Mengunggah draft...' : (
                menunggu.length > 0
                  ? `${menunggu.length} draft menunggu diunggah${!online ? '; akan terkirim otomatis saat online.' : '.'}`
                  : !online ? 'Data baru disimpan sebagai draft di perangkat ini.' : info
              )}
              {gagal.length > 0 && ` ${gagal.length} draft ditolak, perlu dicek.`}
            </span>
            {online && menunggu.length > 0 && !jalan && <button type="button" className="sk-btn" onClick={sinkronSekarang}>Unggah sekarang</button>}
            {items.length > 0 && <button type="button" className="sk-btn ghost" onClick={() => setBuka((v) => !v)}>{buka ? 'Tutup' : 'Lihat draft'}</button>}
          </div>
          {info && menunggu.length > 0 && <p className="sk-info">{info}</p>}
          {buka && items.length > 0 && (
            <ul className="sk-list">
              {items.map((i) => (
                <li key={i.id} className={i.status === 'gagal' ? 'gagal' : ''}>
                  <div>
                    <b>{ringkasDraft(i)}</b>
                    {i.pesan && <span className="sk-pesan">{i.pesan}</span>}
                  </div>
                  <div className="sk-aksi">
                    {i.status === 'gagal' && <button type="button" className="sk-btn ghost" onClick={() => cobaLagi(i.id)}>Coba lagi</button>}
                    <button type="button" className="sk-btn ghost" onClick={() => { if (confirm('Hapus draft ini? Data yang belum terunggah akan hilang.')) hapusDraft(i.id); }}>Hapus</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </SyncContext.Provider>
  );
}
