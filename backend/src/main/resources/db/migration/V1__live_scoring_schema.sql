-- Preserve the legacy table names while adding the live-scoring columns.
CREATE TABLE IF NOT EXISTS teams (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    team_name VARCHAR(120) NOT NULL,
    captain VARCHAR(120) NOT NULL,
    matches_played INT NOT NULL DEFAULT 0,
    wins INT NOT NULL DEFAULT 0,
    losses INT NOT NULL DEFAULT 0,
    points INT NOT NULL DEFAULT 0
);

ALTER TABLE teams ADD COLUMN short_name VARCHAR(12) NULL;
CREATE UNIQUE INDEX uk_teams_team_name ON teams (team_name);

CREATE TABLE IF NOT EXISTS matches (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    team1_id BIGINT NOT NULL,
    team2_id BIGINT NOT NULL,
    team1_score INT NOT NULL DEFAULT 0,
    team2_score INT NOT NULL DEFAULT 0,
    winner_id BIGINT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
    CONSTRAINT fk_matches_team1 FOREIGN KEY (team1_id) REFERENCES teams(id),
    CONSTRAINT fk_matches_team2 FOREIGN KEY (team2_id) REFERENCES teams(id),
    CONSTRAINT fk_matches_winner FOREIGN KEY (winner_id) REFERENCES teams(id)
);

ALTER TABLE matches ADD COLUMN venue VARCHAR(180) NULL;
ALTER TABLE matches ADD COLUMN scheduled_at DATETIME(6) NULL;
ALTER TABLE matches ADD COLUMN overs_per_innings INT NOT NULL DEFAULT 20;
ALTER TABLE matches ADD COLUMN toss_winner_id BIGINT NULL;
ALTER TABLE matches ADD COLUMN toss_decision VARCHAR(8) NULL;
ALTER TABLE matches ADD COLUMN current_innings INT NOT NULL DEFAULT 0;
ALTER TABLE matches ADD COLUMN result VARCHAR(180) NULL;
ALTER TABLE matches ADD CONSTRAINT fk_matches_toss_winner FOREIGN KEY (toss_winner_id) REFERENCES teams(id);

CREATE TABLE players (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    player_role VARCHAR(24) NOT NULL,
    team_id BIGINT NOT NULL,
    CONSTRAINT fk_players_team FOREIGN KEY (team_id) REFERENCES teams(id),
    INDEX idx_players_team (team_id)
);

CREATE TABLE innings (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    match_id BIGINT NOT NULL,
    innings_number INT NOT NULL,
    batting_team_id BIGINT NOT NULL,
    bowling_team_id BIGINT NOT NULL,
    runs INT NOT NULL DEFAULT 0,
    wickets INT NOT NULL DEFAULT 0,
    legal_balls INT NOT NULL DEFAULT 0,
    extras INT NOT NULL DEFAULT 0,
    target INT NULL,
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_innings_match FOREIGN KEY (match_id) REFERENCES matches(id),
    CONSTRAINT fk_innings_batting_team FOREIGN KEY (batting_team_id) REFERENCES teams(id),
    CONSTRAINT fk_innings_bowling_team FOREIGN KEY (bowling_team_id) REFERENCES teams(id),
    CONSTRAINT uk_innings_match_number UNIQUE (match_id, innings_number)
);

CREATE TABLE ball_events (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    innings_id BIGINT NOT NULL,
    match_id BIGINT NOT NULL,
    sequence_number BIGINT NOT NULL,
    over_number INT NOT NULL,
    ball_in_over INT NOT NULL,
    striker_id BIGINT NOT NULL,
    non_striker_id BIGINT NOT NULL,
    bowler_id BIGINT NOT NULL,
    runs_off_bat INT NOT NULL DEFAULT 0,
    extra_type VARCHAR(16) NOT NULL DEFAULT 'NONE',
    extra_runs INT NOT NULL DEFAULT 0,
    is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
    dismissal_type VARCHAR(24) NULL,
    player_out_id BIGINT NULL,
    commentary VARCHAR(240) NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_ball_innings FOREIGN KEY (innings_id) REFERENCES innings(id),
    CONSTRAINT fk_ball_striker FOREIGN KEY (striker_id) REFERENCES players(id),
    CONSTRAINT fk_ball_non_striker FOREIGN KEY (non_striker_id) REFERENCES players(id),
    CONSTRAINT fk_ball_bowler FOREIGN KEY (bowler_id) REFERENCES players(id),
    CONSTRAINT fk_ball_player_out FOREIGN KEY (player_out_id) REFERENCES players(id),
    CONSTRAINT uk_ball_match_sequence UNIQUE (match_id, sequence_number),
    INDEX idx_ball_innings_sequence (innings_id, sequence_number)
);
