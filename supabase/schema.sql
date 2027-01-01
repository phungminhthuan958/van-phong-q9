-- Văn phòng Q9: tài khoản con + giỏ hàng.
-- Chạy 1 lần trong Supabase: SQL Editor → New query → dán toàn bộ → Run.

-- 1. Hồ sơ người dùng (mỗi tài khoản con một dòng)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  phone text,
  kind text not null default 'khach' check (kind in ('khach','ctv','nhanvien')),
  dept text check (dept in ('nguon','zalo','facebook','video','cskh')),
  role text not null default 'member' check (role in ('member','lead','admin')),
  status text not null default 'pending' check (status in ('pending','approved','blocked')),
  created_at timestamptz not null default now()
);

-- 2. Giỏ hàng (một bảng chuẩn duy nhất)
create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  zone text not null,
  tower text not null,
  type text not null,
  area numeric(6,1) not null,
  floor int,
  dir text,
  view text,
  price numeric(8,2) not null,          -- đơn vị: tỷ đồng
  status text not null default 'ok' check (status in ('ok','hold','sold')),
  furnish text,
  note text,                            -- ghi chú (mọi tài khoản đã duyệt đều xem được, đừng ghi thông tin chủ nhà)
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.profiles enable row level security;
alter table public.units enable row level security;

-- 3. Hàm kiểm tra quyền
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved')
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved' and role = 'admin')
$$;
create or replace function public.can_edit_units() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or (kind = 'nhanvien' and dept = 'nguon')))
$$;

-- 4. Tự tạo hồ sơ khi có người đăng ký.
--    Người đăng ký ĐẦU TIÊN thành quản trị. Khách/CTV được duyệt ngay, nhân viên chờ quản trị duyệt.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
  d text := new.raw_user_meta_data->>'dept';
begin
  select not exists(select 1 from profiles) into first_user;
  if k not in ('khach','ctv','nhanvien') then k := 'khach'; end if;
  if k <> 'nhanvien' or d not in ('nguon','zalo','facebook','video','cskh') then d := null; end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
          case when first_user then 'nhanvien' else k end, d,
          case when first_user then 'admin' else 'member' end,
          case when first_user or k in ('khach','ctv') then 'approved' else 'pending' end);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_unit() returns trigger language plpgsql as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists units_touch on public.units;
create trigger units_touch before insert or update on public.units
  for each row execute function public.touch_unit();

-- 5. Luật phân quyền
drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_admin_update" on public.profiles;
drop policy if exists "profiles_admin_delete" on public.profiles;
create policy "profiles_select" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profiles_admin_update" on public.profiles for update using (public.is_admin()) with check (public.is_admin());
create policy "profiles_admin_delete" on public.profiles for delete using (public.is_admin());

drop policy if exists "units_select" on public.units;
drop policy if exists "units_insert" on public.units;
drop policy if exists "units_update" on public.units;
drop policy if exists "units_delete" on public.units;
create policy "units_select" on public.units for select using (public.is_approved());           -- chỉ tài khoản đã duyệt mới xem
create policy "units_insert" on public.units for insert with check (public.can_edit_units());   -- quản trị + phòng Nguồn hàng
create policy "units_update" on public.units for update using (public.can_edit_units()) with check (public.can_edit_units());
create policy "units_delete" on public.units for delete using (public.can_edit_units());

-- 6. Thông tin NỘI BỘ của căn: ai nắm hàng, chủ nhà, số điện thoại chủ nhà.
--    Bảng riêng, chỉ quản trị và phòng Nguồn hàng xem được. Khách, cộng tác viên và các phòng khác KHÔNG thấy.
create table if not exists public.unit_private (
  unit_id uuid primary key references public.units(id) on delete cascade,
  holder text,        -- người nắm hàng
  owner_name text,    -- chủ nhà
  owner_phone text,   -- SĐT chủ nhà
  note text,          -- ghi chú nội bộ (giá chốt, hoa hồng...)
  updated_at timestamptz not null default now()
);
alter table public.unit_private enable row level security;
drop policy if exists "unit_private_all" on public.unit_private;
create policy "unit_private_all" on public.unit_private for all
  using (public.can_edit_units()) with check (public.can_edit_units());

-- Cấp quyền API cho người dùng đã đăng nhập (RLS ở trên vẫn quyết định ai thấy gì)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.units, public.unit_private to authenticated;
grant execute on function public.is_approved(), public.is_admin(), public.can_edit_units() to authenticated;

-- 7. Hình ảnh từng căn (thêm ngày 2026-11-27)
--    Ảnh nằm trong kho "unit-photos". Ai được cập nhật hàng (quản trị + phòng Nguồn hàng) thì được tải ảnh lên, xoá ảnh.
alter table public.units add column if not exists photos text[] not null default '{}';
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('unit-photos', 'unit-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "unit_photos_insert" on storage.objects;
drop policy if exists "unit_photos_update" on storage.objects;
drop policy if exists "unit_photos_delete" on storage.objects;
create policy "unit_photos_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'unit-photos' and public.can_edit_units());
create policy "unit_photos_update" on storage.objects for update to authenticated
  using (bucket_id = 'unit-photos' and public.can_edit_units()) with check (bucket_id = 'unit-photos' and public.can_edit_units());
create policy "unit_photos_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'unit-photos' and public.can_edit_units());
-- Cần quyền đọc danh sách file thì nút xoá ảnh mới xoá được file trong kho
drop policy if exists "unit_photos_select" on storage.objects;
create policy "unit_photos_select" on storage.objects for select to authenticated
  using (bucket_id = 'unit-photos' and public.can_edit_units());

-- 8. Căn "giá tốt": chỉ những căn này hiện ở giỏ hàng văn phòng 3D (thêm ngày 2026-11-27)
alter table public.units add column if not exists hot boolean not null default false;
-- Cập nhật tức thì: sửa/xoá căn ở trang Quản lý thì văn phòng 3D đổi ngay
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='units') then
    alter publication supabase_realtime add table public.units;
  end if;
end $$;

-- 9. Việc Zalo hằng ngày (thêm ngày 2026-11-27)
--    Căn cho thuê và căn bán dùng chung bảng units. Với căn cho thuê, cột price tính bằng TRIỆU/THÁNG; căn bán vẫn tính bằng TỶ.
alter table public.units add column if not exists deal text not null default 'ban' check (deal in ('ban','thue'));
alter table public.units add column if not exists tier text check (tier in ('tot','thitruong','cao'));   -- giá tốt / giá thị trường / giá cao
alter table public.units add column if not exists source text;                                         -- nhóm Zalo lấy tin
alter table public.units add column if not exists posted_at timestamptz not null default now();        -- ngày đăng tin
alter table public.units add column if not exists checked_at timestamptz;                              -- lần gần nhất hỏi người đăng còn/hết
-- Một mã căn có thể vừa cho thuê vừa bán
alter table public.units drop constraint if exists units_code_key;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'units_code_deal_key') then
    alter table public.units add constraint units_code_deal_key unique (code, deal);
  end if;
end $$;
-- Người đăng tin trong nhóm Zalo (nội bộ)
alter table public.unit_private add column if not exists poster_name text;
alter table public.unit_private add column if not exists poster_phone text;

-- Xếp mức giá: mỗi phân khu + loại căn + thuê/bán, 3 căn rẻ nhất theo giá/m² là "giá tốt" (hiện ở văn phòng 3D).
-- Căn còn lại: không quá 10% trên mức giữa là "giá thị trường", cao hơn là "giá cao". Căn đã bán không tính.
create or replace function public.recompute_tiers() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  with g as (
    select zone, type, deal, percentile_cont(0.5) within group (order by price / area) as med
    from units where status <> 'sold' and area > 0 group by zone, type, deal
  ), r as (
    select u.id, u.price / u.area as ppm, g.med,
           row_number() over (partition by u.zone, u.type, u.deal order by u.price / u.area, u.posted_at) as rn
    from units u join g using (zone, type, deal)
    where u.status <> 'sold' and u.area > 0
  )
  update units u set
    tier = case when r.rn <= 3 then 'tot' when r.ppm <= r.med * 1.1 then 'thitruong' else 'cao' end,
    hot  = (r.rn <= 3)
  from r where u.id = r.id;
  update units set hot = false where status = 'sold' and hot;
end $$;
grant execute on function public.recompute_tiers() to authenticated;

-- 10. Khách & chủ nhà cần khai thác (SĐT từ nhóm Zalo, từ phòng Facebook gửi về...)
create or replace function public.can_work_leads() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or (kind = 'nhanvien' and dept in ('nguon','zalo','facebook','cskh'))))
$$;
grant execute on function public.can_work_leads() to authenticated;
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  name text,
  who text not null default 'chu' check (who in ('chu','khach','sales')),   -- chủ nhà / khách / sales
  source text,                       -- VD: Nhóm MTGroup TTM, Facebook
  need text,                         -- nhu cầu: cho thuê, bán, mua, thuê...
  note text,
  status text not null default 'moi' check (status in ('moi','da_nhan','dang_cham','co_nhu_cau','khong_nhu_cau')),
  contacted_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) default auth.uid()
);
alter table public.leads enable row level security;
drop policy if exists "leads_all" on public.leads;
create policy "leads_all" on public.leads for all using (public.can_work_leads()) with check (public.can_work_leads());
grant select, insert, update, delete on public.leads to authenticated;

-- 11. (2026-11-27) Thông tin người đăng / người nắm hàng / chủ nhà: CHỈ QUẢN TRỊ xem.
--     Phòng Nguồn hàng vẫn ghi được khi thêm căn mới, nhưng không xem lại hay sửa được.
drop policy if exists "unit_private_all" on public.unit_private;
drop policy if exists "unit_private_insert" on public.unit_private;
drop policy if exists "unit_private_admin_select" on public.unit_private;
drop policy if exists "unit_private_admin_update" on public.unit_private;
drop policy if exists "unit_private_admin_delete" on public.unit_private;
create policy "unit_private_insert" on public.unit_private for insert with check (public.can_edit_units());
create policy "unit_private_admin_select" on public.unit_private for select using (public.is_admin());
create policy "unit_private_admin_update" on public.unit_private for update using (public.is_admin()) with check (public.is_admin());
create policy "unit_private_admin_delete" on public.unit_private for delete using (public.is_admin());

-- 12. (2026-11-27) Đăng ký hỏi "Bạn là ai": Khách hàng / Chủ nhà / Sales - CTV. Ai đăng ký cũng vào ngay.
--     Sales - CTV (và nhân viên) được nhập, sửa, gửi hàng. Chỉ quản trị xoá căn và xem người đăng.
alter table public.profiles add column if not exists sales_ref text;   -- khách ghi sales đang làm việc với mình
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.profiles'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%' loop
    execute format('alter table public.profiles drop constraint %I', c);
  end loop;
end $$;
alter table public.profiles add constraint profiles_kind_check check (kind in ('khach','chunha','ctv','nhanvien'));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
begin
  select not exists(select 1 from profiles) into first_user;
  if k = 'nhanvien' then k := 'ctv'; end if;              -- nhân viên do quản trị tự đổi trong trang Quản lý
  if k not in ('khach','chunha','ctv') then k := 'khach'; end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status, sales_ref)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
          case when first_user then 'nhanvien' else k end, null,
          case when first_user then 'admin' else 'member' end,
          'approved',
          nullif(left(trim(coalesce(new.raw_user_meta_data->>'sales_ref','')),120),''));
  return new;
end $$;

create or replace function public.can_edit_units() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or kind in ('ctv','nhanvien')))
$$;
drop policy if exists "units_delete" on public.units;
create policy "units_delete" on public.units for delete using (public.is_admin());

-- 13. (2026-11-27) Link căn do sales gửi có mã sales (?s=<id>). Khách đăng ký qua link đó tự ghi sales_ref = tên sales (không ghi SĐT).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
  sref text := nullif(left(trim(coalesce(new.raw_user_meta_data->>'sales_ref','')),120),'');
  sid text := new.raw_user_meta_data->>'sales_id';
  sp profiles%rowtype;
begin
  select not exists(select 1 from profiles) into first_user;
  if k = 'nhanvien' then k := 'ctv'; end if;
  if k not in ('khach','chunha','ctv') then k := 'khach'; end if;
  if sid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into sp from profiles where id = sid::uuid and (kind in ('ctv','nhanvien') or role = 'admin');
    if found then sref := left(coalesce(nullif(sp.full_name,''), 'Sales'), 120); end if;
  end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status, sales_ref)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
          case when first_user then 'nhanvien' else k end, null,
          case when first_user then 'admin' else 'member' end,
          'approved', sref);
  return new;
end $$;

-- 14. (2026-11-27) Khách do sales giới thiệu: lưu SĐT sales để nút liên hệ trên web của khách là sales đó (không phải Admin).
alter table public.profiles add column if not exists sales_phone text;
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
  sref text := nullif(left(trim(coalesce(new.raw_user_meta_data->>'sales_ref','')),120),'');
  sphone text := null;
  sid text := new.raw_user_meta_data->>'sales_id';
  sp profiles%rowtype;
begin
  select not exists(select 1 from profiles) into first_user;
  if k = 'nhanvien' then k := 'ctv'; end if;
  if k not in ('khach','chunha','ctv') then k := 'khach'; end if;
  if sid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into sp from profiles where id = sid::uuid and (kind in ('ctv','nhanvien') or role = 'admin');
    if found then sref := left(coalesce(nullif(sp.full_name,''), 'Sales'), 120); sphone := sp.phone; end if;
  end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status, sales_ref, sales_phone)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
          case when first_user then 'nhanvien' else k end, null,
          case when first_user then 'admin' else 'member' end,
          'approved', sref, sphone);
  return new;
end $$;

-- 15. (2026-11-27) Tách Sales và Cộng tác viên.
--     Sales: xem mã căn, nhập, sửa, gửi hàng. CTV: chỉ xem toà, KHÔNG xem mã căn (đọc qua hàm units_for_ctv, mã căn bị thay bằng mã ẩn).
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.profiles'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%' loop
    execute format('alter table public.profiles drop constraint %I', c);
  end loop;
end $$;
alter table public.profiles add constraint profiles_kind_check check (kind in ('khach','chunha','sales','ctv','nhanvien'));

create or replace function public.is_ctv() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and kind = 'ctv' and role <> 'admin')
$$;
grant execute on function public.is_ctv() to authenticated;

create or replace function public.can_edit_units() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or kind in ('sales','nhanvien')))
$$;

drop policy if exists "units_select" on public.units;
create policy "units_select" on public.units for select using (public.is_approved() and not public.is_ctv());

create or replace function public.units_for_ctv() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(u) - 'updated_by' || jsonb_build_object('code', 'Toà ' || u.tower || ' · ' || upper(substr(md5(u.id::text), 1, 5)))
  from units u where public.is_approved() order by u.price
$$;
grant execute on function public.units_for_ctv() to authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
  sref text := nullif(left(trim(coalesce(new.raw_user_meta_data->>'sales_ref','')),120),'');
  sphone text := null;
  sid text := new.raw_user_meta_data->>'sales_id';
  sp profiles%rowtype;
begin
  select not exists(select 1 from profiles) into first_user;
  if k = 'nhanvien' then k := 'sales'; end if;
  if k not in ('khach','chunha','sales','ctv') then k := 'khach'; end if;
  if sid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into sp from profiles where id = sid::uuid and (kind in ('sales','ctv','nhanvien') or role = 'admin');
    if found then sref := left(coalesce(nullif(sp.full_name,''), 'Sales'), 120); sphone := sp.phone; end if;
  end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status, sales_ref, sales_phone)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
          case when first_user then 'nhanvien' else k end, null,
          case when first_user then 'admin' else 'member' end,
          'approved', sref, sphone);
  return new;
end $$;

-- 16. (2026-11-27) CTV vẫn nhập, sửa, gửi hàng như Sales nhưng KHÔNG thấy mã căn.
--     CTV không đọc thẳng bảng units, nên ghi qua hàm ctv_save_unit (không cho đổi mã căn khi sửa).
create or replace function public.can_edit_units() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or kind in ('sales','ctv','nhanvien')))
$$;

create or replace function public.ctv_save_unit(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  rid uuid := p_id;
  cols text;
  q jsonb := p - 'id' - 'updated_by' - 'updated_at' - 'created_at';
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  -- thêm mới: nếu mã căn + thuê/bán đã có thì cập nhật căn đó
  if rid is null and q ? 'code' then
    select id into rid from units where code = q->>'code' and deal = coalesce(q->>'deal', 'ban');
  end if;
  if rid is not null then q := q - 'code' - 'deal'; end if;
  select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
    where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
  if rid is null then
    if cols is null then raise exception 'Thiếu thông tin căn'; end if;
    execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
  elsif cols is not null then
    execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)) where id = $2', cols, cols) using q, rid;
  end if;
  return rid;
end $$;
grant execute on function public.ctv_save_unit(uuid, jsonb) to authenticated;

-- 17. (2026-11-27) Đăng ký Sales (xem được mã căn) phải chờ Admin duyệt. Các loại khác vào ngay.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
  sref text := nullif(left(trim(coalesce(new.raw_user_meta_data->>'sales_ref','')),120),'');
  sphone text := null;
  sid text := new.raw_user_meta_data->>'sales_id';
  sp profiles%rowtype;
begin
  select not exists(select 1 from profiles) into first_user;
  if k = 'nhanvien' then k := 'sales'; end if;
  if k not in ('khach','chunha','sales','ctv') then k := 'khach'; end if;
  if sid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into sp from profiles where id = sid::uuid and (kind in ('sales','ctv','nhanvien') or role = 'admin');
    if found then sref := left(coalesce(nullif(sp.full_name,''), 'Sales'), 120); sphone := sp.phone; end if;
  end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status, sales_ref, sales_phone)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
          case when first_user then 'nhanvien' else k end, null,
          case when first_user then 'admin' else 'member' end,
          case when first_user or k <> 'sales' then 'approved' else 'pending' end, sref, sphone);
  return new;
end $$;

-- 18. (2026-11-27) Khách hàng và chủ nhà cũng KHÔNG xem mã căn (như CTV). Chỉ Sales, nhân viên, Admin thấy mã căn.
create or replace function public.is_ctv() returns boolean   -- tên cũ, nghĩa: tài khoản không được xem mã căn
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and kind in ('ctv','khach','chunha') and role <> 'admin')
$$;

-- 19. (2026-11-27) Thông báo "đã có nguồn hàng mới" cho mọi tài khoản.
create table if not exists public.notices (
  id bigserial primary key,
  body text not null,
  new_count int,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
alter table public.notices enable row level security;
drop policy if exists "notices_select" on public.notices;
drop policy if exists "notices_insert" on public.notices;
drop policy if exists "notices_delete" on public.notices;
create policy "notices_select" on public.notices for select using (public.is_approved());
create policy "notices_insert" on public.notices for insert with check (public.is_admin());
create policy "notices_delete" on public.notices for delete using (public.is_admin());
grant select, insert, delete on public.notices to authenticated;
grant usage on sequence public.notices_id_seq to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notices') then
    alter publication supabase_realtime add table public.notices;
  end if;
end $$;
-- ngày căn được đưa vào giỏ hàng (để đếm "căn mới hôm nay")
alter table public.units add column if not exists created_at timestamptz;
update public.units set created_at = least(posted_at, updated_at) where created_at is null;
alter table public.units alter column created_at set default now();
alter table public.units alter column created_at set not null;

-- 20. (2026-11-27) Trùng mã căn: chỉ nhận giá TỐT HƠN (thấp hơn). Áp dụng cho MỌI tài khoản, kể cả Admin và lịch Zalo 7h.
--     Giá bằng thì vẫn cập nhật các thông tin khác. Giá cao hơn thì từ chối: "Căn này đã có người cập nhật giá tốt hơn".
--     Ngoại lệ duy nhất: Admin bấm Sửa đúng căn đó trong trang Quản lý (save_unit với p_force = true) để sửa giá khi chủ nhà tăng giá.
create or replace function public.units_price_guard() returns trigger
language plpgsql as $$
begin
  if new.price > old.price and coalesce(current_setting('q9.force_price', true), '') <> '1' then
    raise exception 'GIA_KHONG_TOT_HON' using hint = 'Căn này đã có người cập nhật giá tốt hơn';
  end if;
  return new;
end $$;
drop trigger if exists units_price_guard on public.units;
create trigger units_price_guard before update on public.units
  for each row execute function public.units_price_guard();

create or replace function public.save_unit(p_id uuid, p jsonb, p_force boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  rid uuid := p_id;
  cols text;
  q jsonb := p - 'id' - 'updated_by' - 'updated_at' - 'created_at';
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  if p_force and p_id is not null and public.is_admin() then perform set_config('q9.force_price', '1', true); end if;
  if rid is null and q ? 'code' then
    select id into rid from units where code = q->>'code' and deal = coalesce(q->>'deal', 'ban');
  end if;
  -- Sales/Admin sửa đúng căn (có p_id) thì được đổi mã; CTV/khách không bao giờ được đổi mã (họ chỉ thấy mã che)
  if rid is not null and (p_id is null or public.is_ctv()) then q := q - 'code' - 'deal'; end if;
  select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
    where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
  if rid is null then
    if cols is null then raise exception 'Thiếu thông tin căn'; end if;
    execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
  elsif cols is not null then
    execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)) where id = $2', cols, cols) using q, rid;
  end if;
  perform set_config('q9.force_price', '', true);
  return rid;
end $$;
grant execute on function public.save_unit(uuid, jsonb, boolean) to authenticated;

create or replace function public.ctv_save_unit(p_id uuid, p jsonb) returns uuid
language sql security definer set search_path = public as $$ select public.save_unit(p_id, p, false) $$;

-- Nhập nhiều căn (dán Excel, dán tin Zalo, lịch Zalo 7h): từng căn một, căn giá không tốt hơn thì bỏ qua và báo lại.
create or replace function public.import_units(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb; rid uuid; ids jsonb := '[]'; rejected jsonb := '[]'; hide boolean := public.is_ctv();
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      rid := public.save_unit(null, r, false);
      ids := ids || jsonb_build_object('code', r->>'code', 'id', rid);
    exception when others then
      if sqlerrm = 'GIA_KHONG_TOT_HON' then
        rejected := rejected || jsonb_build_object('code', case when hide then null else r->>'code' end, 'tower', r->>'tower', 'price', r->'price');
      else raise; end if;
    end;
  end loop;
  return jsonb_build_object('saved', jsonb_array_length(ids), 'ids', ids, 'rejected', rejected);
end $$;
grant execute on function public.import_units(jsonb) to authenticated;

-- 21. (2026-11-27) Thêm trạng thái "Đã cho thuê" (rented) riêng, bên cạnh "Đã bán" (sold). Căn đã cho thuê cũng không tính giá tốt.
alter table public.units drop constraint if exists units_status_check;
alter table public.units add constraint units_status_check check (status in ('ok','hold','sold','rented'));
update public.units set status = 'rented' where status = 'sold' and deal = 'thue';
create or replace function public.recompute_tiers() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  with g as (
    select zone, type, deal, percentile_cont(0.5) within group (order by price / area) as med
    from units where status not in ('sold','rented') and area > 0 group by zone, type, deal
  ), r as (
    select u.id, u.price / u.area as ppm, g.med,
           row_number() over (partition by u.zone, u.type, u.deal order by u.price / u.area, u.posted_at) as rn
    from units u join g using (zone, type, deal)
    where u.status not in ('sold','rented') and u.area > 0
  )
  update units u set
    tier = case when r.rn <= 3 then 'tot' when r.ppm <= r.med * 1.1 then 'thitruong' else 'cao' end,
    hot  = (r.rn <= 3)
  from r where u.id = r.id;
  update units set hot = false where status in ('sold','rented') and hot;
end $$;
grant execute on function public.recompute_tiers() to authenticated;

-- 22. (2026-11-27) Pass nhà (mật khẩu cửa / khoá số): căn có pass thì dễ dẫn khách xem, dễ chốt.
--     Mọi người thấy nhãn "🔑 Có pass" (units.has_pass). Bản thân mật khẩu chỉ Admin và Sales/nhân viên xem được;
--     CTV vẫn nhập/đổi được pass nhưng không xem lại được; khách và chủ nhà không bao giờ thấy.
alter table public.units add column if not exists has_pass boolean not null default false;
create table if not exists public.unit_pass (
  unit_id uuid primary key references public.units(id) on delete cascade,
  pass text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.unit_pass enable row level security;
create or replace function public.can_see_pass() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or kind in ('sales','nhanvien')))
$$;
grant execute on function public.can_see_pass() to authenticated;
drop policy if exists "unit_pass_select" on public.unit_pass;
create policy "unit_pass_select" on public.unit_pass for select using (public.can_see_pass());
grant select on public.unit_pass to authenticated;
create or replace function public.set_unit_pass(p_unit uuid, p_pass text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  if coalesce(trim(p_pass), '') = '' then
    delete from unit_pass where unit_id = p_unit;
    update units set has_pass = false where id = p_unit and has_pass;
  else
    insert into unit_pass(unit_id, pass, updated_at, updated_by) values (p_unit, trim(p_pass), now(), auth.uid())
      on conflict (unit_id) do update set pass = excluded.pass, updated_at = now(), updated_by = auth.uid();
    update units set has_pass = true where id = p_unit and not has_pass;
  end if;
end $$;
grant execute on function public.set_unit_pass(uuid, text) to authenticated;

-- 23. (2026-11-27) Mã căn theo mẫu chuẩn TOÀ.TẦNG.CĂN (vd S1.02.03.04, BS10.12.32.09, GH1.21.32, E1.22.11).
--     Masteri và Lumière trùng tên toà nên mã căn là duy nhất theo (phân khu, mã, thuê/bán).
alter table public.units drop constraint if exists units_code_deal_key;
update public.units set code = regexp_replace(code, '^(MCP|LB)-', '') where code ~ '^(MCP|LB)-';
update public.units u set code = s.m[1] || '.' || lpad(s.m[2], 2, '0') || '.' || s.m[3]
  from (select id, regexp_match(upper(code), '^(.+)-(\d{1,2})(\d{2})$') as m from public.units) s
  where s.id = u.id and s.m is not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'units_zone_code_deal_key') then
    alter table public.units add constraint units_zone_code_deal_key unique (zone, code, deal);
  end if;
end $$;
create or replace function public.save_unit(p_id uuid, p jsonb, p_force boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  rid uuid := p_id;
  cols text;
  q jsonb := p - 'id' - 'updated_by' - 'updated_at' - 'created_at';
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  if p_force and p_id is not null and public.is_admin() then perform set_config('q9.force_price', '1', true); end if;
  if rid is null and q ? 'code' then
    select id into rid from units where code = q->>'code' and deal = coalesce(q->>'deal', 'ban')
      and (not (q ? 'zone') or zone = q->>'zone') limit 1;
  end if;
  -- Sales/Admin sửa đúng căn (có p_id) thì được đổi mã; CTV/khách không bao giờ được đổi mã (họ chỉ thấy mã che)
  if rid is not null and (p_id is null or public.is_ctv()) then q := q - 'code' - 'deal'; end if;
  select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
    where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
  if rid is null then
    if cols is null then raise exception 'Thiếu thông tin căn'; end if;
    execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
  elsif cols is not null then
    execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)) where id = $2', cols, cols) using q, rid;
  end if;
  perform set_config('q9.force_price', '', true);
  return rid;
end $$;
grant execute on function public.save_unit(uuid, jsonb, boolean) to authenticated;

-- 24. (2026-11-29) Bảng "Hôm nay" + gom khách về một chỗ + cảnh báo căn cũ.
-- 24a. Số liệu từng phòng mỗi ngày (giờ VN). Lịch FB/Zalo/Video gọi rpc report_add để CỘNG thêm số, không ghi đè.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved' and (role = 'admin' or kind = 'nhanvien'))
$$;
grant execute on function public.is_staff() to authenticated;
create table if not exists public.day_reports (
  day date not null,
  dept text not null check (dept in ('nguon','zalo','facebook','video','cskh')),
  metrics jsonb not null default '{}'::jsonb,   -- VD {"bai_dang":5,"sdt_khach":2}
  todo text,                                    -- việc cần Admin xử lý (mỗi dòng 1 việc)
  updated_at timestamptz not null default now(),
  primary key (day, dept)
);
alter table public.day_reports enable row level security;
drop policy if exists "day_reports_select" on public.day_reports;
create policy "day_reports_select" on public.day_reports for select using (public.is_staff());
grant select on public.day_reports to authenticated;
create or replace function public.report_add(p_dept text, p_metrics jsonb default '{}'::jsonb, p_todo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; cur jsonb; k text; v jsonb;
begin
  if not public.is_staff() then raise exception 'Không có quyền ghi báo cáo'; end if;
  insert into day_reports(day, dept) values (d, p_dept) on conflict do nothing;
  select metrics into cur from day_reports where day = d and dept = p_dept for update;
  for k, v in select * from jsonb_each(coalesce(p_metrics,'{}'::jsonb)) loop
    if jsonb_typeof(v) = 'number' then
      cur := jsonb_set(cur, array[k], to_jsonb(coalesce((cur->>k)::numeric, 0) + (v#>>'{}')::numeric));
    end if;
  end loop;
  update day_reports set metrics = cur,
    todo = case when nullif(trim(coalesce(p_todo,'')),'') is null then todo
                else concat_ws(E'\n', nullif(todo,''), trim(p_todo)) end,
    updated_at = now()
  where day = d and dept = p_dept;
  return cur;
end $$;
grant execute on function public.report_add(text, jsonb, text) to authenticated;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='day_reports') then
    alter publication supabase_realtime add table public.day_reports;
  end if;
end $$;

-- 24b. Khách & chủ nhà: biết phòng nào đưa về, ai đang chăm, thêm trạng thái Hẹn xem / Đã chốt. Phòng Video cũng ghi được.
alter table public.leads add column if not exists dept text check (dept in ('nguon','zalo','facebook','video','cskh'));
alter table public.leads add column if not exists assignee text;     -- ai đang chăm (tên)
alter table public.leads add column if not exists updated_at timestamptz;
alter table public.leads drop constraint if exists leads_status_check;
alter table public.leads add constraint leads_status_check check (status in ('moi','da_nhan','dang_cham','co_nhu_cau','hen_xem','da_chot','khong_nhu_cau'));
update public.leads set dept = case when source ilike '%facebook%' or source ilike 'fb%' then 'facebook' when source ilike '%zalo%' or source ilike '%nhóm%' then 'zalo' else dept end where dept is null;
create or replace function public.can_work_leads() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or (kind = 'nhanvien' and dept in ('nguon','zalo','facebook','video','cskh'))))
$$;
create or replace function public.touch_lead() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists leads_touch on public.leads;
create trigger leads_touch before insert or update on public.leads for each row execute function public.touch_lead();

-- 24c. Căn cũ: quá mốc ngày (tính từ lần hỏi còn/hết gần nhất, chưa hỏi thì từ ngày đăng) thì "cần kiểm tra".
--      Giá tốt: thuê 2 ngày, bán 7 ngày. Giá thị trường: thuê 7, bán 15. Giá cao: thuê 15, bán 90.
--      Căn cần kiểm tra KHÔNG được xếp Giá tốt cho tới khi có người hỏi lại (checked_at).
create or replace function public.unit_stale(p_deal text, p_tier text, p_checked timestamptz, p_posted timestamptz)
returns boolean language sql stable as $$
  select coalesce(p_checked, p_posted) < now() - make_interval(days =>
    case coalesce(p_tier,'tot') when 'tot' then case when p_deal='thue' then 2 else 7 end
                                when 'thitruong' then case when p_deal='thue' then 7 else 15 end
                                else case when p_deal='thue' then 15 else 90 end end)
$$;
create or replace function public.recompute_tiers() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  with g as (
    select zone, type, deal, percentile_cont(0.5) within group (order by price / area) as med
    from units where status not in ('sold','rented') and area > 0 group by zone, type, deal
  ), b as (
    select u.*, public.unit_stale(u.deal, 'tot', u.checked_at, u.posted_at) as stale_tot
    from units u where u.status not in ('sold','rented') and u.area > 0
  ), r as (
    select b.id, b.price / b.area as ppm, g.med,
           row_number() over (partition by b.zone, b.type, b.deal order by b.price / b.area, b.posted_at) as rn,
           case when b.stale_tot then null else
             row_number() over (partition by b.zone, b.type, b.deal, b.stale_tot order by b.price / b.area, b.posted_at) end as rn_fresh
    from b join g using (zone, type, deal)
  )
  update units u set
    tier = case when r.rn <= 3 then 'tot' when r.ppm <= r.med * 1.1 then 'thitruong' else 'cao' end,
    hot  = coalesce(r.rn_fresh <= 3, false)
  from r where u.id = r.id;
  update units set hot = false where status in ('sold','rented') and hot;
end $$;
grant execute on function public.recompute_tiers() to authenticated;
-- Đánh dấu "đã hỏi lại, căn còn" (nút Đã kiểm tra trong Quản lý, lịch Zalo 17h)
create or replace function public.mark_checked(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  update units set checked_at = now() where id = any(p_ids);
  get diagnostics n = row_count;
  perform public.recompute_tiers();
  return n;
end $$;
grant execute on function public.mark_checked(uuid[]) to authenticated;

-- =====================================================================
-- 25. Nhật ký hoạt động (29/11/2026): tài khoản nào vào xem hàng, ai cập nhật hàng, lúc mấy giờ. CHỈ ADMIN XEM.
-- =====================================================================
create table if not exists public.activity_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete cascade default auth.uid(),
  action text not null,            -- xem | them | sua | ban | thue | xoa
  page text,                       -- 3d | quanly (khi vào xem)
  unit_code text,
  detail text
);
create index if not exists activity_log_at on public.activity_log(at desc);
alter table public.activity_log enable row level security;
drop policy if exists activity_admin_read on public.activity_log;
create policy activity_admin_read on public.activity_log for select using (public.is_admin());

-- vào xem: ghi tối đa 1 dòng / 15 phút / trang cho mỗi tài khoản
create or replace function public.log_visit(p_page text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if exists (select 1 from activity_log where user_id = auth.uid() and action = 'xem' and page = left(p_page, 20)
             and at > now() - interval '15 minutes') then return; end if;
  insert into activity_log(user_id, action, page) values (auth.uid(), 'xem', left(p_page, 20));
end $$;
grant execute on function public.log_visit(text) to authenticated;

-- cập nhật hàng: tự ghi khi thêm / sửa / đổi trạng thái / xoá căn (bỏ qua lượt tự xếp Giá tốt)
create or replace function public.log_unit_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare a text; c text; d text;
begin
  if auth.uid() is null then return null; end if;
  if tg_op = 'INSERT' then a := 'them'; c := new.code; d := new.price::text;
  elsif tg_op = 'DELETE' then a := 'xoa'; c := old.code;
  else
    if (to_jsonb(new) - 'hot' - 'tier' - 'updated_at' - 'updated_by' - 'checked_at')
       = (to_jsonb(old) - 'hot' - 'tier' - 'updated_at' - 'updated_by' - 'checked_at') then return null; end if;
    c := new.code;
    if new.status is distinct from old.status and new.status = 'sold' then a := 'ban';
    elsif new.status is distinct from old.status and new.status = 'rented' then a := 'thue';
    else a := 'sua';
      if new.price is distinct from old.price then d := 'giá ' || old.price || ' → ' || new.price;
      elsif new.status is distinct from old.status then d := old.status || ' → ' || new.status; end if;
    end if;
  end if;
  insert into activity_log(user_id, action, unit_code, detail) values (auth.uid(), a, c, d);
  return null;
end $$;
drop trigger if exists units_activity on public.units;
create trigger units_activity after insert or update or delete on public.units
  for each row execute function public.log_unit_change();

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='activity_log') then
    alter publication supabase_realtime add table public.activity_log;
  end if;
end $$;

-- =====================================================================
-- 26. Link giới thiệu (29/11/2026): ghi rõ khách do Sales/CTV nào giới thiệu (sales_id) để Admin đếm, người giới thiệu tự xem số khách của mình.
-- =====================================================================
alter table public.profiles add column if not exists sales_id uuid references public.profiles(id) on delete set null;
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
  sref text := nullif(left(trim(coalesce(new.raw_user_meta_data->>'sales_ref','')),120),'');
  sphone text := null;
  sid text := new.raw_user_meta_data->>'sales_id';
  suid uuid := null;
  sp profiles%rowtype;
begin
  select not exists(select 1 from profiles) into first_user;
  if k = 'nhanvien' then k := 'sales'; end if;
  if k not in ('khach','chunha','sales','ctv') then k := 'khach'; end if;
  if sid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into sp from profiles where id = sid::uuid and (kind in ('sales','ctv','nhanvien') or role = 'admin');
    if found then sref := left(coalesce(nullif(sp.full_name,''), 'Sales'), 120); sphone := sp.phone; suid := sp.id; end if;
  end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status, sales_ref, sales_phone, sales_id)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
          case when first_user then 'nhanvien' else k end, null,
          case when first_user then 'admin' else 'member' end,
          case when first_user or k <> 'sales' then 'approved' else 'pending' end, sref, sphone, suid);
  return new;
