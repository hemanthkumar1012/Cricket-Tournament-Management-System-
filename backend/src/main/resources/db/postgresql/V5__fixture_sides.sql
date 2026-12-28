ALTER TABLE matches ADD CONSTRAINT ck_fixture_sides CHECK (
    team1_id <> team2_id AND overs_per_innings BETWEEN 1 AND 50
    AND (winner_id IS NULL OR winner_id IN (team1_id, team2_id))
    AND (toss_winner_id IS NULL OR toss_winner_id IN (team1_id, team2_id))
    AND (toss_decision IS NULL) = (toss_winner_id IS NULL)
    AND (toss_decision IS NULL OR toss_decision IN ('BAT', 'BOWL'))
) NOT VALID;
