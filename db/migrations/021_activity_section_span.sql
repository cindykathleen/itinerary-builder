ALTER TABLE activities
  ADD COLUMN section_end_id UUID,
  ADD COLUMN section_end_date DATE,
  ADD CONSTRAINT fk_activity_section_end
    FOREIGN KEY (section_end_id, itinerary_id)
    REFERENCES itinerary_sections (id, itinerary_id)
    ON DELETE SET NULL (section_end_id);

ALTER TABLE activities
  DROP CONSTRAINT activity_section_placement;

ALTER TABLE activities
  ADD CONSTRAINT activity_section_placement
    CHECK (
      (
        section_id IS NULL
        AND section_date IS NULL
        AND position IS NULL
        AND section_end_id IS NULL
        AND section_end_date IS NULL
      )
      OR
      (
        section_id IS NOT NULL
        AND section_date IS NOT NULL
        AND position IS NOT NULL
        AND position >= 0
        AND start_at IS NULL
        AND end_at IS NULL
        AND (
          (
            section_end_id IS NULL
            AND section_end_date IS NULL
          )
          OR
          (
            section_end_id IS NOT NULL
            AND section_end_date IS NOT NULL
            AND section_end_date >= section_date
          )
        )
      )
    );

CREATE OR REPLACE FUNCTION return_section_activities_to_sidebar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE activities
  SET section_end_id = NULL,
      section_end_date = NULL,
      updated_at = CURRENT_TIMESTAMP
  WHERE section_end_id = OLD.id
    AND section_id IS DISTINCT FROM OLD.id;

  UPDATE activities
  SET section_id = NULL,
      section_date = NULL,
      section_end_id = NULL,
      section_end_date = NULL,
      position = NULL,
      in_sidebar = true,
      updated_at = CURRENT_TIMESTAMP
  WHERE section_id = OLD.id;

  RETURN OLD;
END;
$$;
