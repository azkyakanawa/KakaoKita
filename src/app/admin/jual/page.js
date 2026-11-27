'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { rupiah, angka, tgl, today } from '@/lib/format';
import { STATUS, hargaBersih } from '@/lib/jualKolektif';

const KOSONG = {
  judul: '', tanggal: today(), pembeli_nama: '', kota_tujuan: '', harga_jual_per_kg: '',
  ongkir_per_kg: '', biaya_lain_per_kg: '', susut_persen: '2', potongan_persen: '0', harga_lokal_per_kg: '', catatan: '',
};

export default function JualKolektifPage() {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [rates, setRates] = useState([]);
  const [msg, setMsg] = useState('');
  const [memuat, setMemuat] = useState(true);
  const [buka, setBuka] = useState(false);
  const [simpan, setSimpan] = useState(false);
  const [f, setF] = useState(KOSONG);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    async function load() {
      const [s, b, r, l] = await Promise.all([
        supabase.from('sales').select('*, sale_items(berat_kg, dibayar)').order('tanggal', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('buyers').select('*').order('tanggal', { ascending: false }),
        supabase.from('shipping_rates').select('*').order('tanggal', { ascending: false }),
        supabase.from('price_entries').select('harga_per_kg').eq('jenis', 'lokal').eq('kondisi', 'kering')
          .order('tanggal', { ascending: false }).limit(1),
      ]);
      setMemuat(false);
      const err = s.error || b.error || r.error || l.error;
      if (err) {
        setMsg(/sales/.test(err.message)
          ? 'Tabel Jual Kolektif belum ada. Jalankan file supabase/jual_kolektif.sql di Supabase SQL Editor.'
          : err.message);
        return;
      }
      setRows(s.data); setBuyers(b.data); setRates(r.data);
      if (l.data?.[0]) setF((p) => (p.harga_lokal_per_kg ? p : { ...p, harga_lokal_per_kg: String(l.data[0].harga_per_kg) }));
    }
    load();
  }, []);

  const pratinjau = useMemo(() => hargaBersih(f), [f]);

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setSimpan(true);
    const num = (v) => (v === '' ? 0 : Number(v));
    const { data, error } = await supabase.from('sales').insert({
      judul: f.judul.trim(),
      tanggal: f.tanggal,
      pembeli_nama: f.pembeli_nama.trim() || null,
      kota_tujuan: f.kota_tujuan.trim() || null,
      harga_jual_per_kg: Number(f.harga_jual_per_kg),
      ongkir_per_kg: num(f.ongkir_per_kg),
      biaya_lain_per_kg: num(f.biaya_lain_per_kg),
      susut_persen: num(f.susut_persen),
      potongan_persen: num(f.potongan_persen),
      harga_lokal_per_kg: f.harga_lokal_per_kg === '' ? null : Number(f.harga_lokal_per_kg),
      catatan: f.catatan.trim() || null,
    }).select('id').single();
    setSimpan(false);
    if (error) { setMsg(error.message); return; }
    router.push(`/admin/jual/${data.id}`);
  }

  const aktif = rows.filter((r) => r.status === 'dibuka' || r.status === 'dikirim');

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>Jual Kolektif</h1>
          <p className="muted">Kumpulkan setoran kakao anggota dalam satu batch, jual bersama ke pembeli, lalu bagi hasilnya sesuai berat setoran.</p>
        </div>
        {!buka && <button type="button" className="btn" onClick={() => setBuka(true)}>+ Buka Batch Baru</button>}
      </div>
      {msg && <div className="alert">{msg}</div>}

      {buka && (
        <form className="card" onSubmit={submit}>
          <h3>Batch penjualan baru</h3>
          <div className="row">
            <div className="field"><label>Nama batch</label>
              <input className="input" required placeholder="cth. Kirim Surabaya Desember" value={f.judul} onChange={set('judul')} /></div>
            <div className="field"><label>Tanggal</label>
              <input className="input" type="date" required value={f.tanggal} onChange={set('tanggal')} /></div>
          </div>
          <div className="row">
            <div className="field"><label>Ambil dari data pembeli (opsional)</label>
              <select className="input" defaultValue="" onChange={(e) => {
                const b = buyers.find((x) => x.id === e.target.value);
                if (b) setF((p) => ({ ...p, pembeli_nama: b.nama, kota_tujuan: b.kota_tujuan, harga_jual_per_kg: String(b.harga_penawaran) }));
              }}>
                <option value="">- isi manual -</option>
                {buyers.map((b) => <option key={b.id} value={b.id}>{b.nama} - {b.kota_tujuan} ({rupiah(b.harga_penawaran)}/kg)</option>)}
              </select></div>
            <div className="field"><label>Ambil dari tarif kirim (opsional)</label>
              <select className="input" defaultValue="" onChange={(e) => {
                const r = rates.find((x) => x.id === e.target.value);
                if (r) setF((p) => ({ ...p, ongkir_per_kg: String(r.tarif_per_kg) }));
              }}>
                <option value="">- isi manual -</option>
                {rates.map((r) => <option key={r.id} value={r.id}>{r.asal} → {r.tujuan} ({rupiah(r.tarif_per_kg)}/kg)</option>)}
              </select></div>
          </div>
          <div className="row">
            <div className="field"><label>Nama pembeli</label><input className="input" value={f.pembeli_nama} onChange={set('pembeli_nama')} /></div>
            <div className="field"><label>Kota tujuan</label><input className="input" value={f.kota_tujuan} onChange={set('kota_tujuan')} /></div>
            <div className="field"><label>Harga jual (Rp/kg)</label>
              <input className="input" type="number" min="0" required value={f.harga_jual_per_kg} onChange={set('harga_jual_per_kg')} /></div>
          </div>
          <div className="row">
            <div className="field"><label>Ongkir (Rp/kg)</label><input className="input" type="number" min="0" value={f.ongkir_per_kg} onChange={set('ongkir_per_kg')} /></div>
            <div className="field"><label>Biaya lain (Rp/kg)</label><input className="input" type="number" min="0" placeholder="karung, bongkar muat" value={f.biaya_lain_per_kg} onChange={set('biaya_lain_per_kg')} /></div>
            <div className="field"><label>Susut (%)</label><input className="input" type="number" min="0" max="99" step="0.1" value={f.susut_persen} onChange={set('susut_persen')} /></div>
            <div className="field"><label>Potongan koperasi (%)</label><input className="input" type="number" min="0" max="99" step="0.1" value={f.potongan_persen} onChange={set('potongan_persen')} /></div>
            <div className="field"><label>Harga pengepul lokal (Rp/kg)</label><input className="input" type="number" min="0" placeholder="untuk pembanding" value={f.harga_lokal_per_kg} onChange={set('harga_lokal_per_kg')} /></div>
          </div>
          <div className="field"><label>Catatan (opsional)</label><textarea className="input" rows="2" value={f.catatan} onChange={set('catatan')} /></div>

          {Number(f.harga_jual_per_kg) > 0 && (
            <div className="alert info">
              Harga bersih untuk petani: <b>{rupiah(pratinjau)}/kg</b>
              {f.harga_lokal_per_kg !== '' && <> (pengepul lokal {rupiah(f.harga_lokal_per_kg)}/kg, selisih <b>{rupiah(pratinjau - Number(f.harga_lokal_per_kg))}</b>/kg)</>}
            </div>
          )}

          <div className="ad-actions">
            <button className="btn" disabled={simpan}>{simpan ? 'Menyimpan...' : 'Buka Batch'}</button>
            <button type="button" className="btn secondary" onClick={() => { setBuka(false); setF((p) => ({ ...KOSONG, harga_lokal_per_kg: p.harga_lokal_per_kg })); }}>Batal</button>
          </div>
        </form>
      )}

      <section className="ad-stats jk-3" aria-label="Ringkasan jual kolektif">
        <article className="ad-stat"><h2>Batch Berjalan</h2><p className="ad-stat-val">{angka(aktif.length)}</p></article>
        <article className="ad-stat"><h2>Kakao di Batch Berjalan</h2>
          <p className="ad-stat-val">{angka(aktif.reduce((a, r) => a + r.sale_items.reduce((x, i) => x + Number(i.berat_kg), 0), 0), 1)} kg</p></article>
        <article className="ad-stat"><h2>Batch Selesai</h2><p className="ad-stat-val">{angka(rows.filter((r) => r.status === 'selesai').length)}</p></article>
      </section>

      <div className="card table-wrap">
        <table>
          <thead><tr><th>Tanggal</th><th>Batch</th><th>Tujuan</th><th>Petani</th><th>Total berat</th><th>Harga bersih</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {memuat && <tr><td colSpan="8" className="muted">Memuat...</td></tr>}
            {!memuat && rows.length === 0 && <tr><td colSpan="8" className="muted">Belum ada batch. Klik “Buka Batch Baru” untuk memulai.</td></tr>}
            {rows.map((r) => {
              const kg = r.sale_items.reduce((a, i) => a + Number(i.berat_kg), 0);
              const st = STATUS[r.status] || STATUS.dibuka;
              return (
                <tr key={r.id}>
                  <td>{tgl(r.tanggal)}</td>
                  <td><Link href={`/admin/jual/${r.id}`} className="ad-link"><b>{r.judul}</b></Link></td>
                  <td>{[r.pembeli_nama, r.kota_tujuan].filter(Boolean).join(' - ') || '-'}</td>
                  <td>{r.sale_items.length}</td>
                  <td>{angka(kg, 1)} kg</td>
                  <td>{rupiah(hargaBersih(r))}/kg</td>
                  <td><span className={`jk-status ${st.kelas}`}>{st.label}</span></td>
                  <td><Link href={`/admin/jual/${r.id}`} className="btn small secondary">Kelola</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
