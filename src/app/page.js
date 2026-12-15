import Link from 'next/link';
import './landing.css';
import LandingNavbar from '@/components/landing/LandingNavbar';
import InstallBanner from '@/components/landing/InstallBanner';
import LandingImage from '@/components/landing/LandingImage';
import HargaCard from '@/components/landing/HargaCard';
import LandingAnimasi from '@/components/landing/LandingAnimasi';
import {
  IconArrow, IconUser, IconUsers, IconTrend, IconCoins, IconSprout, IconGlobe,
  IconPhone, IconMailFill, IconPin, IconTruck, IconWifiOff, IconStar, IconPod,
} from '@/components/landing/Icons';

// ====== ISI YANG BISA DIUBAH DENGAN MUDAH ======
const KONTAK = {
  telepon: '+62895403830065',
  email: 'kakaokita@gmail.com',
  alamat: 'Jl. Pembangunan, Harapan Jaya, Kec. Sukarame, Kota Bandar Lampung, Lampung 35131',
};

// Angka ringkas di bawah hero. Semuanya data publik yang bersumber (lihat file dataset), bukan angka karangan.
const FAKTA = [
  { ikon: <IconSprout />, nilai: '76,58 ribu ha', label: 'Luas tanaman kakao Lampung', sumber: 'BPS, 2024' },
  { ikon: <IconCoins />, nilai: 'Rp70–80 rb/kg', label: 'Harga kakao di petani Lampung', sumber: 'Bisnis.com, Sep 2026' },
  { ikon: <IconUsers />, nilai: '3 peran', label: 'Petani, Admin Koperasi, Super Admin', sumber: 'Dalam satu aplikasi' },
  { ikon: <IconWifiOff />, nilai: 'Bisa offline', label: 'Setor panen tanpa sinyal, terkirim saat online', sumber: 'Mode offline' },
];

const LANGKAH = [
  { ikon: <IconUser />, teks: 'Petani bergabung ke aplikasi' },
  { ikon: <IconUsers />, teks: 'Terhubung dengan koperasi dan kelompok tani' },
  { ikon: <IconTrend />, teks: 'Pantau harga dan catat panen' },
  { ikon: <IconTruck />, teks: 'Jual kolektif dan lihat estimasi pendapatan' },
];

const FITUR = [
  { ikon: <IconTrend />, nama: 'Informasi Harga', ket: 'Harga kakao terbaru dari admin koperasi.' },
  { ikon: <IconSprout />, nama: 'Catat Panen', ket: 'Setoran panen tercatat rapi per petani.' },
  { ikon: <IconUsers />, nama: 'Koperasi Terintegrasi', ket: 'Anggota, lahan, dan setoran dalam satu data.' },
  { ikon: <IconTruck />, nama: 'Jual Kolektif', ket: 'Harga bersih per kg dan bagian tiap petani.' },
  { ikon: <IconWifiOff />, nama: 'Mode Offline', ket: 'Tetap bisa input saat sinyal hilang.' },
  { ikon: <IconGlobe />, nama: 'Banyak Koperasi', ket: 'Tiap koperasi punya admin sendiri.' },
];
// ===============================================

