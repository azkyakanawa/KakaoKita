-- =====================================================================
-- KakaoKita - Dukungan banyak koperasi (multi-koperasi)
-- Jalankan SETELAH schema.sql dan jual_kolektif.sql:
--   Supabase > SQL Editor > New query > paste > Run.
-- Aman dijalankan ulang.
--
-- Prinsip:
--   * Setiap koperasi punya kepala koperasi (admin) sendiri.
--   * Admin hanya bisa melihat dan mengelola anggota, lahan, panen, harga,
--     pembeli, tarif, jual kolektif, dan pengumuman koperasinya sendiri.
--   * Petani hanya melihat data koperasinya sendiri.
--   * Peran 'pengelola' (pengelola platform) membuat koperasi dan menunjuk
--     admin-nya. Pengelola pertama ditetapkan lewat SQL (lihat README).
--   * Semua data yang sudah ada dipindahkan ke satu koperasi awal.
--   * Pemisahan dijaga oleh Row Level Security, bukan hanya tampilan.
-- =====================================================================

-- 1. Tabel koperasi --------------------------------------------------
create table if not exists public.koperasi (
  id         uuid primary key default gen_random_uuid(),
  nama       text not null,
  lokasi     text,
  alamat     text,
  kontak     text,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- Koperasi awal untuk data lama (dibuat hanya jika belum ada koperasi sama sekali).
-- Nama dan lokasinya bisa diubah nanti dari halaman Pengelola.
insert into public.koperasi (nama, lokasi)
select 'Koperasi KakaoKita', 'Lampung'
where not exists (select 1 from public.koperasi);

-- 2. Profil: koperasi, peran pengelola, status menunggu persetujuan ------
alter table public.profiles add column if not exists koperasi_id uuid references public.koperasi(id) on delete set null;
alter table public.profiles add column if not exists menunggu boolean not null default false;
create index if not exists profiles_koperasi_idx on public.profiles (koperasi_id);

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('pengelola', 'admin', 'petani'));

update public.profiles
set koperasi_id = (select id from public.koperasi order by created_at limit 1)
where koperasi_id is null and role <> 'pengelola';

-- 3. Fungsi bantu ------------------------------------------------------
create or replace function public.my_koperasi()
returns uuid language sql security definer set search_path = public stable as $$
  select koperasi_id from public.profiles where id = auth.uid();
$$;

-- Koperasi pengguna hanya bila akun DAN koperasinya aktif (pendaftar yang menunggu
-- atau anggota koperasi nonaktif belum/tidak boleh membaca data koperasi).
create or replace function public.my_koperasi_aktif()
returns uuid language sql security definer set search_path = public stable as $$
  select p.koperasi_id from public.profiles p join public.koperasi k on k.id = p.koperasi_id
  where p.id = auth.uid() and p.is_active and k.is_active;
$$;

create or replace function public.is_pengelola()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'pengelola' and is_active
  );
$$;

-- Admin = admin aktif yang terhubung ke koperasi aktif.
create or replace function public.is_admin()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.profiles p join public.koperasi k on k.id = p.koperasi_id
    where p.id = auth.uid() and p.role = 'admin' and p.is_active and k.is_active
  );
$$;

-- Apakah petani tersebut anggota koperasi milik admin yang sedang login?
create or replace function public.petani_di_koperasi(p_petani uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.profiles
    where id = p_petani and role = 'petani' and koperasi_id is not null and koperasi_id = public.my_koperasi()
  );
$$;

-- Versi teks untuk folder foto di storage (nama folder = id petani).
create or replace function public.folder_di_koperasi(p_folder text)
returns boolean language plpgsql security definer set search_path = public stable as $$
begin
  return public.petani_di_koperasi(p_folder::uuid);
exception when others then
  return false;
end;
$$;

-- 4. Kolom koperasi_id di semua tabel data ------------------------------
-- Nilai default = koperasi admin yang sedang login, jadi aplikasi tidak perlu
-- mengirim koperasi_id saat menambah data.
do $$
declare
  t text;
  awal uuid := (select id from public.koperasi order by created_at limit 1);
begin
  foreach t in array array['price_entries', 'harvests', 'buyers', 'shipping_rates',
                           'announcements', 'lands', 'sales', 'sale_items']
  loop
    if to_regclass('public.' || t) is null then
      raise notice 'Tabel % belum ada, dilewati', t;
      continue;
    end if;
    execute format('alter table public.%I add column if not exists koperasi_id uuid', t);
    -- restrict: koperasi yang masih punya data tidak bisa terhapus tanpa sengaja (nonaktifkan saja)
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_koperasi_id_fkey');
    execute format('alter table public.%I add constraint %I foreign key (koperasi_id) references public.koperasi(id) on delete restrict', t, t || '_koperasi_id_fkey');
    execute format('alter table public.%I alter column koperasi_id set default public.my_koperasi()', t);
    execute format('update public.%I set koperasi_id = %L where koperasi_id is null', t, awal);
    execute format('alter table public.%I alter column koperasi_id set not null', t);
    execute format('create index if not exists %I on public.%I (koperasi_id)', t || '_koperasi_idx', t);
  end loop;