end $$;
-- khách cũ đã đăng ký qua link: gắn theo tên sales (chỉ khi tên đó là duy nhất)
update public.profiles p set sales_id = s.id
from public.profiles s
where p.sales_id is null and p.sales_ref is not null and s.id <> p.id and s.full_name = p.sales_ref
  and (s.kind in ('sales','ctv','nhanvien') or s.role = 'admin')
  and (select count(*) from public.profiles x where x.full_name = s.full_name) = 1;
-- người giới thiệu tự xem mình đã giới thiệu bao nhiêu khách
create or replace function public.my_referrals() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from profiles where sales_id = auth.uid()
$$;
grant execute on function public.my_referrals() to authenticated;

-- =====================================================================
-- 27. Sales 15 ngày không cập nhật hàng thì tự chuyển thành CTV (29/11/2026, anh yêu cầu).
--     "Cập nhật hàng" = thêm / sửa / đổi trạng thái / xoá căn (activity_log, hoặc units.updated_by).
--     Mốc tính từ lúc thành Sales (sales_since). Admin chuyển lại thành Sales thì tính lại 15 ngày từ đầu.
-- =====================================================================
alter table public.profiles add column if not exists sales_since timestamptz;
alter table public.profiles add column if not exists demoted_at timestamptz;
update public.profiles set sales_since = coalesce(sales_since, created_at, now()) where kind = 'sales';

create or replace function public.profiles_sales_since() returns trigger
language plpgsql as $$
begin
  if new.kind = 'sales' and (tg_op = 'INSERT' or old.kind is distinct from 'sales') then
    new.sales_since := now(); new.demoted_at := null;
  end if;
  return new;
end $$;
drop trigger if exists profiles_sales_since on public.profiles;
create trigger profiles_sales_since before insert or update of kind on public.profiles
  for each row execute function public.profiles_sales_since();

create or replace function public.sales_last_work(p_id uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    (select sales_since from profiles where id = p_id),
    (select max(at) from activity_log where user_id = p_id and action <> 'xem'),
    (select max(updated_at) from units where updated_by = p_id))
$$;

-- chạy mỗi khi có người vào web (nhẹ, không cần lịch): hạ các Sales quá 15 ngày không cập nhật hàng
create or replace function public.demote_idle_sales() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  for r in select id from profiles
           where kind = 'sales' and role <> 'admin' and status = 'approved'
             and coalesce(public.sales_last_work(id), created_at) < now() - interval '15 days'
  loop
    update profiles set kind = 'ctv', demoted_at = now() where id = r.id;
    insert into activity_log(user_id, action, detail) values (r.id, 'ha_ctv', '15 ngày không cập nhật hàng: Sales → CTV');
    n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function public.demote_idle_sales() to authenticated;
grant execute on function public.sales_last_work(uuid) to authenticated;

-- =====================================================================
-- 28. Phòng TikTok Dự Án (30/11/2026, anh yêu cầu): kênh TikTok dự án Vinhomes Cần Giờ - Long An - Hóc Môn.
--     Cho phép mã phòng 'tiktokda' ở tài khoản nhân viên, báo cáo ngày và bảng Khách.
--     Người hỏi trên kênh: ghi leads (dept 'tiktokda') + báo phòng CSKH qua report_add('cskh', ...).
-- =====================================================================
do $$ declare r record; begin   -- gỡ mọi ràng buộc dept cũ (tên nào cũng gỡ) rồi tạo lại có 'tiktokda'
  for r in select c.conrelid::regclass as t, c.conname from pg_constraint c
           where c.contype='c' and c.conrelid in ('public.profiles'::regclass,'public.day_reports'::regclass,'public.leads'::regclass)
             and pg_get_constraintdef(c.oid) like '%dept%' and pg_get_constraintdef(c.oid) like '%cskh%' loop
    execute format('alter table %s drop constraint %I', r.t, r.conname);
  end loop;
end $$;
alter table public.profiles add constraint profiles_dept_check check (dept in ('nguon','zalo','facebook','video','cskh','tiktokda'));
alter table public.day_reports add constraint day_reports_dept_check check (dept in ('nguon','zalo','facebook','video','cskh','tiktokda'));
alter table public.leads add constraint leads_dept_check check (dept in ('nguon','zalo','facebook','video','cskh','tiktokda'));
create or replace function public.can_work_leads() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or (kind = 'nhanvien' and dept in ('nguon','zalo','facebook','video','cskh','tiktokda'))))
$$;
do $$ declare src text; begin
  select pg_get_functiondef('public.handle_new_user()'::regprocedure) into src;
  if position('tiktokda' in src) = 0 then
    execute replace(src, $q$('nguon','zalo','facebook','video','cskh')$q$, $q$('nguon','zalo','facebook','video','cskh','tiktokda')$q$);
  end if;
end $$;
select 'ok 28' as ket_qua, (select count(*) from pg_constraint where conname in ('profiles_dept_check','day_reports_dept_check','leads_dept_check')) as so_rang_buoc;

-- =====================================================================
-- 29. Theo dõi hỏi lại còn/hết (30/11/2026, anh yêu cầu).
--     Mỗi căn biết: tới ngày nào phải hỏi lại (theo khung: Giá tốt thuê 2 / bán 7 ngày, Giá thị trường 7 / 15, Giá cao 15 / 90),
--     hỏi AI (sales nhập căn trên web, hoặc người đăng trong 3 nhóm Zalo, hoặc chủ nhà), lần hỏi gần nhất trả lời gì.
--     Admin thấy hết kèm SĐT. Sales/CTV/nhân viên chỉ thấy căn do chính mình nhập để tự bấm Còn / Hết (CTV không thấy mã căn).
-- =====================================================================
alter table public.units add column if not exists holder_id uuid references public.profiles(id) on delete set null;   -- tài khoản nắm căn (người nhập lên web)
create or replace function public.units_set_holder() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.holder_id is null and auth.uid() is not null and not public.is_admin() then new.holder_id := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists units_holder on public.units;
create trigger units_holder before insert on public.units for each row execute function public.units_set_holder();
-- căn cũ: lấy người đã thêm căn (nhật ký hoạt động), bỏ qua Admin
update public.units u set holder_id = a.user_id
from (select distinct on (unit_code) unit_code, user_id from public.activity_log where action = 'them' order by unit_code, at) a
join public.profiles p on p.id = a.user_id and p.role <> 'admin'
where u.holder_id is null and u.code = a.unit_code;

create table if not exists public.unit_checks (
  id bigserial primary key,
  unit_id uuid not null references public.units(id) on delete cascade,
  at timestamptz not null default now(),
  by uuid references auth.users(id) on delete set null default auth.uid(),
  result text not null check (result in ('con','het','ban','thue','doi_gia','da_hoi','khong_tra_loi')),
  note text
);
create index if not exists unit_checks_unit on public.unit_checks(unit_id, at desc);
alter table public.unit_checks enable row level security;
drop policy if exists unit_checks_read on public.unit_checks;
create policy unit_checks_read on public.unit_checks for select using (public.is_admin());

create or replace function public.unit_due_days(p_deal text, p_tier text) returns int language sql immutable as $$
  select case coalesce(p_tier,'tot') when 'tot' then case when p_deal='thue' then 2 else 7 end
                                     when 'thitruong' then case when p_deal='thue' then 7 else 15 end
                                     else case when p_deal='thue' then 15 else 90 end end
$$;

-- Danh sách theo dõi: căn còn bán/cho thuê, xếp theo hạn hỏi lại
drop function if exists public.follow_list();
create or replace function public.follow_list()
returns table (id uuid, code text, zone text, tower text, type text, area numeric, price numeric, deal text, status text, tier text, hot boolean,
               last_at timestamptz, due_at timestamptz, ask_kind text, ask_name text, ask_phone text, mine boolean,
               last_result text, last_result_at timestamptz, last_note text, tries int)
language plpgsql stable security definer set search_path = public as $$
declare adm boolean := public.is_admin(); ctv boolean := coalesce(public.is_ctv(), false);
begin
  if auth.uid() is null then return; end if;
  return query
  select u.id,
         case when ctv and not adm then null else u.code end,
         u.zone, u.tower, u.type, u.area, u.price, u.deal, u.status, u.tier, u.hot,
         coalesce(u.checked_at, u.posted_at),
         coalesce(u.checked_at, u.posted_at) + make_interval(days => public.unit_due_days(u.deal, u.tier)),
         case when hp.id is not null then 'sales' when coalesce(pv.poster_name, pv.poster_phone) is not null then 'nhom'
              when coalesce(pv.owner_name, pv.owner_phone) is not null then 'chu' when pv.holder is not null then 'khac' else 'khong_ro' end,
         case when not adm then null when hp.id is not null then hp.full_name
              when coalesce(pv.poster_name, pv.poster_phone) is not null then pv.poster_name
              when coalesce(pv.owner_name, pv.owner_phone) is not null then pv.owner_name else pv.holder end,
         case when not adm then null when hp.id is not null then hp.phone
              when coalesce(pv.poster_name, pv.poster_phone) is not null then pv.poster_phone else pv.owner_phone end,
         u.holder_id = auth.uid(),
         lc.result, lc.at, lc.note,
         (select count(*)::int from unit_checks c where c.unit_id = u.id and c.result in ('da_hoi','khong_tra_loi')
            and c.at > coalesce(u.checked_at, u.posted_at))
  from units u
  left join profiles hp on hp.id = u.holder_id
  left join unit_private pv on pv.unit_id = u.id
  left join lateral (select c.result, c.at, c.note from unit_checks c where c.unit_id = u.id order by c.at desc limit 1) lc on true
  where u.status not in ('sold','rented')
    and (adm or u.holder_id = auth.uid() or (public.can_edit_units() and exists (select 1 from profiles me where me.id = auth.uid() and me.kind = 'nhanvien')))
  order by 13;
end $$;
grant execute on function public.follow_list() to authenticated;

-- Ghi kết quả hỏi lại: con = còn (tính lại hạn), het = hết hàng, ban = đã bán, thue = đã cho thuê,
-- doi_gia = chủ đổi giá (vẫn còn, Admin sửa giá sau), da_hoi = đã nhắn chờ trả lời, khong_tra_loi = nhắn không trả lời
create or replace function public.check_result(p_id uuid, p_result text, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare u units%rowtype;
begin
  select * into u from units where id = p_id;
  if not found then raise exception 'Không tìm thấy căn'; end if;
  if not (public.is_admin() or u.holder_id = auth.uid()
          or (public.can_edit_units() and exists (select 1 from profiles me where me.id = auth.uid() and me.kind = 'nhanvien'))) then
    raise exception 'Bạn chỉ ghi được căn do mình nắm'; end if;
  if p_result not in ('con','het','ban','thue','doi_gia','da_hoi','khong_tra_loi') then raise exception 'Kết quả không hợp lệ'; end if;
  insert into unit_checks(unit_id, result, note) values (p_id, p_result, nullif(left(coalesce(p_note,''), 300), ''));
  if p_result in ('con','doi_gia') then update units set checked_at = now() where id = p_id;
  elsif p_result in ('het','ban','thue') then
    update units set status = case when p_result = 'ban' then 'sold' when p_result = 'thue' then 'rented'
                                   when u.deal = 'thue' then 'rented' else 'sold' end, checked_at = now() where id = p_id;
  end if;
  if p_result in ('con','doi_gia','het','ban','thue') then perform public.recompute_tiers(); end if;
  return p_result;
end $$;
grant execute on function public.check_result(uuid, text, text) to authenticated;
select 'ok 29' as ket_qua;

-- =====================================================================
-- 30. Khung giá theo nội thất + mốc thị trường (30/11/2026, anh duyệt).
--     a) Nội thất gom về 3 mức: full (Full / Full NT / xịn...), coban (Bếp rèm / NTCB / Bàn giao cơ bản...), trong (Nhà trống / CĐT, để trống).
--        Căn chỉ so giá với căn cùng phân khu + loại căn + thuê/bán + CÙNG MỨC NỘI THẤT.
--     b) Mốc thị trường = giá/m² ở giữa của các căn ĐÃ BÁN / ĐÃ CHO THUÊ trong 60 ngày (cùng nhóm như trên).
--        Căn chỉ là "Giá tốt" khi vừa nằm trong nhóm rẻ nhất (tối đa 3 căn, và không quá 30% số căn của nhóm), vừa không cao hơn mốc.
--        Nhóm cùng nội thất dưới 4 căn thì phải rẻ hơn giá giữa của cả phân khu + loại căn (mọi nội thất) mới được Giá tốt.
-- =====================================================================
create or replace function public.furnish_level(p text) returns text language sql immutable as $$
  select case when p is null or btrim(p) = '' then 'trong'
              when p ~* '(full|đầy đủ|day du|xịn|luxury)' then 'full'
              when p ~* '(bếp|bep|rèm|rem|cơ bản|co ban|ntcb|đồ điện)' then 'coban'
              when p ~* '(trống|trong|cđt|CĐT|chủ đầu tư|chu dau tu|mới)' then 'trong'
              else 'coban' end
$$;
grant execute on function public.furnish_level(text) to authenticated, anon;
create or replace function public.recompute_tiers() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  with b as (
    select u.*, public.furnish_level(u.furnish) as fl, public.unit_stale(u.deal, 'tot', u.checked_at, u.posted_at) as stale_tot
    from units u where u.status not in ('sold','rented') and u.area > 0
  ), g as (
    select zone, type, deal, fl, count(*) as n, percentile_cont(0.5) within group (order by price / area) as med from b group by zone, type, deal, fl
  ), gb as (   -- nhóm rộng (mọi mức nội thất): dùng khi nhóm cùng nội thất quá ít căn để so
    select zone, type, deal, percentile_cont(0.5) within group (order by price / area) as bmed from b group by zone, type, deal
  ), mk as (   -- mốc thị trường: căn đã bán / đã cho thuê trong 60 ngày
    select zone, type, deal, public.furnish_level(furnish) as fl, percentile_cont(0.5) within group (order by price / area) as mark
    from units u where status in ('sold','rented') and area > 0
      and coalesce((select max(a.at) from activity_log a where a.unit_code = u.code and a.action in ('ban','thue')), u.updated_at) > now() - interval '60 days'
    group by 1, 2, 3, 4
  ), c as (
    select b.*, b.price / b.area as ppm, g.med, g.n, gb.bmed, mk.mark,
           (mk.mark is not null and b.price / b.area > mk.mark) or (g.n < 4 and b.price / b.area > gb.bmed) as notgood
    from b join g using (zone, type, deal, fl) join gb using (zone, type, deal) left join mk using (zone, type, deal, fl)
  ), r as (
    select c.id, c.ppm, c.med, c.notgood, least(3, ceil(c.n * 0.3)::int) as lim,
           row_number() over (partition by c.zone, c.type, c.deal, c.fl order by c.ppm, c.posted_at) as rn,
           case when c.stale_tot or c.notgood then null else row_number() over (partition by c.zone, c.type, c.deal, c.fl, (c.stale_tot or c.notgood) order by c.ppm, c.posted_at) end as rn_fresh
    from c
  )
  update units u set
    tier = case when r.rn <= r.lim and not r.notgood then 'tot' when r.ppm <= r.med * 1.1 then 'thitruong' else 'cao' end,
    hot  = coalesce(r.rn_fresh <= r.lim, false)
  from r where u.id = r.id;
  update units set hot = false where status in ('sold','rented') and hot;
end $$;
grant execute on function public.recompute_tiers() to authenticated;
-- xếp lại ngay: SQL Editor không có tài khoản đăng nhập nên mượn quyền Admin trong lượt chạy này
do $$ begin perform set_config('request.jwt.claim.sub', (select id::text from profiles where role = 'admin' order by created_at limit 1), true); perform public.recompute_tiers(); end $$;
select 'ok 30' as ket_qua,
  (select string_agg(fl || ': ' || n, ' · ') from (select public.furnish_level(furnish) fl, count(*) n from units where status not in ('sold','rented') group by 1 order by 1) x) as noi_that,
  (select count(*) from units where hot) as dang_gia_tot;

-- =====================================================================
-- 31. Admin đặt mật khẩu mới cho tài khoản con (01/12/2026, anh yêu cầu).
--     Web không xem được mật khẩu cũ (mã hoá một chiều) nên chỉ đặt lại.
--     Chỉ Admin gọi được; mật khẩu tối thiểu 6 ký tự.
-- =====================================================================
create or replace function public.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_admin() then raise exception 'Chỉ Admin được đặt mật khẩu'; end if;
  if p_password is null or length(p_password) < 6 then raise exception 'Mật khẩu tối thiểu 6 ký tự'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = p_user;
  if not found then raise exception 'Không tìm thấy tài khoản'; end if;
end $$;
revoke all on function public.admin_set_password(uuid, text) from public, anon;
grant execute on function public.admin_set_password(uuid, text) to authenticated;
select 'ok 31' as ket_qua;

-- =====================================================================
-- 32. Chế độ duyệt (02/12/2026, anh yêu cầu): MỌI tài khoản mới (Khách, Chủ nhà, CTV, Sales) đều chờ Admin duyệt.
--     Tài khoản đã duyệt trước đó giữ nguyên.
-- =====================================================================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
  sref text := nullif(left(trim(coalesce(new.raw_user_meta_data->>'sales_ref','')),120),'');
  sphone text := null;
  sid text := new.raw_user_meta_data->>'sales_id';
  suid uuid := null;
  sp profiles%rowtype;
begin
  select not exists(select 1 from profiles) into first_user;
  if k = 'nhanvien' then k := 'sales'; end if;
  if k not in ('khach','chunha','sales','ctv') then k := 'khach'; end if;
  if sid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into sp from profiles where id = sid::uuid and (kind in ('sales','ctv','nhanvien') or role = 'admin');
    if found then sref := left(coalesce(nullif(sp.full_name,''), 'Sales'), 120); sphone := sp.phone; suid := sp.id; end if;
  end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status, sales_ref, sales_phone, sales_id)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone',
          case when first_user then 'nhanvien' else k end, null,
          case when first_user then 'admin' else 'member' end,
          case when first_user then 'approved' else 'pending' end, sref, sphone, suid);
  return new;
end $$;
select 'ok 32' as ket_qua;

-- =====================================================================
-- 33. Chia quyền tài khoản con (02/12/2026, anh duyệt "Làm hết như đề xuất"):
--   - Admin + nhân viên (lịch tự động): như cũ, sửa mọi căn.
--   - Sales/CTV: sửa, đổi trạng thái CĂN DO MÌNH NHẬP (holder_id). Căn người khác: chỉ báo giá tốt hơn (giữ luật mục 20)
--     và thêm ảnh; muốn báo hết / giữ chỗ thì gọi report_unit → hiện ⚠ trên bảng Hôm nay cho Admin.
--   - Chỉ Admin + nhân viên bật/tắt ★ Giá tốt (văn phòng 3D). Lượt tự xếp recompute_tiers vẫn chạy bình thường.
-- =====================================================================
create or replace function public.recompute_tiers() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  perform set_config('q9.auto', '1', true);   -- lượt tự xếp Giá tốt: không bị chặn quyền theo người nắm
  with b as (
    select u.*, public.furnish_level(u.furnish) as fl, public.unit_stale(u.deal, 'tot', u.checked_at, u.posted_at) as stale_tot
    from units u where u.status not in ('sold','rented') and u.area > 0
  ), g as (
    select zone, type, deal, fl, count(*) as n, percentile_cont(0.5) within group (order by price / area) as med from b group by zone, type, deal, fl
  ), gb as (   -- nhóm rộng (mọi mức nội thất): dùng khi nhóm cùng nội thất quá ít căn để so
    select zone, type, deal, percentile_cont(0.5) within group (order by price / area) as bmed from b group by zone, type, deal
  ), mk as (   -- mốc thị trường: căn đã bán / đã cho thuê trong 60 ngày
    select zone, type, deal, public.furnish_level(furnish) as fl, percentile_cont(0.5) within group (order by price / area) as mark
    from units u where status in ('sold','rented') and area > 0
      and coalesce((select max(a.at) from activity_log a where a.unit_code = u.code and a.action in ('ban','thue')), u.updated_at) > now() - interval '60 days'
    group by 1, 2, 3, 4
  ), c as (
    select b.*, b.price / b.area as ppm, g.med, g.n, gb.bmed, mk.mark,
           (mk.mark is not null and b.price / b.area > mk.mark) or (g.n < 4 and b.price / b.area > gb.bmed) as notgood
    from b join g using (zone, type, deal, fl) join gb using (zone, type, deal) left join mk using (zone, type, deal, fl)
  ), r as (
    select c.id, c.ppm, c.med, c.notgood, least(3, ceil(c.n * 0.3)::int) as lim,
           row_number() over (partition by c.zone, c.type, c.deal, c.fl order by c.ppm, c.posted_at) as rn,
           case when c.stale_tot or c.notgood then null else row_number() over (partition by c.zone, c.type, c.deal, c.fl, (c.stale_tot or c.notgood) order by c.ppm, c.posted_at) end as rn_fresh
    from c
  )
  update units u set
    tier = case when r.rn <= r.lim and not r.notgood then 'tot' when r.ppm <= r.med * 1.1 then 'thitruong' else 'cao' end,
    hot  = coalesce(r.rn_fresh <= r.lim, false)
  from r where u.id = r.id;
  update units set hot = false where status in ('sold','rented') and hot;
end $$;

create or replace function public.units_owner_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r units;
begin
  if auth.uid() is null or public.is_admin() or coalesce(current_setting('q9.auto', true), '') = '1'
     or exists (select 1 from profiles me where me.id = auth.uid() and me.kind = 'nhanvien') then
    return new;
  end if;
  if tg_op = 'INSERT' then new.hot := false; return new; end if;
  new.hot := old.hot;                                   -- ★ Giá tốt chỉ Admin bật/tắt
  if old.holder_id = auth.uid() then return new; end if; -- căn của mình: sửa thoải mái
  -- căn của người khác: chỉ nhận giá tốt hơn + ảnh, các ô khác giữ nguyên
  if new.price is distinct from old.price or new.photos is distinct from old.photos then
    r := old; r.price := new.price; r.photos := new.photos; r.updated_at := new.updated_at; r.updated_by := new.updated_by;
    return r;
  end if;
  if (to_jsonb(new) - 'updated_at' - 'updated_by' - 'checked_at') is distinct from (to_jsonb(old) - 'updated_at' - 'updated_by' - 'checked_at') then
    raise exception 'CHI_CAN_CUA_MINH: Bạn chỉ sửa được căn do mình nhập. Căn này hết hoặc giữ chỗ thì bấm "Báo Admin".';
  end if;
  return new;
end $$;
drop trigger if exists units_owner_guard on public.units;
create trigger units_owner_guard before insert or update on public.units
  for each row execute function public.units_owner_guard();

-- Báo Admin: căn của người khác đã hết / đang giữ chỗ / vẫn còn
create or replace function public.report_unit(p_id uuid, p_kind text, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare u units%rowtype; nm text; d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; line text;
begin
  if not public.can_edit_units() then raise exception 'Không có quyền'; end if;
  if p_kind not in ('het','hold','con') then raise exception 'Loại báo không hợp lệ'; end if;
  select * into u from units where id = p_id;
  if not found then raise exception 'Không tìm thấy căn'; end if;
  select coalesce(nullif(full_name,''), email) into nm from profiles where id = auth.uid();
  line := nm || ' báo căn ' || u.code || ': ' || case p_kind when 'het' then 'ĐÃ HẾT' when 'hold' then 'ĐANG GIỮ CHỖ' else 'VẪN CÒN' end
          || coalesce(' (' || nullif(left(trim(coalesce(p_note,'')), 200), '') || ')', '') || '. Anh xác nhận rồi đổi trạng thái.';
  insert into activity_log(user_id, action, unit_code, detail) values (auth.uid(), 'bao', u.code, p_kind);
  insert into day_reports(day, dept) values (d, 'zalo') on conflict do nothing;
  update day_reports set todo = concat_ws(E'\n', nullif(todo,''), line), updated_at = now() where day = d and dept = 'zalo';
  return 'ok';
end $$;
grant execute on function public.report_unit(uuid, text, text) to authenticated;
select 'ok 33' as ket_qua;

-- 34. Việc "Cần anh xử lý" trên tab Hôm nay: Admin bấm "✓ Xong" để gỡ việc đã xử lý (02/12/2026, anh hỏi).
create or replace function public.todo_done(p_day date, p_dept text, p_line text) returns text
language plpgsql security definer set search_path = public as $$
declare t text; arr text[]; outa text[] := '{}'; x text; done boolean := false;
begin
  if not public.is_admin() then raise exception 'Chỉ Admin gỡ việc'; end if;
  select todo into t from day_reports where day = p_day and dept = p_dept for update;
  if not found then return 'khong_co'; end if;
  arr := string_to_array(coalesce(t,''), E'\n');
  foreach x in array arr loop
    if not done and trim(x) = trim(p_line) then done := true;
    elsif trim(x) <> '' then outa := outa || x; end if;
  end loop;
  update day_reports set todo = nullif(array_to_string(outa, E'\n'), ''), updated_at = now() where day = p_day and dept = p_dept;
  return case when done then 'ok' else 'khong_thay' end;
end $$;
grant execute on function public.todo_done(date, text, text) to authenticated;
select 'ok 34' as ket_qua;

-- 35. Trang xem căn không cần đăng nhập (can.html?id=...&s=...) (02/12/2026, anh duyệt "ok hợp lý").
-- Trả đúng 1 căn + người gửi link (tên, SĐT) + 3 căn tương tự đang Giá tốt (không mã căn).
-- Mã căn chỉ hiện khi người gửi là Admin/nhân viên/Sales và link không bật chế độ ẩn (h). Không bao giờ trả người nắm hàng / chủ nhà / ghi chú.
create or replace function public.public_unit(p_id uuid, p_ref uuid default null, p_hide boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u units%rowtype; sp profiles%rowtype; showc boolean := false; contact jsonb; sim jsonb;
begin
  select * into u from units where id = p_id;
  if not found then return jsonb_build_object('ok', false); end if;
  if p_ref is not null then
    select * into sp from profiles where id = p_ref and status = 'approved' and (kind in ('sales','ctv','nhanvien') or role = 'admin');
  end if;
  if sp.id is not null then
    showc := not coalesce(p_hide,false) and (sp.role = 'admin' or sp.kind in ('sales','nhanvien'));
    contact := jsonb_build_object('name', case when sp.role = 'admin' then 'Admin' else coalesce(nullif(sp.full_name,''),'Tư vấn viên') end,
                                  'phone', nullif(regexp_replace(coalesce(sp.phone,''),'[^0-9]','','g'),''), 'admin', sp.role = 'admin');
  end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into sim from (
    select jsonb_build_object('id', s.id, 'zone', s.zone, 'tower', s.tower, 'type', s.type, 'area', s.area, 'dir', s.dir, 'view', s.view,
             'furnish', s.furnish, 'price', s.price, 'deal', s.deal, 'has_pass', s.has_pass, 'photo', s.photos[1]) x
    from units s where s.id <> u.id and s.status = 'ok' and s.deal = u.deal
      and (s.type = u.type or s.zone = u.zone)
    -- ưu tiên: cùng loại + cùng phân khu, rồi cùng loại khác phân khu, rồi cùng phân khu loại khác; trong nhóm Giá tốt lên trước
    order by (s.type = u.type and s.zone = u.zone) desc, (s.type = u.type) desc, s.hot desc, abs(s.area - u.area), abs(s.price - u.price) limit 3) t;
  return jsonb_build_object('ok', true, 'contact', contact, 'similar', sim, 'unit', jsonb_build_object(
    'code', case when showc then u.code end, 'zone', u.zone, 'tower', u.tower, 'type', u.type, 'area', u.area,
    'floor', case when showc then u.floor end, 'dir', u.dir, 'view', u.view, 'furnish', u.furnish, 'price', u.price, 'deal', u.deal,
    'status', u.status, 'has_pass', u.has_pass, 'photos', u.photos));
end $$;
grant execute on function public.public_unit(uuid, uuid, boolean) to anon, authenticated;
select 'ok 35' as ket_qua;
-- 35c (2/12 22h55): căn tương tự có id để bấm xem ngay trên trang (không mở Zalo).
-- 35b (2/12 22h50): anh không thấy căn tương tự vì ít căn Giá tốt cùng phân khu + loại → nới: cùng loại hoặc cùng phân khu, còn hàng, Giá tốt ưu tiên.

-- =====================================================================
-- 36. (02/12/2026 23h, anh duyệt qua Quản lý tổng)
--   a) Giữ chỗ phải ghi giữ cho khách nào; sau 30 phút không cọc thì tự trả về Còn hàng.
--   b) Chặn đăng ký trùng số điện thoại (1 người 1 tài khoản).
-- =====================================================================
alter table public.units add column if not exists hold_note text;          -- giữ cho khách nào
alter table public.units add column if not exists hold_until timestamptz;  -- hết giờ giữ (30 phút)
create or replace function public.units_hold() returns trigger
language plpgsql security definer set search_path = public as $$
declare staff boolean := auth.uid() is null or public.is_admin() or coalesce(current_setting('q9.auto', true), '') = '1'
  or exists (select 1 from profiles me where me.id = auth.uid() and me.kind = 'nhanvien');
