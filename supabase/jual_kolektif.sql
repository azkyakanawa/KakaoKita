-- =====================================================================
-- KakaoKita - Jual Kolektif (batch penjualan bersama)
-- Jalankan sekali di Supabase: SQL Editor > New query > paste > Run.
-- Aman dijalankan ulang (memakai "if not exists" / "drop policy if exists").
--
-- PERHATIAN: bila supabase/multi_koperasi.sql sudah pernah dijalankan,
-- JANGAN jalankan ulang file ini. Versi lama di sini akan menimpa aturan akses
-- per koperasi (data antar-koperasi bisa saling terlihat). Bila terlanjur,
-- segera jalankan lagi multi_koperasi.sql.
--
-- Alur:
--   1. Admin membuka batch penjualan (pembeli, harga jual, ongkir, dll).
--   2. Admin mencatat setoran kg tiap petani ke batch tersebut.
--   3. Sistem menghitung harga bersih per kg dan bagian tiap petani.
--   4. Admin menandai batch dikirim/selesai dan setoran yang sudah dibayar.
--
-- Prinsip keamanan: hanya admin yang menulis dan membaca tabel secara
-- langsung. Petani melihat setorannya sendiri lewat fungsi
-- jual_kolektif_saya(), tanpa melihat nama pembeli atau data petani lain.
-- =====================================================================

-- 1. Batch penjualan -------------------------------------------------
create table if not exists public.sales (
  id                uuid primary key default gen_random_uuid(),
  judul             text not null,
  tanggal           date not null default current_date,
  pembeli_nama      text,
  kota_tujuan       text,
  harga_jual_per_kg numeric not null check (harga_jual_per_kg >= 0),
  ongkir_per_kg     numeric not null default 0 check (ongkir_per_kg >= 0),
  biaya_lain_per_kg numeric not null default 0 check (biaya_lain_per_kg >= 0),
  susut_persen      numeric not null default 0 check (susut_persen >= 0 and susut_persen < 100),
  potongan_persen   numeric not null default 0 check (potongan_persen >= 0 and potongan_persen < 100),
  harga_lokal_per_kg numeric check (harga_lokal_per_kg is null or harga_lokal_per_kg >= 0),
  status            text not null default 'dibuka' check (status in ('dibuka', 'dikirim', 'selesai', 'batal')),
  catatan           text,
  created_by        uuid default auth.uid(),
  created_at        timestamptz not null default now()
);

-- 2. Setoran petani ke batch ------------------------------------------
create table if not exists public.sale_items (
  id         uuid primary key default gen_random_uuid(),
  sale_id    uuid not null references public.sales(id) on delete cascade,
  petani_id  uuid not null references public.profiles(id) on delete cascade,
  berat_kg   numeric not null check (berat_kg > 0),
  dibayar    boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (sale_id, petani_id)
);

create index if not exists sale_items_sale_idx   on public.sale_items (sale_id);
create index if not exists sale_items_petani_idx on public.sale_items (petani_id);

-- 3. Keamanan (Row Level Security) -------------------------------------
alter table public.sales      enable row level security;
alter table public.sale_items enable row level security;

drop policy if exists "sales_admin" on public.sales;
create policy "sales_admin" on public.sales
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "sale_items_admin" on public.sale_items;
create policy "sale_items_admin" on public.sale_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 4. Rumus harga bersih per kg untuk petani ------------------------------
--   harga bersih = (harga jual x (1 - susut%) - ongkir - biaya lain) x (1 - potongan koperasi%)
-- Rumus yang sama dipakai di src/lib/jualKolektif.js.
create or replace function public.harga_bersih_jual(s public.sales)
returns numeric language sql immutable as $$
  select greatest(
    (s.harga_jual_per_kg * (1 - s.susut_persen / 100) - s.ongkir_per_kg - s.biaya_lain_per_kg)
      * (1 - s.potongan_persen / 100),
    0
  );
$$;

-- 5. Data untuk halaman petani: hanya setoran milik petani yang login ----
create or replace function public.jual_kolektif_saya()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id',          i.id,
        'judul',       s.judul,
        'tanggal',     s.tanggal,
        'kota_tujuan', s.kota_tujuan,
        'status',      s.status,
        'berat_kg',    i.berat_kg,
        'dibayar',     i.dibayar,
        'harga_bersih', public.harga_bersih_jual(s),
        'harga_lokal', s.harga_lokal_per_kg,
        'pendapatan',  public.harga_bersih_jual(s) * i.berat_kg,
        'total_batch_kg', (select sum(x.berat_kg) from public.sale_items x where x.sale_id = s.id),
        'jumlah_petani',  (select count(*) from public.sale_items x where x.sale_id = s.id)
      ) order by s.tanggal desc, s.created_at desc
    ),
    '[]'::jsonb
  )
  from public.sale_items i
  join public.sales s on s.id = i.sale_id
  where i.petani_id = auth.uid();
$$;

revoke all on function public.jual_kolektif_saya() from public;
grant execute on function public.jual_kolektif_saya() to authenticated;
