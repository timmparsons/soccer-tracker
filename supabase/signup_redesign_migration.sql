-- Parent's name for accounts a parent sets up for their child
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS parent_name text;

-- The club picker now sits on the Create Account page, before there's a session.
-- Teams are already readable by everyone; this matches it for club names.
CREATE POLICY "clubs_select_anon" ON clubs FOR SELECT TO anon USING (true);
