-- Enforce the same input bounds as BallRequest for new writes and direct imports.
ALTER TABLE ball_events ADD CONSTRAINT ck_delivery_bounds CHECK (
    runs_off_bat BETWEEN 0 AND 6 AND extra_runs BETWEEN 0 AND 100
    AND over_number BETWEEN 1 AND 50 AND ball_in_over BETWEEN 1 AND 6
    AND sequence_number > 0
) NOT VALID;
