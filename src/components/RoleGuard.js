'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, configured } from '@/lib/supabase';
import { rumahPeran, bolehMasuk } from '@/lib/peran';
import { errorJaringan, bersihkanSesiLokal, konfirmasiKeluar } from '@/lib/offline';

const ProfileContext = createContext(null);
export const useProfile = () => useContext(ProfileContext);

// Melindungi halaman: hanya pengguna yang sudah login DAN berperan sesuai yang boleh masuk.
// (Keamanan data yang sebenarnya dijaga oleh aturan RLS di database.)
export default function RoleGuard({ role, children }) {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', profile: null, message: '' });

  useEffect(() => {
    let active = true;

    async function check() {
      if (!configured) {
        setState({ status: 'error', profile: null, message: 'Supabase belum dikonfigurasi. Isi file .env.local.' });
        return;
      }
      const { data: sess } = await supabase.auth.getSession();
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      // Tanpa sinyal: pakai profil yang tersimpan dari login terakhir agar aplikasi tetap bisa dipakai.
      const cadangan = () => {
        try {
          const c = JSON.parse(localStorage.getItem('kk_profil') || 'null');
          if (c && (!sess.session || c.id === sess.session.user.id)) return c;
        } catch { /* abaikan */ }
        return null;
      };
      if (!sess.session && !(offline && cadangan())) {
        router.replace('/masuk');
        return;
      }
      let profile = null;
      let error = null;
      const pakaiCadangan = offline && cadangan();
      if (pakaiCadangan) {
        profile = pakaiCadangan;
      } else {
        try {
          ({ data: profile, error } = await supabase
            .from('profiles')
            .select('*, koperasi(id, nama, lokasi, is_active)')
            .eq('id', sess.session.user.id)
            .single());
        } catch (e) {
          error = e;
        }
        if (error && errorJaringan(error) && cadangan()) { profile = cadangan(); error = null; }
        if (profile && !error) {
          try { localStorage.setItem('kk_profil', JSON.stringify(profile)); } catch { /* abaikan */ }
        }
      }
      if (!active) return;
      if (error || !profile) {
        setState({
          status: 'error', profile: null,
          message: errorJaringan(error)
            ? 'Tidak ada sinyal dan profil belum tersimpan di perangkat ini. Hubungkan ke internet lalu muat ulang.'
            : /koperasi/.test(error?.message || '')
              ? 'Database belum diperbarui untuk banyak koperasi. Jalankan supabase/multi_koperasi.sql di Supabase.'
              : 'Profil tidak ditemukan. Coba keluar lalu masuk kembali.',
        });
        return;
      }
      if (!bolehMasuk(profile.role, role)) {
        router.replace(rumahPeran(profile.role));
        return;
      }
      profile.isSuper = profile.role === 'superadmin';
      if (!profile.isSuper && !profile.koperasi_id) {
        setState({ status: 'error', profile, message: 'Akun kamu belum terhubung ke koperasi mana pun. Hubungi super admin KakaoKita.' });
        return;
      }
      if (!profile.isSuper && profile.koperasi && !profile.koperasi.is_active) {
        setState({ status: 'error', profile, message: `${profile.koperasi.nama} sedang dinonaktifkan. Hubungi super admin KakaoKita.` });
        return;
      }
      if (!profile.is_active) {
        setState({ status: 'inactive', profile, message: '' });
        return;
      }
      setState({ status: 'ok', profile, message: '' });
    }

    check();
    return () => {
      active = false;
    };
  }, [role, router]);

  async function keluar() {
    if (!(await konfirmasiKeluar())) return;
    await supabase.auth.signOut();
    await bersihkanSesiLokal();
    router.replace('/masuk');
  }

  if (state.status === 'loading') {
    return <div className="container center muted">Memuat...</div>;
  }
  if (state.status === 'error') {
    return (
      <div className="container narrow">
        <div className="alert">{state.message}</div>
        <button className="btn secondary" onClick={keluar}>Keluar</button>
      </div>
    );
  }
  if (state.status === 'inactive') {
    return (
      <div className="container narrow">
        <div className="alert info">
          {state.profile?.menunggu
            ? `Pendaftaran kamu di ${state.profile?.koperasi?.nama || 'koperasi'} sedang menunggu persetujuan kepala koperasi. Silakan coba masuk lagi nanti.`
            : `Akun kamu belum aktif atau telah dinonaktifkan. Hubungi kepala ${state.profile?.koperasi?.nama || 'koperasi'}.`}
        </div>
        <button className="btn secondary" onClick={keluar}>Keluar</button>
      </div>
    );
  }
  if (state.status !== 'ok') return null;

  return <ProfileContext.Provider value={state.profile}>{children}</ProfileContext.Provider>;
}
