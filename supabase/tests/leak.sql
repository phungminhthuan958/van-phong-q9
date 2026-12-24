-- Test rò rỉ (P0, 24/12/2026). Chạy cả khối trong SQL Editor; mọi dòng "lo" phải = 0. Chỉ đọc, chỉ tạo bảng tạm.

drop table if exists leak_out; create temp table leak_out(vai text, muc text, lo int);
grant all on leak_out to anon, authenticated;

-- 1) Khách (anon) xem trang ngoài
set role anon;
insert into leak_out
select 'anon', 'public_units: SĐT', count(*) from jsonb_array_elements(public.public_units(600)) x where (x - 'id' - 'photo')::text ~ '(^|[^0-9])0[35789][0-9]{8}([^0-9]|$)'
union all select 'anon', 'public_units: mã căn/tầng', count(*) from jsonb_array_elements(public.public_units(600)) x
  where x ? 'code' or x ? 'floor' or (x->>'phaply') ~* '[A-Z]{1,3}[0-9]{0,2}([.][0-9]{1,3}){2,3}|tầng\s*[0-9]'
union all select 'anon', 'public_units: phí/nguồn/chủ', count(*) from jsonb_array_elements(public.public_units(600)) x
  where x ?| array['owner_phone','poster_phone','source','holder_id','note','fee','details'];
-- anon không đọc thẳng được bảng nội bộ (RLS trả 0 dòng hoặc lỗi quyền)
do $$ declare n int; t text; begin
  foreach t in array array['units','unit_private','leads','outbox','audit_logs','job_runs','zalo_chat','zalo_out'] loop
    begin execute format('select count(*) from public.%I', t) into n; exception when others then n := 0; end;
    insert into leak_out values ('anon', 'select thẳng ' || t, n);
  end loop; end $$;
reset role;

-- 2) CTV đang hoạt động (lấy 1 tài khoản CTV thật, chỉ đọc)
select set_config('request.jwt.claims', json_build_object('sub', (select id from public.profiles where kind = 'ctv' and status = 'approved' limit 1), 'role', 'authenticated')::text, false);
set role authenticated;
insert into leak_out
select 'ctv', 'units_for_ctv: mã căn/tầng', count(*) from public.units_for_ctv() x
  where (x->>'code') !~ '^Toà ' or (x->>'floor') is not null or coalesce(x->>'details','') ~* '[A-Z]{1,3}[0-9]{0,2}([.][0-9]{1,3}){2,3}'
union all select 'ctv', 'units_for_ctv: SĐT', count(*) from public.units_for_ctv() x where (x - 'id' - 'holder_id' - 'photos')::text ~ '(^|[^0-9])0[35789][0-9]{8}([^0-9]|$)'
union all select 'ctv', 'units_for_ctv: phí người khác', count(*) from public.units_for_ctv() x where x->>'holder_id' is null and coalesce(x->>'details','') ~* '(^|\n)Phí:';
insert into leak_out select 'ctv', 'select thẳng unit_private', count(*) from public.unit_private;
insert into leak_out select 'ctv', 'select thẳng audit_logs', count(*) from public.audit_logs;
insert into leak_out select 'ctv', 'select thẳng outbox', count(*) from public.outbox;
reset role;

select set_config('request.jwt.claims', '', false);
select string_agg(vai || ' | ' || muc || ' | ' || lo, E'\n' order by vai, muc) as ket_qua from leak_out;

