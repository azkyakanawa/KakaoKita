'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { rupiah, angka, tgl } from '@/lib/format';
import { STATUS, hitungBatch } from '@/lib/jualKolektif';

const FIELD_HARGA = [
  ['harga_jual_per_kg', 'Harga jual (Rp/kg)'],
  ['ongkir_per_kg', 'Ongkir (Rp/kg)'],
  ['biaya_lain_per_kg', 'Biaya lain (Rp/kg)'],
  ['susut_persen', 'Susut (%)'],
  ['potongan_persen', 'Potongan koperasi (%)'],
  ['harga_lokal_per_kg', 'Harga pengepul lokal (Rp/kg)'],
];

export default function DetailBatch() {
  const { id } = useParams();
  const router = useRouter();
  const [s, setS] = useState(null);
  const [items, setItems] = useState([]);
  const [petani, setPetani] = useState([]);
  const [msg, setMsg] = useState('');
  const [memuat, setMemuat] = useState(true);
  const [setor, setSetor] = useState({ petani_id: '', berat_kg: '' });
  const [edit, setEdit] = useState(null); // null | objek nilai harga yang sedang diubah

  const load = useCallback(async () => {
    const [b, i] = await Promise.all([
      supabase.from('sales').select('*').eq('id', id).maybeSingle(),
      supabase.from('sale_items').select('*, profiles(nama)').eq('sale_id', id).order('created_at', { ascending: true }),
    ]);
    if (b.error || i.error) { setMemuat(false); setMsg((b.error || i.error).message); return; }
    if (!b.data) { setMemuat(false); setMsg('Batch tidak ditemukan.'); return; }
    // hanya petani aktif dari koperasi batch ini (penting untuk super admin)
    let q = supabase.from('profiles').select('id, nama').eq('role', 'petani').eq('is_active', true).order('nama');
    if (b.data.koperasi_id) q = q.eq('koperasi_id', b.data.koperasi_id);
    const p = await q;
    setMemuat(false);
    if (p.error) { setMsg(p.error.message); return; }
    setS(b.data); setItems(i.data); setPetani(p.data);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const hasil = useMemo(() => hitungBatch(s, items), [s, items]);
  const sudahSetor = new Set(items.map((x) => x.petani_id));
  const pilihan = petani.filter((p) => !sudahSetor.has(p.id));
  const bisaSetor = s?.status === 'dibuka';

  async function tambahSetoran(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('sale_items').insert({ sale_id: id, petani_id: setor.petani_id, berat_kg: Number(setor.berat_kg) });
    if (error) { setMsg(error.message); return; }
    setSetor({ petani_id: '', berat_kg: '' });
    load();
  }

  async function ubahBerat(item) {
    const baru = prompt(`Berat setoran ${item.profiles?.nama || ''} (kg):`, String(item.berat_kg));
    if (baru == null) return;
    const kg = Number(String(baru).replace(',', '.'));
    if (!(kg > 0)) { setMsg('Berat harus lebih dari 0.'); return; }
    const { error } = await supabase.from('sale_items').update({ berat_kg: kg }).eq('id', item.id);
    if (error) setMsg(error.message); else load();
  }

  async function hapusSetoran(item) {
    if (!confirm(`Hapus setoran ${item.profiles?.nama || 'petani ini'}?`)) return;
    const { error } = await supabase.from('sale_items').delete().eq('id', item.id);
    if (error) setMsg(error.message); else load();
  }

  async function tandaiBayar(item, dibayar) {
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, dibayar } : x)));
    const { error } = await supabase.from('sale_items').update({ dibayar }).eq('id', item.id);
    if (error) { setMsg(error.message); load(); }
  }

  async function ubahStatus(status) {
    const pesan = {
      dikirim: 'Tandai batch ini sudah dikirim? Setoran baru tidak bisa ditambahkan lagi.',
      selesai: 'Tandai penjualan ini selesai?',
      batal: 'Batalkan batch ini?',
      dibuka: 'Buka kembali batch ini untuk menerima setoran?',
    }[status];
    if (!confirm(pesan)) return;
    const { error } = await supabase.from('sales').update({ status }).eq('id', id);
    if (error) setMsg(error.message); else load();
  }

  async function simpanHarga(e) {
    e.preventDefault(); setMsg('');
    const data = {};
    for (const [k] of FIELD_HARGA) {
      const v = edit[k];
      data[k] = k === 'harga_lokal_per_kg' ? (v === '' || v == null ? null : Number(v)) : Number(v) || 0;
    }
    const { error } = await supabase.from('sales').update(data).eq('id', id);
    if (error) { setMsg(error.message); return; }
    setEdit(null); load();
  }

  async function hapusBatch() {
    if (!confirm('Hapus batch ini beserta semua setorannya? Tindakan ini tidak bisa dibatalkan.')) return;
    const { error } = await supabase.from('sales').delete().eq('id', id);
    if (error) setMsg(error.message); else router.replace('/admin/jual');
  }

  if (memuat) return <p className="muted">Memuat...</p>;
  if (!s) return (<><p><Link href="/admin/jual" className="ad-link">← Kembali</Link></p>{msg && <div className="alert">{msg}</div>}</>);

  const st = STATUS[s.status] || STATUS.dibuka;

  return (
    <>
      <p><Link href="/admin/jual" className="ad-link">← Semua batch</Link></p>
      <div className="ad-head">
        <div>
          <h1>{s.judul} <span className={`jk-status ${st.kelas}`}>{st.label}</span></h1>
          <p className="muted">{tgl(s.tanggal)} · {st.ket}</p>
        </div>
        <div className="ad-actions">
          {s.status === 'dibuka' && <button className="btn" onClick={() => ubahStatus('dikirim')}>Tandai Dikirim</button>}
          {s.status === 'dikirim' && <button className="btn" onClick={() => ubahStatus('selesai')}>Tandai Selesai</button>}
          {(s.status === 'dikirim' || s.status === 'batal') && <button className="btn secondary" onClick={() => ubahStatus('dibuka')}>Buka Kembali</button>}
          {s.status !== 'selesai' && s.status !== 'batal' && <button className="btn secondary" onClick={() => ubahStatus('batal')}>Batalkan</button>}
        </div>
      </div>
      {msg && <div className="alert">{msg}</div>}

      <div className="card">
        {edit ? (
          <form onSubmit={simpanHarga}>
            <h3>Ubah harga dan biaya</h3>
            <div className="row">
              {FIELD_HARGA.map(([k, label]) => (
                <div className="field" key={k}><label>{label}</label>
                  <input className="input" type="number" min="0" step="any" required={k === 'harga_jual_per_kg'}
                    value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></div>
              ))}
            </div>
            <div className="ad-actions">
              <button className="btn">Simpan</button>
              <button type="button" className="btn secondary" onClick={() => setEdit(null)}>Batal</button>
            </div>
          </form>
        ) : (
          <>
            <div className="ad-head"><h3>Rincian penjualan</h3>
              {s.status !== 'selesai' && (
                <button type="button" className="btn small secondary" onClick={() => setEdit(Object.fromEntries(FIELD_HARGA.map(([k]) => [k, s[k] ?? ''])))}>Ubah harga</button>
              )}
            </div>
            <dl className="jk-meta">
              <div><dt>Pembeli</dt><dd>{s.pembeli_nama || '-'}</dd></div>
              <div><dt>Kota tujuan</dt><dd>{s.kota_tujuan || '-'}</dd></div>
              <div><dt>Harga jual</dt><dd>{rupiah(s.harga_jual_per_kg)}/kg</dd></div>
              <div><dt>Ongkir + biaya lain</dt><dd>{rupiah(Number(s.ongkir_per_kg) + Number(s.biaya_lain_per_kg))}/kg</dd></div>
              <div><dt>Susut · Potongan koperasi</dt><dd>{angka(s.susut_persen, 1)}% · {angka(s.potongan_persen, 1)}%</dd></div>
              <div><dt>Harga bersih untuk petani</dt><dd>{rupiah(hasil.bersih)}/kg</dd></div>
            </dl>
            {s.catatan && <p className="muted" style={{ marginTop: 12 }}>{s.catatan}</p>}
          </>
        )}
      </div>

      <section className="ad-stats" aria-label="Ringkasan batch">
        <article className="ad-stat"><h2>Total Setoran</h2><p className="ad-stat-val">{angka(hasil.totalKg, 1)} kg</p><p className="muted">{items.length} petani</p></article>
        <article className="ad-stat"><h2>Nilai Jual Kotor</h2><p className="ad-stat-val">{rupiah(hasil.bruto)}</p></article>
        <article className="ad-stat"><h2>Dibagikan ke Petani</h2><p className="ad-stat-val">{rupiah(hasil.totalPetani)}</p>
          <p className="muted">Sudah dibayar {rupiah(hasil.sudahDibayar)}</p></article>
        <article className="ad-stat"><h2>Potongan Koperasi</h2><p className="ad-stat-val">{rupiah(hasil.potonganKoperasi)}</p></article>
      </section>

      {hasil.selisihPerKg != null && hasil.totalKg > 0 && (
        <div className={`alert ${hasil.selisihPerKg > 0 ? 'success' : 'info'}`}>
          {hasil.selisihPerKg > 0
            ? <>Dibanding jual ke pengepul lokal ({rupiah(hasil.lokal)}/kg), petani mendapat tambahan <b>{rupiah(hasil.selisihPerKg)}/kg</b>, total <b>{rupiah(hasil.tambahanTotal)}</b> untuk batch ini.</>
            : <>Harga bersih batch ini {rupiah(Math.abs(hasil.selisihPerKg))}/kg di bawah harga pengepul lokal ({rupiah(hasil.lokal)}/kg). Pertimbangkan ulang harga atau biaya.</>}
        </div>
      )}

      {bisaSetor && (
        <form className="card" onSubmit={tambahSetoran}>
          <h3>Catat setoran petani</h3>
          {pilihan.length === 0
            ? <p className="muted">{petani.length === 0 ? 'Belum ada petani aktif.' : 'Semua petani aktif sudah tercatat di batch ini. Ubah beratnya lewat tabel di bawah.'}</p>
            : (
              <>
                <div className="row">
                  <div className="field"><label>Petani</label>
                    <select className="input" required value={setor.petani_id} onChange={(e) => setSetor({ ...setor, petani_id: e.target.value })}>
                      <option value="">Pilih petani</option>
                      {pilihan.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
                    </select></div>
                  <div className="field"><label>Berat (kg)</label>
                    <input className="input" type="number" min="0.1" step="0.1" required value={setor.berat_kg} onChange={(e) => setSetor({ ...setor, berat_kg: e.target.value })} /></div>
                </div>
                {Number(setor.berat_kg) > 0 && <p className="muted">Perkiraan bagian petani: <b>{rupiah(hasil.bersih * Number(setor.berat_kg))}</b></p>}
                <button className="btn">Tambah setoran</button>
              </>
            )}
        </form>
      )}

      <div className="card table-wrap">
        <h3>Pembagian hasil</h3>
        <table>
          <thead><tr><th>Petani</th><th>Berat</th><th>Porsi</th><th>Bagian</th><th>Pembayaran</th><th></th></tr></thead>
          <tbody>
            {hasil.rincian.length === 0 && <tr><td colSpan="6" className="muted">Belum ada setoran di batch ini.</td></tr>}
            {hasil.rincian.map((r) => (
              <tr key={r.id}>
                <td>{r.profiles?.nama || '-'}</td>
                <td>{angka(r.berat_kg, 1)} kg</td>
                <td>{angka(r.persen, 1)}%</td>
                <td><b>{rupiah(r.bagian)}</b></td>
                <td>
                  <label className="jk-paid">
                    <input type="checkbox" checked={r.dibayar} disabled={s.status === 'batal'} onChange={(e) => tandaiBayar(r, e.target.checked)} />
                    {r.dibayar ? 'Sudah dibayar' : 'Belum'}
                  </label>
                </td>
                <td>
                  {bisaSetor && (
                    <div className="ad-actions">
                      <button type="button" className="btn small secondary" onClick={() => ubahBerat(r)}>Ubah</button>
                      <button type="button" className="btn small danger" onClick={() => hapusSetoran(r)}>Hapus</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          {hasil.rincian.length > 0 && (
            <tfoot><tr><th>Total</th><th>{angka(hasil.totalKg, 1)} kg</th><th>100%</th><th>{rupiah(hasil.totalPetani)}</th><th colSpan="2"></th></tr></tfoot>
          )}
        </table>
      </div>

      <p><button type="button" className="btn small danger" onClick={hapusBatch}>Hapus batch</button></p>
    </>
  );
}
