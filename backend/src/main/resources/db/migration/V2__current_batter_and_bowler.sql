ALTER TABLE innings ADD COLUMN current_striker_id BIGINT NULL;
ALTER TABLE innings ADD COLUMN current_non_striker_id BIGINT NULL;
ALTER TABLE innings ADD COLUMN current_bowler_id BIGINT NULL;

ALTER TABLE innings ADD CONSTRAINT fk_innings_current_striker FOREIGN KEY (current_striker_id) REFERENCES players(id);
ALTER TABLE innings ADD CONSTRAINT fk_innings_current_non_striker FOREIGN KEY (current_non_striker_id) REFERENCES players(id);
ALTER TABLE innings ADD CONSTRAINT fk_innings_current_bowler FOREIGN KEY (current_bowler_id) REFERENCES players(id);
