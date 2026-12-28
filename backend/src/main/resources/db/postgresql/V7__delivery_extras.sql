ALTER TABLE ball_events ADD CONSTRAINT ck_delivery_extras CHECK (
    (extra_type = 'NONE' AND extra_runs = 0)
    OR (extra_type IN ('WIDE', 'BYE', 'LEG_BYE') AND runs_off_bat = 0 AND extra_runs > 0)
    OR (extra_type = 'NO_BALL' AND extra_runs > 0 AND (runs_off_bat = 0 OR extra_runs = 1))
) NOT VALID;