begin
  if new.status = 'hold' then
    new.hold_note := nullif(left(trim(coalesce(new.hold_note, '')), 200), '');
    if new.hold_note is null then
      if not staff then raise exception 'GIU_CHO_GHI_KHACH: Giữ chỗ phải ghi giữ cho khách nào.'; end if;
      new.hold_note := 'Chưa ghi khách';
    end if;
    if tg_op = 'INSERT' or old.status is distinct from 'hold' or new.hold_until is null then
      new.hold_until := now() + interval '30 minutes';
    end if;
  else
    new.hold_note := null; new.hold_until := null;
  end if;
  return new;
end $$;
drop trigger if exists units_hold on public.units;
create trigger units_hold before insert or update on public.units for each row execute function public.units_hold();
-- Trả căn hết giờ giữ về Còn hàng (web gọi mỗi lần mở + mỗi phút; pg_cron chạy thêm mỗi 5 phút nếu có)
create or replace function public.release_holds() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform set_config('q9.auto', '1', true);
  with x as (update units set status = 'ok' where status = 'hold' and hold_until < now() returning code)
  select count(*) into n from x;
  return n;
end $$;
grant execute on function public.release_holds() to anon, authenticated;
do $$ begin
  perform set_config('q9.auto', '1', true);
  update units set hold_note = coalesce(hold_note, 'Giữ từ trước, chưa ghi khách'), hold_until = now() + interval '30 minutes'
  where status = 'hold' and hold_until is null;
end $$;
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'q9-release-holds';
  perform cron.schedule('q9-release-holds', '*/5 * * * *', 'select public.release_holds()');
exception when others then raise notice 'pg_cron chưa bật: %', sqlerrm;
end $$;

-- b) Số điện thoại: 84xxx / +84 / có dấu cách đều quy về 0xxx
create or replace function public.norm_phone(p text) returns text language sql immutable as $$
  select case when d ~ '^84\d{9,10}$' then '0' || substr(d, 3) else d end from (select regexp_replace(coalesce(p,''), '\D', '', 'g') d) t
$$;
create or replace function public.phone_taken(p_phone text) returns boolean
language sql stable security definer set search_path = public as $$
  select length(public.norm_phone(p_phone)) >= 9 and exists (select 1 from profiles where public.norm_phone(phone) = public.norm_phone(p_phone))
$$;
grant execute on function public.phone_taken(text) to anon, authenticated;
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
  k text := coalesce(new.raw_user_meta_data->>'kind', 'khach');
  sref text := nullif(left(trim(coalesce(new.raw_user_meta_data->>'sales_ref','')),120),'');
  sphone text := null;
  sid text := new.raw_user_meta_data->>'sales_id';
  suid uuid := null;
  sp profiles%rowtype;
  ph text := new.raw_user_meta_data->>'phone';
begin
  select not exists(select 1 from profiles) into first_user;
  if public.phone_taken(ph) then raise exception 'SDT_DA_DANG_KY'; end if;   -- 1 số điện thoại chỉ 1 tài khoản
  if k = 'nhanvien' then k := 'sales'; end if;
  if k not in ('khach','chunha','sales','ctv') then k := 'khach'; end if;
  if sid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into sp from profiles where id = sid::uuid and (kind in ('sales','ctv','nhanvien') or role = 'admin');
    if found then sref := left(coalesce(nullif(sp.full_name,''), 'Sales'), 120); sphone := sp.phone; suid := sp.id; end if;
  end if;
  insert into profiles(id, email, full_name, phone, kind, dept, role, status, sales_ref, sales_phone, sales_id)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', ph,
          case when first_user then 'nhanvien' else k end, null,
          case when first_user then 'admin' else 'member' end,
          case when first_user then 'approved' else 'pending' end, sref, sphone, suid);
  return new;
end $$;
select 'ok 36' as ket_qua;

-- =====================================================================
-- 37. Người chưa vào web (02/12/2026, anh duyệt "ok em"): mỗi tuần nhắn 1 tin kèm vài căn Giá tốt mới;
--     30 ngày không vào thì tự khoá (status 'blocked'). Admin duyệt lại là mở khoá, tính lại từ đầu.
-- =====================================================================
alter table public.profiles add column if not exists last_seen timestamptz;     -- lần cuối vào web
alter table public.profiles add column if not exists approved_at timestamptz;   -- lần được duyệt / mở khoá gần nhất
alter table public.profiles add column if not exists nudged_at timestamptz;     -- lần nhắn mời quay lại gần nhất
alter table public.profiles add column if not exists locked_idle_at timestamptz;
update profiles p set last_seen = x.at from (select user_id, max(at) at from activity_log where action = 'xem' group by 1) x
  where x.user_id = p.id and p.last_seen is null;
update profiles set approved_at = now() where status = 'approved' and approved_at is null;   -- ai đang dùng: đếm 30 ngày từ hôm nay
create or replace function public.profiles_approved_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then new.approved_at := now(); new.locked_idle_at := null; end if;
  return new;
end $$;
drop trigger if exists profiles_approved_at on public.profiles;
create trigger profiles_approved_at before insert or update on public.profiles for each row execute function public.profiles_approved_at();
create or replace function public.log_visit(p_page text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  update profiles set last_seen = now() where id = auth.uid() and (last_seen is null or last_seen < now() - interval '5 minutes');
  if exists (select 1 from activity_log where user_id = auth.uid() and action = 'xem' and page = left(p_page, 20)
             and at > now() - interval '15 minutes') then return; end if;
  insert into activity_log(user_id, action, page) values (auth.uid(), 'xem', left(p_page, 20));
end $$;
grant execute on function public.log_visit(text) to authenticated;
-- Khoá tài khoản 30 ngày không vào (không đụng Admin / nhân viên lịch tự động)
create or replace function public.lock_idle_accounts() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with x as (update profiles set status = 'blocked', locked_idle_at = now()
    where status = 'approved' and role <> 'admin' and kind <> 'nhanvien'
      and greatest(coalesce(last_seen, 'epoch'::timestamptz), coalesce(approved_at, created_at)) < now() - interval '30 days'
    returning id)
  select count(*) into n from x;
  return n;
end $$;
grant execute on function public.lock_idle_accounts() to authenticated;
-- Danh sách cần nhắn: đã duyệt, 7 ngày chưa vào (hoặc chưa vào lần nào), tuần này chưa nhắn
create or replace function public.idle_list() returns table(id uuid, full_name text, phone text, kind text, last_seen timestamptz, approved_at timestamptz, nudged_at timestamptz, days_left int)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.phone, p.kind, p.last_seen, p.approved_at, p.nudged_at,
         30 - floor(extract(epoch from now() - greatest(coalesce(p.last_seen, 'epoch'::timestamptz), coalesce(p.approved_at, p.created_at))) / 86400)::int
  from profiles p
  where public.is_staff() and p.status = 'approved' and p.role <> 'admin' and p.kind <> 'nhanvien'
    and coalesce(p.last_seen, 'epoch'::timestamptz) < now() - interval '7 days'
  order by p.last_seen nulls first, p.created_at
$$;
grant execute on function public.idle_list() to authenticated;
create or replace function public.mark_nudged(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_staff() then raise exception 'Không có quyền'; end if;
  update profiles set nudged_at = now() where id = any(p_ids);
  get diagnostics n = row_count; return n;
end $$;
grant execute on function public.mark_nudged(uuid[]) to authenticated;
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'q9-lock-idle';
  perform cron.schedule('q9-lock-idle', '15 17 * * *', 'select public.lock_idle_accounts()');   -- 0h15 giờ VN
exception when others then raise notice 'pg_cron chưa bật: %', sqlerrm;
end $$;
select 'ok 37' as ket_qua;

-- =====================================================================
-- 38. Thùng rác (02/12/2026, anh duyệt "làm ngay và áp dụng luôn"): xoá căn / khách / chủ nhà không mất hẳn.
--     Mọi lệnh xoá (web, lịch tự động) đều chép bản ghi vào trash trước. Chỉ Admin xem và Khôi phục.
--     Sau 30 ngày tự xoá hẳn.
-- =====================================================================
create table if not exists public.trash (
  id bigserial primary key,
  tbl text not null,
  row_id text,
  label text,                       -- mã căn / SĐT để Admin nhận ra
  row jsonb not null,
  batch bigint not null,            -- cùng 1 lần xoá (căn + thông tin nội bộ + pass) khôi phục cùng nhau
  deleted_at timestamptz not null default now(),
  deleted_by uuid
);
alter table public.trash enable row level security;
drop policy if exists "trash_admin" on public.trash;
create policy "trash_admin" on public.trash for select using (public.is_admin());
grant select on public.trash to authenticated;
create or replace function public.to_trash() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into trash(tbl, row_id, label, row, batch, deleted_by)
  values (tg_table_name, coalesce(to_jsonb(old)->>'id', to_jsonb(old)->>'unit_id'),
          coalesce(to_jsonb(old)->>'code', to_jsonb(old)->>'phone', (select code from units where id::text = to_jsonb(old)->>'unit_id')),
          to_jsonb(old), txid_current(), auth.uid());
  return old;
end $$;
drop trigger if exists units_to_trash on public.units;
create trigger units_to_trash before delete on public.units for each row execute function public.to_trash();
drop trigger if exists unit_private_to_trash on public.unit_private;
create trigger unit_private_to_trash before delete on public.unit_private for each row execute function public.to_trash();
drop trigger if exists unit_pass_to_trash on public.unit_pass;
create trigger unit_pass_to_trash before delete on public.unit_pass for each row execute function public.to_trash();
drop trigger if exists leads_to_trash on public.leads;
create trigger leads_to_trash before delete on public.leads for each row execute function public.to_trash();
-- Khôi phục: cả lần xoá đó (căn trước, rồi thông tin nội bộ, pass)
create or replace function public.trash_restore(p_id bigint) returns int
language plpgsql security definer set search_path = public as $$
declare b bigint; r record; n int := 0;
begin
  if not public.is_admin() then raise exception 'Chỉ Admin khôi phục'; end if;
  select batch into b from trash where id = p_id;
  if b is null then raise exception 'Không tìm thấy trong thùng rác'; end if;
  perform set_config('q9.auto', '1', true);
  for r in select * from trash where batch = b order by case tbl when 'units' then 0 when 'leads' then 1 else 2 end, id loop
    execute format('insert into %I select * from jsonb_populate_record(null::%I, $1) on conflict do nothing', r.tbl, r.tbl) using r.row;
    n := n + 1;
  end loop;
  delete from trash where batch = b;
  return n;
end $$;
grant execute on function public.trash_restore(bigint) to authenticated;
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'q9-trash-purge';
  perform cron.schedule('q9-trash-purge', '30 17 * * *', $q$delete from public.trash where deleted_at < now() - interval '30 days'$q$);
exception when others then raise notice 'pg_cron chưa bật: %', sqlerrm;
end $$;
select 'ok 38' as ket_qua;

-- =====================================================================
-- 39. (02/12/2026 23h20, anh duyệt "ok")
--   a) Hàng Sales/CTV tự đăng (căn mới) chờ Admin duyệt mới hiện cho người khác (tránh hàng ảo, sai giá).
--   b) Báo Admin khi Sales/CTV đổi trạng thái căn: rpc status_feed cho mục "Việc anh cần làm".
-- =====================================================================
alter table public.units add column if not exists pending boolean not null default false;   -- chờ Admin duyệt
create or replace function public.units_pending() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() and coalesce(current_setting('q9.auto', true), '') <> '1'
     and not exists (select 1 from profiles me where me.id = auth.uid() and me.kind = 'nhanvien') then
    new.pending := true; new.hot := false;
  end if;
  return new;
end $$;
drop trigger if exists units_pending on public.units;
create trigger units_pending before insert on public.units for each row execute function public.units_pending();
-- Người khác không thấy căn chờ duyệt; Admin, nhân viên và người đăng thấy
drop policy if exists "units_select" on public.units;
create policy "units_select" on public.units for select
  using (public.is_approved() and not public.is_ctv() and (not pending or public.is_staff() or holder_id = auth.uid()));
create or replace function public.units_for_ctv() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(u) - 'updated_by' || jsonb_build_object('code', 'Toà ' || u.tower || ' · ' || upper(substr(md5(u.id::text), 1, 5)))
  from units u where public.is_approved() and (not u.pending or u.holder_id = auth.uid()) order by u.price
$$;
grant execute on function public.units_for_ctv() to authenticated;
create or replace function public.approve_unit(p_id uuid, p_ok boolean) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Chỉ Admin duyệt căn'; end if;
  if p_ok then update units set pending = false where id = p_id; return 'duyet';
  else delete from units where id = p_id; return 'bo'; end if;   -- bỏ: vào Thùng rác (mục 38)
end $$;
grant execute on function public.approve_unit(uuid, boolean) to authenticated;
-- Trang xem căn công khai: căn chờ duyệt không hiện
do $$ declare src text; begin
  src := pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure);
  if position('u.pending' in src) = 0 then
    src := replace(src, 'if not found then return jsonb_build_object(''ok'', false); end if;',
                        'if not found or u.pending then return jsonb_build_object(''ok'', false); end if;');
    src := replace(src, 'from units s where s.id <> u.id and s.status = ''ok''', 'from units s where s.id <> u.id and not s.pending and s.status = ''ok''');
    execute src;
  end if;
end $$;
-- Sales/CTV đổi trạng thái căn (3 ngày gần nhất) cho Admin xem
create or replace function public.status_feed(p_days int default 3)
returns table(at timestamptz, who text, kind text, unit_code text, action text, detail text)
language sql stable security definer set search_path = public as $$
  select a.at, coalesce(nullif(p.full_name, ''), p.email), p.kind, a.unit_code, a.action, a.detail
  from activity_log a join profiles p on p.id = a.user_id
  where public.is_admin() and a.at > now() - make_interval(days => p_days)
    and p.role <> 'admin' and p.kind <> 'nhanvien'
    and (a.action in ('ban','thue','bao') or (a.action = 'sua' and a.detail ~ '^(ok|hold|sold|rented) → '))
  order by a.at desc limit 100
$$;
grant execute on function public.status_feed(int) to authenticated;
select 'ok 39' as ket_qua;

-- =====================================================================
-- 40. "Khách của tôi" (02/12/2026, anh duyệt "ok"): Sales/CTV lưu nhu cầu khách của mình,
--     web đưa 3 căn khớp và báo khi có căn mới khớp. Mỗi người chỉ thấy khách của mình (Admin thấy hết).
-- =====================================================================
create table if not exists public.my_clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text,
  phone text,
  need text not null,
  done boolean not null default false,        -- đã chốt / thôi chăm
  seen_at timestamptz not null default now(), -- lần cuối xem căn gợi ý (căn mới hơn mốc này = 🆕)
  created_at timestamptz not null default now()
);
alter table public.my_clients enable row level security;
drop policy if exists "my_clients_own" on public.my_clients;
create policy "my_clients_own" on public.my_clients for all
  using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() and public.is_approved());
grant select, insert, update, delete on public.my_clients to authenticated;
select 'ok 40' as ket_qua;

-- =====================================================================
-- 41. Chấm điểm CTV → đủ mức thì đề xuất lên Sales (02/12/2026, anh duyệt "ok").
--     Mức mặc định (Admin chỉnh được ở tab Tài khoản): vào web ≥ 5 ngày khác nhau trong 14 ngày gần nhất (anh chốt 5),
--     tài khoản ≥ 14 ngày, VÀ (≥ 3 căn nhập được duyệt HOẶC ≥ 1 căn chốt).
-- =====================================================================
create table if not exists public.app_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
drop policy if exists "app_settings_admin" on public.app_settings;
create policy "app_settings_admin" on public.app_settings for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.app_settings to authenticated;
insert into app_settings(key, value) values ('ctv_level', '{"days":5,"units":3,"closed":1}') on conflict do nothing;
create or replace function public.ctv_scores()
returns table(id uuid, full_name text, phone text, visit_days int, units_ok int, clients int, closed int, age_days int, eligible boolean)
language sql stable security definer set search_path = public as $$
  with lv as (select coalesce((select value from app_settings where key = 'ctv_level'), '{"days":5,"units":3,"closed":1}'::jsonb) v),
  s as (
    select p.id, p.full_name, p.phone,
      (select count(distinct (a.at at time zone 'Asia/Ho_Chi_Minh')::date) from activity_log a where a.user_id = p.id and a.action = 'xem' and a.at > now() - interval '14 days')::int as visit_days,
      (select count(*) from units u where u.holder_id = p.id and not u.pending)::int as units_ok,
      ((select count(*) from my_clients c where c.owner_id = p.id) + (select count(*) from leads l where l.created_by = p.id))::int as clients,
      ((select count(*) from units u where u.holder_id = p.id and u.status in ('sold','rented'))
        + (select count(*) from activity_log a where a.user_id = p.id and a.action in ('ban','thue')))::int as closed,
      floor(extract(epoch from now() - p.created_at) / 86400)::int as age_days
    from profiles p where public.is_admin() and p.kind = 'ctv' and p.status = 'approved')
  select s.*, s.age_days >= 14 and s.visit_days >= (lv.v->>'days')::int
              and (s.units_ok >= (lv.v->>'units')::int or s.closed >= (lv.v->>'closed')::int)
  from s, lv order by 9 desc, s.visit_days desc
$$;
grant execute on function public.ctv_scores() to authenticated;
create or replace function public.promote_ctv(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Chỉ Admin'; end if;
  update profiles set kind = 'sales', sales_since = now(), demoted_at = null where id = p_id and kind = 'ctv';
  insert into activity_log(user_id, action, detail) values (p_id, 'len_sales', 'Admin chuyển CTV → Sales');
  return 'ok';
end $$;
grant execute on function public.promote_ctv(uuid) to authenticated;
select 'ok 41' as ket_qua;
-- =====================================================================
-- 42. Gộp web 1 trang + menu ☰ (03/12/2026, anh duyệt):
--   a) Hàng Sales/CTV nhập lên là hiện LUÔN, không chờ Admin duyệt (bỏ mục 39a).
--   b) CTV lên Sales: "3 căn nhập lên còn hàng" thay cho "3 căn được duyệt".
--   c) my_level(): mỗi Sales/CTV xem tiến độ của chính mình (Phòng của tôi).
--   d) saved_units: khách lưu căn quan tâm (Căn đã lưu).
-- =====================================================================
drop trigger if exists units_pending on public.units;
update public.units set pending = false where pending;
create or replace function public.ctv_scores()
returns table(id uuid, full_name text, phone text, visit_days int, units_ok int, clients int, closed int, age_days int, eligible boolean)
language sql stable security definer set search_path = public as $$
  with lv as (select coalesce((select value from app_settings where key = 'ctv_level'), '{"days":5,"units":3,"closed":1}'::jsonb) v),
  s as (
    select p.id, p.full_name, p.phone,
      (select count(distinct (a.at at time zone 'Asia/Ho_Chi_Minh')::date) from activity_log a where a.user_id = p.id and a.action = 'xem' and a.at > now() - interval '14 days')::int as visit_days,
      (select count(*) from units u where u.holder_id = p.id and u.status = 'ok')::int as units_ok,
      ((select count(*) from my_clients c where c.owner_id = p.id) + (select count(*) from leads l where l.created_by = p.id))::int as clients,
      ((select count(*) from units u where u.holder_id = p.id and u.status in ('sold','rented'))
        + (select count(*) from activity_log a where a.user_id = p.id and a.action in ('ban','thue')))::int as closed,
      floor(extract(epoch from now() - p.created_at) / 86400)::int as age_days
    from profiles p where public.is_admin() and p.kind = 'ctv' and p.status = 'approved')
  select s.*, s.age_days >= 14 and s.visit_days >= (lv.v->>'days')::int
              and (s.units_ok >= (lv.v->>'units')::int or s.closed >= (lv.v->>'closed')::int)
  from s, lv order by 9 desc, s.visit_days desc
$$;
grant execute on function public.ctv_scores() to authenticated;
create or replace function public.my_level() returns jsonb
language sql stable security definer set search_path = public as $$
  with lv as (select coalesce((select value from app_settings where key = 'ctv_level'), '{"days":5,"units":3,"closed":1}'::jsonb) v)
  select jsonb_build_object(
    'kind', p.kind,
    'visit_days', (select count(distinct (a.at at time zone 'Asia/Ho_Chi_Minh')::date) from activity_log a where a.user_id = p.id and a.action = 'xem' and a.at > now() - interval '14 days'),
    'units_ok', (select count(*) from units u where u.holder_id = p.id and u.status = 'ok'),
    'units_all', (select count(*) from units u where u.holder_id = p.id),
    'clients', (select count(*) from my_clients c where c.owner_id = p.id and not c.done),
    'closed', (select count(*) from units u where u.holder_id = p.id and u.status in ('sold','rented'))
              + (select count(*) from activity_log a where a.user_id = p.id and a.action in ('ban','thue')),
    'age_days', floor(extract(epoch from now() - p.created_at) / 86400)::int,
    'level', lv.v)
  from profiles p, lv where p.id = auth.uid()
$$;
grant execute on function public.my_level() to authenticated;
create table if not exists public.saved_units (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  unit_id uuid not null references public.units(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, unit_id));
alter table public.saved_units enable row level security;
drop policy if exists "saved_units_own" on public.saved_units;
create policy "saved_units_own" on public.saved_units for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.saved_units to authenticated;
-- =====================================================================
-- 43. Thưởng link giới thiệu (04/12/2026, anh chốt): người giới thiệu 1 tài khoản đăng ký qua link,
--     mỗi deal tài khoản đó chốt được thưởng 100.000đ, tính cho 3 deal đầu tiên (tối đa 300.000đ/tài khoản).
--     Deal = căn tài khoản đó nắm đã bán/cho thuê, hoặc căn tài khoản đó báo bán/cho thuê (đếm theo mã căn, không trùng).
--     Admin xem tất cả; mỗi người chỉ xem người mình giới thiệu.
-- =====================================================================
insert into app_settings(key, value) values ('ref_reward', '{"amount":100000,"deals":3}') on conflict do nothing;
create or replace function public.ref_rewards()
returns table(referrer_id uuid, referrer_name text, referee_name text, referee_kind text, joined date, deals int, paid_deals int, reward int)
language sql stable security definer set search_path = public as $$
  with rr as (select coalesce((select value from app_settings where key = 'ref_reward'), '{"amount":100000,"deals":3}'::jsonb) v),
  s as (
    select r.id as referrer_id, r.full_name as referrer_name, p.full_name as referee_name, p.kind as referee_kind,
      (p.created_at at time zone 'Asia/Ho_Chi_Minh')::date as joined,
      (select count(distinct c) from (
          select u.code as c from units u where u.holder_id = p.id and u.status in ('sold','rented')
          union select a.unit_code from activity_log a where a.user_id = p.id and a.action in ('ban','thue') and a.unit_code is not null) d)::int as deals
    from profiles p join profiles r on r.id = p.sales_id
    where p.status = 'approved' and (public.is_admin() or p.sales_id = auth.uid()))
  select s.referrer_id, s.referrer_name, s.referee_name, s.referee_kind, s.joined, s.deals,
         least(s.deals, (rr.v->>'deals')::int), least(s.deals, (rr.v->>'deals')::int) * (rr.v->>'amount')::int
  from s, rr order by s.referrer_name, s.joined desc
$$;
grant execute on function public.ref_rewards() to authenticated;
-- =====================================================================
-- 44. Phí hợp tác rõ ràng cho sales (04/12/2026, anh chốt): sales chốt khách hoặc chốt hàng nhận 45%/căn;
--     hàng trực tiếp của Admin (chủ nhà gửi thẳng, hàng Zalo Admin nhập) sales nhận 50%.
--     own_units(): danh sách căn là hàng trực tiếp của Admin (người nhập là Admin/nhân viên hoặc không rõ người nhập).
--     Chỉ Admin, nhân viên, Sales, CTV gọi được (khách/chủ nhà không thấy phí).
-- =====================================================================
create or replace function public.own_units() returns setof uuid
language sql stable security definer set search_path = public as $$
  select u.id from units u
  where exists (select 1 from profiles me where me.id = auth.uid() and me.status = 'approved' and (me.role = 'admin' or me.kind in ('nhanvien','sales','ctv')))
    and (u.holder_id is null or exists (select 1 from profiles h where h.id = u.holder_id and (h.role = 'admin' or h.kind = 'nhanvien')))
$$;
grant execute on function public.own_units() to authenticated;
-- 44b. (04/12/2026) Anh dặn: tài khoản nào cũng thấy phí sales trên từng căn → mọi tài khoản đã duyệt gọi được own_units().
create or replace function public.own_units() returns setof uuid
language sql stable security definer set search_path = public as $$
  select u.id from units u
  where public.is_approved()
    and (u.holder_id is null or exists (select 1 from profiles h where h.id = u.holder_id and (h.role = 'admin' or h.kind = 'nhanvien')))
$$;
grant execute on function public.own_units() to authenticated;
-- =====================================================================
-- 45. Thông tin chốt hàng (04/12/2026 1h, anh dặn): khi chốt thì báo vào web căn nào, với ai.
--     Sales/CTV/nhân viên/Admin bấm "Báo chốt căn" → ghi deals (chờ Admin xác nhận).
--     Admin xác nhận → căn tự về Đã bán/Đã cho thuê, web báo cho mọi người (không ghi mã căn).
--     Thưởng giới thiệu (mục 43) chỉ tính deal ĐÃ XÁC NHẬN, khi người được giới thiệu
--     là người có khách chốt (closer_id) HOẶC là người nhập căn đó (holder_id).
-- =====================================================================
create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid references public.units(id) on delete set null,
  unit_code text, tower text, unit_type text,
  deal text not null default 'ban' check (deal in ('ban','thue')),
  price numeric,
  closer_id uuid references public.profiles(id) on delete set null,   -- sales có khách chốt
  holder_id uuid references public.profiles(id) on delete set null,   -- người nhập căn (lúc chốt)
  client text, note text,
  status text not null default 'cho' check (status in ('cho','ok','huy')),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz);
alter table public.deals enable row level security;
drop policy if exists "deals_select" on public.deals;
create policy "deals_select" on public.deals for select
  using (public.is_admin() or closer_id = auth.uid() or holder_id = auth.uid() or created_by = auth.uid());
grant select on public.deals to authenticated;

