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

DROP FUNCTION IF EXISTS public.damage_community_boss();

CREATE FUNCTION public.damage_community_boss()
RETURNS TABLE (hp integer, max_hp integer, defeated_at timestamptz, damage integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_damage integer := floor(random() * 20)::integer + 1;
  v_applied_damage integer := 0;
  v_hp integer;
BEGIN
  UPDATE public.community_boss_state AS boss
  SET hp = greatest(0, boss.hp - v_damage),
      updated_at = now(),
      defeated_at = CASE
        WHEN boss.hp <= v_damage THEN coalesce(boss.defeated_at, now())
        ELSE boss.defeated_at
      END
  WHERE boss.id = 1 AND boss.hp > 0
  RETURNING boss.hp INTO v_hp;

  IF FOUND THEN
    v_applied_damage := v_damage;
  END IF;

  -- Stop only the Catcube Boss mode; preserve any other active live events.
  IF EXISTS (
    SELECT 1 FROM public.community_boss_state
    WHERE id = 1 AND hp = 0 AND defeated_at IS NOT NULL
  ) THEN
    UPDATE public.site_settings AS settings
    SET setting_value = (
      (
        jsonb_set(
          coalesce(nullif(settings.setting_value, '')::jsonb, '{}'::jsonb),
          '{events}',
          coalesce(
            (
              SELECT jsonb_agg(item.value)
              FROM jsonb_array_elements(
                CASE
                  WHEN jsonb_typeof(coalesce(nullif(settings.setting_value, '')::jsonb, '{}'::jsonb)->'events') = 'array'
                  THEN coalesce(nullif(settings.setting_value, '')::jsonb, '{}'::jsonb)->'events'
                  ELSE '[]'::jsonb
                END
              ) AS item(value)
              WHERE item.value <> '"community-boss"'::jsonb
            ),
            '[]'::jsonb
          )
        ) - 'bossStartedAt'
      )
      || CASE
        WHEN coalesce(nullif(settings.setting_value, '')::jsonb, '{}'::jsonb)->>'mode' = 'community-boss'
        THEN jsonb_build_object('mode', 'off')
        ELSE '{}'::jsonb
      END
    )::text,
    updated_at = now()
    WHERE settings.setting_key = 'site_event';
  END IF;

  RETURN QUERY
  SELECT boss.hp, boss.max_hp, boss.defeated_at, v_applied_damage
  FROM public.community_boss_state AS boss
  WHERE boss.id = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.damage_community_boss() FROM public;
GRANT EXECUTE ON FUNCTION public.damage_community_boss() TO anon, authenticated;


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
