'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, buatKlienSementara } from '@/lib/supabase';
import { angka, tgl } from '@/lib/format';
import { AIPlus } from '@/components/admin/AdminIcons';

const KOP_KOSONG = { nama: '', lokasi: '', alamat: '', kontak: '' };
const ADMIN_KOSONG = { email: '', nama: '', password: '' };

function FormKoperasi({ awal, onSimpan, onBatal, judul, tombol }) {
  const [f, setF] = useState(awal);
  const [simpan, setSimpan] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="card" onSubmit={async (e) => { e.preventDefault(); setSimpan(true); await onSimpan(f); setSimpan(false); }}>
      <h3>{judul}</h3>
      <div className="row">
        <div className="field"><label>Nama koperasi</label><input className="input" required value={f.nama} onChange={set('nama')} placeholder="cth. KUD Tani Makmur" /></div>
        <div className="field"><label>Lokasi (kabupaten/kecamatan)</label><input className="input" value={f.lokasi || ''} onChange={set('lokasi')} placeholder="cth. Pesawaran" /></div>
      </div>
      <div className="row">
        <div className="field"><label>Alamat</label><input className="input" value={f.alamat || ''} onChange={set('alamat')} /></div>
        <div className="field"><label>Kontak</label><input className="input" value={f.kontak || ''} onChange={set('kontak')} placeholder="No. WA kepala koperasi" /></div>
      </div>
      <div className="ad-actions">
        <button className="btn" disabled={simpan}>{simpan ? 'Menyimpan...' : tombol}</button>
        <button type="button" className="btn secondary" onClick={onBatal}>Batal</button>
      </div>
    </form>
  );
}