create or replace function public.report_deal(p_unit uuid, p_deal text, p_price numeric, p_closer uuid, p_client text, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare u units%rowtype; did uuid; adm boolean := public.is_admin();
begin
  if not public.can_edit_units() then raise exception 'Không có quyền'; end if;
  select * into u from units where id = p_unit;
  if not found then raise exception 'Không tìm thấy căn'; end if;
  if exists (select 1 from deals where unit_id = p_unit and status = 'cho') then raise exception 'Căn này đã có người báo chốt, đang chờ Admin xác nhận'; end if;
  insert into deals(unit_id, unit_code, tower, unit_type, deal, price, closer_id, holder_id, client, note)
  values (u.id, u.code, u.tower, u.type, case when p_deal in ('ban','thue') then p_deal else coalesce(u.deal,'ban') end,
          coalesce(p_price, u.price), case when adm then p_closer else auth.uid() end, u.holder_id,
          nullif(left(trim(coalesce(p_client,'')), 200), ''), nullif(left(trim(coalesce(p_note,'')), 300), ''))
  returning id into did;
  insert into activity_log(user_id, action, unit_code, detail) values (auth.uid(), 'bao_chot', u.code, did::text);
  return did;
end $$;
grant execute on function public.report_deal(uuid, text, numeric, uuid, text, text) to authenticated;

create or replace function public.confirm_deal(p_id uuid, p_ok boolean) returns text
language plpgsql security definer set search_path = public as $$
declare d deals%rowtype; nm text;
begin
  if not public.is_admin() then raise exception 'Chỉ Admin xác nhận chốt'; end if;
  select * into d from deals where id = p_id;
  if not found then raise exception 'Không tìm thấy'; end if;
  if not p_ok then update deals set status = 'huy', confirmed_at = now() where id = p_id; return 'huy'; end if;
  update deals set status = 'ok', confirmed_at = now() where id = p_id;
  if d.unit_id is not null then
    perform set_config('q9.auto', '1', true);
    update units set status = case when d.deal = 'thue' then 'rented' else 'sold' end, checked_at = now(), hold_note = null, hold_until = null where id = d.unit_id;
  end if;
  select coalesce(nullif(full_name,''), 'Sales') into nm from profiles where id = d.closer_id;
  insert into notices(body) values ('🎉 Chúc mừng ' || coalesce(nm, 'Admin') || ' vừa chốt ' || case when d.deal = 'thue' then 'cho thuê ' else 'bán ' end
    || coalesce(d.unit_type, 'căn') || ' toà ' || coalesce(d.tower, '') || '!');
  return 'ok';
end $$;
grant execute on function public.confirm_deal(uuid, boolean) to authenticated;

create or replace function public.deals_list()
returns table(id uuid, unit_id uuid, code text, tower text, unit_type text, deal text, price numeric, closer_name text, closer_me boolean,
              holder_name text, holder_me boolean, client text, note text, status text, created_at timestamptz, confirmed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.unit_id,
    case when public.is_ctv() and not public.is_admin() then 'Toà ' || coalesce(d.tower,'') else d.unit_code end,
    d.tower, d.unit_type, d.deal, d.price,
    coalesce(c.full_name, case when d.closer_id is null then 'Admin' end), d.closer_id = auth.uid(),
    case when public.is_admin() then h.full_name end, d.holder_id = auth.uid(),
    case when public.is_admin() or d.closer_id = auth.uid() then d.client end, d.note, d.status, d.created_at, d.confirmed_at
  from deals d left join profiles c on c.id = d.closer_id left join profiles h on h.id = d.holder_id
  where public.is_admin() or d.closer_id = auth.uid() or d.holder_id = auth.uid() or d.created_by = auth.uid()
  order by (d.status = 'cho') desc, d.created_at desc limit 300
$$;
grant execute on function public.deals_list() to authenticated;

-- Thưởng giới thiệu (anh dặn 4/12 1h04): mỗi deal đã xác nhận +100.000đ cho người giới thiệu, cộng dồn;
-- đủ 300.000đ (3 deal) thì Admin trả 1 lần, sau đó KHÔNG trả thêm cho người được giới thiệu đó.
create table if not exists public.ref_paid (
  referee_id uuid primary key references public.profiles(id) on delete cascade,
  amount int not null, paid_at timestamptz not null default now(), paid_by uuid default auth.uid());
alter table public.ref_paid enable row level security;
drop policy if exists "ref_paid_admin" on public.ref_paid;
create policy "ref_paid_admin" on public.ref_paid for all using (public.is_admin()) with check (public.is_admin());
drop function if exists public.ref_rewards();
create or replace function public.ref_rewards()
returns table(referrer_id uuid, referrer_name text, referee_id uuid, referee_name text, referee_kind text, joined date, deals int, paid_deals int, reward int, is_full boolean, paid_at timestamptz)
language sql stable security definer set search_path = public as $$
  with rr as (select coalesce((select value from app_settings where key = 'ref_reward'), '{"amount":100000,"deals":3}'::jsonb) v),
  s as (
    select r.id as referrer_id, r.full_name as referrer_name, p.id as referee_id, p.full_name as referee_name, p.kind as referee_kind,
      (p.created_at at time zone 'Asia/Ho_Chi_Minh')::date as joined,
      (select count(*) from deals d where d.status = 'ok' and (d.closer_id = p.id or d.holder_id = p.id))::int as deals
    from profiles p join profiles r on r.id = p.sales_id
    where p.status = 'approved' and (public.is_admin() or p.sales_id = auth.uid()))
  select s.referrer_id, s.referrer_name, s.referee_id, s.referee_name, s.referee_kind, s.joined, s.deals,
         least(s.deals, (rr.v->>'deals')::int), least(s.deals, (rr.v->>'deals')::int) * (rr.v->>'amount')::int,
         s.deals >= (rr.v->>'deals')::int, rp.paid_at
  from s cross join rr left join ref_paid rp on rp.referee_id = s.referee_id
  order by s.referrer_name, s.joined desc
$$;
grant execute on function public.ref_rewards() to authenticated;
create or replace function public.mark_ref_paid(p_referee uuid) returns text
language plpgsql security definer set search_path = public as $$
declare x record;
begin
  if not public.is_admin() then raise exception 'Chỉ Admin'; end if;
  select * into x from public.ref_rewards() where referee_id = p_referee;
  if not found then raise exception 'Không tìm thấy'; end if;
  if not x.is_full then raise exception 'Chưa đủ 3 deal (300.000đ), chưa trả'; end if;
  insert into ref_paid(referee_id, amount) values (p_referee, x.reward) on conflict do nothing;
  return 'da_tra';
end $$;
grant execute on function public.mark_ref_paid(uuid) to authenticated;
-- 44c. (04/12/2026 1h07, anh sửa): căn có Sale đăng (hàng sales khác) = 45%. Chỉ căn của anh (không có sale đăng, người nhập là Admin/nhân viên) = 50%.
create or replace function public.own_units() returns setof uuid
language sql stable security definer set search_path = public as $$
  select u.id from units u
  where public.is_approved()
    and (u.holder_id is null or exists (select 1 from profiles h where h.id = u.holder_id and (h.role = 'admin' or h.kind = 'nhanvien')))
    and not exists (select 1 from unit_private pv where pv.unit_id = u.id
                    and coalesce(nullif(trim(pv.poster_name),''), nullif(trim(pv.poster_phone),''), nullif(trim(pv.holder),'')) is not null)
$$;
grant execute on function public.own_units() to authenticated;
-- 45b. Báo chốt: Admin chọn thêm "Sales có căn chốt" (holder_id của deal), anh dặn 4/12 1h16.
drop function if exists public.report_deal(uuid, text, numeric, uuid, text, text);
create or replace function public.report_deal(p_unit uuid, p_deal text, p_price numeric, p_closer uuid, p_client text, p_note text, p_holder uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare u units%rowtype; did uuid; adm boolean := public.is_admin();
begin
  if not public.can_edit_units() then raise exception 'Không có quyền'; end if;
  select * into u from units where id = p_unit;
  if not found then raise exception 'Không tìm thấy căn'; end if;
  if exists (select 1 from deals where unit_id = p_unit and status = 'cho') then raise exception 'Căn này đã có người báo chốt, đang chờ Admin xác nhận'; end if;
  insert into deals(unit_id, unit_code, tower, unit_type, deal, price, closer_id, holder_id, client, note)
  values (u.id, u.code, u.tower, u.type, case when p_deal in ('ban','thue') then p_deal else coalesce(u.deal,'ban') end,
          coalesce(p_price, u.price), case when adm then p_closer else auth.uid() end, case when adm then p_holder else u.holder_id end,
          nullif(left(trim(coalesce(p_client,'')), 200), ''), nullif(left(trim(coalesce(p_note,'')), 300), ''))
  returning id into did;
  insert into activity_log(user_id, action, unit_code, detail) values (auth.uid(), 'bao_chot', u.code, did::text);
  return did;
end $$;
grant execute on function public.report_deal(uuid, text, numeric, uuid, text, text, uuid) to authenticated;
-- 45c. Báo chốt: thêm "Chủ nhà (tên + SĐT)" (anh dặn 4/12 1h20). Chỉ Admin và người báo chốt xem lại được.
alter table public.deals add column if not exists owner text;
drop function if exists public.report_deal(uuid, text, numeric, uuid, text, text, uuid);
create or replace function public.report_deal(p_unit uuid, p_deal text, p_price numeric, p_closer uuid, p_client text, p_note text, p_holder uuid default null, p_owner text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare u units%rowtype; did uuid; adm boolean := public.is_admin();
begin
  if not public.can_edit_units() then raise exception 'Không có quyền'; end if;
  select * into u from units where id = p_unit;
  if not found then raise exception 'Không tìm thấy căn'; end if;
  if exists (select 1 from deals where unit_id = p_unit and status = 'cho') then raise exception 'Căn này đã có người báo chốt, đang chờ Admin xác nhận'; end if;
  insert into deals(unit_id, unit_code, tower, unit_type, deal, price, closer_id, holder_id, client, owner, note)
  values (u.id, u.code, u.tower, u.type, case when p_deal in ('ban','thue') then p_deal else coalesce(u.deal,'ban') end,
          coalesce(p_price, u.price), case when adm then p_closer else auth.uid() end, case when adm then p_holder else u.holder_id end,
          nullif(left(trim(coalesce(p_client,'')), 200), ''), nullif(left(trim(coalesce(p_owner,'')), 200), ''), nullif(left(trim(coalesce(p_note,'')), 300), ''))
  returning id into did;
  insert into activity_log(user_id, action, unit_code, detail) values (auth.uid(), 'bao_chot', u.code, did::text);
  return did;
end $$;
grant execute on function public.report_deal(uuid, text, numeric, uuid, text, text, uuid, text) to authenticated;
drop function if exists public.deals_list();
create or replace function public.deals_list()
returns table(id uuid, unit_id uuid, code text, tower text, unit_type text, deal text, price numeric, closer_name text, closer_me boolean,
              holder_name text, holder_me boolean, client text, owner text, note text, status text, created_at timestamptz, confirmed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.unit_id,
    case when public.is_ctv() and not public.is_admin() then 'Toà ' || coalesce(d.tower,'') else d.unit_code end,
    d.tower, d.unit_type, d.deal, d.price,
    coalesce(c.full_name, case when d.closer_id is null then 'Admin' end), d.closer_id = auth.uid(),
    case when public.is_admin() then h.full_name end, d.holder_id = auth.uid(),
    case when public.is_admin() or d.closer_id = auth.uid() then d.client end,
    case when public.is_admin() or d.created_by = auth.uid() then d.owner end,
    d.note, d.status, d.created_at, d.confirmed_at
  from deals d left join profiles c on c.id = d.closer_id left join profiles h on h.id = d.holder_id
  where public.is_admin() or d.closer_id = auth.uid() or d.holder_id = auth.uid() or d.created_by = auth.uid()
  order by (d.status = 'cho') desc, d.created_at desc limit 300
$$;
grant execute on function public.deals_list() to authenticated;
-- 46. Trang công khai "Căn hộ Grand Park giá tốt" cho Google (anh duyệt 4/12 1h35): danh sách căn Giá tốt còn hàng,
--     KHÔNG mã căn, KHÔNG tầng, KHÔNG chủ nhà; ai cũng xem được (anon).
create or replace function public.public_hot_units(p_limit int default 60) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', u.id, 'zone', u.zone, 'tower', u.tower, 'type', u.type, 'area', u.area, 'dir', u.dir, 'view', u.view,
             'furnish', u.furnish, 'price', u.price, 'deal', u.deal,
             -- ảnh cũ nằm trong thư mục mang mã căn → không đưa ra trang công khai
             -- 3 căn có ảnh nhạy cảm: không bao giờ hiện ảnh trên trang công khai
             'photo', case when u.code in ('S1.01.15.04','S6.05.06.12','S6.05.11.04') then null
                      else (select p from unnest(u.photos) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1) end) x
    from units u where u.hot and u.status = 'ok' and coalesce(u.pending, false) = false
    order by u.deal, u.created_at desc limit least(greatest(coalesce(p_limit, 60), 1), 100)) t
$$;
grant execute on function public.public_hot_units(int) to anon, authenticated;

-- 47. (4/12) Đường dẫn ảnh căn chuyển sang unit-photos/u/<id căn>/... và anh/u/<id căn>/ (đã chép, ảnh cũ giữ nguyên).
--     Đã chạy 1 lần trong SQL editor (update units.photos), bỏ qua 3 căn có ảnh nhạy cảm S1.01.15.04, S6.05.06.12, S6.05.11.04.
--     Ảnh mới (web + zalo-anh.js) đều lưu ở u/.
-- 48. (4/12) Chặn ảnh nhạy cảm (sổ, bảng giá, giấy tờ) khỏi MỌI trang công khai (can-ho-grand-park.html, can.html).
--     Web nội bộ giữ nguyên chờ anh. Thêm ảnh cần chặn: insert into photo_block(url, note).
create table if not exists public.photo_block (url text primary key, note text, created_at timestamptz not null default now());
alter table public.photo_block enable row level security;
drop policy if exists "photo_block_admin" on public.photo_block;
create policy "photo_block_admin" on public.photo_block for all using (public.is_admin()) with check (public.is_admin());
insert into public.photo_block(url, note) values
 ('https://wmyywhtjitrsbgolmbbp.supabase.co/storage/v1/object/public/unit-photos/u/e1ddaff8-c192-4381-b1ef-6f76f235be12/1796256354940-p5uo6.jpg', 'A.20.13 Lumière: ảnh giống giấy tờ/bảng giá'),
 ('https://wmyywhtjitrsbgolmbbp.supabase.co/storage/v1/object/public/unit-photos/u/042892a4-3acf-419f-bafa-f32bf9c62f58/1796084661251-vxzsi.jpg', 'GH6.13.12: ảnh giống bảng giá')
on conflict do nothing;
create or replace function public.public_photos(p_code text, p_photos text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select case when p_code in ('S1.01.15.04','S6.05.06.12','S6.05.11.04') then '{}'::text[]
    else coalesce((select array_agg(p order by i) from unnest(p_photos) with ordinality t(p, i)
                   where not exists (select 1 from photo_block b where b.url = p)), '{}'::text[]) end
$$;
do $$ declare d text; begin
  d := pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure);
  d := replace(d, '''photos'', u.photos', '''photos'', public.public_photos(u.code, u.photos)');
  d := replace(d, 's.photos[1]', '(public.public_photos(s.code, s.photos))[1]');
  execute d;
end $$;
create or replace function public.public_hot_units(p_limit int default 60) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', u.id, 'zone', u.zone, 'tower', u.tower, 'type', u.type, 'area', u.area, 'dir', u.dir, 'view', u.view,
             'furnish', u.furnish, 'price', u.price, 'deal', u.deal,
             'photo', (select p from unnest(public.public_photos(u.code, u.photos)) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1)) x
    from units u where u.hot and u.status = 'ok' and coalesce(u.pending, false) = false
    order by u.deal, u.created_at desc limit least(greatest(coalesce(p_limit, 60), 1), 100)) t
$$;
-- 49. (4/12 10h, anh chốt) Nhập MỚI trùng mã căn đang CÒN HÀNG (ok/giữ chỗ): giá THẤP HƠN thì lưu bình thường,
--     giá BẰNG hoặc CAO HƠN thì báo người nhập sau "Căn đã có trên Giỏ hàng" (lỗi CAN_DA_CO), không đổi gì.
--     Căn cũ đã bán/đã thuê mà có người nhập lại (còn hàng) thì nhận như hàng mới, lấy giá mới.
--     Chỉ áp cho dòng nhập mới (không có p_id) mang trạng thái còn hàng; báo hết/bán/thuê và Admin bấm Sửa đúng căn vẫn như cũ.
create or replace function public.save_unit(p_id uuid, p jsonb, p_force boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  rid uuid := p_id;
  cols text;
  q jsonb := p - 'id' - 'updated_by' - 'updated_at' - 'created_at';
  ex units%rowtype;
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  if p_force and p_id is not null and public.is_admin() then perform set_config('q9.force_price', '1', true); end if;
  if rid is null and q ? 'code' then
    select * into ex from units where code = q->>'code' and deal = coalesce(q->>'deal', 'ban')
      and (not (q ? 'zone') or zone = q->>'zone') limit 1;
    rid := ex.id;
    if rid is not null and coalesce(q->>'status', 'ok') = 'ok' then
      if ex.status in ('ok', 'hold') then
        if (q->>'price') is null or (q->>'price')::numeric >= ex.price then
          raise exception 'CAN_DA_CO' using hint = 'Căn đã có trên Giỏ hàng (giá bằng hoặc thấp hơn)';
        end if;
      else
        perform set_config('q9.force_price', '1', true);   -- căn đã bán/thuê nay có lại: nhận như hàng mới
      end if;
    end if;
  end if;
  if rid is not null and (p_id is null or public.is_ctv()) then q := q - 'code' - 'deal'; end if;
  select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
    where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
  if rid is null then
    if cols is null then raise exception 'Thiếu thông tin căn'; end if;
    execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
  elsif cols is not null then
    execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)) where id = $2', cols, cols) using q, rid;
  end if;
  perform set_config('q9.force_price', '', true);
  return rid;
end $$;
grant execute on function public.save_unit(uuid, jsonb, boolean) to authenticated;
create or replace function public.import_units(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb; rid uuid; ids jsonb := '[]'; rejected jsonb := '[]'; hide boolean := public.is_ctv();
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      rid := public.save_unit(null, r, false);
      ids := ids || jsonb_build_object('code', r->>'code', 'id', rid);
    exception when others then
      if sqlerrm in ('GIA_KHONG_TOT_HON', 'CAN_DA_CO') then
        rejected := rejected || jsonb_build_object('code', case when hide then null else r->>'code' end, 'tower', r->>'tower', 'price', r->'price', 'reason', sqlerrm);
      else raise; end if;
    end;
  end loop;
  return jsonb_build_object('saved', jsonb_array_length(ids), 'ids', ids, 'rejected', rejected);
end $$;
grant execute on function public.import_units(jsonb) to authenticated;
select 'ok 49';
-- 50. (4/12 10h30, anh dặn) Nhập căn (mọi tài khoản): web tự đề xuất loại căn, diện tích, hướng, view theo "sổ tra căn".
--     layout_book = sổ tra theo mặt bằng từng toà (tower + số căn), Quản lý/lịch Zalo ghi khi tra mặt bằng vinhome-grand-park.vn.
--     Chưa có trong sổ thì lấy theo các căn CÙNG TRỤC đã nhập (cùng toà, cùng số căn), chọn giá trị gặp nhiều nhất.
create table if not exists public.layout_book (
  tower text not null, no text not null, type text, area numeric, dir text, view text, source text,
  updated_at timestamptz not null default now(), primary key (tower, no));
alter table public.layout_book enable row level security;
drop policy if exists "layout_book_staff" on public.layout_book;
create policy "layout_book_staff" on public.layout_book for all using (public.is_staff()) with check (public.is_staff());
create or replace function public.stack_info(p_tower text, p_no text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b layout_book%rowtype; r jsonb;
begin
  if not public.is_approved() then return null; end if;
  select * into b from layout_book where upper(tower) = upper(p_tower) and no = lpad(p_no, 2, '0');
  if found then return jsonb_build_object('src','mat_bang','type',b.type,'area',b.area,'dir',b.dir,'view',b.view); end if;
  select jsonb_build_object('src','cung_truc','n',count(*),
           'type', mode() within group (order by type) filter (where coalesce(type,'') <> ''),
           'area', mode() within group (order by area) filter (where area > 0),
           'dir',  mode() within group (order by dir)  filter (where coalesce(dir,'') <> ''),
           'view', mode() within group (order by view) filter (where coalesce(view,'') <> ''))
    into r from units where upper(tower) = upper(p_tower) and right(code, 3) = '.' || lpad(p_no, 2, '0');
  return case when (r->>'n')::int > 0 then r else null end;
end $$;
grant execute on function public.stack_info(text, text) to authenticated;
create or replace function public.layout_set(p_tower text, p_no text, p_type text, p_area numeric, p_dir text, p_view text, p_source text default 'mat_bang')
returns text language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Không có quyền'; end if;
  insert into layout_book(tower, no, type, area, dir, view, source) values (upper(p_tower), lpad(p_no, 2, '0'), nullif(p_type,''), p_area, nullif(p_dir,''), nullif(p_view,''), p_source)
  on conflict (tower, no) do update set type = coalesce(excluded.type, layout_book.type), area = coalesce(excluded.area, layout_book.area),
    dir = coalesce(excluded.dir, layout_book.dir), view = coalesce(excluded.view, layout_book.view), source = excluded.source, updated_at = now();
  return 'ok';
end $$;
grant execute on function public.layout_set(text, text, text, numeric, text, text, text) to authenticated;
select 'ok 50';
-- 51. (4/12 10h44, anh dặn) Mỗi tài khoản xem lại (và sửa) được thông tin nội bộ của CĂN MÌNH NHẬP; Admin xem tổng.
drop policy if exists "unit_private_holder_select" on public.unit_private;
drop policy if exists "unit_private_holder_update" on public.unit_private;
create policy "unit_private_holder_select" on public.unit_private for select
  using (exists (select 1 from units u where u.id = unit_id and u.holder_id = auth.uid()));
create policy "unit_private_holder_update" on public.unit_private for update
  using (exists (select 1 from units u where u.id = unit_id and u.holder_id = auth.uid()))
  with check (exists (select 1 from units u where u.id = unit_id and u.holder_id = auth.uid()));
select 'ok 51';
-- 52. (4/12 23h, anh duyệt) Mục Khách = SỔ DUY NHẤT cho khách/chủ từ Zalo, FB, TikTok: nhu cầu, ai chăm, lần nhắn cuối,
--     việc tiếp theo, ngày hẹn, cần anh gọi + LỊCH SỬ TRÒ CHUYỆN từng người (anh dặn "nên có lịch sử trò chuyện").
alter table public.leads add column if not exists next_step text;          -- việc tiếp theo
alter table public.leads add column if not exists due_at timestamptz;      -- hẹn ngày nào (xem nhà / gọi lại)
alter table public.leads add column if not exists call_me boolean not null default false;   -- cần anh gọi
create table if not exists public.lead_msgs (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads(id) on delete cascade,
  at timestamptz not null default now(),
  dir text not null default 'in' check (dir in ('in','out','note')),   -- in: họ nhắn · out: mình nhắn · note: ghi chú
  channel text,                                                         -- zalo / facebook / tiktok / goi / web
  body text not null check (length(body) <= 2000),
  ext text,                                                             -- mã tin gốc (chống ghi trùng khi đọc lại)
  by uuid references auth.users(id) on delete set null default auth.uid());
create index if not exists lead_msgs_lead on public.lead_msgs(lead_id, at desc);
create unique index if not exists lead_msgs_ext on public.lead_msgs(lead_id, ext) where ext is not null;
alter table public.lead_msgs enable row level security;
drop policy if exists lead_msgs_all on public.lead_msgs;
create policy lead_msgs_all on public.lead_msgs for all using (public.can_work_leads()) with check (public.can_work_leads());
grant select, insert, update, delete on public.lead_msgs to authenticated;
create or replace function public.lead_msgs_touch() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.dir in ('in','out') then update leads set contacted_at = greatest(coalesce(contacted_at, new.at), new.at) where id = new.lead_id; end if;
  return new;
end $$;
drop trigger if exists lead_msgs_touch on public.lead_msgs;
create trigger lead_msgs_touch after insert on public.lead_msgs for each row execute function public.lead_msgs_touch();
-- Lịch trên máy / phòng ban ghi 1 lần: tìm người theo SĐT (chưa có thì tạo), cập nhật các ô gửi kèm, ghi tin vào lịch sử.
-- p: {phone, name, who, dept, source, need, next_step, due_at, status, assignee, call_me, msgs:[{dir, body, at, channel, ext}]}
create or replace function public.lead_log(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare lid uuid; m jsonb; ph text := regexp_replace(coalesce(p->>'phone',''), '[^0-9+]', '', 'g');
begin
  if not public.can_work_leads() then raise exception 'Không có quyền'; end if;
  if length(public.norm_phone(ph)) < 9 then raise exception 'SĐT chưa đúng'; end if;
  select id into lid from leads where public.norm_phone(phone) = public.norm_phone(ph) limit 1;
  if lid is null then
    insert into leads(phone, name, who, dept, source, need, status) values (ph, p->>'name', coalesce(p->>'who','khach'), p->>'dept', p->>'source', p->>'need', coalesce(p->>'status','moi'))
    returning id into lid;
  end if;
  update leads set
    name = coalesce(nullif(p->>'name',''), name), need = coalesce(nullif(p->>'need',''), need), source = coalesce(source, nullif(p->>'source','')),
    dept = coalesce(dept, nullif(p->>'dept','')), next_step = case when p ? 'next_step' then nullif(p->>'next_step','') else next_step end,
    due_at = case when p ? 'due_at' then nullif(p->>'due_at','')::timestamptz else due_at end,
    status = coalesce(nullif(p->>'status',''), status), assignee = coalesce(nullif(p->>'assignee',''), assignee),
    call_me = case when p ? 'call_me' then (p->>'call_me')::boolean else call_me end
  where id = lid;
  for m in select * from jsonb_array_elements(coalesce(p->'msgs','[]'::jsonb)) loop
    insert into lead_msgs(lead_id, at, dir, channel, body, ext)
    values (lid, coalesce(nullif(m->>'at','')::timestamptz, now()), coalesce(nullif(m->>'dir',''),'in'), coalesce(m->>'channel', p->>'channel'), left(m->>'body', 2000), m->>'ext')
    on conflict (lead_id, ext) where ext is not null do nothing;
  end loop;
  return lid;
end $$;
grant execute on function public.lead_log(jsonb) to authenticated;
select 'ok 52';

-- =====================================================================
-- 53. (13/12/2026, anh duyệt) Chủ nhà gửi căn ngay trên web → lên Giỏ hàng LUÔN (không chờ duyệt), web tự xếp Giá tốt;
--     chủ nhà xem lại căn mình gửi. Căn chủ nhà gửi = hàng trực tiếp của Admin (Sales/CTV nhận 50%).
--     Khách để lại nhu cầu → vào sổ Khách cho Zalo chăm, web báo căn mới hợp.
-- =====================================================================
-- a) Lượt hệ thống (chỉ gọi được từ trong hàm của web, không gọi thẳng được) được xếp lại Giá tốt
create or replace function public.can_edit_units() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_setting('q9.sys', true), '') = '1'
      or exists(select 1 from profiles where id = auth.uid() and status = 'approved'
                and (role = 'admin' or kind in ('sales','ctv','nhanvien')))
$$;
create or replace function public.is_owner_acc() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved' and kind = 'chunha')
$$;
grant execute on function public.is_owner_acc() to authenticated;
-- b) Hàng chủ nhà gửi = hàng của anh
create or replace function public.own_units() returns setof uuid
language sql stable security definer set search_path = public as $$
  select u.id from units u
  where public.is_approved()
    and (u.holder_id is null or exists (select 1 from profiles h where h.id = u.holder_id and (h.role = 'admin' or h.kind in ('nhanvien','chunha'))))
    and not exists (select 1 from unit_private pv where pv.unit_id = u.id
                    and coalesce(nullif(trim(pv.poster_name),''), nullif(trim(pv.poster_phone),''), nullif(trim(pv.holder),'')) is not null)
$$;
grant execute on function public.own_units() to authenticated;
-- c) Ghi chủ/khách vào sổ Khách (dùng chung)
create or replace function public.lead_touch(p_who text, p_need text, p_source text, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype; lid uuid;
begin
  select * into me from profiles where id = auth.uid();
  if me.phone is null or length(public.norm_phone(me.phone)) < 9 then return null; end if;
  select id into lid from leads where public.norm_phone(phone) = public.norm_phone(me.phone) limit 1;
  if lid is null then
    insert into leads(phone, name, who, dept, source, need, status) values (me.phone, me.full_name, p_who, 'zalo', p_source, p_need, 'moi') returning id into lid;
  else
    update leads set need = coalesce(nullif(p_need,''), need), name = coalesce(name, me.full_name), status = case when status in ('khong_nhu_cau','da_chot') then 'moi' else status end where id = lid;
  end if;
  insert into lead_msgs(lead_id, dir, channel, body) values (lid, 'in', 'web', left(p_note, 2000));
  return lid;
end $$;
revoke execute on function public.lead_touch(text, text, text, text) from public, anon, authenticated;
-- d) Chủ nhà gửi căn
create or replace function public.owner_submit_unit(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid; ex units%rowtype; me profiles%rowtype; q jsonb; cols text;
begin
  if not public.is_owner_acc() then raise exception 'Chỉ tài khoản Chủ nhà dùng được'; end if;
  select * into me from profiles where id = auth.uid();
  perform set_config('q9.auto', '1', true);   -- căn chủ nhà tự gửi: không bị chặn bởi luật người nắm
  q := jsonb_strip_nulls(jsonb_build_object('code', upper(trim(p->>'code')), 'zone', p->>'zone', 'tower', p->>'tower', 'floor', nullif(p->>'floor','')::int,
        'type', p->>'type', 'area', nullif(p->>'area','')::numeric, 'dir', nullif(p->>'dir',''), 'view', nullif(p->>'view',''), 'furnish', nullif(p->>'furnish',''),
        'deal', case when p->>'deal' = 'thue' then 'thue' else 'ban' end, 'price', nullif(p->>'price','')::numeric, 'note', nullif(left(p->>'note', 500),''),
        'status', 'ok', 'source', 'Chủ nhà gửi trên web', 'posted_at', now(), 'checked_at', now()));
  if coalesce(q->>'code','') = '' or q->>'zone' is null or q->>'tower' is null or q->>'type' is null or (q->>'area') is null or (q->>'price') is null then
    raise exception 'Thiếu thông tin căn (mã căn, phân khu, toà, loại, diện tích, giá)'; end if;
  select * into ex from units where code = q->>'code' and deal = q->>'deal' limit 1;
  if ex.id is not null and ex.status in ('ok','hold') then
    if (q->>'price')::numeric >= ex.price then raise exception 'CAN_DA_CO' using hint = 'Căn đã có trên Giỏ hàng (giá bằng hoặc thấp hơn)'; end if;
    update units set price = (q->>'price')::numeric, posted_at = now(), checked_at = now() where id = ex.id;
    rid := ex.id;
  else
    perform set_config('q9.force_price', '1', true);
    select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
      where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
    if ex.id is not null then
      execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)), holder_id = $3 where id = $2', cols, cols) using q, ex.id, auth.uid();
      rid := ex.id;
    else
      execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
      update units set holder_id = auth.uid(), created_at = coalesce(created_at, now()) where id = rid;
    end if;
    perform set_config('q9.force_price', '', true);
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (rid, me.full_name, me.phone, 'Chủ nhà tự gửi trên web')
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone;
  end if;
  perform public.lead_touch('chu', format('Gửi căn %s %s %s', q->>'code', case when q->>'deal'='thue' then 'cho thuê' else 'bán' end, q->>'price'), 'Chủ nhà gửi trên web',
    format('Chủ nhà gửi căn %s · %s · %s m² · giá %s%s', q->>'code', q->>'type', q->>'area', q->>'price', coalesce(' · ' || (q->>'note'), '')));
  perform set_config('q9.sys', '1', true); perform public.recompute_tiers(); perform set_config('q9.sys', '', true);
  return rid;
end $$;
grant execute on function public.owner_submit_unit(jsonb) to authenticated;
create or replace function public.owner_set_photos(p_id uuid, p_photos text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner_acc() then raise exception 'Không có quyền'; end if;
  update units set photos = coalesce(p_photos, '{}') where id = p_id and holder_id = auth.uid();
end $$;
grant execute on function public.owner_set_photos(uuid, text[]) to authenticated;
create or replace function public.owner_units() returns table(id uuid, code text, zone text, tower text, type text, area numeric, deal text, price numeric,
  status text, hot boolean, tier text, photos text[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id, u.code, u.zone, u.tower, u.type, u.area, u.deal, u.price, u.status, u.hot, u.tier, u.photos, coalesce(u.created_at, u.posted_at)
  from units u where u.holder_id = auth.uid() and public.is_owner_acc() order by coalesce(u.created_at, u.posted_at) desc
$$;
grant execute on function public.owner_units() to authenticated;
-- Chủ nhà tải ảnh căn mình vào unit-photos/u/<id căn>/
drop policy if exists "unit_photos_owner_insert" on storage.objects;
create policy "unit_photos_owner_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'unit-photos' and public.is_owner_acc() and (storage.foldername(name))[1] = 'u'
              and exists (select 1 from public.units u where u.id::text = (storage.foldername(name))[2] and u.holder_id = auth.uid()));
-- e) Khách để lại nhu cầu
create table if not exists public.client_needs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  deal text, type text, zone text, max_price numeric, note text,
  seen_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.client_needs enable row level security;
drop policy if exists "client_needs_me" on public.client_needs;
create policy "client_needs_me" on public.client_needs for select to authenticated using (user_id = auth.uid() or public.is_admin());
create or replace function public.client_need_set(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.is_approved() then raise exception 'Không có quyền'; end if;
  insert into client_needs(user_id, deal, type, zone, max_price, note, seen_at, updated_at)
  values (auth.uid(), nullif(p->>'deal',''), nullif(p->>'type',''), nullif(p->>'zone',''), nullif(p->>'max_price','')::numeric, nullif(left(p->>'note',300),''), now(), now())
  on conflict (user_id) do update set deal = excluded.deal, type = excluded.type, zone = excluded.zone, max_price = excluded.max_price, note = excluded.note, updated_at = now();
  t := concat_ws(' ', case p->>'deal' when 'thue' then 'Thuê' when 'ban' then 'Mua' end, nullif(p->>'type',''), nullif(p->>'zone_name',''),
        case when nullif(p->>'max_price','') is not null then 'dưới ' || (p->>'max_price') || case when p->>'deal' = 'thue' then ' tr' else ' tỷ' end end, nullif(p->>'note',''));
  perform public.lead_touch('khach', t, 'Web – khách để lại nhu cầu', 'Khách để lại nhu cầu trên web: ' || t);
end $$;
grant execute on function public.client_need_set(jsonb) to authenticated;
create or replace function public.client_need_seen() returns void
language sql security definer set search_path = public as $$ update client_needs set seen_at = now() where user_id = auth.uid() $$;
grant execute on function public.client_need_seen() to authenticated;
select 'ok 53' as ket_qua;

-- =====================================================================
-- 54. (13/12/2026, anh dặn) Chủ nhà gửi căn đã có trên giỏ: VẪN NHẬN chủ (ghi chủ nhà + ảnh, giá thấp hơn thì cập nhật),
--     báo chủ "Căn đã gửi cho sales, giá đang cập nhật căn hàng". owner_submit_unit trả {id, dup}.
-- =====================================================================
-- d) Chủ nhà gửi căn
drop function if exists public.owner_submit_unit(jsonb);
create or replace function public.owner_submit_unit(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rid uuid; dup boolean := false; ex units%rowtype; me profiles%rowtype; q jsonb; cols text;
begin
  if not public.is_owner_acc() then raise exception 'Chỉ tài khoản Chủ nhà dùng được'; end if;
  select * into me from profiles where id = auth.uid();
  perform set_config('q9.auto', '1', true);   -- căn chủ nhà tự gửi: không bị chặn bởi luật người nắm
  q := jsonb_strip_nulls(jsonb_build_object('code', upper(trim(p->>'code')), 'zone', p->>'zone', 'tower', p->>'tower', 'floor', nullif(p->>'floor','')::int,
        'type', p->>'type', 'area', nullif(p->>'area','')::numeric, 'dir', nullif(p->>'dir',''), 'view', nullif(p->>'view',''), 'furnish', nullif(p->>'furnish',''),
        'deal', case when p->>'deal' = 'thue' then 'thue' else 'ban' end, 'price', nullif(p->>'price','')::numeric, 'note', nullif(left(p->>'note', 500),''),
        'status', 'ok', 'source', 'Chủ nhà gửi trên web', 'posted_at', now(), 'checked_at', now()));
  if coalesce(q->>'code','') = '' or q->>'zone' is null or q->>'tower' is null or q->>'type' is null or (q->>'area') is null or (q->>'price') is null then
    raise exception 'Thiếu thông tin căn (mã căn, phân khu, toà, loại, diện tích, giá)'; end if;
  select * into ex from units where code = q->>'code' and deal = q->>'deal' limit 1;
  if ex.id is not null and ex.status in ('ok','hold') then
    -- 13/12 anh dặn: căn đã có trên giỏ vẫn ưu tiên nhận chủ. Giá chủ thấp hơn thì cập nhật; giữ giá tốt nhất trên giỏ.
    if (q->>'price')::numeric < ex.price then update units set price = (q->>'price')::numeric, posted_at = now(), checked_at = now() where id = ex.id; end if;
    insert into unit_private(unit_id, owner_name, owner_phone) values (ex.id, me.full_name, me.phone)
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone;
    rid := ex.id; dup := true;
  else
    perform set_config('q9.force_price', '1', true);
    select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
      where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
    if ex.id is not null then
      execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)), holder_id = $3 where id = $2', cols, cols) using q, ex.id, auth.uid();
      rid := ex.id;
    else
      execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
      update units set holder_id = auth.uid(), created_at = coalesce(created_at, now()) where id = rid;
    end if;
    perform set_config('q9.force_price', '', true);
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (rid, me.full_name, me.phone, 'Chủ nhà tự gửi trên web')
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone;
  end if;
  perform public.lead_touch('chu', format('Gửi căn %s %s %s%s', q->>'code', case when q->>'deal'='thue' then 'cho thuê' else 'bán' end, q->>'price', case when dup then ' (căn đã có trên giỏ, chủ tự gửi lại)' else '' end), 'Chủ nhà gửi trên web',
    format('Chủ nhà gửi căn %s · %s · %s m² · giá %s%s', q->>'code', q->>'type', q->>'area', q->>'price', coalesce(' · ' || (q->>'note'), '')));
  perform set_config('q9.sys', '1', true); perform public.recompute_tiers(); perform set_config('q9.sys', '', true);
  return jsonb_build_object('id', rid, 'dup', dup);
