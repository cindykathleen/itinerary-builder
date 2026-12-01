CREATE TABLE activity_stays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  activity_id UUID NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,

  CONSTRAINT fk_activity_stay_activity
    FOREIGN KEY (activity_id)
    REFERENCES activities(id)
    ON DELETE CASCADE,

  CONSTRAINT valid_activity_stay_range
    CHECK (end_date >= start_date)
);

INSERT INTO activity_stays (activity_id, start_date, end_date)
SELECT id, stay_start_date, stay_end_date
FROM activities
WHERE stay_start_date IS NOT NULL
  AND stay_end_date IS NOT NULL;

ALTER TABLE activities
  DROP CONSTRAINT valid_activity_stay,
  DROP COLUMN stay_start_date,
  DROP COLUMN stay_end_date;

CREATE INDEX idx_activity_stays_activity_start
  ON activity_stays (activity_id, start_date);
