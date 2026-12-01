"use client";

import { useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { useFormStatus } from "react-dom";
import { sectionNames } from "@/lib/sections";
import { updateItinerary } from "../actions";
import CoverControls from "../CoverControls";
import { closeDialogOnEscape } from "../dialog";
import dialogStyles from "../dialog.module.css";
import PlanningStyleFields from "../PlanningStyleFields";
import type { PlanningStyle } from "../PlanningStyleFields";
import styles from "./page.module.css";

function isEndDateBeforeStart(start: string, end: string) {
  return Boolean(start && end && end < start);
}

function isEndTimeBeforeStart(start: string, end: string) {
  return Boolean(start && end && end <= start);
}

type SectionDraft = {
  key: string;
  id: string | null;
  name: string;
};

function sectionDrafts(
  sections: { id: string; name: string; position: number }[],
): SectionDraft[] {
  const drafts = [...(sections ?? [])]
    .sort((left, right) => left.position - right.position)
    .map((section) => ({ key: section.id, id: section.id, name: section.name }));

  return drafts.length > 0 ? drafts : [{ key: "section-new", id: null, name: "" }];
}

function sectionListError(values: string[]) {
  try {
    sectionNames(values);
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : "A section is required.";
    return message === "A section is required." ? null : message;
  }
}

function sectionsAreValid(values: string[]) {
  try {
    sectionNames(values);
    return true;
  } catch {
    return false;
  }
}

function SaveButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button className="primary" type="submit" disabled={disabled || pending}>
      Save
    </button>
  );
}

