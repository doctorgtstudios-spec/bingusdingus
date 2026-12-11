-- Catcube Boss: server-generated random damage for every successful hit.
-- Run once in Supabase SQL Editor.

drop function if exists public.damage_community_boss();

create function public.damage_community_boss()
returns table (hp integer, max_hp integer, defeated_at timestamptz, damage integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_damage integer := floor(random() * 20)::integer + 1;
  v_applied_damage integer := 0;
begin
  update public.community_boss_state as boss
  set hp = greatest(0, boss.hp - v_damage),
      updated_at = now(),
      defeated_at = case
        when boss.hp <= v_damage then coalesce(boss.defeated_at, now())
        else boss.defeated_at
      end
  where boss.id = 1 and boss.hp > 0;

  if found then
    v_applied_damage := v_damage;
  end if;

  return query
  select boss.hp, boss.max_hp, boss.defeated_at, v_applied_damage
  from public.community_boss_state as boss
  where boss.id = 1;
end;
$$;

revoke all on function public.damage_community_boss() from public;
grant execute on function public.damage_community_boss() to anon, authenticated;

notify pgrst, 'reload schema';
