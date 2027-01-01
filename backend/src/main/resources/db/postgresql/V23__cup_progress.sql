ALTER TABLE matches ADD CONSTRAINT ck_cup_progress
    CHECK (advanced_to IS NULL OR status = 'COMPLETED') NOT VALID;
