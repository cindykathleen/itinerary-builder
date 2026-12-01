ALTER TABLE activities
  ADD COLUMN stay_start_date DATE,
  ADD COLUMN stay_end_date DATE,
  ADD CONSTRAINT valid_activity_stay
    CHECK (
      (
        stay_start_date IS NULL
        AND stay_end_date IS NULL
      )
      OR
      (
        stay_start_date IS NOT NULL
        AND stay_end_date IS NOT NULL
        AND stay_end_date >= stay_start_date
      )
    );
