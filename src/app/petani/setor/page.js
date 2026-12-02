'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useProfile } from '@/components/RoleGuard';
import { useSync, useSetelahSinkron } from '@/components/SyncProvider';
import { ambilDenganCache, pesanError } from '@/lib/offline';
import { angka, tgl } from '@/lib/format';

const MAKS_KG = 50000; // sama dengan batas di supabase/offline_sync.sql
const MAKS_HARI_LALU = 60;

function tanggalBatas(selisihHari) {
  const d = new Date();
  d.setDate(d.getDate() + selisihHari);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function SetorHasil() {
  const profile = useProfile();
  const { items, online, kirim } = useSync();
  const [rows, setRows] = useState([]);
  const [dariCache, setDariCache] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');
  const [simpan, setSimpan] = useState(false);
  const [f, setF] = useState({ tanggal: tanggalBatas(0), berat_kg: '', kualitas: 'baik' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const muat = useCallback(async () => {
    const r = await ambilDenganCache(`${profile.id}:setoran`, () =>
      supabase.from('harvests').select('*').eq('petani_id', profile.id).order('tanggal', { ascending: false }).order('created_at', { ascending: false }).limit(30));
    if (r.error) { setMsg(pesanError(r.error)); return; }
    setMsg('');
    setRows(r.data);
    setDariCache(r.dariCache);
  }, [profile.id]);
  useEffect(() => { muat(); }, [muat]);
  useSetelahSinkron(muat);

  const draft = items.filter((i) => i.tipe === 'panen');

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setOk('');
    const kg = Number(String(f.berat_kg).replace(',', '.'));
    if (!(kg > 0)) { setMsg('Berat harus lebih dari 0 kg.'); return; }
    if (kg > MAKS_KG) { setMsg(`Berat satu setoran maksimal ${angka(MAKS_KG, 0)} kg. Periksa lagi angkanya.`); return; }
    if (f.tanggal > tanggalBatas(1)) { setMsg('Tanggal tidak boleh di masa depan.'); return; }
    if (f.tanggal < tanggalBatas(-MAKS_HARI_LALU)) { setMsg(`Tanggal setoran maksimal ${MAKS_HARI_LALU} hari ke belakang. Untuk panen lebih lama, hubungi admin koperasi.`); return; }

    setSimpan(true);
    try {
      const h = await kirim({
        tipe: 'panen',
        data: { petani_id: profile.id, tanggal: f.tanggal, berat_kg: kg, kualitas: f.kualitas, sumber: 'petani' },
      });
      if (h.status === 'ditolak') {
        setMsg(/sumber/.test(h.pesan || '')
          ? 'Fitur setor hasil belum diaktifkan di database. Minta admin menjalankan supabase/offline_sync.sql.'
          : h.pesan);
        return;
      }
      setOk(h.status === 'terkirim'
        ? `Setoran ${angka(kg, 1)} kg sudah terkirim ke koperasi.`
        : `Setoran ${angka(kg, 1)} kg tersimpan sebagai draft di perangkat ini. Akan terkirim otomatis begitu ada internet.`);
      setF({ ...f, berat_kg: '' });
      muat();
    } catch (err) {
      setMsg(err.message || 'Setoran gagal disimpan.');
    } finally {
      setSimpan(false);
    }
  }

  return (
    <>
      <h1>Setor Hasil Panen</h1>
      <p className="muted">Catat hasil panenmu. Tanpa sinyal pun bisa: setoran disimpan di HP dan terkirim otomatis saat ada internet.</p>
      {msg && <div className="alert">{msg}</div>}
      {ok && <div className="alert success" role="status">{ok}</div>}

      <form className="card" onSubmit={submit}>
        <h3>Setoran baru</h3>
        {!online && <div className="alert info">Sedang offline. Setoran akan disimpan sebagai draft.</div>}
        <div className="row">
          <div className="field"><label htmlFor="s-tgl">Tanggal panen</label>
            <input id="s-tgl" className="input" type="date" required max={tanggalBatas(1)} min={tanggalBatas(-MAKS_HARI_LALU)} value={f.tanggal} onChange={set('tanggal')} /></div>
          <div className="field"><label htmlFor="s-kg">Berat (kg)</label>
            <input id="s-kg" className="input" inputMode="decimal" required placeholder="mis. 45.5" value={f.berat_kg} onChange={set('berat_kg')} /></div>
          <div className="field"><label htmlFor="s-kual">Kualitas</label>
            <select id="s-kual" className="input" value={f.kualitas} onChange={set('kualitas')}>
              <option value="baik">Baik</option><option value="sedang">Sedang</option><option value="kurang">Kurang</option>
            </select></div>
        </div>
        <p className="muted">Setoran dicatat atas nama {profile.nama}. Bila ada kesalahan, hubungi admin koperasi untuk memperbaikinya.</p>
        <button className="btn" disabled={simpan}>{simpan ? 'Menyimpan...' : 'Kirim Setoran'}</button>
      </form>

      <div className="card table-wrap">
        <h3>Setoran terakhir</h3>
        {dariCache && <p className="muted">Menampilkan data tersimpan terakhir (sedang offline).</p>}
        <table>
          <thead><tr><th>Tanggal</th><th>Berat</th><th>Kualitas</th><th>Status</th></tr></thead>
          <tbody>
            {draft.length === 0 && rows.length === 0 && <tr><td colSpan="4" className="muted">Belum ada setoran.</td></tr>}
            {draft.map((d) => (
              <tr key={d.id}>
                <td>{tgl(d.data.tanggal)}</td><td>{angka(d.data.berat_kg, 1)} kg</td>
                <td style={{ textTransform: 'capitalize' }}>{d.data.kualitas}</td>
                <td><span className={`badge-draft${d.status === 'gagal' ? ' gagal' : ''}`}>{d.status === 'gagal' ? 'Ditolak' : 'Draft, belum terkirim'}</span>
                  {d.pesan && <div className="muted">{d.pesan}</div>}</td>
              </tr>
            ))}
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{tgl(r.tanggal)}</td><td>{angka(r.berat_kg, 1)} kg</td>
                <td style={{ textTransform: 'capitalize' }}>{r.kualitas}</td>
                <td><span className="badge ok">Tercatat{r.sumber === 'petani' ? ' (setoran kamu)' : ''}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
