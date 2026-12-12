-- Catcube Boss damage fix.
-- Run this in Supabase SQL Editor to replace the current damage RPC.
CREATE OR REPLACE FUNCTION public.damage_community_boss()
RETURNS TABLE (hp integer, max_hp integer, defeated_at timestamptz, damage integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_damage integer := floor(random() * 20)::integer + 1;
  v_applied_damage integer := 0;
  v_boss public.community_boss_state%ROWTYPE;
BEGIN
  -- Lock the shared row so simultaneous hits cannot overwrite one another.
  SELECT *
  INTO v_boss
  FROM public.community_boss_state
  WHERE id = 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Community boss state is missing. Run supabase/live-events-boss.sql.';
  END IF;

  -- Return the exact amount removed from HP, always 1-20 for a living boss.
  IF v_boss.hp > 0 THEN
    v_applied_damage := LEAST(v_damage, v_boss.hp);

    UPDATE public.community_boss_state AS boss
    SET hp = v_boss.hp - v_applied_damage,
        updated_at = now(),
        defeated_at = CASE
          WHEN v_boss.hp <= v_applied_damage THEN coalesce(v_boss.defeated_at, now())
          ELSE v_boss.defeated_at
        END
    WHERE boss.id = 1
    RETURNING boss.* INTO v_boss;
  END IF;

  -- Stop only the Catcube Boss mode; preserve any other active live events.
  IF v_boss.hp = 0 AND v_boss.defeated_at IS NOT NULL THEN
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
  SELECT v_boss.hp, v_boss.max_hp, v_boss.defeated_at, v_applied_damage;
END;
$$;

REVOKE ALL ON FUNCTION public.damage_community_boss() FROM public;
GRANT EXECUTE ON FUNCTION public.damage_community_boss() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
