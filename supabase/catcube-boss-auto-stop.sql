-- Catcube Boss: automatically stop the shared live event when shared boss HP reaches zero.
-- Run once in Supabase SQL Editor. Keeps the random 1-20 damage behavior.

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

NOTIFY pgrst, 'reload schema';
