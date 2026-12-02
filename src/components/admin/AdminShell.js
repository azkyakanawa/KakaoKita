'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { konfirmasiKeluar, bersihkanSesiLokal } from '@/lib/offline';
import { useProfile } from '@/components/RoleGuard';
import LandingImage from '@/components/landing/LandingImage';
import {
  AIGrid, AIUsers, AITrend, AILeaf, AIHandshake, AICalc, AIMegaphone, AIUser, AIMail, AIIdCard,
  AIShield, AIGear, AILock, AILogout, AIChevronDown, AIChevronRight, AICheck, AIPod, AITruck,
} from './AdminIcons';
import '@/app/admin/admin.css';

const MENU = [
  { href: '/admin', label: 'Ringkasan', Icon: AIGrid },
  { href: '/admin/anggota', label: 'Anggota', Icon: AIUsers },
  { href: '/admin/harga', label: 'Harga', Icon: AITrend },
  { href: '/admin/panen', label: 'Panen', Icon: AILeaf },
  { href: '/admin/pembeli', label: 'Pembeli & Tarif', Icon: AIHandshake },
  { href: '/admin/simulasi', label: 'Simulasi Jual', Icon: AICalc },
  { href: '/admin/jual', label: 'Jual Kolektif', Icon: AITruck },
  { href: '/admin/pengumuman', label: 'Pengumuman', Icon: AIMegaphone },
];

// Super admin memilih koperasi yang sedang dikelola. Pilihan disimpan di profilnya
// (profiles.koperasi_id; kosong = semua koperasi) dan dipakai aturan RLS di database.
function PilihKoperasi({ profile }) {
  const [list, setList] = useState([]);
  const [simpan, setSimpan] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    supabase.from('koperasi').select('id, nama, lokasi, is_active').order('nama')
      .then(({ data, error }) => { if (error) setErr(error.message); else setList(data); });
  }, []);

  async function ganti(e) {
    setSimpan(true); setErr('');
    const { error } = await supabase.from('profiles').update({ koperasi_id: e.target.value || null }).eq('id', profile.id);
    if (error) { setErr(error.message); setSimpan(false); return; }
    window.location.reload();
  }

  return (
    <div className="ad-super">
      <label className="ad-kop">
        <AIGrid />
        <span className="sr-only">Koperasi yang dikelola</span>
        <select value={profile.koperasi_id || ''} onChange={ganti} disabled={simpan} aria-label="Koperasi yang dikelola">
          <option value="">Semua koperasi</option>
          {list.map((k) => <option key={k.id} value={k.id}>{k.nama}{k.lokasi ? ` · ${k.lokasi}` : ''}{k.is_active ? '' : ' (nonaktif)'}</option>)}
        </select>
      </label>
      {!profile.koperasi_id && (
        <span className="ad-super-note">Mode semua koperasi. Untuk menambah harga, pembeli, pengumuman, atau batch jual, pilih satu koperasi dulu.</span>
      )}
      {err && <span className="ad-super-note err">{err}</span>}
    </div>
  );
}

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const profile = useProfile();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const box = useRef(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user?.email || ''));
  }, []);

  // tutup menu profil saat klik di luar, tekan Esc, atau pindah halaman
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  useEffect(() => { setOpen(false); }, [pathname]);

  async function keluar() {
    if (!(await konfirmasiKeluar())) return;
    await supabase.auth.signOut();
    await bersihkanSesiLokal();
    router.replace('/masuk');
  }

  const aktif = (href) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href));
  const sup = Boolean(profile?.isSuper);
  const idAdmin = profile?.id ? `${sup ? 'SA' : 'ADM'}-${profile.id.replace(/-/g, '').slice(0, 4).toUpperCase()}` : '-';
  const namaKoperasi = profile?.koperasi?.nama;

  return (
    <div className="ad-root">
      <header className="ad-top">
        <svg className="ad-top-wave" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 60V28C220 -4 420 -6 640 18s420 34 800 -4V60Z" fill="#fdf5ea" />
        </svg>
        <div className="ad-top-inner">
          <Link href="/" className="ad-brand" aria-label="KakaoKita, ke beranda">
            <span className="ad-brand-logo">
              <LandingImage file="logo.png" alt="" fallback={<AIPod />} />
            </span>
            <span className="ad-brand-name">Kakao<span>Kita</span></span>
          </Link>

          <nav className="ad-menu" aria-label="Menu admin">
            {MENU.map(({ href, label, Icon }) => (
              <Link key={href} href={href} className={`ad-menu-item${aktif(href) ? ' active' : ''}`} aria-current={aktif(href) ? 'page' : undefined}>
                <Icon /><span>{label}</span>
              </Link>
            ))}
          </nav>

          <div className="ad-user" ref={box}>
            <button
              type="button" className="ad-user-btn" onClick={() => setOpen((v) => !v)}
              aria-haspopup="menu" aria-expanded={open} aria-label="Menu akun"
            >
              <span className="ad-avatar"><AIUser /></span>
              <AIChevronDown className={`ad-chevron${open ? ' up' : ''}`} />
            </button>

            {open && (
              <div className="ad-pop" role="menu">
                <div className="ad-pop-head">
                  <span className="ad-avatar big"><AIUser /></span>
                  <div>
                    <strong>{profile?.nama || 'Admin'}</strong>
                    <span className="ad-role"><AICheck />{sup ? 'Super Admin' : 'Administrator'}</span>
                  </div>
                </div>
                <dl className="ad-pop-info">
                  <div><AIUser /><dt>Nama</dt><dd>{profile?.nama || '-'}</dd></div>
                  <div><AIMail /><dt>Email</dt><dd>{email || '-'}</dd></div>
                  <div><AIIdCard /><dt>{sup ? 'ID Super Admin' : 'ID Admin'}</dt><dd>{idAdmin}</dd></div>
                  <div><AIShield /><dt>Jabatan</dt><dd>{sup ? 'Super Admin KakaoKita' : 'Kepala Koperasi'}</dd></div>
                  <div><AIGrid /><dt>Koperasi</dt><dd>{sup ? (namaKoperasi || 'Semua koperasi') : (namaKoperasi || '-')}</dd></div>
                </dl>
                <div className="ad-pop-links">
                  <Link href="/admin/profil" role="menuitem"><AIGear /><span>Pengaturan Profil</span><AIChevronRight /></Link>
                  <Link href="/admin/profil#password" role="menuitem"><AILock /><span>Ubah Password</span><AIChevronRight /></Link>
                </div>
                <button type="button" className="ad-logout" onClick={keluar}><AILogout /><span>Keluar dari Akun</span></button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="ad-main">
        {sup ? <PilihKoperasi profile={profile} /> : namaKoperasi && (
          <p className="ad-kop"><AIGrid /><span>{namaKoperasi}{profile?.koperasi?.lokasi ? ` · ${profile.koperasi.lokasi}` : ''}</span></p>
        )}
        {children}
      </main>
    </div>
  );
}
