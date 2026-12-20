ALTER TABLE matches
    ADD COLUMN cup_name VARCHAR(80),
    ADD COLUMN cup_slot INTEGER,
    ADD COLUMN cup_attempt INTEGER,
    ADD COLUMN advanced_to BIGINT,
    ADD CONSTRAINT uq_cup_fixture UNIQUE (cup_name, cup_slot, cup_attempt),
    ADD CONSTRAINT fk_next_fixture FOREIGN KEY (advanced_to) REFERENCES matches(id);
