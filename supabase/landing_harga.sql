-- =====================================================================
-- File ini tidak perlu dijalankan lagi.
--
-- Fungsi harga untuk landing page sudah ada di schema.sql, dan versi
-- terbarunya (mendukung banyak koperasi) ada di multi_koperasi.sql.
-- Menjalankan versi lama setelah multi_koperasi.sql akan membuat dua
-- fungsi landing_harga sekaligus dan harga di beranda gagal dimuat.
-- Bila terlanjur, jalankan ulang multi_koperasi.sql.
-- =====================================================================
select 'Tidak ada yang dijalankan. Lihat multi_koperasi.sql.' as info;
