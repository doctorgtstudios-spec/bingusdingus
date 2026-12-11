-- Bingus Dingus community boss live event
-- Run this once in Supabase SQL Editor.

create table if not exists public.community_boss_state (
  id integer primary key check (id = 1),
  hp integer not null default 1000 check (hp >= 0),
  max_hp integer not null default 1000 check (max_hp > 0),
  updated_at timestamptz not null default now(),
  defeated_at timestamptz
);

insert into public.community_boss_state (id, hp, max_hp)
values (1, 1000, 1000)
on conflict (id) do nothing;

alter table public.community_boss_state enable row level security;

drop policy if exists "Anyone can read community boss state" on public.community_boss_state;
create policy "Anyone can read community boss state"
on public.community_boss_state for select
to anon, authenticated
using (true);

grant select on public.community_boss_state to anon, authenticated;

create or replace function public.damage_community_boss()
returns table (hp integer, max_hp integer, defeated_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.community_boss_state as boss
  set hp = greatest(0, boss.hp - 1),
      updated_at = now(),
      defeated_at = case when boss.hp <= 1 then coalesce(boss.defeated_at, now()) else boss.defeated_at end
  where boss.id = 1 and boss.hp > 0;

  return query
  select boss.hp, boss.max_hp, boss.defeated_at
  from public.community_boss_state as boss
  where boss.id = 1;
end;
$$;

create or replace function public.reset_community_boss()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.admin_users
    where user_id = auth.uid()
  ) then
    raise exception 'Only site admins can reset the community boss.';
  end if;

  update public.community_boss_state
  set hp = max_hp, defeated_at = null, updated_at = now()
  where id = 1;
end;
$$;

revoke all on function public.damage_community_boss() from public;
grant execute on function public.damage_community_boss() to anon, authenticated;
revoke all on function public.reset_community_boss() from public;
grant execute on function public.reset_community_boss() to authenticated;

notify pgrst, 'reload schema';
