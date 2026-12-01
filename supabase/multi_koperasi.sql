-- =====================================================================
-- KakaoKita - Banyak koperasi: admin per koperasi + satu Super Admin
-- Jalankan SETELAH schema.sql dan jual_kolektif.sql:
--   Supabase > SQL Editor > New query > paste > Run.
-- Aman dijalankan ulang (juga bila versi sebelumnya file ini sudah pernah dijalankan).
--
-- Peran:
--   * admin      : kepala koperasi. Hanya bisa melihat dan mengelola anggota,
--                  lahan, panen, harga, pembeli, tarif, jual kolektif, dan
--                  pengumuman koperasinya sendiri.
--   * superadmin : bisa melihat dan mengelola SEMUA koperasi dan semua petani,
--                  memakai dashboard admin yang sama. Di bagian atas dashboard ada
--                  pilihan koperasi ("Semua koperasi" atau satu koperasi).
--   * petani     : hanya melihat data koperasinya sendiri.
--
-- Admin dan super admin ditambahkan lewat SQL Editor (lihat bagian 9 dan README):
--   select public.jadikan_admin('admin1_ulubelu@kakaokita.com', 'Ulu Belu');
--   select public.jadikan_superadmin('superadmin@kakaokita.com');
--
-- Pemisahan data dijaga oleh Row Level Security, bukan hanya tampilan.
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
insert into public.koperasi (nama, lokasi)
select 'Koperasi KakaoKita', 'Lampung'
where not exists (select 1 from public.koperasi);

-- 2. Profil: koperasi, peran superadmin, status menunggu persetujuan -----
alter table public.profiles add column if not exists koperasi_id uuid references public.koperasi(id) on delete set null;
alter table public.profiles add column if not exists menunggu boolean not null default false;
create index if not exists profiles_koperasi_idx on public.profiles (koperasi_id);

alter table public.profiles drop constraint if exists profiles_role_check;
-- Versi sebelumnya memakai peran 'pengelola'; sekarang menjadi 'superadmin'.
update public.profiles set role = 'superadmin' where role = 'pengelola';
alter table public.profiles add constraint profiles_role_check
  check (role in ('superadmin', 'admin', 'petani'));

update public.profiles
set koperasi_id = (select id from public.koperasi order by created_at limit 1)
where koperasi_id is null and role <> 'superadmin';

-- 3. Fungsi bantu ------------------------------------------------------
-- Koperasi milik pengguna. Untuk super admin: koperasi yang sedang dipilih di
-- dashboard (null = semua koperasi).
create or replace function public.my_koperasi()
returns uuid language sql security definer set search_path = public stable as $$
  select koperasi_id from public.profiles where id = auth.uid();
$$;

-- Koperasi pengguna hanya bila akun DAN koperasinya aktif.
create or replace function public.my_koperasi_aktif()
returns uuid language sql security definer set search_path = public stable as $$
  select p.koperasi_id from public.profiles p join public.koperasi k on k.id = p.koperasi_id
  where p.id = auth.uid() and p.is_active and k.is_active;
$$;

create or replace function public.is_superadmin()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'superadmin' and is_active
  );
$$;

-- Admin = admin aktif di koperasi aktif, ATAU super admin.
create or replace function public.is_admin()
returns boolean language sql security definer set search_path = public stable as $$
  select public.is_superadmin() or exists (
    select 1 from public.profiles p join public.koperasi k on k.id = p.koperasi_id
    where p.id = auth.uid() and p.role = 'admin' and p.is_active and k.is_active
  );
$$;

