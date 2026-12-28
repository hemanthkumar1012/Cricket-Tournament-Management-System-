ALTER TABLE innings ADD CONSTRAINT ck_distinct_batters
    CHECK (current_striker_id <> current_non_striker_id) NOT VALID;
