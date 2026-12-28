ALTER TABLE players ADD CONSTRAINT ck_squad_entry CHECK (
    btrim(name) <> '' AND player_role IN ('BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER')
) NOT VALID;
