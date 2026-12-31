-- Money and items are read-only for players; every change goes through the functions below.
create table public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cash int not null default 500 check (cash >= 0),
  bank int not null default 1000 check (bank >= 0),
  job_started_at timestamptz,
  job_target int
);
create table public.inventory (
  user_id uuid references auth.users(id) on delete cascade,
  item text not null check (item in ('water','sandwich','medkit')),
  qty int not null check (qty >= 0),
  primary key (user_id, item)
);
create table public.ledger (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  amount int not null,
  created_at timestamptz not null default now()
);
alter table public.wallets enable row level security;
alter table public.inventory enable row level security;
alter table public.ledger enable row level security;
create policy "own wallet" on public.wallets for select using (auth.uid() = user_id);
create policy "own inventory" on public.inventory for select using (auth.uid() = user_id);
create policy "own ledger" on public.ledger for select using (auth.uid() = user_id);
revoke all on public.wallets, public.inventory, public.ledger from anon, authenticated;
grant select on public.wallets, public.inventory, public.ledger to authenticated;

create function public.economy(action text, amount int default 0, item text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  w wallets;
  price int;
begin
  if uid is null then raise exception 'Giriş gerekli'; end if;
  insert into wallets(user_id) values (uid) on conflict do nothing;
  select * into w from wallets where user_id = uid for update; -- serialises concurrent requests

  if action in ('deposit','withdraw') then
    if amount is null or amount <= 0 then raise exception 'Geçersiz tutar'; end if;
    if action = 'deposit' then
      if w.cash < amount then raise exception 'Yeterli nakit yok'; end if;
      w.cash := w.cash - amount; w.bank := w.bank + amount;
    else
      if w.bank < amount then raise exception 'Yeterli bakiye yok'; end if;
      w.bank := w.bank - amount; w.cash := w.cash + amount;
    end if;
    insert into ledger(user_id, kind, amount) values (uid, action, amount);
  elsif action = 'buy' then
    price := case economy.item when 'water' then 10 when 'sandwich' then 25 when 'medkit' then 150 end;
    if price is null then raise exception 'Bilinmeyen eşya'; end if;
    if w.cash < price then raise exception 'Yeterli nakit yok'; end if;
    w.cash := w.cash - price;
    insert into inventory as i values (uid, economy.item, 1)
      on conflict (user_id, item) do update set qty = i.qty + 1;
    insert into ledger(user_id, kind, amount) values (uid, 'buy:' || economy.item, -price);
  elsif action = 'use' then
    update inventory i set qty = i.qty - 1 where i.user_id = uid and i.item = economy.item and i.qty > 0;
    if not found then raise exception 'Envanterde yok'; end if;
  elsif action = 'job_start' then
    if w.job_started_at is not null then raise exception 'Zaten bir teslimatın var'; end if;
    w.job_started_at := now(); w.job_target := floor(random() * 4);
  elsif action = 'job_finish' then
    if w.job_started_at is null then raise exception 'Aktif teslimat yok'; end if;
    if now() - w.job_started_at < interval '8 seconds' then raise exception 'Teslimat için çok erken'; end if;
    w.cash := w.cash + 120; w.job_started_at := null; w.job_target := null;
    insert into ledger(user_id, kind, amount) values (uid, 'courier', 120);
  elsif action <> 'state' then
    raise exception 'Bilinmeyen işlem';
  end if;

  update wallets set cash = w.cash, bank = w.bank, job_started_at = w.job_started_at, job_target = w.job_target
    where user_id = uid;
  return jsonb_build_object('cash', w.cash, 'bank', w.bank, 'target', w.job_target,
    'items', coalesce((select jsonb_object_agg(i.item, i.qty) from inventory i where i.user_id = uid and i.qty > 0), '{}'::jsonb));
end $$;
revoke all on function public.economy(text, int, text) from public, anon;
grant execute on function public.economy(text, int, text) to authenticated;
