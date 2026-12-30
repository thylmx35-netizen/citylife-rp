-- CITYLIFE RP: persistent first-pass roleplay systems.
-- Run after 001_profiles.sql and 002_economy.sql in the Supabase SQL editor.

create table if not exists public.player_jobs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  job_key text not null check (job_key in ('courier','mechanic','taxi','bus_driver','shop_owner','city_worker','police','doctor','paramedic','security')),
  level integer not null default 1 check (level between 1 and 100),
  xp integer not null default 0 check (xp >= 0),
  updated_at timestamptz not null default now()
);
-- Keep this migration safe for projects that ran an earlier draft of this file.
alter table public.player_jobs drop constraint if exists player_jobs_job_key_check;
alter table public.player_jobs add constraint player_jobs_job_key_check
  check (job_key in ('courier','mechanic','taxi','bus_driver','shop_owner','city_worker','police','doctor','paramedic','security'));

create table if not exists public.owned_vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  model_key text not null check (model_key in ('sedan','suv','coupe')),
  display_name text not null,
  plate text not null unique,
  color text not null default '#315b87' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  fuel numeric(5,2) not null default 100 check (fuel between 0 and 100),
  condition integer not null default 100 check (condition between 0 and 100),
  stored boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  property_key text not null unique,
  title text not null,
  property_type text not null check (property_type in ('apartment','house','shop')),
  price integer not null check (price > 0),
  district text not null,
  world_x numeric(8,2) not null default 0,
  world_z numeric(8,2) not null default 0,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.properties (property_key, title, property_type, price, district, world_x, world_z)
values
  ('central-studio-01', 'Merkez Stüdyo Daire', 'apartment', 18000, 'Merkez', -32, 24),
  ('chinar-apartment-02', 'Çınar Mahallesi Dairesi', 'apartment', 26000, 'Çınar Mahallesi', -112, 18),
  ('marina-flat-03', 'Marina Manzaralı Daire', 'apartment', 42000, 'Marina', 140, 72),
  ('old-town-shop-01', 'Eski Şehir Dükkânı', 'shop', 65000, 'Merkez', 28, -66)
on conflict (property_key) do nothing;

create table if not exists public.phone_messages (
  id bigserial primary key,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 240),
  sent_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);
create index if not exists phone_messages_inbox_idx on public.phone_messages (recipient_id, sent_at desc);
create index if not exists phone_messages_outbox_idx on public.phone_messages (sender_id, sent_at desc);

create table if not exists public.player_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  graphics text not null default 'High' check (graphics in ('Low','Medium','High','Ultra')),
  master_volume numeric(4,3) not null default 0.8 check (master_volume between 0 and 1),
  sfx_volume numeric(4,3) not null default 0.8 check (sfx_volume between 0 and 1),
  updated_at timestamptz not null default now()
);

alter table public.player_jobs enable row level security;
alter table public.owned_vehicles enable row level security;
alter table public.properties enable row level security;
alter table public.phone_messages enable row level security;
alter table public.player_settings enable row level security;

create policy "own job read" on public.player_jobs for select to authenticated using (auth.uid() = user_id);
create policy "own vehicles read" on public.owned_vehicles for select to authenticated using (auth.uid() = owner_id);
create policy "authenticated property listings read" on public.properties for select to authenticated using (true);
create policy "own messages read" on public.phone_messages for select to authenticated using (auth.uid() = sender_id or auth.uid() = recipient_id);
create policy "own settings read" on public.player_settings for select to authenticated using (auth.uid() = user_id);

revoke all on public.player_jobs, public.owned_vehicles, public.properties, public.phone_messages, public.player_settings from anon, authenticated;
grant select on public.player_jobs, public.owned_vehicles, public.properties, public.phone_messages, public.player_settings to authenticated;