-- Apakah pengguna yang login boleh mengelola data koperasi p_kop?
--   admin      : hanya koperasinya sendiri
--   superadmin : semua koperasi bila "Semua koperasi" dipilih, atau koperasi yang dipilih
create or replace function public.kelola(p_kop uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select case
    when public.is_superadmin() then (public.my_koperasi() is null or p_kop is not distinct from public.my_koperasi())
    else public.is_admin() and p_kop is not null and p_kop = public.my_koperasi()
  end;
$$;

-- Apakah petani tersebut anggota koperasi yang boleh dikelola pengguna ini?
create or replace function public.petani_di_koperasi(p_petani uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.profiles
    where id = p_petani and role = 'petani' and koperasi_id is not null and public.kelola(koperasi_id)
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

-- Fungsi lama dari versi sebelumnya (dipertahankan agar tidak ada yang rusak).
create or replace function public.is_pengelola()
returns boolean language sql security definer set search_path = public stable as $$
  select public.is_superadmin();
$$;
drop function if exists public.daftar_admin_koperasi();

-- 4. Kolom koperasi_id di semua tabel data ------------------------------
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
    -- default = koperasi admin yang login (untuk super admin: koperasi yang sedang dipilih)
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

-- 5. Isi koperasi_id otomatis ---------------------------------------------
-- Panen dan lahan selalu mengikuti koperasi petaninya (penting untuk super admin
-- yang mengelola semua koperasi sekaligus).
create or replace function public.isi_koperasi_dari_petani()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select koperasi_id into new.koperasi_id from public.profiles where id = new.petani_id;
  if new.koperasi_id is null then
    raise exception 'Petani ini belum terhubung ke koperasi.';
  end if;
  return new;
end;
$$;

-- Setoran jual kolektif mengikuti koperasi batch-nya, dan petaninya harus anggota koperasi itu.
create or replace function public.isi_koperasi_setoran()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select koperasi_id into new.koperasi_id from public.sales where id = new.sale_id;
  if not exists (select 1 from public.profiles where id = new.petani_id and koperasi_id = new.koperasi_id) then
    raise exception 'Petani ini bukan anggota koperasi batch tersebut.';
  end if;
  return new;
end;
$$;

-- Data lain (harga, pembeli, tarif, pengumuman, batch jual) butuh koperasi yang jelas.
create or replace function public.wajib_koperasi()
returns trigger language plpgsql as $$
begin
  if new.koperasi_id is null then
    raise exception 'Pilih koperasi dulu di bagian atas dashboard (bukan "Semua koperasi") sebelum menambah data ini.';
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['harvests', 'lands'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_isi_koperasi', t);
    execute format('create trigger %I before insert or update of petani_id, koperasi_id on public.%I
                    for each row execute function public.isi_koperasi_dari_petani()', t || '_isi_koperasi', t);
  end loop;
  if to_regclass('public.sale_items') is not null then
    drop trigger if exists sale_items_isi_koperasi on public.sale_items;
    create trigger sale_items_isi_koperasi before insert or update of sale_id, petani_id, koperasi_id on public.sale_items
      for each row execute function public.isi_koperasi_setoran();
  end if;
  foreach t in array array['price_entries', 'buyers', 'shipping_rates', 'announcements', 'sales'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists %I on public.%I', t || '_wajib_koperasi', t);
    execute format('create trigger %I before insert or update of koperasi_id on public.%I
                    for each row execute function public.wajib_koperasi()', t || '_wajib_koperasi', t);
  end loop;
end $$;

-- 6. Akun baru: pilih koperasi saat daftar, menunggu persetujuan admin ----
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

-- 7. Penjaga: peran dan koperasi hanya diubah super admin / SQL Editor ----
create or replace function public.jaga_profil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() kosong = dijalankan dari SQL Editor oleh pemilik proyek
  if auth.uid() is null then
    return new;
  end if;
  if public.is_superadmin() then
    -- super admin boleh memindah koperasi petani dan memilih koperasi untuk dirinya,
    -- tetapi peran admin/superadmin hanya diatur lewat SQL Editor
    if new.role is distinct from old.role then
      raise exception 'Peran admin dan super admin diatur lewat Supabase SQL Editor.';
    end if;
    return new;
  end if;
  if new.role is distinct from old.role or new.koperasi_id is distinct from old.koperasi_id then
    raise exception 'Peran dan koperasi hanya bisa diubah oleh super admin.';
  end if;
  if new.role <> 'petani' and new.is_active is distinct from old.is_active then
    raise exception 'Status admin hanya bisa diubah lewat Supabase.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_jaga on public.profiles;
create trigger profiles_jaga before update on public.profiles
  for each row execute function public.jaga_profil();

-- Petani yang dipindah koperasi oleh super admin: panen dan lahannya ikut pindah.
create or replace function public.ikut_pindah_koperasi()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'petani' and new.koperasi_id is not null and new.koperasi_id is distinct from old.koperasi_id then
    update public.harvests set koperasi_id = new.koperasi_id where petani_id = new.id;
    update public.lands    set koperasi_id = new.koperasi_id where petani_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_ikut_pindah on public.profiles;
create trigger profiles_ikut_pindah after update of koperasi_id on public.profiles
  for each row execute function public.ikut_pindah_koperasi();

-- Admin boleh mengubah nama/alamat/kontak koperasinya, status aktif hanya oleh super admin.
create or replace function public.jaga_koperasi()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_superadmin() and new.is_active is distinct from old.is_active then
    raise exception 'Status koperasi hanya bisa diubah oleh super admin.';
  end if;
  return new;
end;
$$;

drop trigger if exists koperasi_jaga on public.koperasi;
create trigger koperasi_jaga before update on public.koperasi
  for each row execute function public.jaga_koperasi();

-- 8. Row Level Security per koperasi ------------------------------------
alter table public.koperasi enable row level security;

drop policy if exists "koperasi_select" on public.koperasi;
create policy "koperasi_select" on public.koperasi
  for select to anon, authenticated using (is_active or public.is_superadmin() or id = public.my_koperasi());
drop policy if exists "koperasi_pengelola" on public.koperasi;
drop policy if exists "koperasi_superadmin" on public.koperasi;
create policy "koperasi_superadmin" on public.koperasi
  for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());
drop policy if exists "koperasi_admin_update" on public.koperasi;
create policy "koperasi_admin_update" on public.koperasi
  for update to authenticated using (public.is_admin() and id = public.my_koperasi())
  with check (public.is_admin() and id = public.my_koperasi());

-- profiles
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated using (id = auth.uid() or public.kelola(koperasi_id));
drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() and public.is_admin() or public.kelola(koperasi_id) and role = 'petani')
  with check (id = auth.uid() and public.is_admin() or public.is_superadmin() and role = 'petani' or public.kelola(koperasi_id) and role = 'petani');

-- price_entries dan announcements: petani membaca milik koperasinya; admin mengelola
drop policy if exists "price_select" on public.price_entries;
create policy "price_select" on public.price_entries
  for select to authenticated using (koperasi_id = public.my_koperasi_aktif() or public.kelola(koperasi_id));
drop policy if exists "price_write" on public.price_entries;
create policy "price_write" on public.price_entries
  for all to authenticated using (public.kelola(koperasi_id)) with check (public.kelola(koperasi_id));

drop policy if exists "ann_select" on public.announcements;
create policy "ann_select" on public.announcements
  for select to authenticated using (koperasi_id = public.my_koperasi_aktif() or public.kelola(koperasi_id));
drop policy if exists "ann_write" on public.announcements;
create policy "ann_write" on public.announcements
  for all to authenticated using (public.kelola(koperasi_id)) with check (public.kelola(koperasi_id));

-- harvests dan lands: petani membaca miliknya; admin mengelola petani koperasinya
drop policy if exists "harvest_select" on public.harvests;
create policy "harvest_select" on public.harvests
  for select to authenticated using (petani_id = auth.uid() or public.kelola(koperasi_id));
drop policy if exists "harvest_write" on public.harvests;
create policy "harvest_write" on public.harvests
  for all to authenticated using (public.kelola(koperasi_id))
  with check (public.kelola(koperasi_id) and public.petani_di_koperasi(petani_id));

drop policy if exists "lands_select" on public.lands;
create policy "lands_select" on public.lands
  for select to authenticated using (petani_id = auth.uid() or public.kelola(koperasi_id));
drop policy if exists "lands_write" on public.lands;
create policy "lands_write" on public.lands
  for all to authenticated using (public.kelola(koperasi_id))
  with check (public.kelola(koperasi_id) and public.petani_di_koperasi(petani_id));

-- buyers dan shipping_rates: hanya admin (petani tidak melihat data pembeli)
drop policy if exists "buyers_admin" on public.buyers;
create policy "buyers_admin" on public.buyers
  for all to authenticated using (public.kelola(koperasi_id)) with check (public.kelola(koperasi_id));
drop policy if exists "rates_admin" on public.shipping_rates;
create policy "rates_admin" on public.shipping_rates
  for all to authenticated using (public.kelola(koperasi_id)) with check (public.kelola(koperasi_id));

-- sales dan sale_items (Jual Kolektif)
do $$
begin
  if to_regclass('public.sales') is not null then
    execute 'drop policy if exists "sales_admin" on public.sales';
    execute 'create policy "sales_admin" on public.sales for all to authenticated
      using (public.kelola(koperasi_id)) with check (public.kelola(koperasi_id))';
  end if;
  if to_regclass('public.sale_items') is not null then
    execute 'drop policy if exists "sale_items_admin" on public.sale_items';
    execute 'create policy "sale_items_admin" on public.sale_items for all to authenticated
      using (public.kelola(koperasi_id))
      with check (public.kelola(koperasi_id) and public.petani_di_koperasi(petani_id))';
  end if;
end $$;

-- Foto lahan: admin hanya mengelola foto petani yang boleh ia kelola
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

-- 9. Menambah admin dan super admin (jalankan dari SQL Editor) ------------
-- Buat dulu akunnya: Authentication > Users > Add user > Create new user
-- (isi email dan password, centang "Auto Confirm User"), lalu jalankan fungsi di bawah.

-- Menjadikan akun sebagai admin sebuah koperasi. p_koperasi = nama koperasi
-- (dibuat otomatis bila belum ada) atau id koperasi.
drop function if exists public.jadikan_admin(text, uuid);
create or replace function public.jadikan_admin(p_email text, p_koperasi text)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
  kop uuid;
  nama_kop text;
begin
  if auth.uid() is not null and not public.is_superadmin() then
    raise exception 'Admin hanya bisa ditambahkan lewat Supabase SQL Editor.';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then
    raise exception 'Akun % belum ada. Buat dulu di Authentication > Users > Add user.', p_email;
  end if;

  begin
    kop := trim(p_koperasi)::uuid;
  exception when others then
    kop := null;
  end;
  if kop is null then
    select id into kop from public.koperasi where lower(nama) = lower(trim(p_koperasi)) order by created_at limit 1;
    if kop is null then
      insert into public.koperasi (nama) values (trim(p_koperasi)) returning id into kop;
    end if;
  elsif not exists (select 1 from public.koperasi where id = kop) then
    raise exception 'Koperasi dengan id % tidak ditemukan.', kop;
  end if;
  select nama into nama_kop from public.koperasi where id = kop;

  update public.profiles
    set role = 'admin', koperasi_id = kop, is_active = true, menunggu = false
    where id = uid;
  return format('%s sekarang admin %s', p_email, nama_kop);
end;
$$;
revoke all on function public.jadikan_admin(text, text) from public, anon, authenticated;

-- Menjadikan akun sebagai super admin (bisa mengelola semua koperasi).
create or replace function public.jadikan_superadmin(p_email text)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  if auth.uid() is not null then
    raise exception 'Super admin hanya bisa ditambahkan lewat Supabase SQL Editor.';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then
    raise exception 'Akun % belum ada. Buat dulu di Authentication > Users > Add user.', p_email;
  end if;
  update public.profiles
    set role = 'superadmin', koperasi_id = null, is_active = true, menunggu = false
    where id = uid;
  return format('%s sekarang super admin', p_email);
end;
$$;
revoke all on function public.jadikan_superadmin(text) from public, anon, authenticated;

-- 10. Harga di landing page ---------------------------------------------
-- Tanpa parameter: rata-rata harga lokal kering per tanggal dari semua koperasi aktif.
-- Dengan p_koperasi: harga satu koperasi.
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

-- Fungsi lama dari versi sebelumnya; memindah petani kini cukup dari dashboard super admin
-- (atau: update public.profiles set koperasi_id = '<id>' where id = '<id petani>';).
drop function if exists public.pindah_koperasi(text, uuid);
