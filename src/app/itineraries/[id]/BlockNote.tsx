"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./ItineraryTimeline.module.css";

export type NotedActivity = {
  id: string;
  name: string;
  note: string | null;
};

export default function BlockNote<T extends NotedActivity>({
  activity,
  noteKey,
  onPlace,
  onCommit,
}: {
  activity: T;
  noteKey: string | number;
  onPlace: (block: HTMLElement) => void;
  onCommit: (activity: T, note: string) => void;
}) {
  const note = activity.note ?? "";
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const onPlaceRef = useRef(onPlace);
  const revertRef = useRef(false);
  const savedRef = useRef(note);
  const commitRef = useRef<(raw: string) => void>(() => {});
  const [value, setValue] = useState(note);

  useEffect(() => {
    savedRef.current = note;

    if (document.activeElement === fieldRef.current) {
      return;
    }

    setValue(note);
  }, [note]);

  useEffect(() => {
    const commitOnOutsidePointer = (event: PointerEvent) => {
      const field = fieldRef.current;

      if (!field || document.activeElement !== field) {
        return;
      }

      if (event.target instanceof Node && field.parentElement?.contains(event.target)) {
        return;
      }

      commitRef.current(field.value);
      field.blur();
      event.preventDefault();
      event.stopPropagation();

      const swallow = (followup: Event) => {
        followup.preventDefault();
        followup.stopPropagation();
      };
      const followups = ["mousedown", "pointerup", "mouseup", "click"] as const;

      for (const type of followups) {
        document.addEventListener(type, swallow, true);
      }

      const release = () => {
        for (const type of followups) {
          document.removeEventListener(type, swallow, true);
        }
      };

      document.addEventListener("pointerup", () => setTimeout(release, 0), { capture: true, once: true });
      document.addEventListener("pointercancel", () => setTimeout(release, 0), { capture: true, once: true });
    };

    document.addEventListener("pointerdown", commitOnOutsidePointer, true);
    return () => document.removeEventListener("pointerdown", commitOnOutsidePointer, true);
  }, []);

  useLayoutEffect(() => {
    commitRef.current = (raw: string) => {
      if (revertRef.current) {
        return;
      }

      const next = raw.trim();

      if (next === savedRef.current.trim()) {
        return;
      }

      savedRef.current = next;
      onCommit(activity, next);
    };
  });

  useLayoutEffect(() => {
    onPlaceRef.current = onPlace;
  }, [onPlace]);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    const block = field?.closest(`.${styles.block}`);

    if (!(block instanceof HTMLElement) || !field) {
      return;
    }

    if (document.activeElement === field || block.matches(":hover")) {
      onPlaceRef.current(block);
    }
  }, [value]);

  return (
    <div
      className={styles.blockNote}
      role="tooltip"
      data-no-drag
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => {
        event.stopPropagation();

        if (event.target === event.currentTarget) {
          fieldRef.current?.focus();
        }
      }}
    >
      <span className={styles.blockNoteSizer} aria-hidden="true">
        {value}
        {"\u200b"}
      </span>
      <textarea
        ref={fieldRef}
        id={`activity-note-${activity.id}-${noteKey}`}
        className={styles.blockNoteField}
        aria-label={`Note for ${activity.name}`}
        data-no-drag
        value={value}
        onPointerDown={(event) => event.stopPropagation()}
        onChange={(event) => setValue(event.target.value)}
        onBlur={(event) => {
          if (revertRef.current) {
            revertRef.current = false;
            setValue(note);
            return;
          }

          commitRef.current(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") {
            return;
          }

          event.preventDefault();
          event.stopPropagation();
          revertRef.current = true;
          setValue(note);
          event.currentTarget.blur();
        }}
      />
    </div>
  );
}
