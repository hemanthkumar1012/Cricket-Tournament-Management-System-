ALTER TABLE matches ADD CONSTRAINT ck_cup_position CHECK (
    (cup_name IS NULL AND cup_slot IS NULL AND cup_attempt IS NULL AND advanced_to IS NULL)
    OR (cup_name IS NOT NULL AND btrim(cup_name) <> ''
        AND cup_slot IS NOT NULL AND cup_slot BETWEEN 1 AND 15
        AND cup_attempt IS NOT NULL AND cup_attempt >= 1
        AND (advanced_to IS NULL OR advanced_to <> id))
) NOT VALID;
