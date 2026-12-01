"use client";

import type { RefObject } from "react";
import SectionListEditor from "./SectionListEditor";
import dialogStyles from "./dialog.module.css";

export type PlanningStyle = "timeline" | "sections";

export type PlanningSectionDraft = {
  key: string;
  id?: string | null;
  name: string;
};

export default function PlanningStyleFields({
  idPrefix,
  style,
  onStyleChange,
  includeTimeline,
  includeSections,
  onIncludeTimelineChange,
  onIncludeSectionsChange,
  dayStart,
  dayEnd,
  timeInterval,
  onDayStartChange,
  onDayEndChange,
  onTimeIntervalChange,
  endTimeRef,
  timeRangeError,
  sections,
  onSectionsChange,
  onAddSection,
  sectionError,
  withSectionIds = false,
}: {
  idPrefix: string;
  style: PlanningStyle;
  onStyleChange: (style: PlanningStyle) => void;
  includeTimeline: boolean;
  includeSections: boolean;
  onIncludeTimelineChange: (included: boolean) => void;
  onIncludeSectionsChange: (included: boolean) => void;
  dayStart: string;
  dayEnd: string;
  timeInterval: string;
  onDayStartChange: (value: string) => void;
  onDayEndChange: (value: string) => void;
  onTimeIntervalChange: (value: string) => void;
  endTimeRef: RefObject<HTMLInputElement | null>;
  timeRangeError: boolean;
  sections: PlanningSectionDraft[];
  onSectionsChange: (sections: PlanningSectionDraft[]) => void;
  onAddSection: () => void;
  sectionError: string | null;
  withSectionIds?: boolean;
}) {
  const dayStartId = `${idPrefix}-day-start`;
  const dayEndId = `${idPrefix}-day-end`;
  const timeErrorId = `${idPrefix}-time-error`;
  const sectionsLabelId = `${idPrefix}-sections-label`;
  const sectionsHelpId = `${idPrefix}-sections-help`;
  const needsStyle = !includeTimeline && !includeSections;

  return (
    <>
      <input type="hidden" name="timelineEnabled" value={includeTimeline ? "true" : "false"} />
      <input type="hidden" name="sectionsEnabled" value={includeSections ? "true" : "false"} />

      <div className={dialogStyles.styleSwitch} role="group" aria-label="Planning style">
        <button
          type="button"
          aria-pressed={style === "timeline"}
          onClick={() => onStyleChange("timeline")}
        >
          Timeline
        </button>
        <button
          type="button"
          aria-pressed={style === "sections"}
          onClick={() => onStyleChange("sections")}
        >
          Sections
        </button>
      </div>

      {needsStyle ? (
        <p className={dialogStyles.hint} role="alert">
          Choose at least one planning style.
        </p>
      ) : null}

      <div className={dialogStyles.stylePanel} hidden={style !== "timeline"}>
        <label className={dialogStyles.choice}>
          <input
            type="checkbox"
            checked={includeTimeline}
            onChange={(event) => onIncludeTimelineChange(event.target.checked)}
          />
          Include timeline
        </label>

        <div className={dialogStyles.field}>
          <label htmlFor={dayStartId}>
            Day start {includeTimeline ? <span className="required">*</span> : null}
          </label>
          <input
            id={dayStartId}
            name="dayStart"
            type="time"
            value={dayStart}
            onChange={(event) => onDayStartChange(event.target.value)}
            required={includeTimeline}
          />
        </div>

        <div className={dialogStyles.field}>
          <label htmlFor={dayEndId}>
            Day end {includeTimeline ? <span className="required">*</span> : null}
          </label>
          <input
            id={dayEndId}
            name="dayEnd"
            type="time"
            ref={endTimeRef}
            value={dayEnd}
            onChange={(event) => onDayEndChange(event.target.value)}
            required={includeTimeline}
            aria-invalid={includeTimeline && timeRangeError ? true : undefined}
            aria-describedby={includeTimeline && timeRangeError ? timeErrorId : undefined}
          />
          {includeTimeline && timeRangeError ? (
            <p id={timeErrorId} className={dialogStyles.hint} role="alert">
              Day end must be later than the day start.
            </p>
          ) : null}
        </div>

        <fieldset className={dialogStyles.fieldset}>
          <legend>
            Time interval {includeTimeline ? <span className="required">*</span> : null}
          </legend>
          <div className={dialogStyles.choices}>
            <label className={dialogStyles.choice}>
              <input
                type="radio"
                name="timeInterval"
                value="30"
                checked={timeInterval === "30"}
                onChange={(event) => onTimeIntervalChange(event.target.value)}
                required={includeTimeline}
              />
              30m
            </label>
            <label className={dialogStyles.choice}>
              <input
                type="radio"
                name="timeInterval"
                value="60"
                checked={timeInterval === "60"}
                onChange={(event) => onTimeIntervalChange(event.target.value)}
              />
              1hr
            </label>
          </div>
        </fieldset>
      </div>

      <div className={dialogStyles.stylePanel} hidden={style !== "sections"}>
        <label className={dialogStyles.choice}>
          <input
            type="checkbox"
            checked={includeSections}
            onChange={(event) => onIncludeSectionsChange(event.target.checked)}
          />
          Include sections
        </label>

        <div className={dialogStyles.field}>
          <span id={sectionsLabelId}>
            Sections {includeSections ? <span className="required">*</span> : null}
          </span>
          <p id={sectionsHelpId} className={dialogStyles.note}>
            Use names like Morning, Afternoon, and Night when the plan should stay loose.
          </p>
          <SectionListEditor
            sections={sections}
            labelledBy={sectionsLabelId}
            describedBy={sectionsHelpId}
            withIds={withSectionIds}
            canAdd={sections.length < 12}
            onChange={onSectionsChange}
            onAdd={onAddSection}
          />
          {includeSections && sectionError ? (
            <p className={dialogStyles.hint} role="alert">
              {sectionError}
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
