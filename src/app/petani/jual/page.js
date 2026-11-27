'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { rupiah, angka, tgl } from '@/lib/format';
import { STATUS } from '@/lib/jualKolektif';

export default function JualKolektifPetani() {
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState('');
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    supabase.rpc('jual_kolektif_saya').then(({ data, error }) => {
      setMemuat(false);
      if (error) setMsg(/jual_kolektif_saya/.test(error.message) ? 'Fitur Jual Kolektif belum diaktifkan oleh koperasi.' : error.message);
      else setRows(Array.isArray(data) ? data : []);
    });
  }, []);

  const sah = rows.filter((r) => r.status !== 'batal');
  const totalKg = sah.reduce((a, r) => a + Number(r.berat_kg), 0);
  const diterima = sah.filter((r) => r.dibayar).reduce((a, r) => a + Number(r.pendapatan), 0);
  const menunggu = sah.filter((r) => !r.dibayar).reduce((a, r) => a + Number(r.pendapatan), 0);

  return (
    <>
      <h1>Jual Kolektif</h1>
      <p className="muted">Kakao yang Anda setor ke penjualan bersama koperasi, dan bagian hasil penjualan untuk Anda.</p>
      {msg && <div className="alert">{msg}</div>}

      <div className="grid cols-3">
        <div className="card"><div className="muted">Total disetor</div><div className="stat">{angka(totalKg, 1)} kg</div></div>
        <div className="card"><div className="muted">Sudah diterima</div><div className="stat jk-up">{rupiah(diterima)}</div></div>
        <div className="card"><div className="muted">Menunggu pembayaran</div><div className="stat">{rupiah(menunggu)}</div></div>
      </div>

      {memuat && <p className="muted">Memuat...</p>}
      {!memuat && !msg && rows.length === 0 && (
        <div className="card"><p className="muted">Anda belum ikut penjualan bersama. Hubungi admin koperasi untuk menyetor kakao ke batch berikutnya.</p></div>
      )}

      {rows.map((r) => {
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
              <div><dt>Setoran Anda</dt><dd>{angka(r.berat_kg, 1)} kg</dd></div>
              <div><dt>Harga bersih</dt><dd>{rupiah(r.harga_bersih)}/kg</dd></div>
              <div><dt>{r.status === 'selesai' ? 'Bagian Anda' : 'Perkiraan bagian Anda'}</dt><dd>{rupiah(r.pendapatan)}</dd></div>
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