end $$;
grant execute on function public.owner_submit_unit(jsonb) to authenticated;
drop function if exists public.is_unit_owner(uuid);
create or replace function public.is_unit_owner(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_owner_acc() and exists(select 1 from units u where u.id::text = p_id and (u.holder_id = auth.uid()
    or exists(select 1 from unit_private pv join profiles me on me.id = auth.uid() where pv.unit_id = u.id and public.norm_phone(pv.owner_phone) = public.norm_phone(me.phone))))
$$;
grant execute on function public.is_unit_owner(text) to authenticated;
create or replace function public.owner_set_photos(p_id uuid, p_photos text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner_acc() then raise exception 'Không có quyền'; end if;
  if not public.is_unit_owner(p_id::text) then raise exception 'Không có quyền'; end if;
  perform set_config('q9.auto', '1', true);
  update units set photos = (select array_agg(x order by i) from (select x, min(i) i from unnest(coalesce(photos,'{}') || coalesce(p_photos,'{}')) with ordinality t(x, i) group by x) z) where id = p_id;
end $$;
grant execute on function public.owner_set_photos(uuid, text[]) to authenticated;
create or replace function public.owner_units() returns table(id uuid, code text, zone text, tower text, type text, area numeric, deal text, price numeric,
  status text, hot boolean, tier text, photos text[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id, u.code, u.zone, u.tower, u.type, u.area, u.deal, u.price, u.status, u.hot, u.tier, u.photos, coalesce(u.created_at, u.posted_at)
  from units u where public.is_owner_acc() and public.is_unit_owner(u.id::text) order by coalesce(u.created_at, u.posted_at) desc
$$;
grant execute on function public.owner_units() to authenticated;
drop policy if exists "unit_photos_owner_insert" on storage.objects;
create policy "unit_photos_owner_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'unit-photos' and (storage.foldername(name))[1] = 'u'
              and public.is_unit_owner((storage.foldername(name))[2]));
select 'ok 54' as ket_qua;

-- =====================================================================
-- 55. (13/12/2026, anh dặn) Gộp Chủ nhà + Khách hàng thành 1 loại tài khoản "Khách / Chủ nhà" (kind 'khach'):
--     vừa xem căn Giá tốt / lưu căn / để nhu cầu, vừa gửi căn lên Giỏ hàng.
-- =====================================================================
update public.profiles set kind = 'khach' where kind = 'chunha';
create or replace function public.is_owner_acc() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'approved' and kind in ('khach','chunha'))
$$;
create or replace function public.own_units() returns setof uuid
language sql stable security definer set search_path = public as $$
  select u.id from units u
  where public.is_approved()
    and (u.holder_id is null or exists (select 1 from profiles h where h.id = u.holder_id and (h.role = 'admin' or h.kind in ('nhanvien','chunha','khach'))))
    and not exists (select 1 from unit_private pv where pv.unit_id = u.id
                    and coalesce(nullif(trim(pv.poster_name),''), nullif(trim(pv.poster_phone),''), nullif(trim(pv.holder),'')) is not null)
$$;
select 'ok 55' as ket_qua;

-- =====================================================================
-- 56. (13/12/2026, anh duyệt) Giá tốt: từng phân khu + loại căn + bán/thuê + mức nội thất,
--     so giá/m² CÓ TÍNH view + hướng (view đẹp/hướng mát được cộng điểm), mỗi nhóm lấy đủ 3 căn (bỏ giới hạn 30%).
-- =====================================================================
create or replace function public.view_dir_bonus(p_view text, p_dir text) returns numeric
language sql immutable as $$
  select (case when lower(coalesce(p_view,'')) ~ '(công viên|cv|hồ bơi|bể bơi|sông|nội khu|hồ |hồ$|biệt thự|landmark|thoáng)' then 0.04 else 0 end)
       + (case when p_dir in ('Đông Nam','Nam','Đông') then 0.03 when p_dir in ('Đông Bắc','Bắc') then 0.015 else 0 end)
$$;
create or replace function public.recompute_tiers() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  perform set_config('q9.auto', '1', true);
  with b as (
    select u.*, public.furnish_level(u.furnish) as fl, public.unit_stale(u.deal, 'tot', u.checked_at, u.posted_at) as stale_tot,
           (u.price / u.area) * (1 - public.view_dir_bonus(u.view, u.dir)) as score
    from units u where u.status not in ('sold','rented') and u.area > 0
  ), g as (
    select zone, type, deal, fl, count(*) as n, percentile_cont(0.5) within group (order by price / area) as med from b group by zone, type, deal, fl
  ), gb as (
    select zone, type, deal, percentile_cont(0.5) within group (order by price / area) as bmed from b group by zone, type, deal
  ), mk as (
    select zone, type, deal, public.furnish_level(furnish) as fl, percentile_cont(0.5) within group (order by price / area) as mark
    from units u where status in ('sold','rented') and area > 0
      and coalesce((select max(a.at) from activity_log a where a.unit_code = u.code and a.action in ('ban','thue')), u.updated_at) > now() - interval '60 days'
    group by 1, 2, 3, 4
  ), c as (
    select b.*, b.price / b.area as ppm, g.med, g.n, gb.bmed, mk.mark,
           (mk.mark is not null and b.score > mk.mark) or (g.n < 4 and b.score > gb.bmed) as notgood
    from b join g using (zone, type, deal, fl) join gb using (zone, type, deal) left join mk using (zone, type, deal, fl)
  ), r as (
    select c.id, c.ppm, c.med, c.notgood, 3 as lim,
           row_number() over (partition by c.zone, c.type, c.deal, c.fl order by c.score, c.posted_at) as rn,
           case when c.stale_tot or c.notgood then null else row_number() over (partition by c.zone, c.type, c.deal, c.fl, (c.stale_tot or c.notgood) order by c.score, c.posted_at) end as rn_fresh
    from c
  )
  update units u set
    tier = case when r.rn <= r.lim and not r.notgood then 'tot' when r.ppm <= r.med * 1.1 then 'thitruong' else 'cao' end,
    hot  = coalesce(r.rn_fresh <= r.lim, false)
  from r where u.id = r.id;
  update units set hot = false where status in ('sold','rented') and hot;
end $$;
select 'ok 56' as ket_qua;

-- =====================================================================
-- 57. (13/12/2026 11h, anh chốt) Giá tốt = 3–5 căn rẻ nhất (giá/m²) trong giỏ, theo TỪNG PHÂN KHU + TỪNG LOẠI CĂN, bán và thuê riêng.
--     Căn hướng mát Đông Nam / Đông Bắc / Đông được cao hơn 2% vẫn tính Giá tốt. Bỏ cộng điểm view.
--     Số căn mỗi nhóm: ≥12 căn → 5, ≥6 → 4, ≥3 → 3, ít hơn → 1. Vẫn không cao hơn mốc căn đã chốt 60 ngày.
-- =====================================================================
create or replace function public.view_dir_bonus(p_view text, p_dir text) returns numeric
language sql immutable as $$
  select case when p_dir in ('Đông Nam','Đông Bắc','Đông') then 0.02 else 0 end::numeric
$$;
create or replace function public.recompute_tiers() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_edit_units() then raise exception 'Không có quyền cập nhật giỏ hàng'; end if;
  perform set_config('q9.auto', '1', true);
  with b as (
    select u.*, public.unit_stale(u.deal, 'tot', u.checked_at, u.posted_at) as stale_tot,
           (u.price / u.area) / (1 + public.view_dir_bonus(u.view, u.dir)) as score
    from units u where u.status not in ('sold','rented') and u.area > 0
  ), g as (
    select zone, type, deal, count(*) as n, percentile_cont(0.5) within group (order by price / area) as med from b group by zone, type, deal
  ), mk as (
    select zone, type, deal, percentile_cont(0.5) within group (order by price / area) as mark
    from units u where status in ('sold','rented') and area > 0
      and coalesce((select max(a.at) from activity_log a where a.unit_code = u.code and a.action in ('ban','thue')), u.updated_at) > now() - interval '60 days'
    group by 1, 2, 3
  ), c as (
    select b.*, b.price / b.area as ppm, g.med, g.n,
           (mk.mark is not null and b.score > mk.mark) as notgood,
           case when g.n >= 12 then 5 when g.n >= 6 then 4 when g.n >= 3 then 3 else 1 end as lim
    from b join g using (zone, type, deal) left join mk using (zone, type, deal)
  ), r as (
    select c.id, c.ppm, c.med, c.notgood, c.lim,
           row_number() over (partition by c.zone, c.type, c.deal order by c.score, c.posted_at) as rn,
           case when c.stale_tot or c.notgood then null else row_number() over (partition by c.zone, c.type, c.deal, (c.stale_tot or c.notgood) order by c.score, c.posted_at) end as rn_fresh
    from c
  )
  update units u set
    tier = case when r.rn <= r.lim and not r.notgood then 'tot' when r.ppm <= r.med * 1.1 then 'thitruong' else 'cao' end,
    hot  = coalesce(r.rn_fresh <= r.lim, false)
  from r where u.id = r.id;
  update units set hot = false where status in ('sold','rented') and hot;
end $$;
select 'ok 57' as ket_qua;

-- =====================================================================
-- 58. (13/12/2026, anh dặn) Mỗi căn có MÃ TIN riêng (MT + số, VD MT245) để CTV / khách / chủ hỏi
--     mà không cần mã căn thật. Số không đổi, không lộ mã căn. Tìm "MT245" ra đúng căn.
-- =====================================================================
alter table public.units add column if not exists ref bigserial;
create unique index if not exists units_ref_key on public.units(ref);
create or replace function public.units_for_ctv() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(u) - 'updated_by' || jsonb_build_object('code', 'Toà ' || u.tower || ' · MT' || u.ref)
  from units u where public.is_approved() and (not u.pending or u.holder_id = auth.uid()) order by u.price
$$;
do $$ declare src text; begin
  src := pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure);
  if position('''ref''' in src) = 0 then
    src := replace(src, '''code'', case when showc then u.code end,', '''ref'', ''MT'' || u.ref, ''code'', case when showc then u.code end,');
    src := replace(src, 'jsonb_build_object(''id'', s.id,', 'jsonb_build_object(''id'', s.id, ''ref'', ''MT'' || s.ref,');
    execute src;
  end if;
  src := pg_get_functiondef('public.public_hot_units(int)'::regprocedure);
  if position('''ref''' in src) = 0 then
    src := replace(src, 'jsonb_build_object(''id'', u.id,', 'jsonb_build_object(''id'', u.id, ''ref'', ''MT'' || u.ref,');
    execute src;
  end if;
end $$;
select 'ok 58' as ket_qua;

-- =====================================================================
-- 59. (13/12/2026, anh dặn) Khách để lại nhu cầu: khai thác thêm.
--     Thuê: loại căn, nội thất, phân khu, thời gian ở, tài chính, ghi chú.
--     Mua:  loại căn, phân khu, tài chính, view / hướng / tầng, có vay không, ghi chú.
-- =====================================================================
alter table public.client_needs add column if not exists furnish text;   -- trong / coban / full
alter table public.client_needs add column if not exists stay text;      -- thời gian ở (thuê)
alter table public.client_needs add column if not exists dir text;       -- hướng (mua)
alter table public.client_needs add column if not exists view text;      -- view (mua)
alter table public.client_needs add column if not exists floor_pref text; -- tầng thấp / trung / cao (mua)
alter table public.client_needs add column if not exists loan text;      -- có vay / không vay (mua)
create or replace function public.client_need_set(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare t text; th boolean := p->>'deal' = 'thue';
begin
  if not public.is_approved() then raise exception 'Không có quyền'; end if;
  insert into client_needs(user_id, deal, type, zone, max_price, note, furnish, stay, dir, view, floor_pref, loan, seen_at, updated_at)
  values (auth.uid(), nullif(p->>'deal',''), nullif(p->>'type',''), nullif(p->>'zone',''), nullif(p->>'max_price','')::numeric, nullif(left(p->>'note',300),''),
          nullif(p->>'furnish',''), nullif(left(p->>'stay',60),''), nullif(p->>'dir',''), nullif(left(p->>'view',60),''), nullif(p->>'floor_pref',''), nullif(p->>'loan',''), now(), now())
  on conflict (user_id) do update set deal = excluded.deal, type = excluded.type, zone = excluded.zone, max_price = excluded.max_price, note = excluded.note,
    furnish = excluded.furnish, stay = excluded.stay, dir = excluded.dir, view = excluded.view, floor_pref = excluded.floor_pref, loan = excluded.loan, updated_at = now();
  t := concat_ws(' · ',
        concat_ws(' ', case p->>'deal' when 'thue' then 'Thuê' when 'ban' then 'Mua' end, nullif(p->>'type',''), nullif(p->>'zone_name','')),
        case when th then case p->>'furnish' when 'full' then 'Full nội thất' when 'coban' then 'Nội thất cơ bản' when 'trong' then 'Nhà trống' end end,
        case when th and nullif(p->>'stay','') is not null then 'ở ' || (p->>'stay') end,
        case when nullif(p->>'max_price','') is not null then 'tài chính ' || (p->>'max_price') || case when th then ' tr/tháng' else ' tỷ' end end,
        case when not th and nullif(p->>'dir','') is not null then 'hướng ' || (p->>'dir') end,
        case when not th and nullif(p->>'view','') is not null then 'view ' || (p->>'view') end,
        case when not th then case p->>'floor_pref' when 'thap' then 'tầng thấp' when 'trung' then 'tầng trung' when 'cao' then 'tầng cao' end end,
        case when not th then case p->>'loan' when 'co' then 'CÓ vay' when 'khong' then 'không vay' end end,
        nullif(p->>'note',''));
  perform public.lead_touch('khach', t, 'Web – khách để lại nhu cầu', 'Khách để lại nhu cầu trên web: ' || t);
end $$;
grant execute on function public.client_need_set(jsonb) to authenticated;
select 'ok 59' as ket_qua;

-- =====================================================================
-- 60. (13/12/2026, anh dặn) Nhu cầu khách thêm SĐT + SĐT có dùng Zalo không (thuê và mua). Sổ Khách ghi theo SĐT khách điền.
--     Thuê: loại căn, nội thất, phân khu, thời gian ở, tài chính, ghi chú.
--     Mua:  loại căn, phân khu, tài chính, view / hướng / tầng, có vay không, ghi chú.
-- =====================================================================
alter table public.client_needs add column if not exists phone text;
alter table public.client_needs add column if not exists zalo text;      -- co / khong
create or replace function public.client_need_set(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare t text; th boolean := p->>'deal' = 'thue'; me profiles%rowtype; ph text; lid uuid;
begin
  if not public.is_approved() then raise exception 'Không có quyền'; end if;
  insert into client_needs(user_id, deal, type, zone, max_price, note, furnish, stay, dir, view, floor_pref, loan, phone, zalo, seen_at, updated_at)
  values (auth.uid(), nullif(p->>'deal',''), nullif(p->>'type',''), nullif(p->>'zone',''), nullif(p->>'max_price','')::numeric, nullif(left(p->>'note',300),''),
          nullif(p->>'furnish',''), nullif(left(p->>'stay',60),''), nullif(p->>'dir',''), nullif(left(p->>'view',60),''), nullif(p->>'floor_pref',''), nullif(p->>'loan',''), nullif(left(p->>'phone',20),''), nullif(p->>'zalo',''), now(), now())
  on conflict (user_id) do update set deal = excluded.deal, type = excluded.type, zone = excluded.zone, max_price = excluded.max_price, note = excluded.note,
    furnish = excluded.furnish, stay = excluded.stay, dir = excluded.dir, view = excluded.view, floor_pref = excluded.floor_pref, loan = excluded.loan, phone = excluded.phone, zalo = excluded.zalo, updated_at = now();
  t := concat_ws(' · ',
        concat_ws(' ', case p->>'deal' when 'thue' then 'Thuê' when 'ban' then 'Mua' end, nullif(p->>'type',''), nullif(p->>'zone_name','')),
        case when th then case p->>'furnish' when 'full' then 'Full nội thất' when 'coban' then 'Nội thất cơ bản' when 'trong' then 'Nhà trống' end end,
        case when th and nullif(p->>'stay','') is not null then 'ở ' || (p->>'stay') end,
        case when nullif(p->>'max_price','') is not null then 'tài chính ' || (p->>'max_price') || case when th then ' tr/tháng' else ' tỷ' end end,
        case when not th and nullif(p->>'dir','') is not null then 'hướng ' || (p->>'dir') end,
        case when not th and nullif(p->>'view','') is not null then 'view ' || (p->>'view') end,
        case when not th then case p->>'floor_pref' when 'thap' then 'tầng thấp' when 'trung' then 'tầng trung' when 'cao' then 'tầng cao' end end,
        case when not th then case p->>'loan' when 'co' then 'CÓ vay' when 'khong' then 'không vay' end end,
        nullif(p->>'note',''),
        case when nullif(p->>'phone','') is not null then 'SĐT ' || (p->>'phone') || case p->>'zalo' when 'co' then ' (có Zalo)' when 'khong' then ' (KHÔNG dùng Zalo)' else '' end end);
  select * into me from profiles where id = auth.uid();
  ph := coalesce(nullif(trim(p->>'phone'),''), me.phone);
  if ph is null or length(public.norm_phone(ph)) < 9 then return; end if;
  select id into lid from leads where public.norm_phone(phone) = public.norm_phone(ph) limit 1;
  if lid is null and me.phone is not null then select id into lid from leads where public.norm_phone(phone) = public.norm_phone(me.phone) limit 1; end if;
  if lid is null then
    insert into leads(phone, name, who, dept, source, need, status) values (ph, me.full_name, 'khach', 'zalo', 'Web – khách để lại nhu cầu', t, 'moi') returning id into lid;
  else
    update leads set phone = ph, need = t, name = coalesce(name, me.full_name), status = case when status in ('khong_nhu_cau','da_chot') then 'moi' else status end where id = lid;
  end if;
  insert into lead_msgs(lead_id, dir, channel, body) values (lid, 'in', 'web', left('Khách để lại nhu cầu trên web: ' || t, 2000));
end $$;
grant execute on function public.client_need_set(jsonb) to authenticated;
select 'ok 60' as ket_qua;

-- =====================================================================
-- 61. (13/12/2026, anh dặn) Nhu cầu khách: chỉ HỎI, khách TỰ GHI (chữ tự do); thời gian = thời gian bắt đầu ở. Ghi nguyên văn vào sổ Khách.
-- =====================================================================
alter table public.client_needs add column if not exists max_text text;
create or replace function public.client_need_set(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare t text; th boolean := p->>'deal' = 'thue'; me profiles%rowtype; ph text; lid uuid;
begin
  if not public.is_approved() then raise exception 'Không có quyền'; end if;
  insert into client_needs(user_id, deal, type, zone, max_price, note, furnish, stay, dir, view, floor_pref, loan, phone, zalo, max_text, seen_at, updated_at)
  values (auth.uid(), nullif(p->>'deal',''), nullif(left(p->>'type',60),''), nullif(left(p->>'zone',60),''), nullif(p->>'max_price','')::numeric, nullif(left(p->>'note',300),''),
          nullif(left(p->>'furnish',60),''), nullif(left(p->>'stay',60),''), nullif(left(p->>'dir',40),''), nullif(left(p->>'view',60),''), nullif(left(p->>'floor_pref',40),''), nullif(left(p->>'loan',60),''), nullif(left(p->>'phone',20),''), nullif(left(p->>'zalo',40),''), nullif(left(p->>'max_text',40),''), now(), now())
  on conflict (user_id) do update set deal = excluded.deal, type = excluded.type, zone = excluded.zone, max_price = excluded.max_price, note = excluded.note,
    furnish = excluded.furnish, stay = excluded.stay, dir = excluded.dir, view = excluded.view, floor_pref = excluded.floor_pref, loan = excluded.loan, phone = excluded.phone, zalo = excluded.zalo, max_text = excluded.max_text, updated_at = now();
  t := concat_ws(' · ',
        concat_ws(' ', case p->>'deal' when 'thue' then 'Thuê' when 'ban' then 'Mua' end, nullif(p->>'type',''), nullif(p->>'zone_name','')),
        case when coalesce(nullif(p->>'max_text',''), nullif(p->>'max_price','')) is not null then 'tài chính ' || coalesce(nullif(p->>'max_text',''), (p->>'max_price') || case when th then ' tr/tháng' else ' tỷ' end) end,
        case when th and nullif(p->>'furnish','') is not null then 'nội thất ' || (p->>'furnish') end,
        case when th and nullif(p->>'stay','') is not null then 'bắt đầu ở ' || (p->>'stay') end,
        case when not th and nullif(p->>'dir','') is not null then 'hướng ' || (p->>'dir') end,
        case when not th and nullif(p->>'floor_pref','') is not null then 'tầng ' || regexp_replace(p->>'floor_pref', '^[Tt]ầng\s*', '') end,
        case when not th and nullif(p->>'view','') is not null then 'view ' || (p->>'view') end,
        case when not th and nullif(p->>'loan','') is not null then 'vay: ' || (p->>'loan') end,
        nullif(p->>'note',''),
        case when nullif(p->>'phone','') is not null then 'SĐT ' || (p->>'phone') || case when nullif(p->>'zalo','') is not null then ' (Zalo: ' || (p->>'zalo') || ')' else '' end end);
  select * into me from profiles where id = auth.uid();
  ph := coalesce(nullif(trim(p->>'phone'),''), me.phone);
  if ph is null or length(public.norm_phone(ph)) < 9 then return; end if;
  select id into lid from leads where public.norm_phone(phone) = public.norm_phone(ph) limit 1;
  if lid is null and me.phone is not null then select id into lid from leads where public.norm_phone(phone) = public.norm_phone(me.phone) limit 1; end if;
  if lid is null then
    insert into leads(phone, name, who, dept, source, need, status) values (ph, me.full_name, 'khach', 'zalo', 'Web – khách để lại nhu cầu', t, 'moi') returning id into lid;
  else
    update leads set phone = ph, need = t, name = coalesce(name, me.full_name), status = case when status in ('khong_nhu_cau','da_chot') then 'moi' else status end where id = lid;
  end if;
  insert into lead_msgs(lead_id, dir, channel, body) values (lid, 'in', 'web', left('Khách để lại nhu cầu trên web: ' || t, 2000));
end $$;
grant execute on function public.client_need_set(jsonb) to authenticated;
select 'ok 61' as ket_qua;
-- =====================================================================
-- 62. (13/12/2026, anh dặn) Khách/Chủ gửi căn theo form khai thác của anh:
--     Bán: mã, loại, DT, phân khu, hướng, view, nội thất, xem nhà, pháp lý, vay, hiện trạng, giá (bao thuế phí? bao sổ?), phí (mặc định 2%).
--     Thuê: mã, loại, DT, nguồn hàng, phân khu, hướng, view, nội thất, PASS thẻ, cọc, ghi chú, giá, phí (HĐ 1 năm 1 tháng, >1 năm 1.5 tháng).
--     Phần khai thác (p.extra) chỉ Admin thấy (unit_private.note) + vào sổ Khách & chủ. PASS thẻ có → units.has_pass.
-- =====================================================================
create or replace function public.owner_submit_unit(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rid uuid; dup boolean := false; ex units%rowtype; me profiles%rowtype; q jsonb; cols text;
begin
  if not public.is_owner_acc() then raise exception 'Chỉ tài khoản Chủ nhà dùng được'; end if;
  select * into me from profiles where id = auth.uid();
  perform set_config('q9.auto', '1', true);   -- căn chủ nhà tự gửi: không bị chặn bởi luật người nắm
  q := jsonb_strip_nulls(jsonb_build_object('code', upper(trim(p->>'code')), 'zone', p->>'zone', 'tower', p->>'tower', 'floor', nullif(p->>'floor','')::int,
        'type', p->>'type', 'area', nullif(p->>'area','')::numeric, 'dir', nullif(p->>'dir',''), 'view', nullif(p->>'view',''), 'furnish', nullif(p->>'furnish',''),
        'deal', case when p->>'deal' = 'thue' then 'thue' else 'ban' end, 'price', nullif(p->>'price','')::numeric, 'has_pass', case when (p->>'has_pass')::boolean then true end,
        'status', 'ok', 'source', 'Chủ nhà gửi trên web', 'posted_at', now(), 'checked_at', now()));
  if coalesce(q->>'code','') = '' or q->>'zone' is null or q->>'tower' is null or q->>'type' is null or (q->>'area') is null or (q->>'price') is null then
    raise exception 'Thiếu thông tin căn (mã căn, phân khu, toà, loại, diện tích, giá)'; end if;
  select * into ex from units where code = q->>'code' and deal = q->>'deal' limit 1;
  if ex.id is not null and ex.status in ('ok','hold') then
    -- 13/12 anh dặn: căn đã có trên giỏ vẫn ưu tiên nhận chủ. Giá chủ thấp hơn thì cập nhật; giữ giá tốt nhất trên giỏ.
    if (q->>'price')::numeric < ex.price then update units set price = (q->>'price')::numeric, posted_at = now(), checked_at = now() where id = ex.id; end if;
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (ex.id, me.full_name, me.phone, left(p->>'extra', 1500))
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone,
        note = left(concat_ws(E'\n', nullif(unit_private.note,''), 'Chủ gửi trên web: ' || nullif(p->>'extra','')), 3000);
    rid := ex.id; dup := true;
  else
    perform set_config('q9.force_price', '1', true);
    select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
      where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
    if ex.id is not null then
      execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)), holder_id = $3 where id = $2', cols, cols) using q, ex.id, auth.uid();
      rid := ex.id;
    else
      execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
      update units set holder_id = auth.uid(), created_at = coalesce(created_at, now()) where id = rid;
    end if;
    perform set_config('q9.force_price', '', true);
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (rid, me.full_name, me.phone, left('Chủ nhà tự gửi trên web' || coalesce(E'\n' || nullif(p->>'extra',''), ''), 3000))
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone, note = excluded.note;
  end if;
  perform public.lead_touch('chu', format('Gửi căn %s %s %s%s', q->>'code', case when q->>'deal'='thue' then 'cho thuê' else 'bán' end, q->>'price', case when dup then ' (căn đã có trên giỏ, chủ tự gửi lại)' else '' end), 'Chủ nhà gửi trên web',
    format('Chủ nhà gửi căn %s · %s · %s m² · giá %s%s', q->>'code', q->>'type', q->>'area', q->>'price', coalesce(E'\n' || nullif(p->>'extra',''), '')));
  perform set_config('q9.sys', '1', true); perform public.recompute_tiers(); perform set_config('q9.sys', '', true);
  return jsonb_build_object('id', rid, 'dup', dup);
end $$;
grant execute on function public.owner_submit_unit(jsonb) to authenticated;
-- =====================================================================
-- 63. (13/12/2026 12h41, anh dặn) Khách/Chủ gửi căn có ô SĐT (bắt buộc, sẵn SĐT tài khoản) + có dùng Zalo không.
--     SĐT này ghi vào chủ nhà của căn (unit_private.owner_phone) và sổ Khách & chủ theo SĐT đó.
-- =====================================================================
create or replace function public.lead_touch(p_who text, p_need text, p_source text, p_note text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me profiles%rowtype; lid uuid; ph text;
begin
  select * into me from profiles where id = auth.uid();
  ph := coalesce(nullif(trim(p_phone),''), me.phone);
  if ph is null or length(public.norm_phone(ph)) < 9 then return null; end if;
  select id into lid from leads where public.norm_phone(phone) = public.norm_phone(ph) limit 1;
  if lid is null and me.phone is not null then select id into lid from leads where public.norm_phone(phone) = public.norm_phone(me.phone) limit 1; end if;
  if lid is null then
    insert into leads(phone, name, who, dept, source, need, status) values (ph, me.full_name, p_who, 'zalo', p_source, p_need, 'moi') returning id into lid;
  else
    update leads set phone = ph, need = coalesce(nullif(p_need,''), need), name = coalesce(name, me.full_name), status = case when status in ('khong_nhu_cau','da_chot') then 'moi' else status end where id = lid;
  end if;
  insert into lead_msgs(lead_id, dir, channel, body) values (lid, 'in', 'web', left(p_note, 2000));
  return lid;
end $$;
revoke execute on function public.lead_touch(text, text, text, text, text) from public, anon, authenticated;
create or replace function public.owner_submit_unit(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ph text; zl text; rid uuid; dup boolean := false; ex units%rowtype; me profiles%rowtype; q jsonb; cols text;
begin
  if not public.is_owner_acc() then raise exception 'Chỉ tài khoản Chủ nhà dùng được'; end if;
  select * into me from profiles where id = auth.uid();
  ph := coalesce(nullif(trim(p->>'phone'),''), me.phone);
  if ph is null or length(public.norm_phone(ph)) < 9 then raise exception 'Thiếu SĐT liên hệ'; end if;
  zl := case p->>'zalo' when 'co' then ' (có Zalo)' when 'khong' then ' (KHÔNG dùng Zalo)' else '' end;
  p := p || jsonb_build_object('extra', concat_ws(E'\n', 'SĐT liên hệ: ' || ph || zl, nullif(p->>'extra','')));
  perform set_config('q9.auto', '1', true);   -- căn chủ nhà tự gửi: không bị chặn bởi luật người nắm
  q := jsonb_strip_nulls(jsonb_build_object('code', upper(trim(p->>'code')), 'zone', p->>'zone', 'tower', p->>'tower', 'floor', nullif(p->>'floor','')::int,
        'type', p->>'type', 'area', nullif(p->>'area','')::numeric, 'dir', nullif(p->>'dir',''), 'view', nullif(p->>'view',''), 'furnish', nullif(p->>'furnish',''),
        'deal', case when p->>'deal' = 'thue' then 'thue' else 'ban' end, 'price', nullif(p->>'price','')::numeric, 'has_pass', case when (p->>'has_pass')::boolean then true end,
        'status', 'ok', 'source', 'Chủ nhà gửi trên web', 'posted_at', now(), 'checked_at', now()));
  if coalesce(q->>'code','') = '' or q->>'zone' is null or q->>'tower' is null or q->>'type' is null or (q->>'area') is null or (q->>'price') is null then
    raise exception 'Thiếu thông tin căn (mã căn, phân khu, toà, loại, diện tích, giá)'; end if;
  select * into ex from units where code = q->>'code' and deal = q->>'deal' limit 1;
  if ex.id is not null and ex.status in ('ok','hold') then
    -- 13/12 anh dặn: căn đã có trên giỏ vẫn ưu tiên nhận chủ. Giá chủ thấp hơn thì cập nhật; giữ giá tốt nhất trên giỏ.
    if (q->>'price')::numeric < ex.price then update units set price = (q->>'price')::numeric, posted_at = now(), checked_at = now() where id = ex.id; end if;
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (ex.id, me.full_name, ph, left(p->>'extra', 1500))
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone,
        note = left(concat_ws(E'\n', nullif(unit_private.note,''), 'Chủ gửi trên web: ' || nullif(p->>'extra','')), 3000);
    rid := ex.id; dup := true;
  else
    perform set_config('q9.force_price', '1', true);
    select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
      where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
    if ex.id is not null then
      execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)), holder_id = $3 where id = $2', cols, cols) using q, ex.id, auth.uid();
      rid := ex.id;
    else
      execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
      update units set holder_id = auth.uid(), created_at = coalesce(created_at, now()) where id = rid;
    end if;
    perform set_config('q9.force_price', '', true);
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (rid, me.full_name, ph, left('Chủ nhà tự gửi trên web' || coalesce(E'\n' || nullif(p->>'extra',''), ''), 3000))
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone, note = excluded.note;
  end if;
  perform public.lead_touch('chu', format('Gửi căn %s %s %s%s', q->>'code', case when q->>'deal'='thue' then 'cho thuê' else 'bán' end, q->>'price', case when dup then ' (căn đã có trên giỏ, chủ tự gửi lại)' else '' end), 'Chủ nhà gửi trên web',
    format('Chủ nhà gửi căn %s · %s · %s m² · giá %s%s', q->>'code', q->>'type', q->>'area', q->>'price', coalesce(E'\n' || nullif(p->>'extra',''), '')), ph);
  perform set_config('q9.sys', '1', true); perform public.recompute_tiers(); perform set_config('q9.sys', '', true);
  return jsonb_build_object('id', rid, 'dup', dup);
end $$;
grant execute on function public.owner_submit_unit(jsonb) to authenticated;
-- =====================================================================
-- 64. (13/12/2026 16h15, anh dặn) Phần KHAI THÁC căn (xem nhà, pháp lý, vay, hiện trạng, bao thuế phí, bao sổ, cọc, PASS, ghi chú)
--     là thông tin chung, MỌI tài khoản + khách + trang xem căn đều thấy: cột units.details.
--     Vẫn hạn chế: thông tin chủ/khách (SĐT, tên) và mã căn theo luật cũ; Phí ở unit_private.note (Admin + người nhập).
-- =====================================================================
alter table public.units add column if not exists details text;
create or replace function public.owner_submit_unit(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ph text; zl text; rid uuid; dup boolean := false; ex units%rowtype; me profiles%rowtype; q jsonb; cols text;
begin
  if not public.is_owner_acc() then raise exception 'Chỉ tài khoản Chủ nhà dùng được'; end if;
  select * into me from profiles where id = auth.uid();
  ph := coalesce(nullif(trim(p->>'phone'),''), me.phone);
  if ph is null or length(public.norm_phone(ph)) < 9 then raise exception 'Thiếu SĐT liên hệ'; end if;
  zl := case p->>'zalo' when 'co' then ' (có Zalo)' when 'khong' then ' (KHÔNG dùng Zalo)' else '' end;
  p := p || jsonb_build_object('extra', concat_ws(E'\n', 'SĐT liên hệ: ' || ph || zl, nullif(p->>'extra','')));
  perform set_config('q9.auto', '1', true);   -- căn chủ nhà tự gửi: không bị chặn bởi luật người nắm
  q := jsonb_strip_nulls(jsonb_build_object('code', upper(trim(p->>'code')), 'zone', p->>'zone', 'tower', p->>'tower', 'floor', nullif(p->>'floor','')::int,
        'type', p->>'type', 'area', nullif(p->>'area','')::numeric, 'dir', nullif(p->>'dir',''), 'view', nullif(p->>'view',''), 'furnish', nullif(p->>'furnish',''),
        'deal', case when p->>'deal' = 'thue' then 'thue' else 'ban' end, 'price', nullif(p->>'price','')::numeric, 'has_pass', case when (p->>'has_pass')::boolean then true end, 'details', nullif(left(p->>'details',1500),''),
        'status', 'ok', 'source', 'Chủ nhà gửi trên web', 'posted_at', now(), 'checked_at', now()));
  if coalesce(q->>'code','') = '' or q->>'zone' is null or q->>'tower' is null or q->>'type' is null or (q->>'area') is null or (q->>'price') is null then
    raise exception 'Thiếu thông tin căn (mã căn, phân khu, toà, loại, diện tích, giá)'; end if;
  select * into ex from units where code = q->>'code' and deal = q->>'deal' limit 1;
  if ex.id is not null and ex.status in ('ok','hold') then
    -- 13/12 anh dặn: căn đã có trên giỏ vẫn ưu tiên nhận chủ. Giá chủ thấp hơn thì cập nhật; giữ giá tốt nhất trên giỏ.
    if (q->>'price')::numeric < ex.price then update units set price = (q->>'price')::numeric, posted_at = now(), checked_at = now() where id = ex.id; end if;
    if nullif(p->>'details','') is not null then update units set details = left(p->>'details',1500) where id = ex.id; end if;
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (ex.id, me.full_name, ph, left(p->>'extra', 1500))
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone,
        note = left(concat_ws(E'\n', nullif(unit_private.note,''), 'Chủ gửi trên web: ' || nullif(p->>'extra','')), 3000);
    rid := ex.id; dup := true;
  else
    perform set_config('q9.force_price', '1', true);
    select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
      where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
    if ex.id is not null then
      execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)), holder_id = $3 where id = $2', cols, cols) using q, ex.id, auth.uid();
      rid := ex.id;
    else
      execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
      update units set holder_id = auth.uid(), created_at = coalesce(created_at, now()) where id = rid;
    end if;
    perform set_config('q9.force_price', '', true);
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (rid, me.full_name, ph, left('Chủ nhà tự gửi trên web' || coalesce(E'\n' || nullif(p->>'extra',''), ''), 3000))
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone, note = excluded.note;
  end if;
  perform public.lead_touch('chu', format('Gửi căn %s %s %s%s', q->>'code', case when q->>'deal'='thue' then 'cho thuê' else 'bán' end, q->>'price', case when dup then ' (căn đã có trên giỏ, chủ tự gửi lại)' else '' end), 'Chủ nhà gửi trên web',
    format('Chủ nhà gửi căn %s · %s · %s m² · giá %s%s', q->>'code', q->>'type', q->>'area', q->>'price', coalesce(E'\n' || nullif(p->>'extra',''), '')), ph);
  perform set_config('q9.sys', '1', true); perform public.recompute_tiers(); perform set_config('q9.sys', '', true);
  return jsonb_build_object('id', rid, 'dup', dup);
end $$;
grant execute on function public.owner_submit_unit(jsonb) to authenticated;

do $$ declare src text; begin
  src := pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure);
  if position('''details''' in src) = 0 then
    src := replace(src, '''has_pass'', u.has_pass,', '''has_pass'', u.has_pass, ''details'', u.details,');
    execute src;
  end if;
end $$;
select 'ok 64' || case when position('details' in pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure)) > 0 then ' pu' else ' NO-pu' end;
-- =====================================================================
-- 65. (13/12/2026 16h40, anh chốt quyền xem) Phí nằm trong phần khai thác (units.details): Admin, Sales, CTV, nhân viên xem được;
--     Khách/Chủ và trang công khai KHÔNG thấy dòng Phí. Thông tin liên hệ vẫn chỉ Admin; mã căn ẩn với CTV/khách như cũ.
-- =====================================================================
create or replace function public.units_for_ctv() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(u) - 'updated_by' || jsonb_build_object('code', 'Toà ' || u.tower || ' · MT' || u.ref,
    'details', case when public.is_owner_acc() then nullif(trim(both E'\n' from regexp_replace(coalesce(u.details,''), '(^|\n)Phí:[^\n]*', '', 'g')), '') else u.details end)
  from units u where public.is_approved() and (not u.pending or u.holder_id = auth.uid()) order by u.price
$$;
do $$ declare src text; begin
  src := pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure);
  if position('regexp_replace(coalesce(u.details' in src) = 0 then
    src := replace(src, '''details'', u.details,', '''details'', nullif(trim(both E''\n'' from regexp_replace(coalesce(u.details,''''), ''(^|\n)Phí:[^\n]*'', '''', ''g'')), ''''),');
    execute src;
  end if;
end $$;
select 'ok 65' || case when position('regexp_replace(coalesce(u.details' in pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure)) > 0 then ' pu' else ' NO-pu' end;

-- ============ 66. Hỏi lại còn/hết theo ngày mới + báo cáo tuần (anh chốt 13/12/2026 22h25) ============
-- Giá tốt: thuê 5 ngày, bán 10 · Giá thị trường: thuê 10, bán 20 · Giá cao: thuê 15, bán 30
create or replace function public.unit_due_days(p_deal text, p_tier text) returns int language sql immutable as $$
  select case coalesce(p_tier,'tot') when 'tot' then case when p_deal='thue' then 5 else 10 end
                                     when 'thitruong' then case when p_deal='thue' then 10 else 20 end
                                     else case when p_deal='thue' then 15 else 30 end end
$$;
create or replace function public.unit_stale(p_deal text, p_tier text, p_checked timestamptz, p_posted timestamptz)
returns boolean language sql stable as $$
  select coalesce(p_checked, p_posted) < now() - make_interval(days => public.unit_due_days(p_deal, p_tier))
$$;
-- Báo cáo tuần cho Admin (mục ☰ Báo cáo tuần)
create or replace function public.week_report(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days,7), 60))); r jsonb;
begin
  if not public.is_admin() then raise exception 'Chỉ Admin xem báo cáo'; end if;
  select jsonb_build_object(
    'days', greatest(1, least(coalesce(p_days,7), 60)),
    'units_new', (select jsonb_build_object('all', count(*), 'thue', count(*) filter (where deal='thue'), 'ban', count(*) filter (where deal='ban'),
                    'owner', count(*) filter (where exists (select 1 from profiles p where p.id = u.holder_id and p.kind in ('khach','chunha'))),
                    'pending', count(*) filter (where pending))
                  from units u where coalesce(created_at, posted_at) >= since),
    'units_gone', (select jsonb_build_object('sold', count(*) filter (where status='sold'), 'rented', count(*) filter (where status='rented'))
                  from units where status in ('sold','rented') and updated_at >= since),
    'stock', (select jsonb_build_object('ok', count(*) filter (where status='ok' and not pending), 'hold', count(*) filter (where status='hold'),
                    'hot', count(*) filter (where status='ok' and hot and not pending),
                    'due', count(*) filter (where status in ('ok','hold') and not pending and public.unit_stale(deal, tier, checked_at, posted_at)),
                    'checked', count(*) filter (where checked_at >= since))
                  from units),
    'leads', (select jsonb_build_object('all', count(*), 'khach', count(*) filter (where who='khach'), 'chu', count(*) filter (where who='chu'),
                    'hen', (select count(*) from leads where status='hen_xem'),
                    'chot', (select count(*) from leads where status='da_chot' and coalesce(contacted_at, created_at) >= since))
                  from leads where created_at >= since),
    'msgs', (select count(*) from lead_msgs where at >= since),
    'deals', (select jsonb_build_object('all', count(*), 'ok', count(*) filter (where status='ok'), 'cho', count(*) filter (where status='cho'))
                  from deals where created_at >= since),
    'accounts', (select jsonb_build_object('new', count(*) filter (where created_at >= since),
                    'active', count(*) filter (where last_seen >= since and role <> 'admin'),
                    'idle', count(*) filter (where status = 'approved' and coalesce(last_seen,'epoch'::timestamptz) < since and role <> 'admin' and kind <> 'nhanvien'))
                  from profiles),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object('d', to_char(dl, 'DD/MM'),
                    'units', (select count(*) from units where coalesce(created_at, posted_at) >= d and coalesce(created_at, posted_at) < d + interval '1 day'),
                    'leads', (select count(*) from leads where created_at >= d and created_at < d + interval '1 day')) order by d), '[]'::jsonb)
                  from generate_series(date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') - make_interval(days => least(coalesce(p_days,7), 60) - 1),
                                       date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh'), interval '1 day') g(dl),
                       lateral (select (dl at time zone 'Asia/Ho_Chi_Minh') as d) x),
    'top', (select coalesce(jsonb_agg(t order by (t->>'n')::int desc), '[]'::jsonb) from (
              select jsonb_build_object('name', coalesce(nullif(p.full_name,''), split_part(p.email,'@',1)), 'kind', p.kind,
                       'them', (select count(*) from units u where u.holder_id = p.id and coalesce(u.created_at, u.posted_at) >= since),
                       'n', count(a.*), 'days', count(distinct (a.at at time zone 'Asia/Ho_Chi_Minh')::date)) t
              from profiles p join activity_log a on a.user_id = p.id and a.at >= since
              where p.role <> 'admin' group by p.id order by count(a.*) desc limit 10) z)
  ) into r;
  return r;
end $$;
grant execute on function public.week_report(int) to authenticated;
select 'ok 66 ' || public.unit_due_days('thue','tot') || '/' || public.unit_due_days('ban','cao') as ket_qua;

-- ============ 67. (14/12/2026 12h, anh dặn) CTV + Khách/Chủ TUYỆT ĐỐI không thấy mã căn, tầng, liên hệ ============
-- Máy chủ chỉ gửi xuống những ô được xem; chữ tự do (khai thác, ghi chú, nội thất, view) được che mã căn, số tầng, SĐT.
create or replace function public.mask_unit_text(t text, c text) returns text language sql immutable as $$
  select case when t is null or t = '' then t else
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(t,
      '\m[A-Za-z]{1,3}[0-9]{0,2}([.\-/][0-9]{1,3}){2,3}\M', '***', 'g'),            -- mã căn dạng S10.05.05.04, A.20.13, GH6.13.12
      '\m[A-Za-z]{1,3}[0-9]{5,8}\M', '***', 'g'),                                     -- mã căn viết liền S2012403
      '([Tt][ẦầAa][Nn][Gg]|[Ll][ẦầAa][Uu]|[Ff]loor)\s*[0-9]{1,2}\M', '\1 **', 'g'),  -- tầng 12, lầu 5
      '(\+?84|\m0)[0-9][0-9 .]{7,12}[0-9]', '***', 'g'),                              -- số điện thoại
      case when coalesce(c,'') = '' then '\m\M_never_' else regexp_replace(c, '([.\\+*?\[^\]$(){}=!<>|:/-])', '\\\1', 'g') end, '***', 'gi')
  end
$$;
-- Ảnh được xem: bỏ ảnh nhạy cảm (public_photos) và ảnh có mã căn trong đường dẫn
create or replace function public.safe_photos(c text, p text[]) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x order by i), '{}') from unnest(public.public_photos(c, p)) with ordinality t(x, i)
  where coalesce(c,'') = '' or position(upper(replace(c,' ','')) in upper(x)) = 0
$$;
-- Danh sách căn cho CTV + Khách/Chủ: KHÔNG có mã căn, tầng, nguồn/nhóm Zalo, người nắm, giữ cho khách nào.
-- Khách/Chủ chỉ nhận căn Giá tốt (và căn của chính mình), không có dòng Phí, không có ghi chú.
create or replace function public.units_for_ctv() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', u.id, 'ref', u.ref, 'code', 'Toà ' || u.tower || ' · MT' || u.ref,
    'zone', u.zone, 'tower', u.tower, 'type', u.type, 'area', u.area, 'floor', null,
    'dir', public.mask_unit_text(u.dir, u.code), 'view', public.mask_unit_text(u.view, u.code), 'furnish', public.mask_unit_text(u.furnish, u.code),
    'price', u.price, 'status', u.status, 'deal', u.deal, 'tier', u.tier, 'hot', u.hot, 'has_pass', u.has_pass, 'pending', u.pending,
    'posted_at', u.posted_at, 'checked_at', u.checked_at, 'created_at', u.created_at, 'updated_at', u.updated_at, 'hold_until', u.hold_until,
    'photos', public.safe_photos(u.code, u.photos), 'source', null,
    'holder_id', case when u.holder_id = auth.uid() then u.holder_id end,
    'hold_note', case when u.holder_id = auth.uid() then u.hold_note end,
    'note', case when u.holder_id = auth.uid() then u.note when o.ow then null else public.mask_unit_text(u.note, u.code) end,
    'details', nullif(trim(both E'\n' from
       case when o.ow then regexp_replace(public.mask_unit_text(u.details, u.code), '(^|\n)Phí:[^\n]*', '', 'g') else public.mask_unit_text(u.details, u.code) end), ''))
  from units u, (select public.is_owner_acc() as ow) o
  where public.is_approved() and (not u.pending or u.holder_id = auth.uid()) and (not o.ow or u.hot or u.holder_id = auth.uid())
  order by u.price
$$;
grant execute on function public.units_for_ctv() to authenticated;
-- Trang xem căn (can.html): khi ẩn mã (CTV gửi, h=1) thì che luôn mã/tầng/SĐT trong khai thác và ảnh có mã căn
do $$ declare src text; begin
  src := pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure);
  if position('mask_unit_text' in src) = 0 then
    src := replace(src, 'coalesce(u.details,'''')', 'coalesce(case when showc then u.details else public.mask_unit_text(u.details, u.code) end,'''')');
    src := replace(src, '''photos'', public.public_photos(u.code, u.photos)', '''photos'', case when showc then public.public_photos(u.code, u.photos) else public.safe_photos(u.code, u.photos) end');
    src := replace(src, '(public.public_photos(s.code, s.photos))[1]', '(public.safe_photos(s.code, s.photos))[1]');
    src := replace(src, '''dir'', u.dir, ''view'', u.view, ''furnish'', u.furnish,', '''dir'', u.dir, ''view'', case when showc then u.view else public.mask_unit_text(u.view, u.code) end, ''furnish'', case when showc then u.furnish else public.mask_unit_text(u.furnish, u.code) end,');
    execute src;
  end if;
end $$;
-- Thông báo chung (mọi tài khoản đều thấy): luôn che mã căn / tầng / SĐT
create or replace function public.notices_mask() returns trigger language plpgsql as $$
begin new.body := public.mask_unit_text(new.body, null); return new; end $$;
drop trigger if exists notices_mask on public.notices;
create trigger notices_mask before insert or update of body on public.notices for each row execute function public.notices_mask();
update public.notices set body = body where body ~ '[0-9]';
select 'ok 67' || case when position('mask_unit_text' in pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure)) > 0 then ' pu' else ' NO-pu' end
  || ' ' || public.mask_unit_text('Căn S10.05.05.04 tầng 5, s2012403, gọi 0933 114 527', 'S10.05.05.04');

-- ============ 68. (15/12/2026, anh duyệt) BỘ NHỚ TRỢ LÝ WEB ============
-- Trợ lý (Edge Function ai-hoi) đọc bảng này mỗi lần trả lời. Admin dạy bằng "nhớ: …" hoặc trang ☰ Bộ nhớ trợ lý.
-- scope: all = mọi tài khoản · noibo = Admin/nhân viên/Sales/CTV (Khách/Chủ không thấy) · admin = chỉ Admin
create table if not exists public.ai_memory (
  id bigserial primary key,
  kind text not null default 'luat' check (kind in ('luat','du_an','mau','huong_dan')),
  scope text not null default 'noibo' check (scope in ('all','noibo','admin')),
  body text not null check (length(body) between 2 and 2000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.ai_memory enable row level security;
drop policy if exists ai_memory_read on public.ai_memory;
create policy ai_memory_read on public.ai_memory for select using (
  public.is_approved() and (scope = 'all' or public.is_admin() or (scope = 'noibo' and not public.is_owner_acc())));
drop policy if exists ai_memory_admin on public.ai_memory;
create policy ai_memory_admin on public.ai_memory for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.ai_memory to authenticated;
grant usage, select on sequence public.ai_memory_id_seq to authenticated;
create or replace function public.ai_mem_add(p_body text, p_kind text default 'luat', p_scope text default 'noibo') returns bigint
language plpgsql security definer set search_path = public as $$
declare nid bigint;
begin
  if not public.is_admin() then raise exception 'Chỉ Admin dạy trợ lý được'; end if;
  insert into ai_memory(body, kind, scope) values (trim(p_body), coalesce(nullif(p_kind,''),'luat'), coalesce(nullif(p_scope,''),'noibo')) returning id into nid;
  return nid;
end $$;
grant execute on function public.ai_mem_add(text, text, text) to authenticated;
-- Nội dung ban đầu (chỉ thêm 1 lần)
insert into public.ai_memory(kind, scope, body)
select k, s, b from (values
 ('du_an','all','Vinhomes Grand Park (TP Thủ Đức, Q9 cũ). Phân khu và toà: The Rainbow S1–S5 (17 toà, 25–35 tầng); The Origami S6–S10 (21 toà, 20–30 tầng); Glory Heights GH1,2,3,5,6 (24–39 tầng); The Beverly Solari BS7–BS16 (8 toà, 24–39 tầng); The Beverly BE1,2,3,5,6,7 (32–34 tầng, không có BE4); The Opus One OS1,2,3,5 (32–34 tầng); Masteri Centre Point block A,B,C,D,E1,E2 (30 tầng); LUMIÈRE Boulevard A Angelica, B Banyan, C Camellia, D1/D2 Daisy, E1/E2 Erica (28–30 tầng).'),
 ('du_an','noibo','Mã căn chuẩn TOÀ.TẦNG.CĂN, tầng và căn 2 chữ số: S10.05.05.04 = toà S10.05, tầng 05, căn 04; GH1.21.32; BS10.12.32.09; BE2.14.04; OS1.23.21; Masteri A.12.07. Viết liền S2012403 cũng là mã căn. Opus One là OS (không phải OP), Beverly là BE.'),
 ('du_an','all','Loại căn: Studio, 1PN+, 2PN, 2PN+, 3PN. Viết tắt: ct = cho thuê, 7tr5 = 7,5 triệu, 3ty45 = 3,45 tỷ, 1n+ = 1PN+, ntcb = nội thất cơ bản, ntrong = nhà trống, full nt = full nội thất, bc tb = ban công Tây Bắc, view nk = nội khu, bếp rèm = có bếp + rèm, pass = có thẻ pass ra vào xem nhà dễ.'),
 ('du_an','all','Minh Thuận Group là MÔI GIỚI ĐỘC LẬP, không phải chủ đầu tư Vinhomes. Liên hệ Admin: 0933114527 (Zalo/gọi). Web: https://mtgroupq9.com'),
 ('luat','noibo','Giá tốt (★): mỗi phân khu + loại căn lấy 3–5 căn rẻ nhất theo giá/m²; hướng Đông Nam, Đông Bắc, Đông được cao hơn 2%. Chỉ Admin bật Giá tốt.'),
 ('luat','noibo','Hoa hồng: Sales 45%, CTV 40% phí môi giới căn chốt; hàng của anh Thuận (căn không có Sale đăng, hoặc chủ nhà gửi) thì Sales và CTV đều 50%. Thưởng giới thiệu 100.000đ/deal, đủ 300.000đ trả 1 lần. Báo chốt phải Admin xác nhận. Xem ☰ Hoa hồng của tôi.'),
 ('luat','noibo','Phí mặc định: Bán 2%. Thuê: hợp đồng 1 năm phí 1 tháng tiền thuê, trên 1 năm phí 1,5 tháng. Phí khác mặc định thì Admin quyết.'),
 ('luat','noibo','Quyền xem: Admin thấy hết. Sales thấy mã căn, tầng, không thấy SĐT chủ/người đăng. CTV không thấy mã căn, tầng, liên hệ (chỉ thấy toà + mã tin MT). Khách/Chủ chỉ thấy căn Giá tốt, gửi căn, tìm căn. Sales/CTV chỉ sửa căn mình nhập; căn người khác chỉ hạ giá và thêm ảnh; muốn báo hết/giữ chỗ thì Thao tác → Báo Admin.'),
 ('luat','noibo','Hỏi lại còn/hết theo tuổi căn: Giá tốt thuê 5 ngày / bán 10 ngày; giá thị trường thuê 10 / bán 20; giá cao thuê 15 / bán 30. Giữ chỗ phải ghi giữ cho khách nào, tự trả về Còn hàng sau 30 phút.'),
 ('luat','all','Trợ lý không hứa giá, không nhận cọc, không hứa dẫn đi xem, không tự đổi phí/hoa hồng, không xoá căn. Việc đó liên hệ Admin 0933114527.'),
 ('huong_dan','all','Ô tìm = Trợ lý: gõ mã căn, MT số, "2pn origami" thì lọc ngay; gõ câu hỏi rồi Enter thì Trợ lý trả lời. Bấm 📷 hoặc dán ảnh (Ctrl+V) bài đăng để tìm căn trùng. Bấm 💬 ở góc để mở Trợ lý.'),
 ('huong_dan','noibo','Nhập căn: ☰ → ➕ Thêm căn (hoặc nút Thêm căn). Dán tin Zalo vào ô dán nhanh trên cùng, web tự điền; gõ mã căn thì tự điền phân khu/toà/tầng, loại/diện tích/hướng/view theo sổ mặt bằng. Bắt buộc: mã căn, giá, diện tích, loại, nội thất, phân khu, toà, tầng, hướng; thêm mới cần SĐT sales hoặc chủ. Căn Sales/CTV mới đăng chờ Admin duyệt.'),
 ('huong_dan','noibo','Gửi khách: bấm 📤 Gửi khách trên thẻ căn. Điện thoại mở bảng chia sẻ kèm ảnh + bài chép sẵn; máy tính chép bài và tải ảnh. Bài của CTV luôn ẩn mã căn. Link trong bài mở trang xem căn có liên hệ của chính người gửi.'),
 ('huong_dan','noibo','Khách của tôi: ☰ → 👥 Khách của tôi: lưu nhu cầu khách, web gợi ý 3 căn hợp và báo 🆕 khi có căn mới hợp. Lưu căn xong web hiện 🎯 Khách hợp căn này.'),
 ('huong_dan','noibo','Báo chốt: thẻ căn → ⋯ → Báo chốt, ghi khách + giá; Admin xác nhận rồi mới tính hoa hồng. Link giới thiệu: ☰ → 🔗 Chép link, người đăng ký qua link được gắn với mình.'),
 ('huong_dan','all','Khách/Chủ: 📤 Gửi căn lên Giỏ hàng (kèm ảnh) để chủ đăng căn, lên giỏ ngay; 🏠 Căn tôi đã gửi để xem lại; 🔔 Báo tôi khi có căn hợp để để lại nhu cầu, có căn hợp web báo; ♡ Lưu để lưu căn thích.'),
 ('huong_dan','admin','Admin: ☰ Hôm nay = việc cần làm (tài khoản/căn chờ duyệt, hẹn xem, giữ chỗ, đổi trạng thái); ☰ Tài khoản = duyệt, đổi loại, nâng CTV lên Sales; ☰ Xem như tài khoản khác = xem web như Sales/CTV/Khách; ☰ Báo cáo tuần; ☰ Thùng rác (khôi phục 30 ngày); ☰ Bộ nhớ trợ lý = xem/sửa điều trợ lý nhớ. Dạy trợ lý: gõ "nhớ: ..." vào ô Trợ lý.')
) v(k, s, b)
where not exists (select 1 from public.ai_memory);
select 'ok 68 · ' || count(*) || ' dòng nhớ' from public.ai_memory;
-- ============ 69. (17/12/2026, bước 2 trợ lý web, anh duyệt 15/12) HỘP TIN 3 NHÓM ZALO AN TÍN GIA ============
-- Tiện ích Chrome trên máy anh đọc tin mới trong 3 nhóm, chuyển về tab app.html (Admin) → ghi vào đây → Trợ lý đọc, tự nhập / cập nhật / gỡ căn.
-- Tin trợ lý đọc chưa chắc thì để "wait" (📥 Chờ xem) cho anh xem; anh sửa xong thì lưu làm bài mẫu (ai_memory kind 'mau').
create table if not exists public.zalo_inbox (
  id bigserial primary key,
  ext text not null unique,              -- mã tin Zalo (tin đầu của bài)
  grp text, sender text, body text,
  photos text[] not null default '{}',   -- ảnh đã lọc (ảnh căn), chỉ lưu khi cần
  n_photos int not null default 0,
  at timestamptz not null default now(), -- giờ đăng trên Zalo
  status text not null default 'new' check (status in ('new','done','wait','skip','err')),
  action text,                           -- moi / gia / anh / het / co_roi / khac
  result jsonb, unit_ids uuid[] not null default '{}', note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists zalo_inbox_status on public.zalo_inbox (status, at desc);
alter table public.zalo_inbox enable row level security;
drop policy if exists "zalo_inbox_admin" on public.zalo_inbox;
create policy "zalo_inbox_admin" on public.zalo_inbox for all using (public.is_admin()) with check (public.is_admin());
select 'ok 69';
-- ============ 70. (17/12/2026 20h46, anh dặn) TRỰC TIN ZALO 24/24: trợ lý tự trả lời tin riêng về căn hộ (khách, chủ, sales) ============
-- Tiện ích Chrome đọc hội thoại riêng có tin mới → web (Admin) hỏi Trợ lý soạn trả lời → tiện ích gõ + gửi trong Zalo.
-- Giá chốt / trả giá / cọc / phí / hẹn xem: trợ lý trả lời giữ khách rồi bật "cần anh" (escalate). status 'stop' = không trả lời người này.
create table if not exists public.zalo_chat (
  conv text primary key, name text, who text, phone text, need text,
  last_in text, last_in_at timestamptz, last_reply text, last_reply_at timestamptz,
  n_reply int not null default 0, status text not null default 'auto' check (status in ('auto','stop')),
  escalate boolean not null default false, why text, lead_id uuid,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.zalo_chat_log (
  id bigserial primary key, conv text not null, at timestamptz not null default now(),
  dir text not null check (dir in ('in','out','note','fail')), body text, ext text);
create unique index if not exists zalo_chat_log_ext on public.zalo_chat_log(conv, ext);
create index if not exists zalo_chat_log_conv on public.zalo_chat_log(conv, at desc);
alter table public.zalo_chat enable row level security;
alter table public.zalo_chat_log enable row level security;
drop policy if exists "zalo_chat_admin" on public.zalo_chat;
create policy "zalo_chat_admin" on public.zalo_chat for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "zalo_chat_log_admin" on public.zalo_chat_log;
create policy "zalo_chat_log_admin" on public.zalo_chat_log for all using (public.is_admin()) with check (public.is_admin());
select 'ok 70';

-- ============ 71. (17/12/2026 23h24, anh chốt trên thẻ quyết định) CĂN CHỦ NHÀ GỬI PHẢI ADMIN DUYỆT MỚI HIỆN (đổi quyết định 13/12) ============
create or replace function public.owner_submit_unit(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ph text; zl text; rid uuid; dup boolean := false; ex units%rowtype; me profiles%rowtype; q jsonb; cols text;
begin
  if not public.is_owner_acc() then raise exception 'Chỉ tài khoản Chủ nhà dùng được'; end if;
  select * into me from profiles where id = auth.uid();
  ph := coalesce(nullif(trim(p->>'phone'),''), me.phone);
  if ph is null or length(public.norm_phone(ph)) < 9 then raise exception 'Thiếu SĐT liên hệ'; end if;
  zl := case p->>'zalo' when 'co' then ' (có Zalo)' when 'khong' then ' (KHÔNG dùng Zalo)' else '' end;
  p := p || jsonb_build_object('extra', concat_ws(E'\n', 'SĐT liên hệ: ' || ph || zl, nullif(p->>'extra','')));
  perform set_config('q9.auto', '1', true);   -- căn chủ nhà tự gửi: không bị chặn bởi luật người nắm
  q := jsonb_strip_nulls(jsonb_build_object('code', upper(trim(p->>'code')), 'zone', p->>'zone', 'tower', p->>'tower', 'floor', nullif(p->>'floor','')::int,
        'type', p->>'type', 'area', nullif(p->>'area','')::numeric, 'dir', nullif(p->>'dir',''), 'view', nullif(p->>'view',''), 'furnish', nullif(p->>'furnish',''),
        'deal', case when p->>'deal' = 'thue' then 'thue' else 'ban' end, 'price', nullif(p->>'price','')::numeric, 'has_pass', case when (p->>'has_pass')::boolean then true end, 'details', nullif(left(p->>'details',1500),''),
        'status', 'ok', 'source', 'Chủ nhà gửi trên web', 'posted_at', now(), 'checked_at', now()));
  if coalesce(q->>'code','') = '' or q->>'zone' is null or q->>'tower' is null or q->>'type' is null or (q->>'area') is null or (q->>'price') is null then
    raise exception 'Thiếu thông tin căn (mã căn, phân khu, toà, loại, diện tích, giá)'; end if;
  select * into ex from units where code = q->>'code' and deal = q->>'deal' limit 1;
  if ex.id is not null and ex.status in ('ok','hold') then
    -- 13/12 anh dặn: căn đã có trên giỏ vẫn ưu tiên nhận chủ. Giá chủ thấp hơn thì cập nhật; giữ giá tốt nhất trên giỏ.
    if (q->>'price')::numeric < ex.price then update units set price = (q->>'price')::numeric, posted_at = now(), checked_at = now() where id = ex.id; end if;
    if nullif(p->>'details','') is not null then update units set details = left(p->>'details',1500) where id = ex.id; end if;
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (ex.id, me.full_name, ph, left(p->>'extra', 1500))
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone,
        note = left(concat_ws(E'\n', nullif(unit_private.note,''), 'Chủ gửi trên web: ' || nullif(p->>'extra','')), 3000);
    rid := ex.id; dup := true;
  else
    perform set_config('q9.force_price', '1', true);
    select string_agg(quote_ident(k), ',') into cols from jsonb_object_keys(q) k
      where k in (select column_name from information_schema.columns where table_schema = 'public' and table_name = 'units');
    if ex.id is not null then
      execute format('update units set (%s) = (select %s from jsonb_populate_record(null::units, $1)), holder_id = $3 where id = $2', cols, cols) using q, ex.id, auth.uid();
      rid := ex.id;
    else
      execute format('insert into units (%s) select %s from jsonb_populate_record(null::units, $1) returning id', cols, cols) using q into rid;
      update units set holder_id = auth.uid(), created_at = coalesce(created_at, now()) where id = rid;
    end if;
    update units set pending = true, hot = false where id = rid;   -- 17/12 anh chốt: căn chủ gửi chờ Admin duyệt mới hiện
    perform set_config('q9.force_price', '', true);
    insert into unit_private(unit_id, owner_name, owner_phone, note) values (rid, me.full_name, ph, left('Chủ nhà tự gửi trên web' || coalesce(E'\n' || nullif(p->>'extra',''), ''), 3000))
      on conflict (unit_id) do update set owner_name = excluded.owner_name, owner_phone = excluded.owner_phone, note = excluded.note;
  end if;
  perform public.lead_touch('chu', format('Gửi căn %s %s %s%s', q->>'code', case when q->>'deal'='thue' then 'cho thuê' else 'bán' end, q->>'price', case when dup then ' (căn đã có trên giỏ, chủ tự gửi lại)' else '' end), 'Chủ nhà gửi trên web',
    format('Chủ nhà gửi căn %s · %s · %s m² · giá %s%s', q->>'code', q->>'type', q->>'area', q->>'price', coalesce(E'\n' || nullif(p->>'extra',''), '')), ph);
  perform set_config('q9.sys', '1', true); perform public.recompute_tiers(); perform set_config('q9.sys', '', true);
  return jsonb_build_object('id', rid, 'dup', dup);
end $$;
grant execute on function public.owner_submit_unit(jsonb) to authenticated;
drop function if exists public.owner_units();
create or replace function public.owner_units() returns table(id uuid, code text, zone text, tower text, type text, area numeric, deal text, price numeric,
  status text, hot boolean, tier text, photos text[], created_at timestamptz, pending boolean)
language sql stable security definer set search_path = public as $$
  select u.id, u.code, u.zone, u.tower, u.type, u.area, u.deal, u.price, u.status, u.hot, u.tier, u.photos, coalesce(u.created_at, u.posted_at), coalesce(u.pending, false)
  from units u where public.is_owner_acc() and public.is_unit_owner(u.id::text) order by coalesce(u.created_at, u.posted_at) desc
$$;
grant execute on function public.owner_units() to authenticated;
select 'ok 71' as ket_qua;

-- ============ 72. (17/12/2026 23h47, anh dặn) KHO RIÊNG CỦA ADMIN: chỉ Admin, bảo mật cao, lưu thông tin tài khoản cá nhân ============
-- Dữ liệu đã MÃ HOÁ trên máy anh (vault.js, AES-GCM + PBKDF2 từ mật khẩu kho). Máy chủ chỉ giữ chuỗi mã hoá.
create table if not exists public.admin_vault_meta (id int primary key check (id = 1), salt text not null, iv text not null, ct text not null, created_at timestamptz default now());
create table if not exists public.admin_vault (id bigserial primary key, iv text not null, ct text not null, created_at timestamptz default now(), updated_at timestamptz default now());
alter table public.admin_vault_meta enable row level security;
alter table public.admin_vault enable row level security;
drop policy if exists admin_vault_meta_admin on public.admin_vault_meta;
create policy admin_vault_meta_admin on public.admin_vault_meta for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_vault_admin on public.admin_vault;
create policy admin_vault_admin on public.admin_vault for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.admin_vault_meta, public.admin_vault from anon;
grant select, insert, update, delete on public.admin_vault_meta, public.admin_vault to authenticated;
grant usage, select on sequence public.admin_vault_id_seq to authenticated;
select 'ok 72' as ket_qua;

-- ============ 73. (18/12/2026 1h, anh chọn trên thẻ quyết định) TIỆN ÍCH ZALO NHẮN CHỦ ĐỘNG: hỏi còn/hết, chăm khách cũ, khai thác chủ ============
-- Web (tab Admin) lập danh sách mỗi ngày → trợ lý soạn tin → tiện ích gửi chậm 8h–20h. Chỉ Admin.
create table if not exists public.zalo_out (
  id bigint generated always as identity primary key,
  day date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  kind text not null check (kind in ('hoi_lai','cham','khai_thac')),
  phone text not null,
  name text,
  body text,                        -- tin đã soạn (soạn lúc tới lượt gửi)
  ref jsonb not null default '{}',  -- {units:[id], lead_id}
  status text not null default 'queued' check (status in ('queued','sending','sent','fail','skip')),
  conv text,                        -- mã hội thoại tiện ích mở được ("u-"+tên)
  err text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (day, kind, phone));
alter table public.zalo_out enable row level security;
drop policy if exists zalo_out_admin on public.zalo_out;
create policy zalo_out_admin on public.zalo_out for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.zalo_out from anon;
grant select, insert, update, delete on public.zalo_out to authenticated;
select 'ok 73' as ket_qua;

-- 74. (18/12) public_hot_units: bỏ "order by deal" + limit 100 (cũ: 80 căn bán chiếm hết, căn thuê không hiện); xếp mới nhất trước, tối đa 400.
create or replace function public.public_hot_units(p_limit int default 60) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', u.id, 'zone', u.zone, 'tower', u.tower, 'type', u.type, 'area', u.area, 'dir', u.dir, 'view', u.view,
             'furnish', u.furnish, 'price', u.price, 'deal', u.deal,
             'photo', (select p from unnest(public.public_photos(u.code, u.photos)) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1)) x
    from units u where u.hot and u.status = 'ok' and coalesce(u.pending, false) = false
    order by u.created_at desc limit least(greatest(coalesce(p_limit, 60), 1), 400)) t
$$;

-- 75. (18/12, anh chọn) Trang ngoài hiện TẤT CẢ căn còn hàng (không chỉ Giá tốt), Giá tốt xếp trước + cờ hot. Vẫn không mã căn/tầng/chủ.
create or replace function public.public_units(p_limit int default 400) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', u.id, 'zone', u.zone, 'tower', u.tower, 'type', u.type, 'area', u.area, 'dir', u.dir, 'view', u.view,
             'furnish', u.furnish, 'price', u.price, 'deal', u.deal, 'hot', coalesce(u.hot,false),
             'photo', (select p from unnest(public.public_photos(u.code, u.photos)) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1)) x
    from units u where u.status = 'ok' and coalesce(u.pending, false) = false
    order by coalesce(u.hot,false) desc, u.created_at desc limit least(greatest(coalesce(p_limit, 400), 1), 600)) t
$$;
grant execute on function public.public_units(int) to anon, authenticated;
-- 76. (18/12, anh chốt) BỎ tài khoản Khách + Chủ nhà: trang ngoài nhận tên + Zalo + nhu cầu / căn chủ gửi, KHÔNG cần đăng nhập.
--     Vào sổ Khách & chủ nhà (leads, kênh web), hẹn việc HÔM NAY để trợ lý Zalo (zalo_out) nhắn chăm sóc / khai thác.
create or replace function public.public_lead(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ph text := public.norm_phone(p->>'phone'); who text := case when p->>'who' = 'chu' then 'chu' else 'khach' end;
        lid uuid; n int; body text; step text;
begin
  if ph is null or length(ph) < 9 or length(ph) > 12 then return jsonb_build_object('ok', false, 'err', 'SĐT chưa đúng'); end if;
  select id into lid from leads where public.norm_phone(phone) = ph limit 1;
  if lid is not null then
    select count(*) into n from lead_msgs where lead_id = lid and channel = 'web' and at > now() - interval '1 day';
    if n >= 5 then return jsonb_build_object('ok', false, 'err', 'Bạn đã gửi nhiều lần hôm nay, vui lòng nhắn Zalo 0933 114 527'); end if;
  end if;
  select count(*) into n from lead_msgs where channel = 'web' and by is null and at > now() - interval '1 hour';
  if n >= 60 then return jsonb_build_object('ok', false, 'err', 'Hệ thống đang bận, vui lòng nhắn Zalo 0933 114 527'); end if;
  body := left(case when who = 'chu' then
      'Chủ nhà gửi căn (trang ngoài): ' || concat_ws(' · ', nullif(p->>'deal',''), nullif(p->>'code',''), nullif(p->>'type',''), nullif(p->>'price',''), nullif(p->>'note',''))
    else 'Khách để lại nhu cầu (trang ngoài): ' || concat_ws(' · ', nullif(p->>'deal',''), nullif(p->>'type',''), nullif(p->>'zone',''), nullif(p->>'budget',''), nullif(p->>'note',''), nullif('Căn đang xem: ' || nullif(p->>'unit',''), 'Căn đang xem: ')) end
    || coalesce(' · Sales giới thiệu: ' || nullif(p->>'ref',''), ''), 2000);
  step := case when who = 'chu' then 'Nhắn Zalo khai thác căn chủ gửi từ web (mã căn, giá, nội thất, ảnh)' else 'Nhắn Zalo hỏi nhu cầu khách để lại trên web, gửi căn hợp (giá tốt trước)' end;
  if lid is null then
    insert into leads(phone, name, who, dept, source, need, status, next_step, due_at, created_by)
    values (ph, left(nullif(trim(p->>'name'),''), 80), who, 'zalo', 'Web trang ngoài', left(case when who = 'chu' then concat_ws(' · ', 'Chủ ' || coalesce(nullif(p->>'deal',''),'gửi căn'), nullif(p->>'code',''), nullif(p->>'type',''), nullif(p->>'price',''), nullif(p->>'note','')) else concat_ws(' · ', nullif(p->>'deal',''), nullif(p->>'type',''), nullif(p->>'zone',''), nullif(p->>'budget',''), nullif(p->>'note','')) end, 300), 'moi', step, now(), null)
    returning id into lid;
  else
    update leads set name = coalesce(name, left(nullif(trim(p->>'name'),''), 80)), next_step = step, due_at = now(),
      need = coalesce(nullif(left(case when who = 'chu' then concat_ws(' · ', 'Chủ ' || coalesce(nullif(p->>'deal',''),'gửi căn'), nullif(p->>'code',''), nullif(p->>'type',''), nullif(p->>'price',''), nullif(p->>'note','')) else concat_ws(' · ', nullif(p->>'deal',''), nullif(p->>'type',''), nullif(p->>'zone',''), nullif(p->>'budget',''), nullif(p->>'note','')) end, 300), ''), need),
      status = case when status in ('khong_nhu_cau','da_chot') then 'moi' else status end where id = lid;
  end if;
  insert into lead_msgs(lead_id, dir, channel, body, by) values (lid, 'in', 'web', body, null);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.public_lead(jsonb) from public;
grant execute on function public.public_lead(jsonb) to anon, authenticated;
select 'ok 76';

-- ============ 77. (24/12/2026, anh duyệt "ok" spec P0) AUDIT LOG, CHỐNG GỬI TRÙNG, GIỚI HẠN TẦN SUẤT, KHOÁ JOB, HÀNG ĐỢI TIN ============
-- Chỉ THÊM bảng/hàm mới, không đổi cột cũ → web bản trước vẫn chạy. Rollback ở cuối mục.
create table if not exists public.audit_logs (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid default auth.uid(),
  actor_kind text not null default 'user' check (actor_kind in ('user','job','ext','ai')),
  action text not null,                    -- unit.price, unit.status, unit.insert, unit.delete, msg.send, fb.post, zalo.connect...
  target text not null,                    -- 'unit:<id>', 'lead:<id>', 'outbox:<id>'
  before jsonb, after jsonb, idem_key text
);
create index if not exists audit_logs_target on public.audit_logs (target, at desc);
create index if not exists audit_logs_at on public.audit_logs (at desc);
create table if not exists public.idem_keys (key text primary key, at timestamptz not null default now(), result jsonb);
create table if not exists public.rate_limits (bucket text not null, win_start timestamptz not null, n int not null default 0, primary key (bucket, win_start));
create table if not exists public.job_runs (
  job text primary key,
  locked_by text, locked_until timestamptz,
  last_start timestamptz, last_end timestamptz,
  last_status text check (last_status in ('ok','error','skipped','running')),
  last_error text, runs int not null default 0,
  window_from time not null default '08:00', window_to time not null default '22:00'
);
create table if not exists public.job_log (id bigserial primary key, job text not null, at timestamptz not null default now(), status text, info jsonb);
create index if not exists job_log_job on public.job_log (job, at desc);
create table if not exists public.outbox (
  id bigserial primary key,
  idem_key text unique not null,
  channel text not null check (channel in ('zalo','fb_comment','fb_msg','fb_post')),
  to_ref text not null,
  lead_id uuid, unit_ids uuid[] not null default '{}',
  body text not null, photos text[] not null default '{}',
  mode text not null default 'draft' check (mode in ('draft','auto')),
  template text,
  status text not null default 'draft' check (status in ('draft','approved','sending','sent','failed','cancelled')),
  approved_by uuid, approved_at timestamptz,
  send_after timestamptz not null default now(), sent_at timestamptz, error text,
  created_at timestamptz not null default now()
);
create index if not exists outbox_status on public.outbox (status, send_after);
alter table public.audit_logs enable row level security;
alter table public.idem_keys enable row level security;
alter table public.rate_limits enable row level security;
alter table public.job_runs enable row level security;
alter table public.job_log enable row level security;
alter table public.outbox enable row level security;
drop policy if exists audit_admin on public.audit_logs;  create policy audit_admin on public.audit_logs for select using (public.is_admin());
drop policy if exists jobruns_admin on public.job_runs; create policy jobruns_admin on public.job_runs for select using (public.is_admin());
drop policy if exists joblog_admin on public.job_log;   create policy joblog_admin on public.job_log for select using (public.is_admin());
drop policy if exists outbox_admin on public.outbox;    create policy outbox_admin on public.outbox for all using (public.is_admin()) with check (public.is_admin());
-- idem_keys, rate_limits: không policy nào → chỉ hàm security definer đụng được.

-- Ghi audit dùng chung (trigger + RPC). Người gọi từ web không ghi thẳng được bảng.
create or replace function public.audit_add(p_action text, p_target text, p_before jsonb, p_after jsonb, p_idem text default null)
returns void language sql security definer set search_path = public as $$
  insert into audit_logs(actor, actor_kind, action, target, before, after, idem_key)
  values (auth.uid(), coalesce(nullif(current_setting('q9.actor_kind', true), ''), case when auth.uid() is null then 'job' else 'user' end),
          p_action, p_target, p_before, p_after, p_idem);
$$;
revoke all on function public.audit_add(text,text,jsonb,jsonb,text) from public, anon, authenticated;

-- Giới hạn tần suất: true = còn lượt (và đã tính 1 lượt), false = vượt trần.
create or replace function public.rate_hit(p_bucket text, p_max int, p_window_s int) returns boolean
language plpgsql security definer set search_path = public as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_s) * p_window_s); n int;
begin
  insert into rate_limits(bucket, win_start, n) values (p_bucket, w, 1)
  on conflict (bucket, win_start) do update set n = rate_limits.n + 1 returning rate_limits.n into n;
  delete from rate_limits where win_start < now() - interval '2 days';
  return n <= p_max;
end $$;
revoke all on function public.rate_hit(text,int,int) from public, anon;
grant execute on function public.rate_hit(text,int,int) to authenticated;

-- Khoá job có thời hạn (lease): job chết giữa chừng thì khoá tự hết hạn. Ngoài khung giờ job → false + log skipped.
create or replace function public.job_lock(p_job text, p_owner text, p_ttl int default 900) returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean; w record; t time := (now() at time zone 'Asia/Ho_Chi_Minh')::time;
begin
  if auth.uid() is not null and not public.is_admin() then return false; end if;
  select window_from, window_to into w from job_runs where job = p_job;
  if w is not null and not (t between w.window_from and w.window_to) then
    insert into job_log(job, status, info) values (p_job, 'skipped', jsonb_build_object('why', 'ngoai_gio', 'by', p_owner)); return false;
  end if;
  insert into job_runs(job, locked_by, locked_until, last_start, last_status, runs)
  values (p_job, p_owner, now() + make_interval(secs => greatest(p_ttl, 30)), now(), 'running', 1)
  on conflict (job) do update set locked_by = excluded.locked_by, locked_until = excluded.locked_until,
    last_start = now(), last_status = 'running', runs = job_runs.runs + 1
  where job_runs.locked_until is null or job_runs.locked_until < now()
  returning true into ok;
  insert into job_log(job, status, info) values (p_job, case when ok then 'start' else 'busy' end, jsonb_build_object('by', p_owner));
  return coalesce(ok, false);
end $$;
create or replace function public.job_unlock(p_job text, p_owner text, p_status text, p_err text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then return; end if;
  update job_runs set locked_until = null, last_end = now(), last_status = p_status, last_error = left(p_err, 1000)
  where job = p_job and locked_by = p_owner;
  insert into job_log(job, status, info) values (p_job, p_status, jsonb_build_object('by', p_owner, 'err', left(p_err, 500)));
  delete from job_log where at < now() - interval '30 days';
end $$;
revoke all on function public.job_lock(text,text,int) from public, anon;
revoke all on function public.job_unlock(text,text,text,text) from public, anon;
grant execute on function public.job_lock(text,text,int) to authenticated;
grant execute on function public.job_unlock(text,text,text,text) to authenticated;

-- Hàng đợi tin: cùng idem_key chỉ 1 dòng (gửi lại không bao giờ ra 2 tin). Mặc định Draft chờ duyệt.
create or replace function public.outbox_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r outbox;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'err', 'Chỉ Admin'); end if;
  insert into outbox(idem_key, channel, to_ref, lead_id, unit_ids, body, photos, mode, template, send_after)
  values (p->>'idem_key', p->>'channel', p->>'to_ref', nullif(p->>'lead_id','')::uuid,
          coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p->'unit_ids') x), '{}'),
          p->>'body', coalesce((select array_agg(x) from jsonb_array_elements_text(p->'photos') x), '{}'),
          coalesce(p->>'mode', 'draft'), p->>'template', coalesce((p->>'send_after')::timestamptz, now()))
  on conflict (idem_key) do nothing returning * into r;
  if r.id is null then return jsonb_build_object('ok', true, 'dup', true); end if;
  perform audit_add('outbox.add', 'outbox:' || r.id, null, to_jsonb(r) - 'body' || jsonb_build_object('len', length(r.body)), r.idem_key);
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;
create or replace function public.outbox_set(p_id bigint, p_status text, p_err text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b outbox; a outbox;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'err', 'Chỉ Admin'); end if;
  select * into b from outbox where id = p_id for update;
  if b.id is null then return jsonb_build_object('ok', false, 'err', 'Không có'); end if;
  if b.status = 'sent' then return jsonb_build_object('ok', true, 'dup', true); end if;   -- đã gửi thì không gửi lại
  update outbox set status = p_status, error = p_err,
    approved_by = case when p_status = 'approved' then auth.uid() else approved_by end,
    approved_at = case when p_status = 'approved' then now() else approved_at end,
    sent_at = case when p_status = 'sent' then now() else sent_at end
  where id = p_id returning * into a;
  perform audit_add('outbox.' || p_status, 'outbox:' || p_id, jsonb_build_object('status', b.status), jsonb_build_object('status', a.status, 'err', p_err), b.idem_key);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.outbox_add(jsonb) from public, anon;
revoke all on function public.outbox_set(bigint,text,text) from public, anon;
grant execute on function public.outbox_add(jsonb) to authenticated;
grant execute on function public.outbox_set(bigint,text,text) to authenticated;
insert into public.job_runs(job) values ('zalo.read_groups'),('zalo.reply'),('zalo.out'),('fb.post'),('fb.crawl'),('score.units')
on conflict do nothing;
update public.job_runs set window_from = '00:00', window_to = '23:59:59' where job in ('zalo.read_groups','zalo.reply');   -- 2 việc này anh cho chạy 24/24 (17/12)
select 'ok 77';
-- ROLLBACK 77:
-- drop function if exists public.outbox_set(bigint,text,text), public.outbox_add(jsonb), public.job_unlock(text,text,text,text),
--   public.job_lock(text,text,int), public.rate_hit(text,int,int), public.audit_add(text,text,jsonb,jsonb,text);
-- drop table if exists public.outbox, public.job_log, public.job_runs, public.rate_limits, public.idem_keys, public.audit_logs;

-- ============ 78. (24/12/2026) AUDIT TRƯỚC/SAU KHI ĐỔI CĂN + TRANG NGOÀI CÓ PHÁP LÝ, MÃ TIN CHO DÒNG ĐẦU ============
create or replace function public.units_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text[] := array['price','status','deal','details','pending','area','type','dir','code']; b jsonb; a jsonb;   -- tier/hot do máy tự xếp nên không ghi
begin
  if tg_op = 'INSERT' then perform audit_add('unit.insert', 'unit:' || new.id, null, jsonb_build_object('code', new.code, 'price', new.price, 'status', new.status, 'deal', new.deal)); return new; end if;
  if tg_op = 'DELETE' then perform audit_add('unit.delete', 'unit:' || old.id, jsonb_build_object('code', old.code, 'price', old.price, 'status', old.status), null); return old; end if;
  select jsonb_object_agg(x, to_jsonb(old) -> x), jsonb_object_agg(x, to_jsonb(new) -> x) into b, a
  from unnest(k) x where (to_jsonb(old) -> x) is distinct from (to_jsonb(new) -> x);
  if b is not null then
    perform audit_add(case when b ? 'price' then 'unit.price' when b ? 'status' then 'unit.status' else 'unit.edit' end,
                      'unit:' || new.id, b || jsonb_build_object('code', old.code), a);
  end if;
  return new;
end $$;
drop trigger if exists units_audit on public.units;
create trigger units_audit after insert or update or delete on public.units for each row execute function public.units_audit();

-- Trang ngoài: thêm ref (mã tin MT) + phaply (dòng Pháp lý đã che mã/tầng/SĐT) cho dòng đầu [Toà · MT] - [Giá] - [Pháp lý]
create or replace function public.public_units(p_limit int default 400) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', u.id, 'ref', u.ref, 'zone', u.zone, 'tower', u.tower, 'type', u.type, 'area', u.area, 'dir', u.dir, 'view', u.view,
             'furnish', u.furnish, 'price', u.price, 'deal', u.deal, 'hot', coalesce(u.hot,false),
             'phaply', public.mask_unit_text(substring(u.details from '(?im)^\s*Pháp lý\s*:\s*([^\n]+)'), u.code),
             'photo', (select p from unnest(public.public_photos(u.code, u.photos)) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1)) x
    from units u where u.status = 'ok' and coalesce(u.pending, false) = false
    order by coalesce(u.hot,false) desc, u.created_at desc limit least(greatest(coalesce(p_limit, 400), 1), 600)) t
$$;
grant execute on function public.public_units(int) to anon, authenticated;
select 'ok 78';
-- ROLLBACK 78: drop trigger if exists units_audit on public.units; drop function if exists public.units_audit();
--   rồi chạy lại khối public_units ở mục 75.

-- ============ 79. (24/12/2026, anh chọn thẻ quyết định) ZALO: NGƯỜI QUEN TỰ GỬI, NGƯỜI LẠ SOẠN SẴN CHỜ ANH BẤM GỬI ============
alter table public.zalo_chat add column if not exists draft jsonb;          -- {send, items:[{text,photos}], ask, status: draft|approved|sent|dropped}
alter table public.zalo_chat add column if not exists draft_at timestamptz;
alter table public.zalo_out drop constraint if exists zalo_out_kind_check;
alter table public.zalo_out add constraint zalo_out_kind_check check (kind in ('hoi_lai','cham','khai_thac','duyet'));
-- Audit mọi tin tiện ích gửi ra ngoài (ai duyệt, lúc nào, trạng thái trước/sau). Cùng (day, kind, phone) chỉ 1 dòng = chống gửi trùng.
create or replace function public.zalo_out_audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform audit_add('msg.queue', 'zalo_out:' || new.id, null, jsonb_build_object('kind', new.kind, 'name', new.name, 'status', new.status), new.kind || ':' || new.phone);
  elsif new.status is distinct from old.status and new.status in ('sent','fail','skip') then
    perform audit_add('msg.' || new.status, 'zalo_out:' || new.id, jsonb_build_object('status', old.status), jsonb_build_object('status', new.status, 'err', new.err, 'len', length(new.body)), new.kind || ':' || new.phone);
  end if;
  return new;
end $$;
drop trigger if exists zalo_out_audit on public.zalo_out;
create trigger zalo_out_audit after insert or update on public.zalo_out for each row execute function public.zalo_out_audit();
select 'ok 79';
-- ROLLBACK 79: drop trigger zalo_out_audit on public.zalo_out; delete from public.zalo_out where kind='duyet';
--   alter table public.zalo_out drop constraint zalo_out_kind_check; alter table public.zalo_out add constraint zalo_out_kind_check check (kind in ('hoi_lai','cham','khai_thac'));
--   alter table public.zalo_chat drop column draft, drop column draft_at;

-- ============ 80. (24/12/2026, spec mục 15) TRỢ LÝ TƯ VẤN TRANG ĐẦU: chỉ dữ liệu thật đã che, tri thức = ai_memory scope 'all', khách báo sai ============
create table if not exists public.advisor_feedback (
  id bigserial primary key, at timestamptz not null default now(), session text,
  question text, answer text, verdict text check (verdict in ('up','down')), fix_text text,
  handled boolean not null default false
);
alter table public.advisor_feedback enable row level security;
drop policy if exists advfb_admin on public.advisor_feedback;
create policy advfb_admin on public.advisor_feedback for all using (public.is_admin()) with check (public.is_admin());

-- Ngữ cảnh cho trợ lý: KHÔNG mã căn, KHÔNG tầng, KHÔNG SĐT/chủ/nguồn/phí. Có giới hạn lượt hỏi (30/giờ/phiên, 400/giờ toàn web).
create or replace function public.advisor_ctx(p_session text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.rate_hit('adv:' || left(coalesce(nullif(p_session,''),'?'), 64), 30, 3600) then return jsonb_build_object('ok', false, 'err', 'busy_me'); end if;
  if not public.rate_hit('adv:all', 400, 3600) then return jsonb_build_object('ok', false, 'err', 'busy_all'); end if;
  return jsonb_build_object('ok', true,
    'units', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select jsonb_build_object('id', u.id, 'ref', u.ref, 'zone', u.zone, 'tower', u.tower, 'type', u.type, 'area', u.area,
        'dir', u.dir, 'view', public.mask_unit_text(u.view, u.code), 'furnish', public.mask_unit_text(u.furnish, u.code),
        'price', u.price, 'deal', u.deal, 'hot', coalesce(u.hot, false), 'has_pass', u.has_pass,
        'details', nullif(trim(both E'\n' from regexp_replace(public.mask_unit_text(u.details, u.code), '(^|\n)(Phí|SĐT|Nguồn)[^\n]*', '', 'gi')), ''),
        'photo', (select p from unnest(public.public_photos(u.code, u.photos)) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1)) x
      from units u where u.status = 'ok' and coalesce(u.pending, false) = false
      order by coalesce(u.hot,false) desc, u.created_at desc limit 500) t),
    'kb', (select coalesce(jsonb_agg(m.body order by m.kind, m.id), '[]'::jsonb) from ai_memory m where m.active and m.scope = 'all'));