end $$;

-- Data milik petani ikut koperasi petaninya (bila sudah ada yang berbeda).
update public.harvests h set koperasi_id = p.koperasi_id
from public.profiles p where p.id = h.petani_id and p.koperasi_id is not null and h.koperasi_id <> p.koperasi_id;
update public.lands l set koperasi_id = p.koperasi_id
from public.profiles p where p.id = l.petani_id and p.koperasi_id is not null and l.koperasi_id <> p.koperasi_id;

-- 5. Akun baru: pilih koperasi saat daftar, menunggu persetujuan admin ----
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  kop uuid;
begin
  begin
    kop := nullif(new.raw_user_meta_data->>'koperasi_id', '')::uuid;
  exception when others then
    kop := null;
  end;
  if kop is not null and not exists (select 1 from public.koperasi where id = kop and is_active) then
    kop := null;
  end if;

  insert into public.profiles (id, nama, kontak, role, koperasi_id, is_active, menunggu)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'nama', ''), split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'kontak',
    'petani',
    kop,
    false,  -- semua akun baru menunggu diaktifkan admin koperasi
    true
  );
  return new;
end;
$$;

-- 6. Penjaga: hanya pengelola yang boleh mengubah peran dan koperasi -----
create or replace function public.jaga_profil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() kosong = dijalankan dari SQL Editor oleh pemilik proyek
  if auth.uid() is null or public.is_pengelola() then
    return new;
  end if;
  if new.role is distinct from old.role or new.koperasi_id is distinct from old.koperasi_id then
    raise exception 'Peran dan koperasi hanya bisa diubah oleh pengelola platform.';
  end if;
  if new.role = 'admin' and new.is_active is distinct from old.is_active then
    raise exception 'Status admin hanya bisa diubah oleh pengelola platform.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_jaga on public.profiles;
create trigger profiles_jaga before update on public.profiles
  for each row execute function public.jaga_profil();

-- Admin boleh mengubah nama/alamat/kontak koperasinya, tetapi status aktif hanya oleh pengelola.
create or replace function public.jaga_koperasi()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_pengelola() and new.is_active is distinct from old.is_active then
    raise exception 'Status koperasi hanya bisa diubah oleh pengelola platform.';
  end if;
  return new;
end;
$$;

drop trigger if exists koperasi_jaga on public.koperasi;
create trigger koperasi_jaga before update on public.koperasi
  for each row execute function public.jaga_koperasi();

-- 7. Row Level Security per koperasi ------------------------------------
alter table public.koperasi enable row level security;

-- Daftar koperasi aktif boleh dilihat siapa saja (untuk pilihan di halaman Daftar).
drop policy if exists "koperasi_select" on public.koperasi;
create policy "koperasi_select" on public.koperasi
  for select to anon, authenticated using (is_active or public.is_pengelola() or id = public.my_koperasi());
drop policy if exists "koperasi_pengelola" on public.koperasi;
create policy "koperasi_pengelola" on public.koperasi
  for all to authenticated using (public.is_pengelola()) with check (public.is_pengelola());
-- Admin boleh memperbarui data koperasinya sendiri (nama, alamat, kontak).
drop policy if exists "koperasi_admin_update" on public.koperasi;
create policy "koperasi_admin_update" on public.koperasi
  for update to authenticated using (public.is_admin() and id = public.my_koperasi())
  with check (public.is_admin() and id = public.my_koperasi());

-- profiles
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated using (
    id = auth.uid()
    or public.is_pengelola()
    or (public.is_admin() and koperasi_id = public.my_koperasi())
  );
drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin" on public.profiles
  for update to authenticated
  using (public.is_pengelola() or (public.is_admin() and koperasi_id = public.my_koperasi() and (id = auth.uid() or role = 'petani')))
  with check (public.is_pengelola() or (public.is_admin() and koperasi_id = public.my_koperasi() and (id = auth.uid() or role = 'petani')));

-- price_entries
drop policy if exists "price_select" on public.price_entries;
create policy "price_select" on public.price_entries
  for select to authenticated using (koperasi_id = public.my_koperasi_aktif() or public.is_pengelola());
