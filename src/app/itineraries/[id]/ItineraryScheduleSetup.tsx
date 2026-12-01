"use client";

import { useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { useFormStatus } from "react-dom";
import { sectionNames } from "@/lib/sections";
import { saveItinerarySchedule } from "../actions";
import dialogStyles from "../dialog.module.css";
import PlanningStyleFields from "../PlanningStyleFields";
import type { PlanningStyle } from "../PlanningStyleFields";

function isEndTimeBeforeStart(start: string, end: string) {
  return Boolean(start && end && end <= start);
}

function addPlaces(existing: string[], raw: string) {
  if (!raw.includes(",")) {
    return { places: existing, draft: raw };
  }

  const parts = raw.split(",");
  const endsWithComma = raw.endsWith(",");
  const incoming = (endsWithComma ? parts : parts.slice(0, -1))
    .map((part) => part.trim())
    .filter((part) => part !== "" && part.length <= 255);
  const draft = endsWithComma ? "" : parts[parts.length - 1].replace(/^\s+/, "");
  const places = [...existing];
  const seen = new Set(existing.map((place) => place.toLocaleLowerCase()));

  for (const name of incoming) {
    const key = name.toLocaleLowerCase();

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    places.push(name);
  }

  return { places, draft };
}

type SectionDraft = {
  key: string;
  name: string;
};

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

export default function ItineraryScheduleSetup({
  itineraryId,
}: {
  itineraryId: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const endTimeRef = useRef<HTMLInputElement>(null);
  const placeInputRef = useRef<HTMLInputElement>(null);
  const [places, setPlaces] = useState<string[]>([]);
  const [placeDraft, setPlaceDraft] = useState("");
  const [style, setStyle] = useState<PlanningStyle>("timeline");
  const [includeTimeline, setIncludeTimeline] = useState(true);
  const [includeSections, setIncludeSections] = useState(false);
  const [sections, setSections] = useState<SectionDraft[]>([{ key: "section-1", name: "" }]);
  const [nextSectionKey, setNextSectionKey] = useState(2);
  const [dayStart, setDayStart] = useState("");
  const [dayEnd, setDayEnd] = useState("");
  const [timeInterval, setTimeInterval] = useState("");
  const timeRangeError = isEndTimeBeforeStart(dayStart, dayEnd);
  const hasPlace = places.length > 0 || placeDraft.trim() !== "";
  const sectionError = sectionListError(sections.map((section) => section.name));
  const timelineReady = dayStart !== "" && dayEnd !== "" && timeInterval !== "" && !timeRangeError;
  const sectionsReady = sectionsAreValid(sections.map((section) => section.name));
  const canSubmit =
    hasPlace &&
    (includeTimeline || includeSections) &&
    (!includeTimeline || timelineReady) &&
    (!includeSections || sectionsReady);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const setTimeRangeValidity = (start: string, end: string) => {
    endTimeRef.current?.setCustomValidity(
      isEndTimeBeforeStart(start, end)
        ? "Day end must be later than the day start."
        : "",
    );
  };

  const commitDraft = () => {
    const name = placeDraft.trim();

    if (name === "" || name.length > 255) {
      setPlaceDraft("");
      return;
    }

    setPlaces((current) =>
      current.some((place) => place.toLocaleLowerCase() === name.toLocaleLowerCase())
        ? current
        : [...current, name],
    );
    setPlaceDraft("");
  };

  const guardSchedule = (event: SubmitEvent<HTMLFormElement>) => {
    if (!canSubmit) {
      event.preventDefault();
      return;
    }

    if (includeTimeline) {
      setTimeRangeValidity(dayStart, dayEnd);
    } else {
      endTimeRef.current?.setCustomValidity("");
    }

    if (includeTimeline && timeRangeError) {
      event.preventDefault();
      endTimeRef.current?.reportValidity();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={dialogStyles.dialog}
      aria-labelledby="schedule-setup-title"
      onCancel={(event) => {
        event.preventDefault();
      }}
    >
      <form
        className={dialogStyles.form}
        action={saveItinerarySchedule}
        onSubmit={guardSchedule}
      >
        <input type="hidden" name="id" value={itineraryId} />
        {places.map((place) => (
          <input key={place} type="hidden" name="places" value={place} />
        ))}

        <div className={dialogStyles.header}>
          <h2 id="schedule-setup-title" className={dialogStyles.title}>
            Settings
          </h2>
        </div>

        <div className={dialogStyles.body}>
          <div className={dialogStyles.field}>
            <label htmlFor="schedule-places">
              Places <span className="required">*</span>
            </label>
            <p id="schedule-places-help" className={dialogStyles.note}>
              Enter the places you plan to visit, separated by commas.
            </p>
            <div
              className={dialogStyles.places}
              onClick={() => placeInputRef.current?.focus()}
            >
              {places.map((place) => (
                <span key={place} className={dialogStyles.placePill}>
                  <span className={dialogStyles.placeName}>{place}</span>
                  <button
                    className={dialogStyles.placeRemove}
                    type="button"
                    aria-label={`Remove ${place}`}
                    onClick={() =>
                      setPlaces((current) => current.filter((item) => item !== place))
                    }
                  >
                    <span className={dialogStyles.placeRemoveIcon} aria-hidden="true">
                      ×
                    </span>
                  </button>
                </span>
              ))}
              <input
                ref={placeInputRef}
                id="schedule-places"
                name="placeDraft"
                type="text"
                value={placeDraft}
                maxLength={255}
                aria-describedby="schedule-places-help"
                onChange={(event) => {
                  const value =
                    placeDraft === "" ? event.target.value.replace(/^ /, "") : event.target.value;
                  const next = addPlaces(places, value);
                  setPlaces(next.places);
                  setPlaceDraft(next.draft);
                }}
                onBlur={commitDraft}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    if (placeDraft.trim() !== "") {
                      event.preventDefault();
                      commitDraft();
                    }
                    return;
                  }

                  if (event.key === " " && placeDraft === "") {
                    event.preventDefault();
                    return;
                  }

                  if (event.key === "Backspace" && placeDraft === "" && places.length > 0) {
                    event.preventDefault();
                    setPlaces((current) => current.slice(0, -1));
                  }
                }}
              />
            </div>
          </div>

          <PlanningStyleFields
            idPrefix="schedule"
            style={style}
            onStyleChange={setStyle}
            includeTimeline={includeTimeline}
            includeSections={includeSections}
            onIncludeTimelineChange={setIncludeTimeline}
            onIncludeSectionsChange={setIncludeSections}
            dayStart={dayStart}
            dayEnd={dayEnd}
            timeInterval={timeInterval}
            onDayStartChange={(value) => {
              setDayStart(value);
              setTimeRangeValidity(value, dayEnd);
            }}
            onDayEndChange={(value) => {
              setDayEnd(value);
              setTimeRangeValidity(dayStart, value);
            }}
            onTimeIntervalChange={setTimeInterval}
            endTimeRef={endTimeRef}
            timeRangeError={timeRangeError}
            sections={sections}
            onSectionsChange={setSections}
            onAddSection={() => {
              const key = `section-${nextSectionKey}`;
              setNextSectionKey((current) => current + 1);
              setSections((current) => [...current, { key, name: "" }]);
            }}
            sectionError={sectionError}
          />
        </div>

        <div className={dialogStyles.actions}>
          <SaveButton disabled={!canSubmit} />
        </div>
      </form>
    </dialog>
  );
}
