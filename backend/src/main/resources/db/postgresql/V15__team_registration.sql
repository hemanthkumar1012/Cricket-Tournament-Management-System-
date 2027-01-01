ALTER TABLE teams ADD CONSTRAINT ck_team_registration
    CHECK (btrim(team_name) <> '' AND btrim(captain) <> '') NOT VALID;
