ALTER TABLE innings ADD CONSTRAINT ck_innings_totals CHECK (
    innings_number IN (1, 2) AND batting_team_id <> bowling_team_id
    AND runs >= extras AND extras >= 0 AND legal_balls BETWEEN 0 AND 300
    AND wickets BETWEEN 0 AND COALESCE(wicket_limit, 10)
    AND (wicket_limit IS NULL OR wicket_limit BETWEEN 1 AND 10)
    AND ((innings_number = 1 AND target IS NULL) OR
         (innings_number = 2 AND target IS NOT NULL AND target > 0))
) NOT VALID;
