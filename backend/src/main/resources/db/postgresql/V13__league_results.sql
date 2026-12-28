CREATE INDEX idx_league_results ON matches (scheduled_at DESC NULLS LAST, id DESC)
    WHERE cup_name IS NULL AND status IN ('COMPLETED', 'ABANDONED');
