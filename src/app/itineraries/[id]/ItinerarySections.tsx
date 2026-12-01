"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DragEvent, PointerEvent as ReactPointerEvent } from "react";
import {
  compareContinuingShares,
  moveSectionActivity,
  normalizeSectionSpan,
  sectionDropIndex,
  sectionSpanRuns,
  shiftSectionSpan,
} from "@/lib/section-placement";
import { listDays } from "@/lib/timeline";
import { STAY_BLOCK } from "@/lib/stay-placement";
import { placeActivityInSection, unscheduleActivity, updateActivity } from "../actions";
import { stayLaneStyle, useAccommodationStays } from "./AccommodationStays";
import { closeDialogOnEscape } from "../dialog";
import dialogStyles from "../dialog.module.css";
import ActivityCreate, { type ActivitySlot } from "./ActivityCreate";
import BlockNote from "./BlockNote";
import ActivityDetailDialog, { sectionWhen, stayWhen, type ActivityDetail } from "./ActivityDetailDialog";
import ActivityEditDialog, { type EditableActivity } from "./ActivityEditDialog";
import { useActivityHighlight } from "./ActivityHighlight";
import { useVacationMode, useVacationScroller, VacationDayNav } from "./VacationMode";
import { categoryTextColor } from "./CategoryItem";
import type { CategoryOption } from "./CategorySelect";
import DayHeader from "./DayHeader";
import timelineStyles from "./ItineraryTimeline.module.css";
import styles from "./ItinerarySections.module.css";
import type { StopOption } from "./StopSelect";

type SectionActivity = {
  id: string;
  name: string;
  color: string;
  note: string | null;
  categoryId: string | null;
  stopId: string | null;
  googlePlaceId: string | null;
  googlePlaceName: string | null;
  googlePlaceAddress: string | null;
  inSidebar: boolean;
  sectionId: string | null;
  sectionDate: string | null;
  sectionEndId: string | null;
  sectionEndDate: string | null;
  stays: { id: string; startDate: string; endDate: string }[];
  position: number | null;
};

type SectionOption = {
  id: string;
  name: string;
  position: number;
};

type DropTarget = {
  sectionId: string;
  date: string;
  beforeId: string | null;
};

function activityKey(activity: SectionActivity) {
  return [
    activity.id,
    activity.sectionId ?? "",
    activity.sectionDate ?? "",
    activity.sectionEndId ?? "",
    activity.sectionEndDate ?? "",
    activity.position ?? "",
    activity.inSidebar ? "1" : "0",
    activity.name,
    activity.note ?? "",
    activity.categoryId ?? "",
    activity.stopId ?? "",
    activity.googlePlaceId ?? "",
    activity.color,
  ].join("\u001f");
}

function hasDragType(dataTransfer: DataTransfer, type: string) {
  return Array.from(dataTransfer.types).includes(type);
}

function spansSections(activity: SectionActivity) {
  return Boolean(
    activity.sectionId &&
      activity.sectionDate &&
      activity.sectionEndId &&
      activity.sectionEndDate &&
      (activity.sectionEndId !== activity.sectionId || activity.sectionEndDate !== activity.sectionDate),
  );
}

function continuingSpan(activity: SectionActivity) {
  return {
    sectionId: activity.sectionId ?? "",
    sectionDate: activity.sectionDate ?? "",
    endSectionId: activity.sectionEndId,
    endSectionDate: activity.sectionEndDate,
    position: activity.position,
    name: activity.name,
  };
}

function syncSharedSpans(root: HTMLElement | null) {
  if (!root) {
    return;
  }

  for (const grid of root.querySelectorAll<HTMLElement>("[data-section-grid]")) {
    const anchors = new Map<string, HTMLElement>();

    for (const anchor of grid.querySelectorAll<HTMLElement>("[data-span-anchor]")) {
      const key = anchor.dataset.spanAnchor;

      if (key) {
        anchors.set(key, anchor);
      }
    }

    for (const span of grid.querySelectorAll<HTMLElement>("[data-span-run]")) {
      const anchor = anchors.get(span.dataset.spanRun ?? "");
      const cell = anchor?.closest<HTMLElement>("[data-section-id]");

      if (!anchor || !cell || cell.getBoundingClientRect().width < 1) {
        if (span.style.marginTop) {
          span.style.marginTop = "";
        }

        continue;
      }

      const inset = anchor.getBoundingClientRect().top - cell.getBoundingClientRect().top;
      const current = Number.parseFloat(span.style.marginTop);

      if (!Number.isFinite(current) || Math.abs(current - inset) > 0.5) {
        span.style.marginTop = `${inset}px`;
      }
    }
  }
}