export default function ItineraryEdit({
  itinerary,
}: {
  itinerary: {
    id: string;
    name: string;
    dateStart: string;
    dateEnd: string;
    dayStart: string;
    dayEnd: string;
    timeInterval: number;
    timelineEnabled: boolean;
    sectionsEnabled: boolean;
    photoUrl: string | null;
    sections: {
      id: string;
      name: string;
      position: number;
    }[];
  };
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const endDateRef = useRef<HTMLInputElement>(null);
  const endTimeRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(itinerary.name);
  const [dateStart, setDateStart] = useState(itinerary.dateStart);
  const [dateEnd, setDateEnd] = useState(itinerary.dateEnd);
  const [dayStart, setDayStart] = useState(itinerary.dayStart);
  const [dayEnd, setDayEnd] = useState(itinerary.dayEnd);
  const [timeInterval, setTimeInterval] = useState(String(itinerary.timeInterval));
  const [style, setStyle] = useState<PlanningStyle>(
    itinerary.timelineEnabled ? "timeline" : "sections",
  );
  const [includeTimeline, setIncludeTimeline] = useState(itinerary.timelineEnabled);
  const [includeSections, setIncludeSections] = useState(itinerary.sectionsEnabled);
  const [sections, setSections] = useState(() => sectionDrafts(itinerary.sections));
  const [nextSectionKey, setNextSectionKey] = useState(1);
  const dateRangeError = isEndDateBeforeStart(dateStart, dateEnd);
  const timeRangeError = isEndTimeBeforeStart(dayStart, dayEnd);
  const sectionError = sectionListError(sections.map((section) => section.name));
  const timelineReady = dayStart !== "" && dayEnd !== "" && timeInterval !== "" && !timeRangeError;
  const sectionsReady = sectionsAreValid(sections.map((section) => section.name));
  const fieldsFilled = name.trim() !== "" && dateStart !== "" && dateEnd !== "";
  const canSubmit =
    fieldsFilled &&
    !dateRangeError &&
    (includeTimeline || includeSections) &&
    (!includeTimeline || timelineReady) &&
    (!includeSections || sectionsReady);

  const openDialog = () => {
    setName(itinerary.name);
    setDateStart(itinerary.dateStart);
    setDateEnd(itinerary.dateEnd);
    setDayStart(itinerary.dayStart);
    setDayEnd(itinerary.dayEnd);
    setTimeInterval(String(itinerary.timeInterval));
    setStyle(itinerary.timelineEnabled ? "timeline" : "sections");
    setIncludeTimeline(itinerary.timelineEnabled);
    setIncludeSections(itinerary.sectionsEnabled);
    setSections(sectionDrafts(itinerary.sections));
    endDateRef.current?.setCustomValidity("");
    endTimeRef.current?.setCustomValidity("");
    dialogRef.current?.showModal();
  };

  const closeDialog = () => {
    dialogRef.current?.close();
  };

  const save = async (formData: FormData) => {
    await updateItinerary(formData);
    closeDialog();
  };

  const guardSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    if (!canSubmit) {
      event.preventDefault();
      return;
    }

    endDateRef.current?.setCustomValidity(
      dateRangeError ? "End date cannot be earlier than the start date." : "",
    );
    if (includeTimeline) {
      endTimeRef.current?.setCustomValidity(
        timeRangeError ? "Day end must be later than the day start." : "",
      );
    } else {
      endTimeRef.current?.setCustomValidity("");
    }

    if (dateRangeError) {
      event.preventDefault();
      endDateRef.current?.reportValidity();
      return;
    }

    if (includeTimeline && timeRangeError) {
      event.preventDefault();
      endTimeRef.current?.reportValidity();
    }
  };

  return (
    <>
      <button className={styles.edit} type="button" onClick={openDialog}>
        Edit
      </button>

      <dialog
        ref={dialogRef}
        className={dialogStyles.dialog}
        aria-labelledby="edit-itinerary-title"
        onKeyDown={closeDialogOnEscape}
      >
        <form className={dialogStyles.form} action={save} onSubmit={guardSubmit}>
          <input type="hidden" name="id" value={itinerary.id} />

          <div className={dialogStyles.header}>
            <h2 id="edit-itinerary-title" className={dialogStyles.title}>
              Edit itinerary
            </h2>
            <button
              className={dialogStyles.close}
              type="button"
              aria-label="Close"
              onClick={closeDialog}
            >
              ×
            </button>
          </div>

          <div className={dialogStyles.body}>
            <div className={dialogStyles.field}>
              <span>Cover</span>
              {itinerary.photoUrl ? (
                <img className={styles.coverPreview} src={itinerary.photoUrl} alt="" />
              ) : null}
              <p className={dialogStyles.note}>JPEG, PNG, or WebP. 5 MB maximum.</p>
              <CoverControls itineraryId={itinerary.id} photoUrl={itinerary.photoUrl} />
            </div>

            <div className={dialogStyles.field}>
              <label htmlFor="edit-name">
                Name <span className="required">*</span>
              </label>
              <input
                id="edit-name"
                name="name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={255}
                required
              />
            </div>

            <fieldset className={dialogStyles.fieldset}>
              <div className={dialogStyles.field}>
                <label htmlFor="edit-date-start">
                  Start date <span className="required">*</span>
                </label>
                <input
                  id="edit-date-start"
                  name="dateStart"
                  type="date"
                  value={dateStart}
                  max={dateEnd || undefined}
                  onChange={(event) => setDateStart(event.target.value)}
                  required
                />
              </div>
              <div className={dialogStyles.field}>
                <label htmlFor="edit-date-end">
                  End date <span className="required">*</span>
                </label>
                <input
                  id="edit-date-end"
                  name="dateEnd"
                  type="date"
                  ref={endDateRef}
                  value={dateEnd}
                  min={dateStart || undefined}
                  onChange={(event) => setDateEnd(event.target.value)}
                  required
                  aria-invalid={dateRangeError || undefined}
                  aria-describedby={dateRangeError ? "edit-date-error" : undefined}
                />
                {dateRangeError ? (
                  <p id="edit-date-error" className={dialogStyles.hint} role="alert">
                    End date cannot be earlier than the start date.
                  </p>
                ) : null}
              </div>
            </fieldset>

            <PlanningStyleFields
              idPrefix="edit"
              style={style}
              onStyleChange={setStyle}
              includeTimeline={includeTimeline}
              includeSections={includeSections}
              onIncludeTimelineChange={setIncludeTimeline}
              onIncludeSectionsChange={setIncludeSections}
              dayStart={dayStart}
              dayEnd={dayEnd}
              timeInterval={timeInterval}
              onDayStartChange={setDayStart}
              onDayEndChange={setDayEnd}
              onTimeIntervalChange={setTimeInterval}
              endTimeRef={endTimeRef}
              timeRangeError={timeRangeError}
              sections={sections}
              onSectionsChange={(next) =>
                setSections(next.map((section) => ({ ...section, id: section.id ?? null })))
              }
              onAddSection={() => {
                const key = `section-${nextSectionKey}`;
                setNextSectionKey((current) => current + 1);
                setSections((current) => [...current, { key, id: null, name: "" }]);
              }}
              sectionError={sectionError}
              withSectionIds
            />
          </div>

          <div className={dialogStyles.actions}>
            <button className="secondary" type="button" onClick={closeDialog}>
              Cancel
            </button>
            <SaveButton disabled={!canSubmit} />
          </div>
        </form>
      </dialog>
    </>
  );
}
