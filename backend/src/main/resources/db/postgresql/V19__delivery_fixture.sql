ALTER TABLE innings ADD CONSTRAINT uq_innings_fixture UNIQUE (id, match_id);
ALTER TABLE ball_events ADD CONSTRAINT fk_delivery_fixture
    FOREIGN KEY (innings_id, match_id) REFERENCES innings (id, match_id) NOT VALID;