function SectionBlock({
  activity,
  className,
  style,
  edges = { start: true, end: true },
  onEdit,
  onRemove,
  onResize,
  noteKey,
  onPlaceNote,
  onSaveNote,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  shareKey,
  readOnly = false,
}: {
  activity: SectionActivity;
  className: string;
  style: { backgroundColor: string; color: string; gridColumn?: string | number; gridRow?: string; zIndex?: number };
  shareKey?: string;
  edges?: { start: boolean; end: boolean };
  noteKey: string;
  onPlaceNote: (block: HTMLElement) => void;
  onSaveNote: (note: string) => void;
  onEdit: () => void;
  onRemove: () => void;
  onResize: (edge: "start" | "end", event: ReactPointerEvent<HTMLElement>) => void;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  readOnly?: boolean;
}) {
  const note = activity.note?.trim() ?? "";

  return (
    <article
      data-activity-id={activity.id}
      data-span-run={shareKey}
      className={[className, readOnly ? timelineStyles.blockReadOnly : ""].filter(Boolean).join(" ")}
      style={style}
      draggable={!readOnly}
      tabIndex={readOnly ? 0 : undefined}
      onClick={(event) => {
        event.stopPropagation();
        onEdit();
      }}
      onKeyDown={
        readOnly
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                onEdit();
              }
            }
          : undefined
      }
      onPointerEnter={(event) => onPlaceNote(event.currentTarget)}
      onFocusCapture={(event) => onPlaceNote(event.currentTarget)}
      onDragStart={(event) => {
        if (readOnly || (event.target as HTMLElement).closest("[data-resize], [data-no-drag]")) {
          event.preventDefault();
          return;
        }

        onDragStart(event);
      }}
      onDragEnd={readOnly ? undefined : onDragEnd}
      onDragOver={readOnly ? undefined : onDragOver}
      onDrop={readOnly ? undefined : onDrop}
    >
      {!readOnly && edges.start ? (
        <>
          <span
            className={`${timelineStyles.resizeHandle} ${timelineStyles.resizeTop}`}
            data-resize
            onPointerDown={(event) => onResize("start", event)}
          />
          <span
            className={`${timelineStyles.resizeHandle} ${timelineStyles.resizeLeft}`}
            data-resize
            onPointerDown={(event) => onResize("start", event)}
          />
        </>
      ) : null}
      {!readOnly && edges.end ? (
        <>
          <span
            className={`${timelineStyles.resizeHandle} ${timelineStyles.resizeBottom}`}
            data-resize
            onPointerDown={(event) => onResize("end", event)}
          />
          <span
            className={`${timelineStyles.resizeHandle} ${timelineStyles.resizeRight}`}
            data-resize
            onPointerDown={(event) => onResize("end", event)}
          />
        </>
      ) : null}
      <span className={`${timelineStyles.blockName} ${styles.cardName}`}>{activity.name}</span>
      {note ? (
        <span className={timelineStyles.noteMark} aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none">
            <path
              d="M4 2.75h5.15L12.25 5.9V13.25H4V2.75Z"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            <path d="M9 2.75V6h3.25" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
            <path d="M6 8.25h4M6 10.5h2.75" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          </svg>
        </span>
      ) : null}
      {!readOnly && note ? (
        <BlockNote
          activity={activity}
          noteKey={noteKey}
          onPlace={onPlaceNote}
          onCommit={(_activity, next) => onSaveNote(next)}
        />
      ) : null}
      {readOnly ? null : (
      <button
        className={timelineStyles.blockDelete}
        type="button"
        aria-label={`Remove ${activity.name}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
      >
        ×
      </button>
      )}
    </article>
  );
}

export default function ItinerarySections({
  itineraryId,
  dateStart,
  dateEnd,
  daySettings,
  sections,
  activities,
  categories,
  stops,
}: {
  itineraryId: string;
  dateStart: string;
  dateEnd: string;
  daySettings: { date: string; heading: string | null }[];
  sections: SectionOption[];
  activities: SectionActivity[];
  categories: CategoryOption[];
  stops: StopOption[];
}) {
  const days = listDays(dateStart, dateEnd);
  const headings = new Map(daySettings.map((day) => [day.date, day.heading?.trim() ?? ""]));
  const orderedSections = [...sections].sort((left, right) => left.position - right.position);
  const boardRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);
  const createRef = useRef<HTMLDialogElement>(null);
  const addUnscheduledRef = useRef<(id: string) => void>(() => {});
  const draggedClick = useRef(false);
  const suppressClick = useRef(false);
  const [items, setItems] = useState(activities);
  const [orderKey, setOrderKey] = useState(activities.map(activityKey).join("|"));
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [pendingRemove, setPendingRemove] = useState<SectionActivity | null>(null);
  const [pendingCreate, setPendingCreate] = useState<ActivitySlot | null>(null);
  const [editing, setEditing] = useState<EditableActivity | null>(null);
  const [editToken, setEditToken] = useState(0);
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const vacation = useVacationMode();
  const readOnly = vacation.enabled;
  useVacationScroller(scrollerRef);
  const nextOrderKey = activities.map(activityKey).join("|");
  const highlight = useActivityHighlight();
  const openDetail = (activity: SectionActivity) => {
    setDetail({
      name: activity.name,
      when: sectionWhen(activity, days, orderedSections) || stayWhen(activity.stays, days),
      placeId: activity.googlePlaceId,
      placeName: activity.googlePlaceName,
      placeAddress: activity.googlePlaceAddress,
      note: activity.note,
    });
  };
  const stays = useAccommodationStays({
    itineraryId,
    days,
    activities,
    categories,
    readOnly,
    onOpen: (activityId) => {
      const activity = items.find((item) => item.id === activityId);

      if (activity) {
        openDetail(activity);
      }
    },
  });

  if (nextOrderKey !== orderKey) {
    setOrderKey(nextOrderKey);
    setItems(activities);
  }

  const dayIsos = days.map((day) => day.iso);
  const cellItems = (sectionId: string, date: string) =>
    items
      .filter((activity) => activity.sectionId === sectionId && activity.sectionDate === date)
      .sort((left, right) => (left.position ?? 0) - (right.position ?? 0) || left.name.localeCompare(right.name));

  const cellFromPoint = (x: number, y: number) => {
    const cells = boardRef.current?.querySelectorAll<HTMLElement>("[data-section-id][data-date]") ?? [];

    for (const cell of cells) {
      const rect = cell.getBoundingClientRect();

      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        const sectionId = cell.dataset.sectionId;
        const date = cell.dataset.date;

        if (sectionId && date) {
          return { sectionId, date };
        }
      }
    }

    return null;
  };

  const moveActivity = async (
    id: string,
    sectionId: string,
    date: string,
    beforeId: string | null,
  ) => {
    const activity = items.find((item) => item.id === id);

    if (!activity) {
      return;
    }

    const next =
      activity.sectionId && activity.sectionDate
        ? shiftSectionSpan(
            orderedSections,
            dayIsos,
            {
              sectionId: activity.sectionId,
              sectionDate: activity.sectionDate,
              endSectionId: activity.sectionEndId,
              endSectionDate: activity.sectionEndDate,
            },
            sectionId,
            date,
          )
        : {
            sectionId,
            sectionDate: date,
            endSectionId: null,
            endSectionDate: null,
          };

    if (!next) {
      return;
    }

    const position = sectionDropIndex(
      cellItems(next.sectionId, next.sectionDate).map((item) => item.id),
      id,
      beforeId,
    );
    const sameAnchor = activity.sectionId === next.sectionId && activity.sectionDate === next.sectionDate;
    const sameEnds =
      (activity.sectionEndId ?? null) === next.endSectionId &&
      (activity.sectionEndDate ?? null) === next.endSectionDate;
    const currentIndex = cellItems(next.sectionId, next.sectionDate).findIndex((item) => item.id === id);

    if (sameAnchor && sameEnds && currentIndex === position) {
      return;
    }

    const previous = items;
    setItems(
      moveSectionActivity(
        items.map((item) =>
          item.id === id
            ? { ...item, sectionEndId: next.endSectionId, sectionEndDate: next.endSectionDate }
            : item,
        ),
        {
          id,
          sectionId: next.sectionId,
          sectionDate: next.sectionDate,
          position,
        },
      ),
    );
    setDropTarget(null);

    try {
      await placeActivityInSection({
        itineraryId,
        id,
        date: next.sectionDate,
        sectionId: next.sectionId,
        position,
        endDate: next.endSectionDate,
        endSectionId: next.endSectionId,
      });
    } catch {
      setItems(previous);
    }
  };

  const resizeActivity = (
    activity: SectionActivity,
    edge: "start" | "end",
    event: ReactPointerEvent<HTMLElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    if (!activity.sectionId || !activity.sectionDate) {
      return;
    }

    const startSectionId = activity.sectionId;
    const startDate = activity.sectionDate;
    const endSectionId = activity.sectionEndId ?? activity.sectionId;
    const endDate = activity.sectionEndDate ?? activity.sectionDate;
    let latest = {
      sectionId: startSectionId,
      sectionDate: startDate,
      endSectionId: activity.sectionEndId,
      endSectionDate: activity.sectionEndDate,
    };
    const previous = items;

    const apply = (x: number, y: number) => {
      const cell = cellFromPoint(x, y);

      if (!cell) {
        return;
      }

      const next = normalizeSectionSpan(
        orderedSections,
        dayIsos,
        edge === "start" ? cell.sectionId : startSectionId,
        edge === "start" ? cell.date : startDate,
        edge === "end" ? cell.sectionId : endSectionId,
        edge === "end" ? cell.date : endDate,
      );

      if (!next) {
        return;
      }

      latest = next;
      setItems((current) =>
        current.map((item) =>
          item.id === activity.id
            ? {
                ...item,
                sectionId: next.sectionId,
                sectionDate: next.sectionDate,
                sectionEndId: next.endSectionId,
                sectionEndDate: next.endSectionDate,
              }
            : item,
        ),
      );
    };

    const onMove = (pointerEvent: PointerEvent) => apply(pointerEvent.clientX, pointerEvent.clientY);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);

      const unchanged =
        latest.sectionId === activity.sectionId &&
        latest.sectionDate === activity.sectionDate &&
        (latest.endSectionId ?? null) === (activity.sectionEndId ?? null) &&
        (latest.endSectionDate ?? null) === (activity.sectionEndDate ?? null);

      if (unchanged) {
        return;
      }

      const anchorMoved = latest.sectionId !== activity.sectionId || latest.sectionDate !== activity.sectionDate;

      void placeActivityInSection({
        itineraryId,
        id: activity.id,
        date: latest.sectionDate,
        sectionId: latest.sectionId,
        position: anchorMoved ? 2147483647 : activity.position ?? 0,
        endDate: latest.endSectionDate,
        endSectionId: latest.endSectionId,
      }).catch(() => setItems(previous));
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  useLayoutEffect(() => {
    addUnscheduledRef.current = (id: string) => {
      const activity = items.find((item) => item.id === id);
      const section = orderedSections[0];
      const day = days[0];

      if (!activity || activity.sectionId || !section || !day) {
        return;
      }

      void moveActivity(id, section.id, day.iso, null);
    };
  });

  useEffect(() => {
    const stopDragging = () => setDropTarget(null);
    const addToItinerary = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;

      if (id) {
        addUnscheduledRef.current(id);
      }
    };
    window.addEventListener("dragend", stopDragging);
    window.addEventListener("activity-add-to-itinerary", addToItinerary);
    return () => {
      window.removeEventListener("dragend", stopDragging);
      window.removeEventListener("activity-add-to-itinerary", addToItinerary);
    };
  }, []);

  useEffect(() => {
    if (!highlight?.hoveredId || highlight.source === "timeline") {
      return;
    }

    boardRef.current
      ?.querySelector(`[data-activity-id="${CSS.escape(highlight.hoveredId)}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [highlight?.hoveredId, highlight?.source]);

  useEffect(() => {
    if (pendingRemove) {
      confirmRef.current?.showModal();
    }
  }, [pendingRemove]);

  useEffect(() => {
    if (pendingCreate) {
      createRef.current?.showModal();
    }
  }, [pendingCreate]);

  const shareLayoutKey = items
    .map((activity) =>
      [
        activity.id,
        activity.sectionId ?? "",
        activity.sectionDate ?? "",
        activity.sectionEndId ?? "",
        activity.sectionEndDate ?? "",
        activity.position ?? "",
      ].join(":"),
    )
    .join("|");

  useLayoutEffect(() => {
    syncSharedSpans(boardRef.current);
  });

  useEffect(() => {
    const root = boardRef.current;

    if (!root) {
      return;
    }

    const observer = new ResizeObserver(() => syncSharedSpans(root));
    observer.observe(root);

    for (const cell of root.querySelectorAll<HTMLElement>("[data-section-id]")) {
      observer.observe(cell);
    }

    return () => observer.disconnect();
  }, [shareLayoutKey, readOnly, sections.length, days.length]);

  const allowDrop = (event: DragEvent<HTMLElement>) => {
    if (!hasDragType(event.dataTransfer, "text/plain") || hasDragType(event.dataTransfer, STAY_BLOCK)) {
      return false;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    return true;
  };

  const placeSectionNote = (block: HTMLElement) => {
    const note = block.querySelector<HTMLElement>(`.${timelineStyles.blockNote}`);
    const board = boardRef.current;

    if (!note || !board) {
      return;
    }

    const wasHidden = getComputedStyle(note).display === "none";

    if (wasHidden) {
      note.style.display = "block";
      note.style.visibility = "hidden";
    }

    const noteWidth = note.getBoundingClientRect().width;

    if (wasHidden) {
      note.style.display = "";
      note.style.visibility = "";
    }

    const blockRect = block.getBoundingClientRect();
    const boardRect = board.getBoundingClientRect();
    const visibleRight = boardRect.left + board.clientWidth;
    const fitsRight = blockRect.right + 2 + noteWidth <= visibleRight;
    note.classList.toggle(timelineStyles.blockNoteLeft, !fitsRight);
  };

  const saveSectionNote = async (activity: SectionActivity, note: string) => {
    const next = note.trim();

    if ((activity.note?.trim() ?? "") === next) {
      return;
    }

    const previous = items;
    setItems((current) => current.map((item) => (item.id === activity.id ? { ...item, note: next || null } : item)));

    const formData = new FormData();
    formData.set("itineraryId", itineraryId);
    formData.set("id", activity.id);
    formData.set("name", activity.name);
    formData.set("note", next);

    if (activity.categoryId) {
      formData.set("categoryId", activity.categoryId);
    }

    if (activity.stopId) {
      formData.set("stopId", activity.stopId);
    }

    if (activity.googlePlaceId) {
      formData.set("googlePlaceId", activity.googlePlaceId);
    }

    try {
      await updateActivity(formData);
    } catch {
      setItems(previous);
    }
  };

  const editActivity = (activity: SectionActivity) => {
    setEditing({
      id: activity.id,
      name: activity.name,
      note: activity.note,
      googlePlaceId: activity.googlePlaceId,
      googlePlaceName: activity.googlePlaceName,
      googlePlaceAddress: activity.googlePlaceAddress,
      categoryId: activity.categoryId,
      stopId: activity.stopId,
      inSidebar: activity.inSidebar,
    });
    setEditToken((token) => token + 1);
  };

  const removePlacedActivity = async () => {
    const activity = pendingRemove;

    if (!activity) {
      return;
    }

    const previous = items;
    confirmRef.current?.close();
    setItems((current) =>
      current.map((item) =>
        item.id === activity.id
          ? {
              ...item,
              sectionId: null,
              sectionDate: null,
              sectionEndId: null,
              sectionEndDate: null,
              position: null,
              inSidebar: true,
            }
          : item,
      ),
    );

    try {
      await unscheduleActivity({ itineraryId, id: activity.id, plan: "sections" });
    } catch {
      setItems(previous);
    }
  };

  const panels = readOnly ? days.map((day) => [day]) : [days];

  return (
    <section
      ref={boardRef}
      data-stay-board=""
      className={[styles.board, readOnly ? styles.boardVacation : ""].filter(Boolean).join(" ")}
      aria-label="Sections"
    >
      <div
        ref={readOnly ? scrollerRef : undefined}
        className={readOnly ? timelineStyles.vacationScroller : timelineStyles.vacationPass}
      >
      {panels.map((columns) => {
        const focused = readOnly;
        const stayPanel = stays.blocksFor(focused ? columns[0].iso : null);

        return (
          <div
            key={focused ? columns[0].iso : "all"}
            className={focused ? timelineStyles.vacationPanel : timelineStyles.vacationPass}
            data-vacation-date={focused ? columns[0].iso : undefined}
            aria-hidden={focused && columns[0].iso !== vacation.date ? true : undefined}
            inert={focused && columns[0].iso !== vacation.date ? true : undefined}
          >
      <div
        className={styles.grid}
        data-section-grid=""
        style={stayLaneStyle(stayPanel.laneCount, {
          gridTemplateColumns: `120px repeat(${columns.length}, minmax(${focused ? "0" : "175px"}, 1fr))`,
          gridTemplateRows: `max-content repeat(${orderedSections.length}, minmax(max-content, 1fr))`,
          minWidth: focused ? 0 : `calc(120px + ${columns.length} * 175px)`,
        })}
      >
        <div className={styles.corner} />
        {columns.map((day, column) => (
          <div
            key={day.iso}
            className={[
              timelineStyles.day,
              styles.day,
              column === 0 ? styles.firstColumn : "",
              stays.overDates.includes(day.iso) ? timelineStyles.dayStayOver : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={{ gridColumn: column + 2, gridRow: 1 }}
            data-stay-date={day.iso}
            {...(readOnly ? {} : stays.dayHandlers(day.iso))}
          >
            <DayHeader
              itineraryId={itineraryId}
              date={day.iso}
              label={day.label}
              heading={headings.get(day.iso) ?? ""}
              readOnly={readOnly}
            />
            {readOnly ? (
              <VacationDayNav date={day.iso} label={day.label} />
            ) : (
              <div className={timelineStyles.date}>{day.label}</div>
            )}
          </div>
        ))}
        {stayPanel.blocks}
        {orderedSections.map((section, row) => (
          <div key={section.id} style={{ display: "contents" }}>
            <div
              className={[styles.sectionName, row === orderedSections.length - 1 ? styles.lastRow : ""]
                .filter(Boolean)
                .join(" ")}
              style={{ gridColumn: 1, gridRow: row + 2 }}
            >
              {section.name}
            </div>
            {columns.map((day, column) => {
              const placed = cellItems(section.id, day.iso);
              const cards = placed.filter((activity) => !spansSections(activity));
              const shares =
                cards.length === 0
                  ? []
                  : placed
                      .filter(spansSections)
                      .sort((left, right) =>
                        compareContinuingShares(
                          orderedSections,
                          dayIsos,
                          continuingSpan(left),
                          continuingSpan(right),
                        ),
                      );
              const cellTarget =
                dropTarget?.sectionId === section.id && dropTarget.date === day.iso;

              return (
                <div
                  key={`${section.id}-${day.iso}`}
                  className={[
                    styles.cell,
                    shares.length > 0 ? styles.cellShared : "",
                    column === 0 ? styles.firstColumn : "",
                    row === orderedSections.length - 1 ? styles.lastRow : "",
                    cellTarget ? styles.cellOver : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  data-date={day.iso}
                  data-section={section.name}
                  data-section-id={section.id}
                  style={{ gridColumn: column + 2, gridRow: row + 2 }}
                  onClick={
                    readOnly
                      ? undefined
                      : () =>
                          setPendingCreate({
                            date: day.iso,
                            startTime: "",
                            endTime: "",
                            sectionId: section.id,
                            label: `${day.label}, ${section.name}`,
                          })
                  }
                  onDragOver={(event) => {
                    if (readOnly || !allowDrop(event)) {
                      return;
                    }

                    setDropTarget({ sectionId: section.id, date: day.iso, beforeId: null });
                  }}
                  onDrop={(event) => {
                    if (readOnly || !allowDrop(event)) {
                      return;
                    }

                    const id = event.dataTransfer.getData("text/plain");
                    void moveActivity(id, section.id, day.iso, dropTarget?.beforeId ?? null);
                  }}
                >
                  {cards.map((activity) => {
                      const highlighted =
                        highlight?.hoveredId === activity.id ||
                        (highlight?.hoveredPlaceId !== null &&
                          activity.googlePlaceId === highlight?.hoveredPlaceId);

                      return (
                        <SectionBlock
                          key={activity.id}
                          activity={activity}
                          className={[
                            timelineStyles.block,
                            styles.card,
                            cellTarget && dropTarget?.beforeId === activity.id ? styles.cardDropBefore : "",
                            highlighted ? timelineStyles.blockHighlighted : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          style={{
                            backgroundColor: activity.color,
                            color: categoryTextColor(activity.color) ?? "var(--text-primary)",
                          }}
                          noteKey={`${section.id}:${day.iso}`}
                          onPlaceNote={placeSectionNote}
                          onSaveNote={(next) => saveSectionNote(activity, next)}
                          readOnly={readOnly}
                          onEdit={() => {
                            if (readOnly) {
                              openDetail(activity);
                              return;
                            }

                            if (draggedClick.current || suppressClick.current) {
                              return;
                            }

                            editActivity(activity);
                          }}
                          onRemove={() => setPendingRemove(activity)}
                          onResize={(edge, pointerEvent) => resizeActivity(activity, edge, pointerEvent)}
                          onDragStart={(event) => {
                            draggedClick.current = true;
                            event.dataTransfer.setData("text/plain", activity.id);
                            event.dataTransfer.effectAllowed = "move";
                            event.stopPropagation();
                          }}
                          onDragEnd={() => {
                            window.setTimeout(() => {
                              draggedClick.current = false;
                            }, 0);
                          }}
                          onDragOver={(event) => {
                            if (!allowDrop(event)) {
                              return;
                            }

                            event.stopPropagation();
                            const rect = event.currentTarget.getBoundingClientRect();
                            const before = event.clientY < rect.top + rect.height / 2;
                            const index = placed.findIndex((item) => item.id === activity.id);
                            const beforeId = before ? activity.id : placed[index + 1]?.id ?? null;
                            setDropTarget({ sectionId: section.id, date: day.iso, beforeId });
                          }}
                          onDrop={(event) => {
                            if (!allowDrop(event)) {
                              return;
                            }

                            event.stopPropagation();
                            const id = event.dataTransfer.getData("text/plain");
                            const rect = event.currentTarget.getBoundingClientRect();
                            const before = event.clientY < rect.top + rect.height / 2;
                            const index = placed.findIndex((item) => item.id === activity.id);
                            const beforeId = before ? activity.id : placed[index + 1]?.id ?? null;
                            void moveActivity(id, section.id, day.iso, beforeId);
                          }}
                        />
                      );
                    })}
                  {shares.map((activity) => (
                    <div
                      key={activity.id}
                      className={styles.spanShare}
                      data-span-anchor={`${activity.id}:${day.iso}`}
                      aria-hidden="true"
                    />
                  ))}
                </div>
              );
            })}
          </div>
        ))}
        {items.filter(spansSections).flatMap((activity) => {
          if (!activity.sectionId || !activity.sectionDate) {
            return [];
          }

          const highlighted =
            highlight?.hoveredId === activity.id ||
            (highlight?.hoveredPlaceId !== null && activity.googlePlaceId === highlight?.hoveredPlaceId);

          return sectionSpanRuns(orderedSections, dayIsos, {
            sectionId: activity.sectionId,
            sectionDate: activity.sectionDate,
            endSectionId: activity.sectionEndId,
            endSectionDate: activity.sectionEndDate,
          }).flatMap((run) => {
            const startRow = orderedSections.findIndex((section) => section.id === run.sectionId);
            const endRow = orderedSections.findIndex((section) => section.id === run.endSectionId);
            const column = columns.findIndex((day) => day.iso === run.sectionDate);

            if (startRow < 0 || endRow < 0 || column < 0) {
              return [];
            }

            return (
              <SectionBlock
                key={`${activity.id}:${run.sectionDate}`}
                activity={activity}
                shareKey={run.first ? `${activity.id}:${activity.sectionDate}` : undefined}
                edges={{ start: run.first, end: run.last }}
                className={[timelineStyles.block, styles.span, highlighted ? timelineStyles.blockHighlighted : ""]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  gridColumn: column + 2,
                  gridRow: `${Math.min(startRow, endRow) + 2} / ${Math.max(startRow, endRow) + 3}`,
                  backgroundColor: activity.color,
                  color: categoryTextColor(activity.color) ?? "var(--text-primary)",
                }}
                noteKey={`${activity.id}:${run.sectionDate}`}
                onPlaceNote={placeSectionNote}
                onSaveNote={(next) => saveSectionNote(activity, next)}
                readOnly={readOnly}
                onEdit={() => {
                  if (readOnly) {
                    openDetail(activity);
                    return;
                  }

                  if (draggedClick.current || suppressClick.current) {
                    return;
                  }

                  editActivity(activity);
                }}
                onRemove={() => setPendingRemove(activity)}
                onResize={(edge, pointerEvent) => resizeActivity(activity, edge, pointerEvent)}
                onDragStart={(event) => {
                  draggedClick.current = true;
                  event.dataTransfer.setData("text/plain", activity.id);
                  event.dataTransfer.effectAllowed = "move";
                  event.stopPropagation();
                }}
                onDragEnd={() => {
                  window.setTimeout(() => {
                    draggedClick.current = false;
                  }, 0);
                }}
                onDragOver={(event) => {
                  if (!allowDrop(event)) {
                    return;
                  }

                  event.stopPropagation();
                  const cell = cellFromPoint(event.clientX, event.clientY);

                  if (cell) {
                    setDropTarget({ sectionId: cell.sectionId, date: cell.date, beforeId: null });
                  }
                }}
                onDrop={(event) => {
                  if (!allowDrop(event)) {
                    return;
                  }

                  event.stopPropagation();
                  const cell = cellFromPoint(event.clientX, event.clientY);
                  const id = event.dataTransfer.getData("text/plain");

                  if (cell) {
                    void moveActivity(id, cell.sectionId, cell.date, null);
                  }
                }}
              />
            );
          });
        })}
      </div>
          </div>
        );
      })}
      </div>

      {editing && !readOnly ? (
        <ActivityEditDialog
          key={editing.id}
          itineraryId={itineraryId}
          activity={editing}
          categories={categories}
          stops={stops}
          openToken={editToken}
          placedInSection
        />
      ) : null}

      {readOnly ? null : (
      <ActivityCreate
        itineraryId={itineraryId}
        categories={categories}
        stops={stops}
        dialogRef={createRef}
        slot={pendingCreate}
        onDismiss={() => setPendingCreate(null)}
      />
      )}

      <ActivityDetailDialog detail={detail} onClose={() => setDetail(null)} />

      <dialog
        ref={confirmRef}
        className={dialogStyles.dialog}
        aria-labelledby="section-remove-title"
        onClose={() => setPendingRemove(null)}
        onKeyDown={closeDialogOnEscape}
      >
        <form className={dialogStyles.form} action={removePlacedActivity}>
          <div className={dialogStyles.header}>
            <p id="section-remove-title" className={dialogStyles.title}>
              Remove &ldquo;{pendingRemove?.name}&rdquo;?
            </p>
            <button
              className={dialogStyles.close}
              type="button"
              aria-label="Close"
              onClick={() => confirmRef.current?.close()}
            >
              ×
            </button>
          </div>
          <div className={dialogStyles.actions}>
            <button className="secondary" type="button" onClick={() => confirmRef.current?.close()}>
              No
            </button>
            <button className="primary" type="submit">
              Yes
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
