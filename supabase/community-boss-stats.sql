-- Shared Catcube Boss statistics.
-- Run once in Supabase SQL Editor after the existing boss migrations.

create table if not exists public.community_boss_stats (
  player_id text primary key,
  player_name text not null default 'Player',
  total_damage bigint not null default 0,
  hits bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.community_boss_stats enable row level security;
drop policy if exists "Public can read community boss stats" on public.community_boss_stats;
create policy "Public can read community boss stats"
  on public.community_boss_stats for select
  to anon, authenticated using (true);

grant select on public.community_boss_stats to anon, authenticated;
revoke insert, update, delete on public.community_boss_stats from anon, authenticated;

create or replace function public.record_community_boss_hit(
  p_player_id text,
  p_player_name text,
  p_damage integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player_id text := left(trim(coalesce(p_player_id, '')), 80);
  v_player_name text := left(regexp_replace(trim(coalesce(p_player_name, 'Player')), '[<>[:cntrl:]]', '', 'g'), 18);
  v_damage integer := greatest(0, least(coalesce(p_damage, 0), 20));
begin
  if v_player_id = '' or v_damage < 1 then
    return;
  end if;

  insert into public.community_boss_stats(player_id, player_name, total_damage, hits, updated_at)
  values (v_player_id, coalesce(nullif(v_player_name, ''), 'Player'), v_damage, 1, now())
  on conflict (player_id) do update
    set player_name = excluded.player_name,
        total_damage = public.community_boss_stats.total_damage + excluded.total_damage,
        hits = public.community_boss_stats.hits + 1,
        updated_at = now();
end;
$$;

revoke all on function public.record_community_boss_hit(text, text, integer) from public;
grant execute on function public.record_community_boss_hit(text, text, integer) to anon, authenticated;

notify pgrst, 'reload schema';