drop policy if exists "price_write" on public.price_entries;
create policy "price_write" on public.price_entries
  for all to authenticated
  using (public.is_admin() and koperasi_id = public.my_koperasi())
  with check (public.is_admin() and koperasi_id = public.my_koperasi());

-- harvests
drop policy if exists "harvest_select" on public.harvests;
create policy "harvest_select" on public.harvests
  for select to authenticated using (
    petani_id = auth.uid() or public.is_pengelola()
    or (public.is_admin() and koperasi_id = public.my_koperasi())
  );
drop policy if exists "harvest_write" on public.harvests;
create policy "harvest_write" on public.harvests
  for all to authenticated
  using (public.is_admin() and koperasi_id = public.my_koperasi())
  with check (public.is_admin() and koperasi_id = public.my_koperasi() and public.petani_di_koperasi(petani_id));

-- buyers dan shipping_rates: hanya admin koperasi tersebut
drop policy if exists "buyers_admin" on public.buyers;
create policy "buyers_admin" on public.buyers
  for all to authenticated
  using (public.is_admin() and koperasi_id = public.my_koperasi())
  with check (public.is_admin() and koperasi_id = public.my_koperasi());
drop policy if exists "rates_admin" on public.shipping_rates;
create policy "rates_admin" on public.shipping_rates
  for all to authenticated
  using (public.is_admin() and koperasi_id = public.my_koperasi())
  with check (public.is_admin() and koperasi_id = public.my_koperasi());

-- announcements
drop policy if exists "ann_select" on public.announcements;
create policy "ann_select" on public.announcements
  for select to authenticated using (koperasi_id = public.my_koperasi_aktif() or public.is_pengelola());
drop policy if exists "ann_write" on public.announcements;
create policy "ann_write" on public.announcements
  for all to authenticated
  using (public.is_admin() and koperasi_id = public.my_koperasi())
  with check (public.is_admin() and koperasi_id = public.my_koperasi());

-- lands
drop policy if exists "lands_select" on public.lands;
create policy "lands_select" on public.lands
  for select to authenticated using (
    petani_id = auth.uid() or public.is_pengelola()
    or (public.is_admin() and koperasi_id = public.my_koperasi())
  );
drop policy if exists "lands_write" on public.lands;
create policy "lands_write" on public.lands
  for all to authenticated
  using (public.is_admin() and koperasi_id = public.my_koperasi())
  with check (public.is_admin() and koperasi_id = public.my_koperasi() and public.petani_di_koperasi(petani_id));

-- sales dan sale_items (Jual Kolektif)
do $$
begin
  if to_regclass('public.sales') is not null then
    execute 'drop policy if exists "sales_admin" on public.sales';
    execute 'create policy "sales_admin" on public.sales for all to authenticated
      using (public.is_admin() and koperasi_id = public.my_koperasi())
      with check (public.is_admin() and koperasi_id = public.my_koperasi())';
  end if;
  if to_regclass('public.sale_items') is not null then
    execute 'drop policy if exists "sale_items_admin" on public.sale_items';
    execute 'create policy "sale_items_admin" on public.sale_items for all to authenticated
      using (public.is_admin() and koperasi_id = public.my_koperasi())
      with check (
        public.is_admin() and koperasi_id = public.my_koperasi()
        and public.petani_di_koperasi(petani_id)
        and exists (select 1 from public.sales s where s.id = sale_id and s.koperasi_id = public.my_koperasi())
      )';
  end if;
end $$;

-- Foto lahan: admin hanya mengelola foto petani di koperasinya
-- (nama folder foto = id petani, lihat LahanForm.js).
drop policy if exists "lahan_admin_select" on storage.objects;
create policy "lahan_admin_select" on storage.objects
  for select to authenticated using (bucket_id = 'lahan' and public.is_admin() and public.folder_di_koperasi((storage.foldername(name))[1]));
drop policy if exists "lahan_admin_insert" on storage.objects;
create policy "lahan_admin_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'lahan' and public.is_admin() and public.folder_di_koperasi((storage.foldername(name))[1]));
drop policy if exists "lahan_admin_update" on storage.objects;
create policy "lahan_admin_update" on storage.objects
  for update to authenticated using (bucket_id = 'lahan' and public.is_admin() and public.folder_di_koperasi((storage.foldername(name))[1]))
  with check (bucket_id = 'lahan' and public.is_admin() and public.folder_di_koperasi((storage.foldername(name))[1]));
drop policy if exists "lahan_admin_delete" on storage.objects;
create policy "lahan_admin_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'lahan' and public.is_admin() and public.folder_di_koperasi((storage.foldername(name))[1]));