end $$;
revoke all on function public.advisor_ctx(text) from public;
grant execute on function public.advisor_ctx(text) to anon, authenticated;

create or replace function public.advisor_feedback_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.rate_hit('advfb:' || left(coalesce(p->>'session','?'), 64), 10, 3600) then return jsonb_build_object('ok', false); end if;
  insert into advisor_feedback(session, question, answer, verdict, fix_text)
  values (left(p->>'session', 64), left(p->>'question', 1000), left(p->>'answer', 3000), case when p->>'verdict' = 'up' then 'up' else 'down' end, left(p->>'fix', 1000));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.advisor_feedback_add(jsonb) from public;
grant execute on function public.advisor_feedback_add(jsonb) to anon, authenticated;
select 'ok 80';
-- ROLLBACK 80: drop function public.advisor_feedback_add(jsonb), public.advisor_ctx(text); drop table public.advisor_feedback;

-- ============ 81. (24/12/2026, spec mục 6) CHẤM ĐIỂM A-B-C-D CĂN: chỉ HIỆN NHÃN cho Admin, chưa tự hành động ============
-- Trọng số là ĐỀ XUẤT (app_settings 'abcd_w', confirmed=false) chờ anh chốt; đổi số ở đây hoặc trong bảng app_settings.
-- Giá 40 (Giá tốt 40 / thị trường 24 / cao 8) · Pháp lý 25 (sổ 25 / HĐMB 15 / chưa ghi 5; căn thuê: có pass + nội thất 0–25)
-- Độc quyền 15 (chủ nhà gửi thẳng cho anh, không qua sales) · Độ mới 20 (hỏi lại/đăng ≤3 ngày 20, ≤7 15, ≤14 8).
-- Chống nhấp nháy: lên/xuống hạng phải vượt ngưỡng thêm 5 điểm VÀ giữ hạng cũ ít nhất 24 giờ.
insert into public.app_settings(key, value) values ('abcd_w', '{"gia":40,"phaply":25,"docquyen":15,"moi":20,"A":80,"B":60,"C":40,"hys":5,"hold_h":24,"confirmed":false}') on conflict do nothing;
create table if not exists public.unit_scores (
  unit_id uuid primary key references public.units(id) on delete cascade,
  score numeric(5,1) not null, grade char(1) not null check (grade in ('A','B','C','D')),
  grade_since timestamptz not null default now(), parts jsonb, updated_at timestamptz not null default now()
);
alter table public.unit_scores enable row level security;
drop policy if exists unit_scores_admin on public.unit_scores;
create policy unit_scores_admin on public.unit_scores for select using (public.is_admin());

