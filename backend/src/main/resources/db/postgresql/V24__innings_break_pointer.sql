ALTER TABLE matches ADD CONSTRAINT ck_interval_chase
    CHECK (status <> 'INNINGS_BREAK' OR current_innings = 2) NOT VALID;
