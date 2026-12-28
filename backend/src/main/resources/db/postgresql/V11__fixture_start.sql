CREATE INDEX idx_fixture_start ON matches (scheduled_at) WHERE scheduled_at IS NOT NULL;
