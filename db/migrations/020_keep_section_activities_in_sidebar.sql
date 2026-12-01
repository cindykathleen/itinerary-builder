ALTER TABLE activities
  DROP CONSTRAINT activity_section_placement;

ALTER TABLE activities
  ADD CONSTRAINT activity_section_placement
    CHECK (
      (
        section_id IS NULL
        AND section_date IS NULL
        AND position IS NULL
      )
      OR
      (
        section_id IS NOT NULL
        AND section_date IS NOT NULL
        AND position IS NOT NULL
        AND position >= 0
        AND start_at IS NULL
        AND end_at IS NULL
      )
    );

WITH placed AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY itinerary_id, category_id
      ORDER BY section_date, position, id
    ) AS row_number
  FROM activities
  WHERE section_id IS NOT NULL
    AND in_sidebar = false
    AND stop_id IS NOT NULL
)
UPDATE activities
SET in_sidebar = true,
    sidebar_position = placed.row_number + COALESCE((
      SELECT MAX(siblings.sidebar_position)
      FROM activities AS siblings
      WHERE siblings.itinerary_id = activities.itinerary_id
        AND siblings.category_id IS NOT DISTINCT FROM activities.category_id
        AND siblings.in_sidebar = true
        AND siblings.id <> activities.id
    ), -1)
FROM placed
WHERE activities.id = placed.id;
