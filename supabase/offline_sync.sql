-- =====================================================================
-- KakaoKita - Mode offline: petani menyetor hasil panen sendiri
-- Jalankan SETELAH multi_koperasi.sql:
--   Supabase > SQL Editor > New query > paste > Run.
-- Aman dijalankan ulang.
--
-- Mode offline di aplikasi menyimpan draft di perangkat, lalu mengunggahnya otomatis
-- saat sinyal kembali. Agar petani bisa menyetor sendiri, tabel harvests perlu:
--   1. kolom "sumber": 'admin' (dicatat admin) atau 'petani' (disetor sendiri),
--   2. aturan RLS yang mengizinkan petani aktif MENAMBAH setoran atas namanya sendiri.
-- Petani tetap tidak bisa mengubah atau menghapus catatan panen; hanya admin yang bisa.
-- =====================================================================

alter table public.harvests add column if not exists sumber text not null default 'admin';
alter table public.harvests drop constraint if exists harvests_sumber_check;
alter table public.harvests add constraint harvests_sumber_check check (sumber in ('admin', 'petani'));

drop policy if exists "harvest_petani_setor" on public.harvests;
create policy "harvest_petani_setor" on public.harvests
  for insert to authenticated
  with check (
    petani_id = auth.uid()
    and sumber = 'petani'
    and public.my_koperasi_aktif() is not null      -- akun aktif di koperasi yang aktif
    and berat_kg <= 50000                          -- batas wajar satu setoran
    and tanggal between current_date - 60 and current_date + 1
  );
