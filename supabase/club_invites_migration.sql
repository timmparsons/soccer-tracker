-- Fuzzy club matching, so "Sparta Tacoma FC" finds "Sparta Tacoma" instead of
-- creating a duplicate club with a split leaderboard.
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Empty query: clubs with the most players first (newest breaks ties).
-- With a query: name matches plus near-misses, closest first.
CREATE OR REPLACE FUNCTION search_clubs(q text DEFAULT '')
RETURNS TABLE (id uuid, name text, logo_url text, player_count int)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, extensions
AS $$
  WITH counted AS (
    SELECT c.id, c.name, c.logo_url, c.created_at,
      (SELECT count(*) FROM profiles p
        WHERE p.club_id = c.id AND p.is_coach IS NOT TRUE AND p.onboarding_completed IS TRUE)::int AS player_count
    FROM clubs c
  )
  SELECT id, name, logo_url, player_count FROM counted
  WHERE coalesce(trim(q), '') = ''
    OR name ILIKE '%' || trim(q) || '%'
    OR similarity(name, trim(q)) > 0.3
    OR word_similarity(trim(q), name) > 0.5
  ORDER BY
    CASE WHEN coalesce(trim(q), '') = '' THEN 0 ELSE similarity(name, trim(q)) END DESC,
    player_count DESC,
    created_at DESC
  LIMIT CASE WHEN coalesce(trim(q), '') = '' THEN 8 ELSE 10 END;
$$;

GRANT EXECUTE ON FUNCTION search_clubs(text) TO anon, authenticated;

-- Lets a coach take ownership of a club nobody owns yet (e.g. one a player added).
-- Ownership is what lets them edit the club's name and logo under clubs_update.
CREATE OR REPLACE FUNCTION claim_club(p_club_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_coach IS TRUE) THEN
    RETURN false;
  END IF;
  UPDATE clubs SET created_by = auth.uid() WHERE id = p_club_id AND created_by IS NULL;
  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION claim_club(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION claim_club(uuid) TO authenticated;
