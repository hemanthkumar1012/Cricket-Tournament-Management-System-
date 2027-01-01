CREATE UNIQUE INDEX uq_registered_team_name ON teams (upper(btrim(team_name)));