export default function Landing() {
  return (
    <div className="lp-page">
      <div className="lp-deck">
        <LandingNavbar />

        {/* Penunjuk slide (hanya tampil saat mode slide aktif) */}
        <nav className="lp-dots" aria-label="Pilih slide">
          <button type="button" data-slide="0" aria-label="Slide 1: Beranda" />
          <button type="button" data-slide="1" aria-label="Slide 2: Tentang kakao" />
          <button type="button" data-slide="2" aria-label="Slide 3: Harga, fitur, dan kontak" />
        </nav>

        {/* ================= SLIDE 1: BERANDA ================= */}
        <section className="lp-slide lp-s1" id="beranda" data-slide-no="0">
          <div className="lp-hero-bg" aria-hidden="true">
            <LandingImage file="hero-bg.jpg" className="lp-fill lp-hero-img" decor />
          </div>
          <div className="lp-slide-body">
            <div className="lp-hero-copy">
              <h1 className="lp-h1">
                Petani Kakao,<br />Terhubung dan <span>Lebih Berdaya</span>
              </h1>
              <p className="lp-lead">
                KakaoKita hadir sebagai platform digital untuk menghubungkan petani, koperasi, dan kelompok tani dalam
                satu ekosistem: dari harga, panen, sampai penjualan bersama.
              </p>
              <div className="lp-hero-actions">
                <Link href="/daftar" className="lp-btn green"><IconUsers /><span>Gabung Sekarang</span><IconArrow /></Link>
                <a href="#harga" data-slide="2" className="lp-btn outline"><IconTrend /><span>Lihat Harga Kakao</span></a>
              </div>
            </div>

            <ul className="lp-facts" aria-label="Ringkasan">
              {FAKTA.map((f) => (
                <li key={f.nilai}>
                  <span className="lp-circle">{f.ikon}</span>
                  <div>
                    <strong>{f.nilai}</strong>
                    <span>{f.label}</span>
                    <small>{f.sumber}</small>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ================= SLIDE 2: TENTANG & CARA KERJA ================= */}
        <section className="lp-slide lp-s2" id="tentang" data-slide-no="1">
          <div className="lp-slide-body">
            <div className="lp-cara">
              <div className="lp-cara-head">
                <h2 className="lp-h2">Bagaimana KakaoKita <span>Membantu Petani?</span></h2>
                <p>Solusi lengkap dari kebun hingga pasar, lebih mudah dan transparan.</p>
              </div>
              <ol className="lp-langkah">
                {LANGKAH.map((l, i) => (
                  <li key={l.teks} className="lp-step">
                    <span className="lp-step-no">{i + 1}</span>
                    <span className="lp-step-ikon">{l.ikon}</span>
                    <p>{l.teks}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="lp-info">
              <article className="lp-card lp-about">
                <div className="lp-about-copy">
                  <span className="lp-tag">Tentang Kakao</span>
                  <h3 className="lp-h3">Apa itu <span>Kakao</span>?</h3>
                  <p>
                    Kakao adalah tanaman perkebunan yang menghasilkan biji cokelat berkualitas tinggi. Di Indonesia,
                    kakao menjadi komoditas unggulan yang bernilai ekonomi besar dan berperan penting bagi
                    kesejahteraan petani.
                  </p>
                </div>
                <div className="lp-about-photo">
                  <LandingImage file="tentang-kakao.jpg" alt="Buah kakao di pohon" className="lp-fill" />
                </div>
              </article>

              <article className="lp-card lp-why" id="mengapa">
                <h3 className="lp-why-title">
                  <IconSprout className="lp-why-sprout" />
                  <span>Mengapa Kakao Penting?</span>
                </h3>
                <ul className="lp-why-list">
                  <li>
                    <span className="lp-why-icon"><IconCoins /></span>
                    <div><h4>Nilai Ekonomi Tinggi</h4><p>Memberikan penghasilan yang stabil bagi petani.</p></div>
                  </li>
                  <li>
                    <span className="lp-why-icon"><IconSprout /></span>
                    <div><h4>Mendukung Ekosistem</h4><p>Menjaga kelestarian lingkungan.</p></div>
                  </li>
                  <li>
                    <span className="lp-why-icon"><IconGlobe /></span>
                    <div><h4>Komoditas Strategis</h4><p>Menjadi komoditas penting bagi Indonesia.</p></div>
                  </li>
                </ul>
              </article>
            </div>
          </div>
        </section>

        {/* ================= SLIDE 3: HARGA, FITUR, KONTAK ================= */}
        <section className="lp-slide lp-s3" id="harga" data-slide-no="2">
          <div className="lp-slide-body">
            <h2 className="lp-h2 lp-s3-title" id="fitur">Semua yang Petani Butuhkan, <span>dalam Satu Aplikasi</span></h2>

            <div className="lp-trio">
              <HargaCard />

              <article className="lp-card lp-fitur">
                <header className="lp-fitur-head"><IconStar /><h3>Fitur Unggulan</h3></header>
                <ul className="lp-fitur-list">
                  {FITUR.map((f) => (
                    <li key={f.nama}>
                      <span className="lp-fitur-ikon">{f.ikon}</span>
                      <div><strong>{f.nama}</strong><span>{f.ket}</span></div>
                    </li>
                  ))}
                </ul>
              </article>

              <article className="lp-cta">
                <LandingImage file="hero-bg.jpg" className="lp-fill lp-cta-img" decor />
                <div className="lp-cta-isi">
                  <h3>Bersama KakaoKita, Kita Bangun Pertanian Kakao yang Lebih Maju</h3>
                  <Link href="/daftar" className="lp-btn light"><span>Gabung Sekarang</span><IconArrow /></Link>
                  <Link href="/masuk" className="lp-cta-masuk">Sudah punya akun? Masuk</Link>
                </div>
              </article>
            </div>
          </div>

          <footer className="lp-footer" id="kontak">
            <div className="lp-footer-cols">
              <div className="lp-footer-col lp-footer-brand">
                <span className="lp-footer-logo">
                  <LandingImage file="logo.png" alt="" fallback={<IconPod />} />
                </span>
                <div>
                  <strong>KakaoKita</strong>
                  <small>Bersama Petani, Menuju Sejahtera</small>
                </div>
              </div>
              <div className="lp-footer-col">
                <h4>Navigasi</h4>
                <a href="#beranda" data-slide="0">Beranda</a>
                <a href="#tentang" data-slide="1">Tentang Kakao</a>
                <a href="#harga" data-slide="2">Harga dan Fitur</a>
                <Link href="/masuk">Masuk</Link>
              </div>
              <div className="lp-footer-col lp-footer-kontak">
                <h4>Kontak Kami</h4>
                <a href={`tel:${KONTAK.telepon}`}><IconPhone />{KONTAK.telepon}</a>
                <a href={`mailto:${KONTAK.email}`}><IconMailFill />{KONTAK.email}</a>
                <span><IconPin />{KONTAK.alamat}</span>
              </div>
            </div>
            <p className="lp-footer-bar"><span>© 2026 KakaoKita. Semua hak dilindungi.</span><span>Bersama Petani, Menuju Sejahtera</span></p>
          </footer>
        </section>
      </div>

      <InstallBanner />
      <LandingAnimasi />
    </div>
  );
}
