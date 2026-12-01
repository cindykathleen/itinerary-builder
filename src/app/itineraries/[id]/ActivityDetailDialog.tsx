"use client";

import { useEffect, useId, useRef } from "react";
import { activityFrame, formatTime, type TimelineDay } from "@/lib/timeline";
import { closeDialogOnEscape } from "../dialog";
import dialogStyles from "../dialog.module.css";

export type ActivityDetail = {
  name: string;
  when: string;
  placeId: string | null;
  placeName: string | null;
  placeAddress: string | null;
  note: string | null;
};

function googleMapsHref(placeId: string, name: string | null) {
  const params = new URLSearchParams({
    api: "1",
    query: name?.trim() || "Google Maps",
    query_place_id: placeId,
  });

  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function stayWhen(
  stays: { startDate: string; endDate: string }[],
  days: { iso: string; label: string }[],
) {
  return stays
    .flatMap((stay) => {
      const start = days.find((day) => day.iso === stay.startDate.slice(0, 10));
      const end = days.find((day) => day.iso === stay.endDate.slice(0, 10));

      if (!start) {
        return [];
      }

      if (!end || end.iso === start.iso) {
        return [start.label];
      }

      return [`${start.label} – ${end.label}`];
    })
    .join(", ");
}

export function timelineWhen(
  activity: { startDate: string | null; startTime: string | null; endTime: string | null },
  days: TimelineDay[],
  timeFormat: string,
) {
  const frame = activityFrame(activity, days);

  if (!frame) {
    return "";
  }

  const start = days[frame.startIndex];
  const end = days[Math.min(days.length - 1, frame.startIndex + frame.extraDays)];

  if (!start || !end) {
    return "";
  }

  const startText = `${start.label}, ${formatTime(frame.startMinutes, timeFormat)}`;
  const endText = formatTime(frame.endClock, timeFormat);

  if (end.iso === start.iso) {
    return `${startText} – ${endText}`;
  }

  return `${startText} – ${end.label}, ${endText}`;
}

export function sectionWhen(
  activity: {
    sectionId: string | null;
    sectionDate: string | null;
    sectionEndId: string | null;
    sectionEndDate: string | null;
  },
  days: { iso: string; label: string }[],
  sections: { id: string; name: string }[],
) {
  const startDay = days.find((day) => day.iso === activity.sectionDate);
  const startSection = sections.find((section) => section.id === activity.sectionId);
  const start = [startDay?.label, startSection?.name].filter(Boolean).join(", ");
  const spans =
    activity.sectionEndId &&
    activity.sectionEndDate &&
    (activity.sectionEndId !== activity.sectionId || activity.sectionEndDate !== activity.sectionDate);

  if (!spans) {
    return start;
  }

  const endDay = days.find((day) => day.iso === activity.sectionEndDate);
  const endSection = sections.find((section) => section.id === activity.sectionEndId);
  const end = [endDay?.label, endSection?.name].filter(Boolean).join(", ");

  return end ? `${start} – ${end}` : start;
}

export default function ActivityDetailDialog({
  detail,
  onClose,
}: {
  detail: ActivityDetail | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (detail && !dialog.open) {
      dialog.showModal();
    }

    if (!detail && dialog.open) {
      dialog.close();
    }
  }, [detail]);

  return (
    <dialog
      ref={dialogRef}
      className={dialogStyles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={closeDialogOnEscape}
    >
      {detail ? (
        <div className={dialogStyles.form}>
          <div className={dialogStyles.header}>
            <p id={titleId} className={dialogStyles.title}>
              {detail.name}
            </p>
            <div className={dialogStyles.headerActions}>
              {detail.placeId ? (
                <a
                  className={dialogStyles.external}
                  href={googleMapsHref(detail.placeId, detail.placeName)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Google Map"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path
                      fill="currentColor"
                      d="M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7h-2v7ZM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7Z"
                    />
                  </svg>
                </a>
              ) : null}
              <button
                className={dialogStyles.close}
                type="button"
                aria-label="Close"
                onClick={() => dialogRef.current?.close()}
              >
                ×
              </button>
            </div>
          </div>
          <div className={dialogStyles.detail}>
            {detail.when ? <p className={dialogStyles.detailValue}>{detail.when}</p> : null}
            {detail.placeAddress ? (
              <p className={dialogStyles.detailMuted}>{detail.placeAddress}</p>
            ) : null}
            {detail.note?.trim() ? (
              <p className={dialogStyles.detailNote}>{detail.note.trim()}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
