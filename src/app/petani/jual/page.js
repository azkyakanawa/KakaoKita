'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useProfile } from '@/components/RoleGuard';
import { useSetelahSinkron } from '@/components/SyncProvider';
import { ambilDenganCache, pesanError } from '@/lib/offline';
import { rupiah, angka, tgl } from '@/lib/format';
import { STATUS } from '@/lib/jualKolektif';

// Kalkulator kecil: berapa kira-kira yang didapat bila menyetor sekian kg ke batch ini.
function Perkiraan({ batch }) {
  const [kg, setKg] = useState('100');
  const jumlah = Number(String(kg).replace(',', '.')) || 0;
  const total = Number(batch.harga_bersih) * jumlah;
  const lokal = batch.harga_lokal == null ? null : Number(batch.harga_lokal);
  const lebih = lokal == null ? null : (Number(batch.harga_bersih) - lokal) * jumlah;
  return (
    <div className="jk-hitung">
      <label htmlFor={`kg-${batch.id}`}>Kalau kamu setor</label>
      <div className="jk-hitung-baris">
        <input id={`kg-${batch.id}`} className="input" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} />
        <span>kg, perkiraan dapat</span>
        <b className="jk-hitung-total">{rupiah(total)}</b>
      </div>
      {lebih != null && jumlah > 0 && (
        <p className={lebih >= 0 ? 'jk-up' : 'jk-down'}>
          {lebih >= 0
            ? `Lebih banyak ${rupiah(lebih)} dibanding jual ke pengepul lokal.`
            : `${rupiah(Math.abs(lebih))} di bawah harga pengepul lokal.`}
        </p>
      )}
    </div>
  );
}

export default function JualKolektifPetani() {
  const profile = useProfile();
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState('');
  const [memuat, setMemuat] = useState(true);
  const [dariCache, setDariCache] = useState(false);

  const muat = useCallback(async () => {
    const r = await ambilDenganCache(`${profile.id}:jual-koperasi`, () => supabase.rpc('jual_kolektif_koperasi_saya'));
    setMemuat(false);
    if (r.error) {
      setMsg(/jual_kolektif_koperasi_saya/.test(r.error.message || '')
        ? 'Fitur ini belum diaktifkan di database. Minta admin menjalankan supabase/jual_kolektif_petani.sql.'
        : pesanError(r.error));
      return;
    }
    setMsg('');
    setRows(Array.isArray(r.data) ? r.data : []);
    setDariCache(r.dariCache);
  }, [profile.id]);
  useEffect(() => { muat(); }, [muat]);
  useSetelahSinkron(muat);

  const terbuka = rows.filter((r) => !r.ikut && r.status === 'dibuka');
  const diikuti = rows.filter((r) => r.ikut);
  const sah = diikuti.filter((r) => r.status !== 'batal');
  const totalKg = sah.reduce((a, r) => a + Number(r.berat_kg), 0);
  const diterima = sah.filter((r) => r.dibayar).reduce((a, r) => a + Number(r.pendapatan), 0);
  const menunggu = sah.filter((r) => !r.dibayar).reduce((a, r) => a + Number(r.pendapatan), 0);

  return (
    <>
      <h1>Jual Kolektif</h1>
      <p className="muted">Kakao dari banyak petani dijual bersama ke pembeli, biasanya dengan harga lebih baik daripada ke pengepul. Hasilnya dibagi sesuai berat setoran.</p>
      {msg && <div className="alert">{msg}</div>}
      {dariCache && <div className="alert info">Sedang offline: menampilkan data tersimpan terakhir.</div>}

      <div className="grid cols-3">
        <div className="card"><div className="muted">Total kamu setor</div><div className="stat">{angka(totalKg, 1)} kg</div></div>
        <div className="card"><div className="muted">Sudah diterima</div><div className="stat jk-up">{rupiah(diterima)}</div></div>
        <div className="card"><div className="muted">Menunggu pembayaran</div><div className="stat">{rupiah(menunggu)}</div></div>
      </div>

      {memuat && <p className="muted">Memuat...</p>}

      {terbuka.length > 0 && (
        <>
          <h2>Batch yang sedang dibuka</h2>
          <p className="muted">Kamu belum ikut batch ini. Untuk ikut, serahkan kakaomu ke admin koperasi sebelum batch dikirim, lalu admin mencatat setoranmu.</p>
          {terbuka.map((r) => (
            <div className="card" key={r.id}>
              <div className="ad-head">
                <div>
                  <h3>{r.judul} <span className="jk-status buka">Dibuka</span></h3>
                  <p className="muted">{tgl(r.tanggal)}{r.kota_tujuan ? ` · Tujuan ${r.kota_tujuan}` : ''} · Sudah terkumpul {angka(r.total_batch_kg, 1)} kg dari {r.jumlah_petani} petani</p>
                </div>
                <span className="pt-badge off">Belum ikut</span>
              </div>
              <dl className="jk-meta">
                <div><dt>Harga bersih untuk petani</dt><dd>{rupiah(r.harga_bersih)}/kg</dd></div>
                {r.harga_lokal != null && (
                  <div><dt>Harga pengepul lokal</dt><dd>{rupiah(r.harga_lokal)}/kg</dd></div>
                )}
              </dl>
              <Perkiraan batch={r} />
              <p className="muted">Harga bersih sudah dipotong susut, ongkir, dan biaya. Angka akhir bisa berubah bila admin mengubah harga batch.</p>
            </div>
          ))}
        </>
      )}

      <h2>Batch yang kamu ikuti</h2>
      {!memuat && !msg && diikuti.length === 0 && (
        <div className="card"><p className="muted">
          {terbuka.length > 0
            ? 'Kamu belum ikut batch mana pun. Pilih salah satu batch di atas dan hubungi admin koperasi.'
            : 'Belum ada batch yang dibuka. Kamu akan melihatnya di sini begitu admin membuka batch penjualan.'}
        </p></div>
      )}
      {diikuti.map((r) => {
        const st = STATUS[r.status] || STATUS.dibuka;
        const selisih = r.harga_lokal == null ? null : Number(r.harga_bersih) - Number(r.harga_lokal);
        return (
          <div className="card" key={r.id}>
            <div className="ad-head">
              <div>
                <h3>{r.judul} <span className={`jk-status ${st.kelas}`}>{st.label}</span></h3>
                <p className="muted">{tgl(r.tanggal)}{r.kota_tujuan ? ` · Tujuan ${r.kota_tujuan}` : ''} · {r.jumlah_petani} petani, {angka(r.total_batch_kg, 1)} kg</p>
              </div>
              {r.status !== 'batal' && (
                <span className={`pt-badge ${r.dibayar ? 'ok' : 'off'}`}>{r.dibayar ? 'Sudah dibayar' : 'Belum dibayar'}</span>
              )}
            </div>
            <dl className="jk-meta">
              <div><dt>Setoran kamu</dt><dd>{angka(r.berat_kg, 1)} kg</dd></div>
              <div><dt>Harga bersih</dt><dd>{rupiah(r.harga_bersih)}/kg</dd></div>
              <div><dt>{r.status === 'selesai' ? 'Bagian kamu' : 'Perkiraan bagian kamu'}</dt><dd>{rupiah(r.pendapatan)}</dd></div>
              {selisih != null && (
                <div><dt>Dibanding pengepul lokal</dt>
                  <dd className={selisih >= 0 ? 'jk-up' : 'jk-down'}>{selisih >= 0 ? '+' : '-'}{rupiah(Math.abs(selisih))}/kg</dd></div>
              )}
            </dl>
          </div>
        );
      })}
    </>
  );
}
