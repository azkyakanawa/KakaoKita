import './globals.css';
import PwaRegister from '@/components/PwaRegister';

export const metadata = {
  title: 'KakaoKita - Koperasi Kakao Digital',
  description: 'Pantau harga, catat panen, dan hitung penjualan kolektif kelompok tani kakao di Lampung.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/icon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
  appleWebApp: { capable: true, title: 'KakaoKita', statusBarStyle: 'default' },
};

export const viewport = {
  themeColor: '#3E2A1E',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        {/* Sembunyikan elemen landing sampai animasi siap agar tidak berkedip. Dilepas oleh LandingAnimasi. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(location.pathname==='/'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){var h=document.documentElement;h.classList.add('lp-anim');if(matchMedia('(min-width: 901px) and (min-height: 600px)').matches)h.classList.add('lp-deck-on')}}catch(e){}",
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
