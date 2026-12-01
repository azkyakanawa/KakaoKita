# KakaoKita

Platform koperasi kakao digital (PWA) untuk kelompok tani di Lampung.
Dibuat untuk LITERA Innovate 2026, subtema *Inovasi Digital untuk Produktivitas dan Pelayanan Publik*.

Satu aplikasi melayani banyak koperasi dengan data terpisah. Tiga peran:
- **Super Admin (satu akun):** memakai dashboard admin yang sama, tetapi bisa melihat dan mengelola petani serta data dari **semua** koperasi. Di bagian atas dashboard ada pilihan *Semua koperasi* atau satu koperasi tertentu.
- **Admin (kepala koperasi), satu atau lebih per koperasi:** hanya mengelola koperasinya sendiri: menyetujui pendaftaran petani, kelola anggota, harga, panen, data pembeli dan tarif kirim, Simulasi Jual, Jual Kolektif, pengumuman.
- **Petani:** lihat harga dan grafik tren, riwayat panen sendiri, setoran dan bagian hasil Jual Kolektif, pengumuman.

Teknologi: Next.js 14 (App Router, JavaScript), React 18, Supabase (PostgreSQL + Auth + RLS).

## Prasyarat
- Node.js versi 18.17 atau lebih baru (cek: `node -v`)
- Akun Supabase gratis (https://supabase.com)

## Langkah menjalankan

1. **Pasang dependensi**
   ```
   npm install
   ```

2. **Buat proyek Supabase**, lalu buka *SQL Editor* dan jalankan isi file `supabase/schema.sql`.
   Lalu jalankan berurutan `supabase/jual_kolektif.sql` (Jual Kolektif) dan
   `supabase/multi_koperasi.sql` (dukungan banyak koperasi).
   (Opsional untuk demo) jalankan juga `supabase/seed_demo.sql` untuk data contoh bertanda *Simulasi*.

3. **Matikan konfirmasi email** agar pendaftaran langsung bisa dipakai saat demo:
   Authentication, Sign In / Providers, Email, matikan opsi *Confirm email*.

4. **Isi kunci proyek.** Salin `.env.local.example` menjadi `.env.local`, lalu isi
   URL dan *anon public key* dari Supabase (Project Settings, API).
   Jangan pernah memakai *service_role key* di aplikasi ini.

5. **Jalankan**
   ```
   npm run dev
   ```
   Buka http://localhost:3000

6. **Buat akun super admin dan admin koperasi** (semuanya lewat Supabase):
   - Buat akunnya di *Authentication, Users, Add user, Create new user*. Isi email dan
     password, lalu centang *Auto Confirm User*.
   - Di *SQL Editor*, tentukan perannya (ganti email dan nama koperasinya):
     ```sql
     -- satu akun super admin (bisa mengelola semua koperasi)
     select public.jadikan_superadmin('superadmin@kakaokita.com');

     -- admin per koperasi; koperasi dibuat otomatis bila namanya belum ada
     select public.jadikan_admin('admin1_ulubelu@kakaokita.com', 'Ulu Belu');
     select public.jadikan_admin('admin2_ulubelu@kakaokita.com', 'Ulu Belu');
     select public.jadikan_admin('admin1_pringsewu@kakaokita.com', 'Pringsewu');
     ```
   - Masuk di aplikasi dengan email dan password tadi. Admin dan super admin sama-sama
     diarahkan ke dashboard admin.

7. **Data koperasi** (lokasi, alamat, kontak) bisa dilengkapi di tabel `koperasi` lewat
   *Table Editor*. Untuk menonaktifkan koperasi, ubah kolom `is_active` menjadi `false`.

8. **Petani bergabung.** Petani mendaftar sendiri dan memilih koperasinya; akunnya menunggu
   sampai admin koperasi itu menekan *Setujui* di menu Anggota. Admin juga bisa langsung
   membuatkan akun petani dari menu Anggota (langsung aktif).

## Banyak koperasi
- Setiap tabel data punya kolom `koperasi_id`. Nilainya otomatis diisi koperasi admin yang
  sedang login, dan aturan RLS memastikan admin hanya membaca/menulis data koperasinya.
- Super admin melihat semua koperasi bila memilih *Semua koperasi*. Panen, lahan, dan setoran
  otomatis mengikuti koperasi petaninya. Untuk menambah harga, pembeli, tarif, pengumuman, atau
  batch jual, super admin perlu memilih satu koperasi dulu.
- Peran admin dan super admin hanya bisa diatur lewat Supabase SQL Editor (dijaga trigger di
  database). Admin biasa tidak bisa memindah petani ke koperasi lain; super admin bisa, dari
  halaman detail petani (panen dan lahannya ikut pindah).
- Menonaktifkan koperasi membuat admin dan petaninya tidak bisa masuk, tanpa menghapus data.
- Saat `multi_koperasi.sql` pertama kali dijalankan, semua data lama dipindahkan ke koperasi
  awal bernama *Koperasi KakaoKita* (namanya bisa diganti di tabel `koperasi`).
- Menghapus koperasi yang masih punya data ditolak database; nonaktifkan saja.
- Jangan menjalankan ulang `schema.sql`, `lahan_petani.sql`, `jual_kolektif.sql`, atau `landing_harga.sql` setelah `multi_koperasi.sql`:
  versi lama akan menimpa aturan yang baru. Bila terlanjur, jalankan lagi `multi_koperasi.sql`.
- Harga di beranda adalah rata-rata harga lokal kering terbaru dari semua koperasi aktif.

## Jual Kolektif
Admin membuka *batch* penjualan (menu **Jual Kolektif**), mencatat setoran kg tiap petani,
lalu aplikasi menghitung bagian tiap petani:

```
harga bersih/kg = (harga jual x (1 - susut%) - ongkir - biaya lain) x (1 - potongan koperasi%)
bagian petani   = harga bersih/kg x berat setoran
```

Status batch: *Dibuka* (menerima setoran), *Dikirim*, *Selesai*, atau *Batal*. Admin bisa
menandai setoran yang sudah dibayar. Petani melihat setoran dan bagiannya sendiri di menu
akun, **Jual Kolektif**, tanpa melihat nama pembeli atau setoran petani lain.

## Menguji PWA (install)
Service worker hanya aktif pada versi production, dan install butuh HTTPS atau localhost:
```
npm run build
npm start
```
Buka http://localhost:3000 di Chrome. Tombol *Install Aplikasi* muncul di halaman awal.
Periksa di Chrome DevTools, tab *Application*, bagian *Manifest* dan *Service Workers*.

## Deploy ke Vercel (agar juri bisa membuka link)
1. Unggah proyek ke GitHub (file `.env.local` otomatis tidak ikut karena ada di `.gitignore`).
2. Di Vercel: *Add New Project*, pilih repositori tersebut.
3. Pada *Environment Variables*, isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Deploy. HTTPS otomatis, jadi PWA bisa di-install dari link Vercel.
5. Di Supabase, Authentication, URL Configuration, tambahkan alamat Vercel sebagai Site URL.

## Struktur folder
```
src/app/            halaman (beranda, masuk, daftar, admin/*, petani)
src/components/     RoleGuard, AppShell, InstallButton, PriceChart, PwaRegister
src/lib/            supabase.js, format.js, simulasi.js (rumus Simulasi Jual)
public/             manifest.webmanifest, sw.js, offline.html, icons/
supabase/           schema.sql, seed_demo.sql
```

## Keamanan
- Hak akses sebenarnya dijaga oleh *Row Level Security* di database (lihat `schema.sql`),
  bukan hanya oleh tampilan. Petani hanya dapat membaca panen miliknya dan tidak dapat
  membaca data pembeli atau tarif kirim.
- Peran admin dan super admin tidak bisa diambil lewat pendaftaran; hanya lewat Supabase SQL Editor.

## Status fitur (untuk bagian progres proposal)
Sudah ada: landing page + tombol install, login dan pendaftaran, pengalihan berdasarkan peran,
data anggota (aktif/nonaktif), harga + grafik, catatan panen, data pembeli dan tarif kirim,
Simulasi Jual, pengumuman, manifest + service worker + halaman offline.

Juga sudah ada: Jual Kolektif dengan bagi hasil otomatis, dan dukungan banyak koperasi.

Belum ada (rencana lanjutan): notifikasi,
data harga/ongkir otomatis, ketertelusuran batch, mode offline penuh.
Jangan mengklaim fitur yang belum ada di video demo atau presentasi.

## Daftar pustaka perangkat lunak (untuk Dokumen Teknis)
Periksa ulang lisensi di situs resmi masing-masing sebelum dikumpulkan.
| Komponen | Fungsi | Lisensi (verifikasi) |
|---|---|---|
| Next.js | Kerangka web | MIT |
| React / React DOM | Antarmuka | MIT |
| @supabase/supabase-js | Klien database dan login | MIT |
| Supabase (layanan) | Database, Auth | Layanan; lihat ketentuan Supabase |
Grafik harga dibuat sendiri dengan SVG (tanpa pustaka tambahan).

## Masalah umum
- *Halaman putih / "Supabase belum dikonfigurasi"*: `.env.local` belum diisi, atau server belum direstart setelah mengisinya.
- *Tidak bisa masuk setelah daftar*: konfirmasi email masih aktif (langkah 3), atau email belum dikonfirmasi.
- *Tombol Install tidak muncul*: pakai versi production (`npm run build && npm start`) dan HTTPS; Safari iPhone memakai Bagikan, lalu Tambah ke Layar Utama.
- *Admin tidak bisa menambah data*: akun belum dijadikan admin koperasi (langkah 7), atau belum keluar-masuk setelahnya.
- *"Pendaftaran menunggu persetujuan"*: admin koperasi yang dipilih belum menekan *Setujui* di menu Anggota.
- *"Database belum diperbarui untuk banyak koperasi"*: jalankan `supabase/multi_koperasi.sql`.
