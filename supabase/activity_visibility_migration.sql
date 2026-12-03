-- Who sees a player's activity: everyone (feed, club + global boards) or only their team
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS activity_visibility text NOT NULL DEFAULT 'everyone'
  CHECK (activity_visibility IN ('everyone', 'team'));

-- Moves every team a coach runs (and its players) into a club. Security definer
-- because the profiles RLS only lets a coach touch players on their own team_id,
-- which misses coaches running more than one team.
CREATE OR REPLACE FUNCTION set_coach_club(p_club_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_coach) THEN
    RAISE EXCEPTION 'Only coaches can change their club';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM clubs WHERE id = p_club_id) THEN
    RAISE EXCEPTION 'Club not found';
  END IF;

  UPDATE teams SET club_id = p_club_id WHERE coach_id = auth.uid();
  UPDATE profiles SET club_id = p_club_id
    WHERE id = auth.uid()
       OR team_id IN (SELECT id FROM teams WHERE coach_id = auth.uid());
END;
$$;

REVOKE ALL ON FUNCTION set_coach_club(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION set_coach_club(uuid) TO authenticated;
