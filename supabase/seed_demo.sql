-- =====================================================================
-- DATA CONTOH (SIMULASI) - opsional, hanya untuk demo.
-- Semua baris diberi tanda is_simulasi = true. Angka di bawah BUKAN data
-- nyata; ganti dengan data dari koperasi/pengepul/ekspedisi yang sebenarnya.
--
-- Jalankan SETELAH multi_koperasi.sql. Data contoh dimasukkan ke koperasi
-- pertama (koperasi awal).
-- =====================================================================
create temporary table if not exists _kop as
  select id from public.koperasi order by created_at limit 1;

insert into public.price_entries (koperasi_id, tanggal, lokasi, jenis, kondisi, harga_per_kg, sumber, is_simulasi) values
  ((select id from _kop), current_date - 28, 'Pengepul lokal (contoh)', 'lokal',  'kering', 68000, 'Data simulasi', true),
  ((select id from _kop), current_date - 21, 'Pengepul lokal (contoh)', 'lokal',  'kering', 70000, 'Data simulasi', true),
  ((select id from _kop), current_date - 14, 'Pengepul lokal (contoh)', 'lokal',  'kering', 72000, 'Data simulasi', true),
  ((select id from _kop), current_date - 7,  'Pengepul lokal (contoh)', 'lokal',  'kering', 71000, 'Data simulasi', true),
  ((select id from _kop), current_date,      'Pengepul lokal (contoh)', 'lokal',  'kering', 73000, 'Data simulasi', true),
  ((select id from _kop), current_date - 28, 'Tujuan A (contoh)',       'tujuan', 'kering', 76000, 'Data simulasi', true),
  ((select id from _kop), current_date - 21, 'Tujuan A (contoh)',       'tujuan', 'kering', 78000, 'Data simulasi', true),
  ((select id from _kop), current_date - 14, 'Tujuan A (contoh)',       'tujuan', 'kering', 79000, 'Data simulasi', true),
  ((select id from _kop), current_date - 7,  'Tujuan A (contoh)',       'tujuan', 'kering', 78500, 'Data simulasi', true),
  ((select id from _kop), current_date,      'Tujuan A (contoh)',       'tujuan', 'kering', 80000, 'Data simulasi', true);

insert into public.buyers (koperasi_id, nama, kota_tujuan, harga_penawaran, sumber, is_simulasi) values
  ((select id from _kop), 'Pembeli A (contoh)', 'Kota Tujuan A', 80000, 'Data simulasi', true),
  ((select id from _kop), 'Pembeli B (contoh)', 'Kota Tujuan B', 78000, 'Data simulasi', true);

insert into public.shipping_rates (koperasi_id, asal, tujuan, tarif_per_kg, sumber, is_simulasi) values
  ((select id from _kop), 'Lampung', 'Kota Tujuan A', 1500, 'Data simulasi', true),
  ((select id from _kop), 'Lampung', 'Kota Tujuan B', 1200, 'Data simulasi', true);

insert into public.announcements (koperasi_id, judul, isi) values
  ((select id from _kop), 'Selamat datang di KakaoKita', 'Ini adalah pengumuman contoh. Data harga pada versi prototipe adalah data simulasi.');