-- 8. Fungsi untuk pengelola platform -----------------------------------
-- Menjadikan akun (berdasarkan email) sebagai admin sebuah koperasi.
create or replace function public.jadikan_admin(p_email text, p_koperasi uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  if not public.is_pengelola() then
    raise exception 'Hanya pengelola platform yang boleh menunjuk admin.';
  end if;
  if not exists (select 1 from public.koperasi where id = p_koperasi) then
    raise exception 'Koperasi tidak ditemukan.';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then
    raise exception 'Akun dengan email % belum terdaftar.', p_email;
  end if;
  if exists (select 1 from public.profiles where id = uid and role = 'pengelola') then
    raise exception 'Akun pengelola tidak bisa dijadikan admin koperasi.';
  end if;
  update public.profiles
    set role = 'admin', koperasi_id = p_koperasi, is_active = true, menunggu = false
    where id = uid;
  return jsonb_build_object('id', uid);
end;
$$;
revoke all on function public.jadikan_admin(text, uuid) from public;
grant execute on function public.jadikan_admin(text, uuid) to authenticated;

-- Daftar admin semua koperasi beserta emailnya (hanya untuk pengelola).
create or replace function public.daftar_admin_koperasi()
returns jsonb language sql security definer set search_path = public stable as $$
  select case when public.is_pengelola() then coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'nama', p.nama, 'email', u.email, 'koperasi_id', p.koperasi_id, 'is_active', p.is_active
    ) order by p.nama), '[]'::jsonb)
  else '[]'::jsonb end
  from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'admin';
$$;
revoke all on function public.daftar_admin_koperasi() from public;
grant execute on function public.daftar_admin_koperasi() to authenticated;

-- 9. Harga di landing page ---------------------------------------------
-- Tanpa parameter: rata-rata harga lokal kering per tanggal dari semua koperasi aktif
-- (memakai harga terbaru tiap koperasi pada tanggal itu). Dengan p_koperasi: harga satu koperasi.
drop function if exists public.landing_harga();
create or replace function public.landing_harga(p_koperasi uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with per_kop as (
    select distinct on (pe.tanggal, pe.koperasi_id)
           pe.tanggal, pe.koperasi_id, pe.harga_per_kg, pe.sumber, pe.lokasi, pe.is_simulasi
    from public.price_entries pe
    join public.koperasi k on k.id = pe.koperasi_id and k.is_active
    where pe.jenis = 'lokal' and pe.kondisi = 'kering'
      and (p_koperasi is null or pe.koperasi_id = p_koperasi)
    order by pe.tanggal desc, pe.koperasi_id, pe.created_at desc
  ),
  per_hari as (
    select tanggal,
           round(avg(harga_per_kg)) as harga,
           count(*) as n,
           min(sumber) as sumber,
           min(lokasi) as lokasi,
           bool_or(is_simulasi) as simulasi
    from per_kop
    group by tanggal
    order by tanggal desc
    limit 30
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'tanggal',  tanggal,
        'harga',    harga,
        'sumber',   case when n > 1 then 'Rata-rata ' || n || ' koperasi' else sumber end,
        'lokasi',   case when n > 1 then 'Beberapa koperasi' else lokasi end,
        'simulasi', simulasi
      ) order by tanggal desc
    ),
    '[]'::jsonb
  )
  from per_hari;
$$;

revoke all on function public.landing_harga(uuid) from public;
grant execute on function public.landing_harga(uuid) to anon, authenticated;

-- 10. Memindahkan petani ke koperasi lain (hanya pengelola) ---------------
-- Profil beserta panen, lahan, dan setoran jual kolektif yang masih dibuka ikut pindah.
create or replace function public.pindah_koperasi(p_email text, p_koperasi uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  if auth.uid() is not null and not public.is_pengelola() then
    raise exception 'Hanya pengelola platform yang boleh memindahkan petani.';
  end if;
  if not exists (select 1 from public.koperasi where id = p_koperasi) then
    raise exception 'Koperasi tidak ditemukan.';
  end if;
  select u.id into uid from auth.users u join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(p_email)) and p.role = 'petani';
  if uid is null then
    raise exception 'Petani dengan email % tidak ditemukan.', p_email;
  end if;
  update public.profiles set koperasi_id = p_koperasi where id = uid;
  update public.harvests set koperasi_id = p_koperasi where petani_id = uid;
  update public.lands    set koperasi_id = p_koperasi where petani_id = uid;
  -- setoran di batch koperasi lama tetap tercatat di sana (riwayat penjualan koperasi lama)
  return jsonb_build_object('id', uid);
end;
$$;
revoke all on function public.pindah_koperasi(text, uuid) from public;
grant execute on function public.pindah_koperasi(text, uuid) to authenticated;