create or replace function public.citylife_action(p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.wallets;
  v_job text;
  v_model text;
  v_price integer;
  v_property public.properties;
  v_recipient uuid;
  v_body text;
  v_color text;
  v_plate text;
begin
  if v_uid is null then raise exception 'Giriş gerekli'; end if;

  if p_action = 'state' then
    insert into public.wallets(user_id) values (v_uid) on conflict do nothing;
    return jsonb_build_object(
      'wallet', (select jsonb_build_object('cash', cash, 'bank', bank) from public.wallets where user_id = v_uid),
      'job', (select to_jsonb(j) from public.player_jobs j where j.user_id = v_uid),
      'vehicles', coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc) from public.owned_vehicles v where v.owner_id = v_uid), '[]'::jsonb),
      'properties', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.properties p where p.owner_id = v_uid), '[]'::jsonb),
      'listings', coalesce((select jsonb_agg(to_jsonb(p) order by p.price) from public.properties p where p.owner_id is null), '[]'::jsonb),
      'inbox', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'sender_id', m.sender_id, 'sender_name', coalesce(p.name, 'Şehir sakini'), 'body', m.body, 'sent_at', m.sent_at, 'read_at', m.read_at) order by m.sent_at desc) from (select id, sender_id, body, sent_at, read_at from public.phone_messages where recipient_id = v_uid order by sent_at desc limit 20) m left join public.profiles p on p.user_id = m.sender_id), '[]'::jsonb)
    );
  elsif p_action = 'job_select' then
    v_job := p_payload->>'job';
    if v_job not in ('courier','mechanic','taxi','bus_driver','shop_owner','city_worker','police','doctor','paramedic','security') then
      raise exception 'Geçersiz meslek';
    end if;
    insert into public.player_jobs(user_id, job_key) values (v_uid, v_job)
      on conflict (user_id) do update set job_key = excluded.job_key, updated_at = now();
    return jsonb_build_object('success', true, 'job', v_job);
  elsif p_action = 'vehicle_buy' then
    v_model := p_payload->>'model';
    v_price := case v_model when 'sedan' then 9000 when 'suv' then 18000 when 'coupe' then 26000 else null end;
    if v_price is null then raise exception 'Bilinmeyen araç modeli'; end if;
    v_color := coalesce(p_payload->>'color', '#315b87');
    if v_color !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Geçersiz araç rengi'; end if;
    insert into public.wallets(user_id) values (v_uid) on conflict do nothing;
    select * into v_wallet from public.wallets where user_id = v_uid for update;
    if v_wallet.cash < v_price then raise exception 'Yeterli nakit yok'; end if;
    update public.wallets set cash = cash - v_price where user_id = v_uid;
    v_plate := 'CL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    insert into public.owned_vehicles(owner_id, model_key, display_name, plate, color)
    values (v_uid, v_model, case v_model when 'sedan' then 'Şehir Sedanı' when 'suv' then 'Şehir SUV' else 'Sport Coupe' end, v_plate, v_color);
    insert into public.ledger(user_id, kind, amount) values (v_uid, 'vehicle:' || v_model, -v_price);
    return jsonb_build_object('success', true, 'plate', v_plate, 'cash', v_wallet.cash - v_price);
  elsif p_action = 'property_buy' then
    select * into v_property from public.properties where property_key = p_payload->>'property_key' for update;
    if not found then raise exception 'Mülk bulunamadı'; end if;
    if v_property.owner_id is not null then raise exception 'Bu mülk artık satılık değil'; end if;
    insert into public.wallets(user_id) values (v_uid) on conflict do nothing;
    select * into v_wallet from public.wallets where user_id = v_uid for update;
    if v_wallet.cash < v_property.price then raise exception 'Yeterli nakit yok'; end if;
    update public.wallets set cash = cash - v_property.price where user_id = v_uid;
    update public.properties set owner_id = v_uid, updated_at = now() where id = v_property.id;
    insert into public.ledger(user_id, kind, amount) values (v_uid, 'property:' || v_property.property_key, -v_property.price);
    return jsonb_build_object('success', true, 'property', v_property.title, 'cash', v_wallet.cash - v_property.price);
  elsif p_action = 'phone_send' then
    v_body := trim(coalesce(p_payload->>'body',''));
    if char_length(v_body) < 1 or char_length(v_body) > 240 then raise exception 'Mesaj 1-240 karakter olmalı'; end if;
    select user_id into v_recipient from public.profiles where lower(name) = lower(trim(p_payload->>'recipient_name')) limit 1;
    if v_recipient is null then raise exception 'Bu oyuncu adıyla kayıtlı hesap bulunamadı'; end if;
    if v_recipient = v_uid then raise exception 'Kendine mesaj gönderemezsin'; end if;
    insert into public.phone_messages(sender_id, recipient_id, body) values (v_uid, v_recipient, v_body);
    return jsonb_build_object('success', true);
  else
    raise exception 'Bilinmeyen işlem';
  end if;
end;
$$;

revoke all on function public.citylife_action(text, jsonb) from public, anon;
grant execute on function public.citylife_action(text, jsonb) to authenticated;
