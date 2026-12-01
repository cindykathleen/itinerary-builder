ALTER TABLE itineraries
  ADD COLUMN timeline_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN sections_enabled BOOLEAN NOT NULL DEFAULT false;

UPDATE itineraries
SET timeline_enabled = (planning_mode = 'timeline'),
    sections_enabled = (planning_mode = 'sections');

ALTER TABLE itineraries
  DROP CONSTRAINT valid_planning_mode,
  DROP COLUMN planning_mode,
  ADD CONSTRAINT at_least_one_planning_style
    CHECK (timeline_enabled OR sections_enabled);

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