export default function PengelolaPage() {
  const [kop, setKop] = useState([]);
  const [profil, setProfil] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');
  const [memuat, setMemuat] = useState(true);
  const [tambahKop, setTambahKop] = useState(false);
  const [ubah, setUbah] = useState(null);       // id koperasi yang sedang diubah
  const [formAdmin, setFormAdmin] = useState(null); // id koperasi yang sedang ditambah admin
  const [fa, setFa] = useState(ADMIN_KOSONG);
  const [prosesAdmin, setProsesAdmin] = useState(false);

  const load = useCallback(async () => {
    const [k, p, a] = await Promise.all([
      supabase.from('koperasi').select('*').order('created_at', { ascending: true }),
      supabase.from('profiles').select('id, role, koperasi_id, is_active, menunggu'),
      supabase.rpc('daftar_admin_koperasi'),
    ]);
    setMemuat(false);
    const err = k.error || p.error || a.error;
    if (err) { setMsg(err.message); return; }
    setKop(k.data); setProfil(p.data); setAdmins(Array.isArray(a.data) ? a.data : []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const hitung = useMemo(() => {
    const m = {};
    for (const p of profil) {
      if (!p.koperasi_id || p.role !== 'petani') continue;
      m[p.koperasi_id] = m[p.koperasi_id] || { aktif: 0, menunggu: 0 };
      if (p.menunggu) m[p.koperasi_id].menunggu += 1;
      else if (p.is_active) m[p.koperasi_id].aktif += 1;
    }
    return m;
  }, [profil]);

  const tanpaKoperasi = profil.filter((p) => p.role === 'petani' && !p.koperasi_id).length;

  async function simpanKoperasiBaru(f) {
    setMsg(''); setOk('');
    const { error } = await supabase.from('koperasi').insert({
      nama: f.nama.trim(), lokasi: f.lokasi.trim() || null, alamat: f.alamat.trim() || null, kontak: f.kontak.trim() || null,
    });
    if (error) { setMsg(error.message); return; }
    setOk(`Koperasi "${f.nama.trim()}" ditambahkan. Langkah berikutnya: tambahkan admin (kepala koperasi).`);
    setTambahKop(false); load();
  }

  async function simpanUbah(id, f) {
    setMsg(''); setOk('');
    const { error } = await supabase.from('koperasi').update({
      nama: f.nama.trim(), lokasi: (f.lokasi || '').trim() || null, alamat: (f.alamat || '').trim() || null, kontak: (f.kontak || '').trim() || null,
    }).eq('id', id);
    if (error) { setMsg(error.message); return; }
    setUbah(null); load();
  }

  async function toggleKoperasi(k) {
    const pesan = k.is_active
      ? `Nonaktifkan ${k.nama}? Admin dan petani koperasi ini tidak bisa masuk sampai diaktifkan lagi. Data tidak dihapus.`
      : `Aktifkan kembali ${k.nama}?`;
    if (!confirm(pesan)) return;
    const { error } = await supabase.from('koperasi').update({ is_active: !k.is_active }).eq('id', k.id);
    if (error) setMsg(error.message); else load();
  }

  async function toggleAdmin(a) {
    if (!confirm(a.is_active ? `Nonaktifkan admin ${a.nama}?` : `Aktifkan kembali admin ${a.nama}?`)) return;
    const { error } = await supabase.from('profiles').update({ is_active: !a.is_active }).eq('id', a.id);
    if (error) setMsg(error.message); else load();
  }

  async function simpanAdmin(e, k) {
    e.preventDefault();
    setMsg(''); setOk('');
    const email = fa.email.trim().toLowerCase();
    setProsesAdmin(true);

    // Bila password diisi, buatkan akun baru dulu (lewat klien sementara agar sesi pengelola tetap).
    let akunBaru = false;
    if (fa.password) {
      if (fa.password.length < 6) { setMsg('Password sementara minimal 6 karakter.'); setProsesAdmin(false); return; }
      const temp = buatKlienSementara();
      const { data, error } = await temp.auth.signUp({
        email, password: fa.password, options: { data: { nama: fa.nama.trim() || email.split('@')[0] } },
      });
      if (error && !/already|registered/i.test(error.message)) { setMsg(error.message); setProsesAdmin(false); return; }
      // Supabase tidak membuat akun baru bila email sudah terdaftar (identities kosong / error "already registered")
      akunBaru = !error && Boolean(data?.user) && !(data.user.identities && data.user.identities.length === 0);
    }

    const { error } = await supabase.rpc('jadikan_admin', { p_email: email, p_koperasi: k.id });
    setProsesAdmin(false);
    if (error) {
      setMsg(/belum terdaftar/.test(error.message)
        ? `${error.message} Isi password sementara untuk membuatkan akun baru.`
        : error.message);
      return;
    }
    setOk(`${email} sekarang admin ${k.nama}.` + (akunBaru
      ? ' Berikan email dan password sementara tadi kepada kepala koperasi.'
      : fa.password
        ? ' Email ini sudah punya akun, jadi password sementara TIDAK dipakai. Ia masuk dengan password lamanya, lalu keluar-masuk sekali.'
        : ' Minta ia keluar lalu masuk kembali.'));
    setFa(ADMIN_KOSONG); setFormAdmin(null); load();
  }

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>Kelola Koperasi</h1>
          <p className="muted">Setiap koperasi punya kepala koperasi (admin) sendiri. Admin hanya bisa melihat dan mengelola data koperasinya.</p>
        </div>
        {!tambahKop && <button className="btn" onClick={() => { setTambahKop(true); setOk(''); }}><AIPlus /><span>Tambah Koperasi</span></button>}
      </div>
      {msg && <div className="alert">{msg}</div>}
      {ok && <div className="alert success" role="status">{ok}</div>}

      {tambahKop && (
        <FormKoperasi awal={KOP_KOSONG} judul="Koperasi baru" tombol="Simpan koperasi"
          onSimpan={simpanKoperasiBaru} onBatal={() => setTambahKop(false)} />
      )}

      <section className="ad-stats jk-3" aria-label="Ringkasan platform">
        <article className="ad-stat"><h2>Koperasi Aktif</h2><p className="ad-stat-val">{angka(kop.filter((k) => k.is_active).length)}</p></article>
        <article className="ad-stat"><h2>Petani Aktif</h2><p className="ad-stat-val">{angka(Object.values(hitung).reduce((a, h) => a + h.aktif, 0))}</p></article>
        <article className="ad-stat"><h2>Menunggu Persetujuan</h2><p className="ad-stat-val">{angka(Object.values(hitung).reduce((a, h) => a + h.menunggu, 0))}</p></article>
      </section>

      {tanpaKoperasi > 0 && (
        <div className="alert info">{tanpaKoperasi} akun petani belum terhubung ke koperasi mana pun. Hubungkan lewat SQL Editor (lihat README) atau minta petani mendaftar ulang.</div>
      )}

      {memuat && <p className="muted">Memuat...</p>}
      {!memuat && kop.length === 0 && <div className="card"><p className="muted">Belum ada koperasi. Klik “Tambah Koperasi”.</p></div>}

      <div className="pg-kop">
        {kop.map((k) => {
          if (ubah === k.id) {
            return <FormKoperasi key={k.id} awal={k} judul={`Ubah ${k.nama}`} tombol="Simpan perubahan"
              onSimpan={(f) => simpanUbah(k.id, f)} onBatal={() => setUbah(null)} />;
          }
          const h = hitung[k.id] || { aktif: 0, menunggu: 0 };
          const adm = admins.filter((a) => a.koperasi_id === k.id);
          return (
            <article className="card" key={k.id}>
              <div className="pg-kop-head">
                <div>
                  <h3>{k.nama} <span className={`badge ${k.is_active ? 'ok' : 'off'}`}>{k.is_active ? 'Aktif' : 'Nonaktif'}</span></h3>
                  <p className="muted" style={{ margin: '4px 0 0' }}>
                    {[k.lokasi, k.alamat, k.kontak].filter(Boolean).join(' · ') || 'Lokasi dan kontak belum diisi'} · dibuat {tgl(k.created_at)}
                  </p>
                </div>
                <div className="ad-actions">
                  <button className="btn small secondary" onClick={() => { setUbah(k.id); setOk(''); }}>Ubah</button>
                  <button className={`btn small ${k.is_active ? 'danger' : ''}`} onClick={() => toggleKoperasi(k)}>{k.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                </div>
              </div>

              <p className="pg-angka" style={{ marginTop: 12 }}>
                <span><b>{angka(h.aktif)}</b> petani aktif</span>
                <span><b>{angka(h.menunggu)}</b> menunggu persetujuan</span>
                <span><b>{angka(adm.filter((a) => a.is_active).length)}</b> admin aktif</span>
              </p>

              <div style={{ marginTop: 12 }}>
                <div className="muted" style={{ marginBottom: 6 }}>Admin (kepala koperasi)</div>
                <div className="pg-admins">
                  {adm.length === 0 && <span className="alert info" style={{ margin: 0 }}>Belum ada admin. Koperasi ini belum bisa dikelola.</span>}
                  {adm.map((a) => (
                    <span key={a.id} className={`pg-admin${a.is_active ? '' : ' off'}`}>
                      <span><b>{a.nama}</b> · {a.email}</span>
                      <button type="button" className="btn small secondary" onClick={() => toggleAdmin(a)}>{a.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                    </span>
                  ))}
                  {formAdmin !== k.id && (
                    <button type="button" className="btn small" onClick={() => { setFormAdmin(k.id); setFa(ADMIN_KOSONG); setOk(''); }}>+ Tambah admin</button>
                  )}
                </div>
              </div>

              {formAdmin === k.id && (
                <form onSubmit={(e) => simpanAdmin(e, k)} style={{ marginTop: 14 }}>
                  <p className="muted">Masukkan email akun yang sudah terdaftar, atau isi juga password sementara untuk membuatkan akun baru.</p>
                  <div className="row">
                    <div className="field"><label>Email</label>
                      <input className="input" type="email" required autoCapitalize="none" value={fa.email} onChange={(e) => setFa({ ...fa, email: e.target.value })} /></div>
                    <div className="field"><label>Nama (untuk akun baru)</label>
                      <input className="input" value={fa.nama} onChange={(e) => setFa({ ...fa, nama: e.target.value })} /></div>
                    <div className="field"><label>Password sementara (untuk akun baru)</label>
                      <input className="input" type="text" minLength={6} autoComplete="off" value={fa.password} onChange={(e) => setFa({ ...fa, password: e.target.value })} /></div>
                  </div>
                  <div className="ad-actions">
                    <button className="btn" disabled={prosesAdmin}>{prosesAdmin ? 'Memproses...' : 'Jadikan admin'}</button>
                    <button type="button" className="btn secondary" onClick={() => setFormAdmin(null)} disabled={prosesAdmin}>Batal</button>
                  </div>
                </form>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
