-- =====================================================================
-- KakaoKita - Jual Kolektif: petani melihat batch yang sedang dibuka
-- Jalankan SETELAH jual_kolektif.sql dan multi_koperasi.sql:
--   Supabase > SQL Editor > New query > paste > Run.
-- Aman dijalankan ulang.
--
-- Mengembalikan, untuk petani yang login:
--   - batch yang SEDANG DIBUKA di koperasinya (walau belum ikut), dan
--   - semua batch yang ia ikuti (berapa kg, bagiannya, sudah dibayar atau belum).
-- Data sensitif tidak ikut: nama pembeli, harga jual kotor, ongkir, dan setoran petani lain
-- tidak dikembalikan. Petani hanya melihat harga bersih per kg dan total kumpulan batch.
-- =====================================================================

create or replace function public.jual_kolektif_koperasi_saya()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(q.x order by q.tanggal desc, q.created_at desc), '[]'::jsonb)
  from (
    select
      s.tanggal,
      s.created_at,
      jsonb_build_object(
        'id',             s.id,
        'judul',          s.judul,
        'tanggal',        s.tanggal,
        'kota_tujuan',    s.kota_tujuan,
        'status',         s.status,
        'harga_bersih',   public.harga_bersih_jual(s),
        'harga_lokal',    s.harga_lokal_per_kg,
        'total_batch_kg', coalesce((select sum(x.berat_kg) from public.sale_items x where x.sale_id = s.id), 0),
        'jumlah_petani',  (select count(*) from public.sale_items x where x.sale_id = s.id),
        'ikut',           i.id is not null,
        'berat_kg',       i.berat_kg,
        'dibayar',        coalesce(i.dibayar, false),
        'pendapatan',     case when i.id is not null then public.harga_bersih_jual(s) * i.berat_kg end
      ) as x
    from public.sales s
    left join public.sale_items i on i.sale_id = s.id and i.petani_id = auth.uid()
    where (s.status = 'dibuka' and s.koperasi_id = public.my_koperasi_aktif())
       or i.id is not null
  ) q;
$$;

revoke all on function public.jual_kolektif_koperasi_saya() from public, anon;
grant execute on function public.jual_kolektif_koperasi_saya() to authenticated;