create or replace function public.score_units() returns int
language plpgsql security definer set search_path = public as $$
declare w jsonb; n int := 0; r record; raw char(1); g char(1); edge numeric; up boolean;
begin
  if auth.uid() is not null and not public.is_admin() then return 0; end if;
  if not public.job_lock('score.units', 'score_units', 300) then return -1; end if;
  select value into w from app_settings where key = 'abcd_w';
  for r in
    select u.id, s.grade old_g, s.grade_since,
      round(( (w->>'gia')::numeric * case u.tier when 'tot' then 1 when 'thitruong' then .6 when 'cao' then .2 else .4 end
        + (w->>'phaply')::numeric * case when u.deal = 'thue' then (case when u.has_pass then .5 else 0 end) + (case when coalesce(u.furnish,'') <> '' then .5 else .2 end)
               when u.details ~* 'Pháp lý:[^\n]*sổ' then 1 when u.details ~* 'Pháp lý:[^\n]*(HĐMB|hợp đồng)' then .6 else .2 end
        + (w->>'docquyen')::numeric * case when coalesce(p.poster_phone,'') = '' and coalesce(p.owner_phone,'') <> '' then 1 else 0 end
        + (w->>'moi')::numeric * case when now() - greatest(coalesce(u.checked_at, u.posted_at), u.posted_at) <= interval '3 days' then 1
               when now() - greatest(coalesce(u.checked_at, u.posted_at), u.posted_at) <= interval '7 days' then .75
               when now() - greatest(coalesce(u.checked_at, u.posted_at), u.posted_at) <= interval '14 days' then .4 else 0 end)::numeric, 1) sc
    from units u left join unit_private p on p.unit_id = u.id left join unit_scores s on s.unit_id = u.id
    where u.status in ('ok','hold') and coalesce(u.pending,false) = false
  loop
    raw := case when r.sc >= (w->>'A')::numeric then 'A' when r.sc >= (w->>'B')::numeric then 'B' when r.sc >= (w->>'C')::numeric then 'C' else 'D' end;
    g := coalesce(r.old_g, raw);
    if r.old_g is not null and raw <> r.old_g and now() - r.grade_since >= make_interval(hours => (w->>'hold_h')::int) then
      up := position(raw in 'DCBA') > position(r.old_g in 'DCBA');
      edge := case when up then (w->>raw)::numeric + (w->>'hys')::numeric else (w->>r.old_g)::numeric - (w->>'hys')::numeric end;
      if (up and r.sc >= edge) or (not up and r.sc < edge) then g := raw; end if;
    end if;
    insert into unit_scores(unit_id, score, grade, grade_since, parts, updated_at) values (r.id, r.sc, g, now(), jsonb_build_object('raw', raw), now())
    on conflict (unit_id) do update set score = excluded.score, parts = excluded.parts, updated_at = now(),
      grade = excluded.grade, grade_since = case when unit_scores.grade = excluded.grade then unit_scores.grade_since else now() end;
    n := n + 1;
  end loop;
  delete from unit_scores s using units u where u.id = s.unit_id and u.status not in ('ok','hold');
  perform public.job_unlock('score.units', 'score_units', 'ok');
  return n;
