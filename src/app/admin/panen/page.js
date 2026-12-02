'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useProfile } from '@/components/RoleGuard';
import { useSync, useSetelahSinkron } from '@/components/SyncProvider';
import { ambilDenganCache, pesanError } from '@/lib/offline';
import { angka, tgl } from '@/lib/format';

const hariIni = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export default function PanenPage() {
  const profile = useProfile();
  const { items, online, kirim } = useSync();
  const [petani, setPetani] = useState([]);
  const [rows, setRows] = useState([]);
  const [dariCache, setDariCache] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');
  const [simpan, setSimpan] = useState(false);
  const [form, setForm] = useState({ petani_id: '', tanggal: hariIni(), berat_kg: '', kualitas: 'baik' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const kunci = `${profile.id}:panen:${profile.koperasi_id || 'semua'}`;

  const muat = useCallback(async () => {
    const r = await ambilDenganCache(kunci, async () => {
      const [p, h] = await Promise.all([
        supabase.from('profiles').select('id, nama').eq('role', 'petani').eq('is_active', true).order('nama'),
        supabase.from('harvests').select('*, profiles(nama)').order('tanggal', { ascending: false }).order('created_at', { ascending: false }).limit(50),
      ]);
      return { data: { petani: p.data, rows: h.data }, error: p.error || h.error };
    });
    if (r.error) { setMsg(pesanError(r.error)); return; }
    setMsg('');
    setPetani(r.data.petani || []);
    setRows(r.data.rows || []);
    setDariCache(r.dariCache);
  }, [kunci]);
  useEffect(() => { muat(); }, [muat]);
  useSetelahSinkron(muat);

  const draftPetani = items.filter((i) => i.tipe === 'petani' && i.status !== 'gagal');
  const draftPanen = items.filter((i) => i.tipe === 'panen');

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setOk('');
    const kg = Number(String(form.berat_kg).replace(',', '.'));
    if (!(kg > 0)) { setMsg('Berat harus lebih dari 0 kg.'); return; }

    const dariDraft = form.petani_id.startsWith('draft:');
    const rujukan = dariDraft ? form.petani_id.slice(6) : form.petani_id;
    const nama = dariDraft
      ? draftPetani.find((d) => d.id === rujukan)?.data.nama
      : petani.find((p) => p.id === rujukan)?.nama;

    setSimpan(true);
    try {
      const h = await kirim({
        tipe: 'panen',
        data: {
          ...(dariDraft ? { petani_ref: rujukan } : { petani_id: rujukan }),
          petani_nama: nama,
          tanggal: form.tanggal, berat_kg: kg, kualitas: form.kualitas, sumber: 'admin',
        },
      });
      if (h.status === 'ditolak') { setMsg(h.pesan); return; }
      setOk(h.status === 'terkirim'
        ? `Panen ${nama || ''} ${angka(kg, 1)} kg tersimpan.`
        : `Panen ${nama || ''} ${angka(kg, 1)} kg tersimpan sebagai draft. Akan masuk database otomatis saat online.`);
      setForm({ ...form, berat_kg: '' });
      muat();
    } catch (err) {
      setMsg(err.message || 'Gagal menyimpan.');
    } finally {
      setSimpan(false);
    }
  }

  async function hapus(id) {
    if (!confirm('Hapus catatan panen ini?')) return;
    const { error } = await supabase.from('harvests').delete().eq('id', id).then((r) => r, (e) => ({ error: e }));
    if (error) setMsg(pesanError(error)); else muat();
  }

  const total = rows.reduce((a, r) => a + Number(r.berat_kg), 0);

  return (
    <>
      <h1>Catatan Panen</h1>
      {msg && <div className="alert">{msg}</div>}
      {ok && <div className="alert success" role="status">{ok}</div>}
      {dariCache && <div className="alert info">Sedang offline: menampilkan data tersimpan terakhir. Catatan baru disimpan sebagai draft.</div>}
      <form className="card" onSubmit={submit}>
        <h3>Catat panen anggota</h3>
        {petani.length === 0 && draftPetani.length === 0 && <div className="alert info">Belum ada petani aktif. Minta petani mendaftar dulu.</div>}
        {!online && <div className="alert info">Offline: catatan akan disimpan sebagai draft dan dikirim otomatis saat online.</div>}
        <div className="row">
          <div className="field"><label>Petani</label>
            <select className="input" required value={form.petani_id} onChange={set('petani_id')}>
              <option value="">Pilih petani</option>
              {draftPetani.map((d) => <option key={d.id} value={`draft:${d.id}`}>{d.data.nama} (draft, belum terdaftar)</option>)}
              {petani.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
            </select></div>
          <div className="field"><label>Tanggal</label><input className="input" type="date" required value={form.tanggal} onChange={set('tanggal')} /></div>
          <div className="field"><label>Berat (kg)</label><input className="input" inputMode="decimal" required value={form.berat_kg} onChange={set('berat_kg')} /></div>
          <div className="field"><label>Kualitas</label>
            <select className="input" value={form.kualitas} onChange={set('kualitas')}>
              <option value="baik">Baik</option><option value="sedang">Sedang</option><option value="kurang">Kurang</option>
            </select></div>
        </div>
        <button className="btn" disabled={simpan}>{simpan ? 'Menyimpan...' : 'Simpan'}</button>
      </form>

      <div className="card table-wrap">
        <p className="muted">Total pada daftar ini: <b>{angka(total, 1)} kg</b> (50 catatan terbaru)</p>
        <table>
          <thead><tr><th>Tanggal</th><th>Petani</th><th>Berat</th><th>Kualitas</th><th>Sumber</th><th></th></tr></thead>
          <tbody>
            {draftPanen.length === 0 && rows.length === 0 && <tr><td colSpan="6" className="muted">Belum ada catatan panen.</td></tr>}
            {draftPanen.map((d) => (
              <tr key={d.id}>
                <td>{tgl(d.data.tanggal)}</td><td>{d.data.petani_nama || '-'}</td><td>{angka(d.data.berat_kg, 1)} kg</td><td>{d.data.kualitas}</td>
                <td colSpan="2"><span className={`badge-draft${d.status === 'gagal' ? ' gagal' : ''}`}>{d.status === 'gagal' ? 'Ditolak' : 'Draft, belum terkirim'}</span>
                  {d.pesan && <div className="muted">{d.pesan}</div>}</td>
              </tr>
            ))}
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{tgl(r.tanggal)}</td><td>{r.profiles?.nama || '-'}</td><td>{angka(r.berat_kg, 1)} kg</td><td>{r.kualitas}</td>
                <td>{r.sumber === 'petani' ? <span className="badge ok">Setoran petani</span> : <span className="muted">Admin</span>}</td>
                <td><button className="btn small danger" onClick={() => hapus(r.id)}>Hapus</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
