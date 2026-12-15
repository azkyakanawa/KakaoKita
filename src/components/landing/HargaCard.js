'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, configured } from '@/lib/supabase';
import { ringkasHarga } from '@/lib/harga';
import { angka, tgl } from '@/lib/format';
import Sparkline from './Sparkline';
import { IconTrend, IconArrow } from './Icons';

// Kartu "Harga Kakao Terkini": datanya dari harga lokal (kering) terbaru yang diinput admin.
export default function HargaCard() {
  const [state, setState] = useState('loading'); // loading | ok | kosong | error
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!configured) { setState('error'); return; }
      const { data, error } = await supabase.rpc('landing_harga');
      if (!alive) return;
      if (error) { setState('error'); return; }
      const r = ringkasHarga(data);
      if (!r) { setState('kosong'); return; }
      setInfo(r);
      setState('ok');
    })();
    return () => { alive = false; };
  }, []);

  const tanda = info?.arah === 'naik' ? '▲' : info?.arah === 'turun' ? '▼' : '■';
  const persenTeks = info?.persen == null ? null : `${info.persen > 0 ? '+' : ''}${angka(info.persen, 1)}%`;

  return (
    <article className="lp-card lp-harga" aria-live="polite">
      <header className="lp-harga-head">
        <IconTrend />
        <h3>Harga Kakao Terkini</h3>
      </header>

      <div className="lp-harga-body">
        <div className="lp-harga-info">
          {state === 'loading' && <p className="lp-harga-note">Memuat harga terbaru...</p>}
          {state === 'kosong' && <p className="lp-harga-note">Belum ada harga yang diinput admin.</p>}
          {state === 'error' && <p className="lp-harga-note">Harga belum bisa ditampilkan. Coba muat ulang.</p>}

          {state === 'ok' && (
            <>
              <p className="lp-price">Rp {angka(info.harga)} <small>/kg</small></p>
              {info.persen == null ? (
                <p className="lp-harga-note">Belum ada harga pembanding</p>
              ) : (
                <p className={`lp-up ${info.arah}`}>
                  <span aria-hidden="true">{tanda}</span>{' '}
                  {info.arah === 'tetap' ? 'Tetap' : persenTeks} dari {info.pembanding}
                </p>
              )}
              <p className="lp-harga-meta">
                {tgl(info.tanggal)}
                {info.simulasi ? ' · Data simulasi' : ` · ${info.sumber}`}
              </p>
            </>
          )}
          <Link href="/masuk" className="lp-btn mini outline"><span>Lihat Detail Harga</span><IconArrow /></Link>
        </div>
        {state === 'ok' && info.deret.length >= 2 && <Sparkline className="lp-spark" data={info.deret} />}
      </div>
    </article>
  );
}