end $$;
revoke all on function public.score_units() from public, anon;
grant execute on function public.score_units() to authenticated;
update public.job_runs set window_from = '00:00', window_to = '23:59:59' where job = 'score.units';   -- chấm điểm nội bộ, không nhắn ai
select cron.unschedule('q9-score-units') where exists (select 1 from cron.job where jobname = 'q9-score-units');
select cron.schedule('q9-score-units', '*/30 * * * *', 'select public.score_units()');
select public.score_units() as so_can_da_cham;
-- ROLLBACK 81: select cron.unschedule('q9-score-units'); drop function public.score_units(); drop table public.unit_scores; delete from public.app_settings where key='abcd_w';

-- ============ 82. (24/12/2026, spec mục 12 + 9) LƯU TRỮ CĂN HẾT + CHỈ MỤC TĂNG TỐC ============
-- Căn đã bán/cho thuê: tự ghi archived_at, web gom vào ☰ Lưu trữ căn hết; follow_list (hỏi còn/hết) và trang ngoài/FB vốn chỉ lấy căn còn hàng.
alter table public.units add column if not exists archived_at timestamptz;
create or replace function public.units_archive() returns trigger language plpgsql as $$
begin
  if new.status in ('sold','rented') and (tg_op = 'INSERT' or old.status not in ('sold','rented')) then new.archived_at := now();
  elsif new.status not in ('sold','rented') then new.archived_at := null; end if;
  return new;
end $$;
drop trigger if exists units_archive on public.units;
create trigger units_archive before insert or update of status on public.units for each row execute function public.units_archive();
update public.units set archived_at = coalesce(archived_at, updated_at) where status in ('sold','rented') and archived_at is null;
-- Khôi phục: phải chọn lại mốc hỏi còn/hết (p_days ngày nữa tới hạn). Admin hoặc người nhập căn.
create or replace function public.restore_unit(p_id uuid, p_days int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u units;
begin
  select * into u from units where id = p_id; if u.id is null then return jsonb_build_object('ok', false, 'err', 'Không có căn'); end if;
  if not (public.is_admin() or u.holder_id = auth.uid()) then return jsonb_build_object('ok', false, 'err', 'Chỉ Admin hoặc người nhập căn'); end if;
  if u.status not in ('sold','rented') then return jsonb_build_object('ok', true, 'dup', true); end if;
  update units set status = 'ok', updated_at = now(),
    checked_at = now() - make_interval(days => greatest(public.unit_due_days(u.deal, u.tier) - greatest(least(coalesce(p_days,0), 90), 0), 0))
  where id = p_id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.restore_unit(uuid, int) from public, anon;
grant execute on function public.restore_unit(uuid, int) to authenticated;
-- Chỉ mục cho các truy vấn hay dùng (giỏ hàng, trang ngoài, hỏi lại, sổ khách, trực tin)
create index if not exists units_status_deal on public.units (status, deal);
create index if not exists units_zone_type on public.units (zone, type) where status = 'ok';
create index if not exists units_hot_created on public.units (hot desc, created_at desc) where status = 'ok' and pending = false;
create index if not exists leads_due on public.leads (due_at) where status not in ('da_chot','khong_nhu_cau');
create index if not exists zalo_out_day_status on public.zalo_out (day, status);
-- Mục 4: ngôn ngữ theo tài khoản
alter table public.profiles add column if not exists lang text;
create or replace function public.set_my_lang(p_lang text) returns void
language sql security definer set search_path = public as $$
  update profiles set lang = case when p_lang in ('vi','en','zh-CN','ko','ja','ru','fr','th') then p_lang end where id = auth.uid();
$$;
revoke all on function public.set_my_lang(text) from public, anon;
grant execute on function public.set_my_lang(text) to authenticated;
select 'ok 82';
-- ROLLBACK 82: drop trigger units_archive on public.units; drop function public.units_archive(), public.restore_unit(uuid,int);
--   (archived_at giữ lại vô hại; chỉ mục có thể giữ)

-- ============ 83. (24/12/2026, spec mục 16) DẠO NHÓM FB: bài đã đọc + bản nháp bình luận/tin nhắn ============
-- Tiện ích Chrome đọc bài trong nhóm FB anh đang mở → web phân loại + chọn căn → Draft. KHÔNG tự đăng: anh bấm chép + mở bài.
create table if not exists public.fb_posts (
  id bigint generated always as identity primary key,
  url text not null unique,               -- link bài (chống đọc trùng)
  grp text, author text, body text, posted_at text,
  kind text check (kind in ('khach_tim','sales_tim','chu_dang','sales_dang','khac')),
  need text, phone text, units uuid[] not null default '{}',
  comment text, inbox text,
  status text not null default 'new' check (status in ('new','draft','done','skip','err')),
  note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists fb_posts_status on public.fb_posts (status, created_at desc);
alter table public.fb_posts enable row level security;
drop policy if exists fb_posts_admin on public.fb_posts;
create policy fb_posts_admin on public.fb_posts for all using (public.is_admin()) with check (public.is_admin());
create or replace function public.fb_posts_audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    perform public.audit_add('fb.comment', new.url, jsonb_build_object('status', old.status), jsonb_build_object('status', new.status, 'kind', new.kind), 'fb:' || new.id || ':' || extract(epoch from now())::bigint); end if;
  return new;
end $$;
drop trigger if exists fb_posts_audit on public.fb_posts;
create trigger fb_posts_audit after update of status on public.fb_posts for each row execute function public.fb_posts_audit();
select 'ok 83';
-- ROLLBACK 83: drop table public.fb_posts; drop function public.fb_posts_audit();

-- ============ 84. (24/12/2026) ANH CHỐT TRỌNG SỐ A-B-C-D (thẻ quyết định 19h15) ============
-- Căn: giá 40, pháp lý 25, độc quyền 15, độ mới 20. Khách: gấp 35, ngân sách 25, mới liên hệ 20, khớp căn 20. A≥80, B≥60, C≥40.
-- Dùng để xếp ưu tiên: hỏi lại căn hạng A trước, gợi ý căn (Giá tốt rồi hạng A, B), sổ khách hạng A trước trong cùng nhóm việc.
update public.app_settings set value = value || '{"confirmed":true,"k_gap":35,"k_ns":25,"k_ph":20,"k_khop":20}'::jsonb where key = 'abcd_w';
select 'ok 84 ' || (select value::text from public.app_settings where key = 'abcd_w');
-- ROLLBACK 84: update public.app_settings set value = value || '{"confirmed":false}' where key = 'abcd_w';

-- ============ 85. (24/12/2026 19h28, anh dặn) TRANG NGOÀI CHỈ HIỆN PHÂN KHU, KHÔNG HIỆN TOÀ ============
-- public_units (trang chủ) bỏ hẳn toà; public_unit (trang xem căn) chỉ trả toà khi link Sales/Admin không ẩn mã (showc).
create or replace function public.public_units(p_limit int default 400) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', u.id, 'ref', u.ref, 'zone', u.zone, 'type', u.type, 'area', u.area, 'dir', u.dir, 'view', u.view,
             'furnish', u.furnish, 'price', u.price, 'deal', u.deal, 'hot', coalesce(u.hot,false),
             'phaply', public.mask_unit_text(substring(u.details from '(?im)^\s*Pháp lý\s*:\s*([^\n]+)'), u.code),
             'photo', (select p from unnest(public.public_photos(u.code, u.photos)) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1)) x
    from units u where u.status = 'ok' and coalesce(u.pending, false) = false
    order by coalesce(u.hot,false) desc, u.created_at desc limit least(greatest(coalesce(p_limit, 400), 1), 600)) t
$$;
grant execute on function public.public_units(int) to anon, authenticated;
do $$ declare src text; begin
  src := pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure);
  src := replace(src, '''tower'', u.tower,', '''tower'', case when showc then u.tower end,');
  src := replace(src, '''tower'', s.tower,', '''tower'', case when showc then s.tower end,');
  execute src;
end $$;
select 'ok 85 ' || case when position('case when showc then u.tower' in pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure)) > 0 then 'pu' else 'NO-pu' end
  || ' / tower in public_units: ' || (select count(*) from jsonb_array_elements(public.public_units(600)) e where e ? 'tower');
-- ROLLBACK 85: chạy lại khối public_units ở mục 78 và đổi 2 chỗ "case when showc then u/s.tower end" về u.tower / s.tower.

-- ============ 86. (24/12/2026 19h33, anh dặn) ANH TỰ CHỈNH HẠNG KHÁCH ============
alter table public.leads add column if not exists grade text check (grade in ('A','B','C','D'));   -- null = tự động theo điểm
select 'ok 86';
-- ROLLBACK 86: alter table public.leads drop column grade;

-- ============ 87. (24/12/2026 20h15, anh dặn "tự đăng tự duyệt như zalo") FB TỰ CHẠY: tiện ích tự đăng căn Giá tốt vào nhóm + tự bình luận ============
-- Mỗi lần đăng 1 căn vào 1 nhóm ghi 1 dòng: để xoay vòng nhóm (phủ hết nhóm trước) và không đăng trùng căn vào cùng nhóm.
create table if not exists public.fb_out (
  id bigserial primary key,
  unit_id uuid references public.units(id) on delete set null,
  grp text not null, grp_name text,
  status text not null default 'ok' check (status in ('ok','err')),
  note text, at timestamptz not null default now()
);
create index if not exists fb_out_at on public.fb_out(at desc);
create index if not exists fb_out_unit on public.fb_out(unit_id, at desc);
alter table public.fb_out enable row level security;
drop policy if exists fb_out_admin on public.fb_out;
create policy fb_out_admin on public.fb_out for all using (public.is_admin()) with check (public.is_admin());
select 'ok 87', (select count(*) from public.fb_out);
-- ROLLBACK 87: drop table public.fb_out;

-- ============ 88. (24/12/2026 21h40, anh dặn) VỊ TRÍ ĐO KẾT QUẢ FB: mỗi giờ FB thử 1 cách chạy, đo kết quả, cách kém thì đổi ============
create table if not exists public.fb_hours (
  id bigserial primary key,
  hk text not null unique,                 -- giờ VN dạng 2026-12-24T21
  strat text not null,                     -- deu | san | tim
  started_at timestamptz not null default now(),
  n_read int, n_khach int, n_chu int, n_sales int, n_sdt int, n_cmt int, n_post int,
  score numeric, done boolean not null default false
);
alter table public.fb_hours enable row level security;
drop policy if exists fb_hours_admin on public.fb_hours;
create policy fb_hours_admin on public.fb_hours for all using (public.is_admin()) with check (public.is_admin());
select 'ok 88', (select count(*) from public.fb_hours);
-- ROLLBACK 88: drop table public.fb_hours;

-- ============ 89. (24/12/2026 23h, anh chọn trên thẻ) TRỢ LÝ CỦA ANH: bám lịch Zalo-FB + sổ khách, tự xử lý, ghi lại việc đã làm ============
create table if not exists public.assist_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null,            -- tick (1 lượt kiểm) | lam (trợ lý đã tự làm) | anh (việc chờ anh) | canh_bao
  body text,
  ref jsonb,
  done boolean not null default false
);
create index if not exists assist_log_at on public.assist_log (at desc);
alter table public.assist_log enable row level security;
drop policy if exists assist_admin on public.assist_log;
create policy assist_admin on public.assist_log for all using (public.is_admin()) with check (public.is_admin());
insert into public.job_runs(job, window_from, window_to) values ('assist.anh', '07:30', '22:30') on conflict (job) do nothing;
select 'ok 89' as ket_qua, (select count(*) from public.assist_log) as so_dong;
-- ROLLBACK 89: drop table public.assist_log; delete from public.job_runs where job = 'assist.anh';

-- ============ 90. (01/01/2027 10h50, anh duyệt) GHI CHÚ CĂN: người chưa được duyệt tài khoản chỉ nhận dòng Pháp lý ============
-- Trước đây public_unit trả cả Vay, Hiện trạng, Nguồn hàng, PASS thẻ, Cọc cho bất kỳ ai. Sales, CTV, Admin đã duyệt vẫn xem đủ.
do $$ declare src text; a text := $a$'details', nullif($a$; b text := $b$'g')), ''),$b$; begin
  src := pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure);
  if position('is_approved' in src) > 0 then return; end if;
  if (length(src) - length(replace(src, a, ''))) / length(a) <> 1 or (length(src) - length(replace(src, b, ''))) / length(b) <> 1 then raise exception 'KHONG KHOP, chua sua gi'; end if;
  src := replace(src, b, $b$'g')), '') else 'Pháp lý: ' || public.mask_unit_text(substring(u.details from '(?im)^\s*Pháp lý\s*:\s*([^\n]+)'), u.code) end,$b$);
  src := replace(src, a, $a$'details', case when coalesce(public.is_approved(), false) then nullif($a$);
  execute src;
end $$;
select 'ok 90 ' || case when position('is_approved' in pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure)) > 0 then 'pu' else 'NO-pu' end as ket_qua;
-- ROLLBACK 90: trong public_unit, bỏ "case when coalesce(public.is_approved(), false) then" và phần "else 'Pháp lý: ' ... end" quanh 'details'.

-- ============ 91. (01/01/2027 12h51, anh bấm "Ẩn ngay" trên thẻ) ẨN 9 ẢNH GIẤY TỜ khỏi khách, CTV: thêm 9 dòng vào photo_block. Ảnh gốc giữ nguyên.
-- Không ghi đường dẫn ảnh ở đây vì kho mã này công khai; câu lệnh đủ nằm ở máy anh: Documents/MTGroup/quan-ly/91-an-9-anh-giay-to.sql
-- ROLLBACK 91: delete from public.photo_block where note like '%anh duyệt ẩn 01/01/2027';

-- ============ 92. (01/01/2027, luật anh chốt 24/12 + 1/1 2h24) KHÁCH CHỈ THẤY PHÂN KHU: BỎ TÊN TOÀ TRONG CHỮ GỬI RA CHO KHÁCH ============
-- CHƯA CHẠY. Chạy NGUYÊN KHỐI trong Supabase SQL Editor (begin … commit: lỗi giữa chừng thì tự huỷ hết, không sửa nửa vời).
-- Dữ liệu gốc (units.view, details, furnish) KHÔNG đổi; Admin đọc bảng gốc nên thấy nguyên văn; link Sales/Admin không ẩn mã vẫn thấy đủ.
-- Trước đây web khách chỉ che tên toà trên màn hình (TOA trong moi/khach.js, can.html); dữ liệu public_units / public_unit / advisor_ctx / public_hot_units
-- vẫn gửi nguyên chữ "view qua S6", "GH5"… ra trình duyệt (ai mở công cụ mạng là đọc được). Giờ lọc ngay trong hàm trả dữ liệu.
begin;

-- bo_toa: bỏ tên toà S1–S10 (S6, S3.02, S10A, "S 6"), BE/BS/GH/OS + số ("GH5", "GH 5", "BE-10"), dãy toà ("S6-S7", "S1/S2", "GH1 & GH2"),
-- mã căn đầy đủ (S3.02.15.08), kèm chữ dẫn đứng ngay trước: "nhìn", "qua", "sang", "đối diện", "toà/tòa/block".
-- Giữ nguyên tên phân khu, view sông, công viên, số PN, diện tích. "S 65" (không phải toà) không bị bỏ.
create or replace function public.bo_toa(t text) returns text language plpgsql immutable as $$
declare tok text := '(S[0-9]{1,2}|S (10|[1-9])|(BE|BS|GH|OS)[ -]?[0-9]{1,2})[A-Z]?(\.[0-9]{1,4})*\M';
begin
  if t is null or t = '' then return t; end if;
  t := regexp_replace(t, '[ \t]*[,;]?[ \t]*(nhìn\s+)?(qua\s+|sang\s+|đối diện\s+)?((toà|tòa|block)\s+)?\m' || tok || '([ \t]*[-/&+][ \t]*' || tok || ')*', '', 'gi');
  t := regexp_replace(t, '[ \t]*[,;][ \t]*([,;][ \t]*)+', ', ', 'g');       -- ", ," còn sót → ", "
  t := regexp_replace(t, '^[\s,;/&+-]+|[\s,;/&+-]+$', '', 'g');               -- dấu thừa đầu/cuối
  t := regexp_replace(t, '(^|[,;][ \t]*)(view|nhìn ra|nhìn|qua|hướng ra)[ \t]*$', '', 'i');      -- chữ dẫn còn trơ ở cuối ("view S6-S7" → trống)
  t := regexp_replace(t, '^[\s,;/&+-]+|[\s,;/&+-]+$', '', 'g');
  return nullif(t, '');
end $$;
-- Thử (không đụng bảng). Phải ra: sông, công viên | Nội khu | Full nội thất | (trống) | (trống) | hồ bơi | hồ bơi | (trống) | (trống) | diện tích S 65
select public.bo_toa('Qua S6, sông, công viên') a, public.bo_toa('Nội khu, nhìn qua toà GH5') b, public.bo_toa('Full nội thất') c, public.bo_toa('S3.02') d,
       public.bo_toa('view S6-S7') e, public.bo_toa('S1/S2, hồ bơi') f, public.bo_toa('GH 5, hồ bơi') g, public.bo_toa('BE-10') h, public.bo_toa('S10A') i, public.bo_toa('diện tích S 65') k;

-- 92a. Trang chủ (public_units): như mục 85, thêm bo_toa cho view, dir, furnish, phaply
create or replace function public.public_units(p_limit int default 400) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', u.id, 'ref', u.ref, 'zone', u.zone, 'type', u.type, 'area', u.area, 'dir', public.bo_toa(u.dir), 'view', public.bo_toa(public.mask_unit_text(u.view, u.code)),
             'furnish', public.bo_toa(public.mask_unit_text(u.furnish, u.code)), 'price', u.price, 'deal', u.deal, 'hot', coalesce(u.hot,false),
             'phaply', public.bo_toa(public.mask_unit_text(substring(u.details from '(?im)^\s*Pháp lý\s*:\s*([^\n]+)'), u.code)),
             'photo', (select p from unnest(public.public_photos(u.code, u.photos)) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1)) x
    from units u where u.status = 'ok' and coalesce(u.pending, false) = false
    order by coalesce(u.hot,false) desc, u.created_at desc limit least(greatest(coalesce(p_limit, 400), 1), 600)) t
$$;
grant execute on function public.public_units(int) to anon, authenticated;

-- 92b. Trang xem căn (public_unit, đã vá nhiều lần bằng thay chữ): đổi tên hàm cũ thành public_unit_goc (khoá, khách không gọi thẳng được),
-- hàm mới cùng tên gọi hàm cũ rồi lọc chữ. Căn có 'code' trong kết quả = link Sales/Admin không ẩn mã (showc) → giữ nguyên văn.
-- Còn lại: bỏ tên toà ở view, dir, furnish, details, note của căn và 3 căn tương tự, bỏ 'tower' của căn tương tự.
-- LƯU Ý cho lần vá sau: mọi lệnh pg_get_functiondef('public.public_unit(...)') + replace phải đổi sang public.public_unit_goc.
do $$ begin
  if to_regprocedure('public.public_unit_goc(uuid,uuid,boolean)') is null then
    alter function public.public_unit(uuid, uuid, boolean) rename to public_unit_goc;
  end if;
end $$;
revoke execute on function public.public_unit_goc(uuid, uuid, boolean) from public, anon, authenticated;
create or replace function public.bo_toa_can(j jsonb) returns jsonb language plpgsql immutable as $$
declare k text;
begin
  if j is null or jsonb_typeof(j) <> 'object' then return j; end if;
  foreach k in array array['view', 'dir', 'furnish', 'details', 'note'] loop
    if j ? k and jsonb_typeof(j->k) = 'string' then j := jsonb_set(j, array[k], coalesce(to_jsonb(public.bo_toa(j->>k)), 'null'::jsonb)); end if;
  end loop;
  return j;
end $$;
-- Quyền xem mã căn/tầng/toà KHÔNG còn dựa vào link: trước đây ai có link Sales (chứa mã tài khoản Sales) tự gọi lại với p_hide=false là ra mã căn, tầng, toà của mọi căn,
-- và link cũ không có đuôi ẩn mã cũng hiện mã cho khách. Giờ: chỉ NGƯỜI XEM đăng nhập bằng tài khoản đã duyệt là Admin / Sales / Nhân viên mới theo p_hide;
-- còn lại (khách lạ, Khách, CTV) luôn gọi hàm cũ với p_hide=true (ẩn mã, tầng, toà). p_ref vẫn giữ → link cũ vẫn mở, vẫn hiện đúng người giới thiệu.
-- CTV: theo luật CTV (không mã căn, không tầng), không lọc chữ toà. Khách lạ / Khách: lọc thêm chữ toà.
create or replace function public.public_unit(p_id uuid, p_ref uuid default null, p_hide boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$   -- security definer: anon không gọi thẳng được public_unit_goc
declare r jsonb; v profiles%rowtype; staff boolean := false;
begin
  if auth.uid() is not null then select * into v from profiles where id = auth.uid() and status = 'approved'; end if;
  staff := v.id is not null and (v.role = 'admin' or v.kind in ('sales', 'nhanvien'));
  r := public.public_unit_goc(p_id, p_ref, case when staff then coalesce(p_hide, false) else true end);
  if coalesce((r->>'ok')::boolean, false) is false then return r; end if;
  if staff and nullif(r->'unit'->>'code', '') is not null then return r; end if;
  r := jsonb_set(r, '{unit}', (coalesce(r->'unit', '{}'::jsonb) - 'code' - 'floor') || case when v.kind = 'ctv' and not staff then '{}'::jsonb else '{"tower":null}'::jsonb end);
  if v.id is not null and v.kind = 'ctv' and not staff then return r; end if;
  return r || jsonb_build_object('unit', public.bo_toa_can(r->'unit'),
    'similar', coalesce((select jsonb_agg(public.bo_toa_can(s) - 'tower') from jsonb_array_elements(coalesce(r->'similar', '[]'::jsonb)) s), '[]'::jsonb));
end $$;
grant execute on function public.public_unit(uuid, uuid, boolean) to anon, authenticated;

-- 92c. Trợ lý tư vấn trang đầu (advisor_ctx, ai-hoi mode tư vấn gọi bằng khoá anon): như mục 80, bỏ 'tower' và tên toà trong view/dir/furnish/details.
-- Admin (is_admin) vẫn nhận nguyên văn nếu có lúc gọi bằng phiên Admin; trợ lý của Admin trong trang quản lý KHÔNG dùng hàm này.
create or replace function public.advisor_ctx(p_session text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ad boolean := coalesce(public.is_admin(), false);
begin
  if not public.rate_hit('adv:' || left(coalesce(nullif(p_session,''),'?'), 64), 30, 3600) then return jsonb_build_object('ok', false, 'err', 'busy_me'); end if;
  if not public.rate_hit('adv:all', 400, 3600) then return jsonb_build_object('ok', false, 'err', 'busy_all'); end if;
  return jsonb_build_object('ok', true,
    'units', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select jsonb_build_object('id', u.id, 'ref', u.ref, 'zone', u.zone, 'tower', case when ad then u.tower end, 'type', u.type, 'area', u.area,
        'dir', case when ad then u.dir else public.bo_toa(u.dir) end,
        'view', case when ad then public.mask_unit_text(u.view, u.code) else public.bo_toa(public.mask_unit_text(u.view, u.code)) end,
        'furnish', case when ad then public.mask_unit_text(u.furnish, u.code) else public.bo_toa(public.mask_unit_text(u.furnish, u.code)) end,
        'price', u.price, 'deal', u.deal, 'hot', coalesce(u.hot, false), 'has_pass', u.has_pass,
        'details', (select case when ad then d else public.bo_toa(d) end from (select nullif(trim(both E'\n' from regexp_replace(public.mask_unit_text(u.details, u.code), '(^|\n)(Phí|SĐT|Nguồn)[^\n]*', '', 'gi')), '') d) dd),
        'photo', (select p from unnest(public.public_photos(u.code, u.photos)) p where position(upper(replace(u.code,' ','')) in upper(p)) = 0 limit 1)) x
      from units u where u.status = 'ok' and coalesce(u.pending, false) = false
      order by coalesce(u.hot,false) desc, u.created_at desc limit 500) t),
    'kb', (select coalesce(jsonb_agg(m.body order by m.kind, m.id), '[]'::jsonb) from ai_memory m where m.active and m.scope = 'all'));
end $$;
revoke all on function public.advisor_ctx(text) from public;
grant execute on function public.advisor_ctx(text) to anon, authenticated;

-- 92d. public_hot_units (mục 74): trả tên toà + view gốc của căn Giá tốt cho bất kỳ ai. Web và tiện ích KHÔNG còn gọi (đã tìm cả repo, extension, supabase/functions, 01/01)
-- → khoá quyền gọi, giữ hàm để hoàn lại được.
revoke execute on function public.public_hot_units(int) from public, anon, authenticated;

-- 92e. Hàm GHI dữ liệu mà khách lạ đang gọi được (Supabase mặc định cho anon chạy mọi hàm): web chỉ gọi khi đã đăng nhập (ql/, thu/, moi/app.js sau khi me đã duyệt),
-- tiện ích và trang đăng nhập không gọi → khoá với khách, giữ cho người đã đăng nhập.
--   lock_idle_accounts: khoá tài khoản 30 ngày không vào; demote_idle_sales: hạ Sales 15 ngày không cập nhật → CTV; release_holds: nhả căn hết giờ giữ;
--   sales_last_work(p_id): lộ giờ làm việc cuối của một tài khoản nếu biết mã.
revoke execute on function public.lock_idle_accounts() from public, anon;
revoke execute on function public.demote_idle_sales() from public, anon;
revoke execute on function public.release_holds() from public, anon;
revoke execute on function public.sales_last_work(uuid) from public, anon;
grant execute on function public.lock_idle_accounts() to authenticated;
grant execute on function public.demote_idle_sales() to authenticated;
grant execute on function public.release_holds() to authenticated;
grant execute on function public.sales_last_work(uuid) to authenticated;

-- Kiểm: 0 căn còn tên toà trong dữ liệu trang chủ; hàm xem căn đã bọc; public_hot_units đã khoá với anon
select 'ok 92 / public_units con ten toa: ' || (select count(*) from jsonb_array_elements(public.public_units(600)) e
    where coalesce(e->>'view','') || ' ' || coalesce(e->>'furnish','') || ' ' || coalesce(e->>'dir','') ~* '\m(S[0-9]{1,2}|(BE|BS|GH|OS)[ -]?[0-9]{1,2})[A-Z]?\M')
  || ' / public_unit boc: ' || case when position('public_unit_goc' in pg_get_functiondef('public.public_unit(uuid,uuid,boolean)'::regprocedure)) > 0 then 'co' else 'KHONG' end
  || ' / anon goi hot_units: ' || case when has_function_privilege('anon', 'public.public_hot_units(int)', 'execute') then 'CON' else 'da khoa' end
  || ' / anon goi unit_goc: ' || case when has_function_privilege('anon', 'public.public_unit_goc(uuid,uuid,boolean)', 'execute') then 'CON' else 'da khoa' end
  || ' / anon goi lock_idle, demote, release, last_work: ' || (select string_agg(case when has_function_privilege('anon', f, 'execute') then 'CON' else 'khoa' end, ',') from unnest(array['public.lock_idle_accounts()', 'public.demote_idle_sales()', 'public.release_holds()', 'public.sales_last_work(uuid)']) f) as ket_qua;
commit;
-- ROLLBACK 92 (cũng trong begin … commit): drop function public.public_unit(uuid,uuid,boolean); alter function public.public_unit_goc(uuid,uuid,boolean) rename to public_unit;
--   grant execute on function public.public_unit(uuid,uuid,boolean) to anon, authenticated; grant execute on function public.public_hot_units(int) to anon, authenticated;
--   grant execute on function public.lock_idle_accounts(), public.demote_idle_sales(), public.release_holds(), public.sales_last_work(uuid) to anon;
--   rồi chạy lại khối public_units ở mục 85 và khối advisor_ctx ở mục 80.

-- ============ 93. (01/01/2027, CHƯA CHẠY; chạy SAU mục 92 vì dùng bo_toa) TÀI KHOẢN KHÁCH ĐÃ ĐĂNG NHẬP CŨNG CHỈ THẤY PHÂN KHU ============
-- Soát lỗ còn lại sau 92 (đọc mọi bảng/hàm trả units cho người đăng nhập):
--   bảng units: Khách/Chủ không đọc thẳng được (units_select có "not is_ctv()", is_ctv() gồm khach/chunha).
--   public_unit, public_units, advisor_ctx: đã che ở 92. follow_list, owner_units, deals: chỉ căn của chính người đó.
--   CÒN LỘ: units_for_ctv cho mọi tài khoản đã duyệt gọi, Khách/Chủ gọi tay ra tower + mã "Toà S6.01 · MTxxx" + chữ toà trong view/hướng/nội thất/ghi chú của căn Giá tốt.
--   Web không gọi units_for_ctv cho Khách (ql/, thu/, moi/app.js: Khách đọc public_units), nên che ở đây không hỏng trang nào.
-- Sửa: Khách/Chủ (is_owner_acc) nhận tower = null, mã "MT<ref>", chữ qua bo_toa; căn của chính họ giữ nguyên. CTV GIỮ NGUYÊN như cũ (chờ anh quyết).
begin;
create or replace function public.units_for_ctv() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', u.id, 'ref', u.ref,
    'code', case when k.an then 'MT' || u.ref else 'Toà ' || u.tower || ' · MT' || u.ref end,
    'zone', u.zone, 'tower', case when k.an then null else u.tower end, 'type', u.type, 'area', u.area, 'floor', null,
    'dir', case when k.an then public.bo_toa(public.mask_unit_text(u.dir, u.code)) else public.mask_unit_text(u.dir, u.code) end,
    'view', case when k.an then public.bo_toa(public.mask_unit_text(u.view, u.code)) else public.mask_unit_text(u.view, u.code) end,
    'furnish', case when k.an then public.bo_toa(public.mask_unit_text(u.furnish, u.code)) else public.mask_unit_text(u.furnish, u.code) end,
    'price', u.price, 'status', u.status, 'deal', u.deal, 'tier', u.tier, 'hot', u.hot, 'has_pass', u.has_pass, 'pending', u.pending,
    'posted_at', u.posted_at, 'checked_at', u.checked_at, 'created_at', u.created_at, 'updated_at', u.updated_at, 'hold_until', u.hold_until,
    'photos', public.safe_photos(u.code, u.photos), 'source', null,
    'holder_id', case when u.holder_id = auth.uid() then u.holder_id end,
    'hold_note', case when u.holder_id = auth.uid() then u.hold_note end,
    'note', case when u.holder_id = auth.uid() then u.note when o.ow then null else public.mask_unit_text(u.note, u.code) end,
    'details', nullif(trim(both E'\n' from
       case when o.ow then case when k.an then public.bo_toa(regexp_replace(public.mask_unit_text(u.details, u.code), '(^|\n)Phí:[^\n]*', '', 'g')) else regexp_replace(public.mask_unit_text(u.details, u.code), '(^|\n)Phí:[^\n]*', '', 'g') end
            else public.mask_unit_text(u.details, u.code) end), ''))
  from units u, (select public.is_owner_acc() as ow) o,
       lateral (select o.ow and u.holder_id is distinct from auth.uid() as an) k   -- an = Khách/Chủ xem căn không phải của mình
  where public.is_approved() and (not u.pending or u.holder_id = auth.uid()) and (not o.ow or u.hot or u.holder_id = auth.uid())
  order by u.price
$$;
grant execute on function public.units_for_ctv() to authenticated;
revoke execute on function public.units_for_ctv() from public, anon;
commit;
-- Kiểm (chạy được ngay sau): hàm đã có nhánh che toà cho Khách
select 'ok 93 / units_for_ctv che toa cho khach: ' || case when position('bo_toa' in pg_get_functiondef('public.units_for_ctv()'::regprocedure)) > 0 then 'co' else 'CHUA' end
  || ' / anon goi units_for_ctv: ' || case when has_function_privilege('anon', 'public.units_for_ctv()', 'execute') then 'CON' else 'khoa' end as ket_qua;
-- ROLLBACK 93: chạy lại khối units_for_ctv ở mục 67 (dòng "Danh sách căn cho CTV + Khách/Chủ") và grant execute on function public.units_for_ctv() to anon.
