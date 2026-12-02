'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useProfile } from '@/components/RoleGuard';
import { angka, tgl } from '@/lib/format';
import { ambilDenganCache, pesanError } from '@/lib/offline';
import { useSetelahSinkron } from '@/components/SyncProvider';

export default function RiwayatPanen() {
  const profile = useProfile();
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState('');

  const [dariCache, setDariCache] = useState(false);

  const muat = useCallback(async () => {
    const r = await ambilDenganCache(`${profile.id}:riwayat-panen`, () =>
      supabase.from('harvests').select('*').eq('petani_id', profile.id).order('tanggal', { ascending: false }));
    if (r.error) { setMsg(pesanError(r.error)); return; }
    setMsg(''); setRows(r.data); setDariCache(r.dariCache);
  }, [profile.id]);
  useEffect(() => { muat(); }, [muat]);
  useSetelahSinkron(muat);

  const total = rows.reduce((a, r) => a + Number(r.berat_kg), 0);

  return (
    <>
      <h1>Riwayat Panen</h1>
      <p><Link href="/petani/setor" className="btn">+ Setor Hasil Panen</Link></p>
      {msg && <div className="alert">{msg}</div>}
      {dariCache && <div className="alert info">Menampilkan data tersimpan terakhir (sedang offline).</div>}
      <div className="card">
        <div className="muted">Total panen tercatat</div>
        <div className="stat">{angka(total, 1)} kg</div>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Tanggal</th><th>Berat</th><th>Kualitas</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan="3" className="muted">Belum ada panen yang dicatat koperasi.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}><td>{tgl(r.tanggal)}</td><td>{angka(r.berat_kg, 1)} kg</td><td style={{ textTransform: 'capitalize' }}>{r.kualitas}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
