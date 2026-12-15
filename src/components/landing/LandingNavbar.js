'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, configured } from '@/lib/supabase';
import { rumahPeran } from '@/lib/peran';
import LandingImage from './LandingImage';
import { IconHome, IconLeaf, IconTrend, IconGrid, IconMail, IconUser, IconPod } from './Icons';

// Item menu menunjuk ke nomor slide (data-slide). LandingAnimasi yang menggulirkan ke slide tersebut
// dan menandai item aktif; tanpa JS, href "#..." tetap berfungsi sebagai tautan biasa.
export default function LandingNavbar() {
  // Tombol akun mengarah ke dashboard sesuai peran jika sudah login, jika belum ke halaman masuk.
  const [dash, setDash] = useState('/masuk');
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    if (!configured) return;
    let alive = true;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session || !alive) return;
      const { data: p } = await supabase.from('profiles').select('role').eq('id', s.session.user.id).single();
      if (!alive) return;
      setLoggedIn(true);
      setDash(rumahPeran(p?.role));
    })();
    return () => { alive = false; };
  }, []);

  return (
    <header className="lp-nav">
      <Link href="/" className="lp-brand" aria-label="KakaoKita, beranda">
        <span className="lp-brand-logo">
          <LandingImage file="logo.png" alt="" fallback={<IconPod className="lp-brand-fallback" />} />
        </span>
        <span className="lp-brand-text">
          <strong>KakaoKita</strong>
          <small>Bersama Petani, Menuju Sejahtera</small>
        </span>
      </Link>

      <nav className="lp-menu" aria-label="Menu utama">
        <a href="#beranda" data-slide="0" className="lp-menu-item active"><IconHome /><span>Beranda</span></a>
        <a href="#tentang" data-slide="1" className="lp-menu-item"><IconLeaf /><span>Tentang Kakao</span></a>
        <a href="#harga" data-slide="2" className="lp-menu-item"><IconTrend /><span>Harga</span></a>
        <a href="#fitur" data-slide="2" className="lp-menu-item"><IconGrid /><span>Fitur</span></a>
        <a href="#kontak" data-slide="2" className="lp-menu-item"><IconMail /><span>Kontak</span></a>
      </nav>

      <div className="lp-auth">
        {loggedIn ? (
          <Link href={dash} className="lp-pill dark"><IconUser /><span>Dashboard</span></Link>
        ) : (
          <>
            <Link href="/masuk" className="lp-pill light"><IconUser /><span>Masuk</span></Link>
            <Link href="/daftar" className="lp-pill dark"><span>Daftar</span></Link>
          </>
        )}
      </div>
    </header>
  );
}
