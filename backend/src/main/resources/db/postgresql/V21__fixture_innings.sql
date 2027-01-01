ALTER TABLE matches ADD CONSTRAINT ck_fixture_innings CHECK (
    (status NOT IN ('SCHEDULED', 'ABANDONED') OR current_innings = 0)
    AND (status <> 'LIVE' OR current_innings IN (1, 2))
) NOT VALID;
