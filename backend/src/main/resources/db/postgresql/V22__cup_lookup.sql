CREATE INDEX idx_cup_lookup ON matches (upper(cup_name)) WHERE cup_name IS NOT NULL;
