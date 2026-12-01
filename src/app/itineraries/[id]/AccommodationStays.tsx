"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, DragEvent, PointerEvent as ReactPointerEvent } from "react";
import { categoryTextColor } from "@/lib/category-color";
import {
  assignStayLanes,
  isAccommodationCategory,
  normalizeStay,
  shiftStay,
  STAY_BLOCK,
  STAY_DRAG,
  stayCovers,
  stayDates,
  withMergedStay,
} from "@/lib/stay-placement";
import { deleteActivityStay, saveActivityStay } from "../actions";
import styles from "./ItineraryTimeline.module.css";

export type StayActivity = {
  id: string;
  name: string;
  color: string;
  categoryId: string | null;
  stays: { id: string; startDate: string; endDate: string }[];
};

const LANE_HEIGHT = 36;

function hasDragType(dataTransfer: DataTransfer, type: string) {
  return Array.from(dataTransfer.types).includes(type);
}

function stayBoard(node: Element) {
  return node.closest<HTMLElement>("[data-stay-board]");
}

function dateAtX(root: HTMLElement, clientX: number) {
  const columns = [...root.querySelectorAll<HTMLElement>("[data-stay-date]")].flatMap((cell) => {
    const date = cell.dataset.stayDate;

    return date ? [[date, cell.getBoundingClientRect()] as const] : [];
  });

  if (columns.length === 0) {
    return null;
  }

  if (clientX < columns[0][1].left) {
    return columns[0][0];
  }

  const last = columns[columns.length - 1];

  if (clientX >= last[1].right) {
    return last[0];
  }

  return columns.find(([, rect]) => clientX >= rect.left && clientX < rect.right)?.[0] ?? null;
}

function stayKey(activity: StayActivity) {
  return [
    activity.id,
    activity.name,
    activity.color,
    activity.categoryId ?? "",
    ...activity.stays.map((stay) => `${stay.id}:${stay.startDate}:${stay.endDate}`),
  ].join("\u001f");
}

function rangesFor(activity: StayActivity) {
  return activity.stays.map((stay) => ({ id: stay.id, start: stay.startDate, end: stay.endDate }));
}

function staysFrom(ranges: { id: string; start: string; end: string }[]) {
  return ranges.map((stay) => ({ id: stay.id, startDate: stay.start, endDate: stay.end }));
}

export function useAccommodationStays({
  itineraryId,
  days,
  activities,
  categories,
  readOnly = false,
  onOpen,
}: {
  itineraryId: string;
  days: { iso: string }[];
  activities: StayActivity[];
  categories: { id: string; name: string; logistics: boolean }[];
  readOnly?: boolean;
  onOpen?: (activityId: string) => void;
}) {
  const dayIsos = days.map((day) => day.iso);
  const accommodationCategoryId =
    categories.find((category) => isAccommodationCategory(category))?.id ?? null;
  const sourceKey = activities.map(stayKey).join("|");
  const [items, setItems] = useState(activities);
  const [seenKey, setSeenKey] = useState(sourceKey);
  const [overDates, setOverDates] = useState<string[]>([]);
  const draggedRef = useRef<{ activityId: string; stayId: string | null } | null>(null);

  if (sourceKey !== seenKey) {
    setSeenKey(sourceKey);
    setItems(activities);
  }

  useEffect(() => {
    const rememberDrag = (event: globalThis.DragEvent) => {
      const transfer = event.dataTransfer;

      if (!transfer || !Array.from(transfer.types).includes(STAY_DRAG)) {
        draggedRef.current = null;
        return;
      }

      const activityId = transfer.getData(STAY_DRAG) || transfer.getData("text/plain") || null;

      draggedRef.current = activityId
        ? {
            activityId,
            stayId: Array.from(transfer.types).includes(STAY_BLOCK) ? transfer.getData(STAY_BLOCK) || null : null,
          }
        : null;
    };
    const stopDragging = () => {
      draggedRef.current = null;
      setOverDates([]);
    };

    window.addEventListener("dragstart", rememberDrag);
    window.addEventListener("dragend", stopDragging);
    return () => {
      window.removeEventListener("dragstart", rememberDrag);
      window.removeEventListener("dragend", stopDragging);
    };
  }, []);

  const placed = items.flatMap((activity) => {
    if (activity.categoryId !== accommodationCategoryId) {
      return [];
    }

    return activity.stays.map((stay) => ({
      id: stay.id,
      activityId: activity.id,
      name: activity.name,
      color: activity.color,
      start: stay.startDate,
      end: stay.endDate,
    }));
  });
  const replaceStays = (
    activityId: string,
    stays: { id: string; startDate: string; endDate: string }[],
  ) => {
    setItems((current) =>
      current.map((item) => (item.id === activityId ? { ...item, stays } : item)),
    );
  };

  const saveStay = async (
    activityId: string,
    stayId: string | null,
    start: string,
    end: string,
    previous: StayActivity[],
  ) => {
    const activity = previous.find((item) => item.id === activityId) ?? items.find((item) => item.id === activityId);

    if (!activity) {
      return;
    }

    const nextRanges = withMergedStay(
      rangesFor(activity),
      stayId ?? "new-stay",
      { start, end },
      dayIsos,
    );
    const savedRange = nextRanges.find((stay) => stay.id === (stayId ?? "new-stay"));

    if (!savedRange) {
      return;
    }

    const optimisticId = stayId ?? crypto.randomUUID();
    replaceStays(
      activityId,
      staysFrom(nextRanges.map((stay) => (stay.id === savedRange.id ? { ...stay, id: optimisticId } : stay))),
    );

    try {
      const savedId = await saveActivityStay({
        itineraryId,
        id: activityId,
        stayId,
        startDate: savedRange.start,
        endDate: savedRange.end,
      });

      if (savedId !== optimisticId) {
        setItems((current) =>
          current.map((item) =>
            item.id === activityId
              ? {
                  ...item,
                  stays: item.stays.map((stay) => (stay.id === optimisticId ? { ...stay, id: savedId } : stay)),
                }
              : item,
          ),
        );
      }
    } catch {
      setItems(previous);
    }
  };

  const removeStay = async (activityId: string, stayId: string, previous: StayActivity[]) => {
    setItems((current) =>
      current.map((item) =>
        item.id === activityId ? { ...item, stays: item.stays.filter((stay) => stay.id !== stayId) } : item,
      ),
    );

    try {
      await deleteActivityStay({ itineraryId, id: activityId, stayId });
    } catch {
      setItems(previous);
    }
  };

  const destination = (activityId: string | null, stayId: string | null, date: string) => {
    const activity = activityId ? items.find((item) => item.id === activityId) : undefined;

    if (!activity || activity.categoryId !== accommodationCategoryId || !dayIsos.includes(date)) {
      return null;
    }

    if (stayId) {
      const stay = activity.stays.find((item) => item.id === stayId);

      return stay ? shiftStay(dayIsos, stay.startDate, stay.endDate, date) : null;
    }

    if (activity.stays.some((stay) => stayCovers(dayIsos, { start: stay.startDate, end: stay.endDate }, date))) {
      return null;
    }

    return { start: date, end: date };
  };

  const dayHandlers = (date: string) => {
    if (readOnly) {
      return {};
    }

    return {
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!hasDragType(event.dataTransfer, STAY_DRAG)) {
        return;
      }

      const dragged = draggedRef.current;
      const next = destination(dragged?.activityId ?? null, dragged?.stayId ?? null, date);

      if (!next) {
        event.dataTransfer.dropEffect = "none";
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "move";
      const covered = stayDates(dayIsos, next.start, next.end);
      setOverDates((current) =>
        current.length === covered.length && current.every((item, index) => item === covered[index])
          ? current
          : covered,
      );
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (!hasDragType(event.dataTransfer, STAY_DRAG)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      setOverDates([]);
      const id = event.dataTransfer.getData(STAY_DRAG) || event.dataTransfer.getData("text/plain");
      const stayId = hasDragType(event.dataTransfer, STAY_BLOCK)
        ? event.dataTransfer.getData(STAY_BLOCK) || null
        : null;
      const next = destination(id, stayId, date);
      const activity = items.find((item) => item.id === id);
      const currentStay = stayId ? activity?.stays.find((stay) => stay.id === stayId) : undefined;

      if (
        !next ||
        !activity ||
        (currentStay && currentStay.startDate === next.start && currentStay.endDate === next.end)
      ) {
        return;
      }

      void saveStay(id, stayId, next.start, next.end, items);
    },
    };
  };

  const resizeStay = (
    stay: { id: string; activityId: string; start: string; end: string },
    edge: "start" | "end",
    event: ReactPointerEvent<HTMLElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const board = stayBoard(event.currentTarget);

    if (!board) {
      return;
    }

    const previous = items;
    let start = stay.start;
    let end = stay.end;

    const apply = (clientX: number) => {
      const date = dateAtX(board, clientX);
      const next = date
        ? normalizeStay(dayIsos, edge === "start" ? date : stay.start, edge === "end" ? date : stay.end)
        : null;

      if (!next) {
        return;
      }

      start = next.start;
      end = next.end;
      const activity = items.find((item) => item.id === stay.activityId);

      if (!activity) {
        return;
      }

      replaceStays(stay.activityId, staysFrom(withMergedStay(rangesFor(activity), stay.id, next, dayIsos)));
    };

    const onMove = (pointerEvent: PointerEvent) => apply(pointerEvent.clientX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);

      if (start === stay.start && end === stay.end) {
        return;
      }

      void saveStay(stay.activityId, stay.id, start, end, previous);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const blocksFor = (focusDate: string | null) => {
    const visible = focusDate
      ? placed.flatMap((stay) =>
          stayCovers(dayIsos, stay, focusDate) ? [{ ...stay, start: focusDate, end: focusDate }] : [],
        )
      : placed;
    const isos = focusDate ? [focusDate] : dayIsos;
    const laneItems = assignStayLanes(visible, isos);
    const count = laneItems.reduce((highest, item) => Math.max(highest, item.lane + 1), 0);
    const blocks = laneItems.map(({ stay, lane }) => {
      const startIndex = isos.indexOf(stay.start);
      const endIndex = isos.indexOf(stay.end);

      return (
        <article
          key={stay.id}
          data-activity-id={stay.activityId}
          className={[styles.stay, readOnly ? styles.stayReadOnly : ""].filter(Boolean).join(" ")}
          style={{
            gridColumn: `${startIndex + 2} / ${endIndex + 3}`,
            gridRow: 1,
            alignSelf: "start",
            ["--stay-lane" as string]: lane,
            marginTop: 2 + lane * LANE_HEIGHT,
            backgroundColor: stay.color,
            color: categoryTextColor(stay.color) ?? "var(--text-primary)",
          }}
          draggable={!readOnly}
          onClick={
            readOnly && onOpen
              ? (event) => {
                  event.stopPropagation();
                  onOpen(stay.activityId);
                }
              : undefined
          }
          onKeyDown={
            readOnly && onOpen
              ? (event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onOpen(stay.activityId);
                  }
                }
              : undefined
          }
          tabIndex={readOnly ? 0 : undefined}
          onDragStart={(event) => {
            if (readOnly || (event.target as HTMLElement).closest("[data-resize], [data-no-drag]")) {
              event.preventDefault();
              return;
            }

            event.dataTransfer.setData("text/plain", stay.activityId);
            event.dataTransfer.setData(STAY_DRAG, stay.activityId);
            event.dataTransfer.setData(STAY_BLOCK, stay.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(event) => {
            if (readOnly) {
              return;
            }

            const board = stayBoard(event.currentTarget);
            const date = board ? dateAtX(board, event.clientX) : null;

            if (date) {
              dayHandlers(date).onDragOver?.(event);
            }
          }}
          onDrop={(event) => {
            if (readOnly) {
              return;
            }

            const board = stayBoard(event.currentTarget);
            const date = board ? dateAtX(board, event.clientX) : null;

            if (date) {
              dayHandlers(date).onDrop?.(event);
            }
          }}
        >
          {readOnly ? null : (
            <>
              <span
                className={`${styles.resizeHandle} ${styles.resizeLeft}`}
                data-resize
                onPointerDown={(event) => resizeStay(stay, "start", event)}
              />
              <span
                className={`${styles.resizeHandle} ${styles.resizeRight}`}
                data-resize
                onPointerDown={(event) => resizeStay(stay, "end", event)}
              />
            </>
          )}
          <span className={styles.stayName}>{stay.name}</span>
          {readOnly ? null : (
            <button
              className={styles.blockDelete}
              type="button"
              aria-label={`Remove ${stay.name}`}
              data-no-drag
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                void removeStay(stay.activityId, stay.id, items);
              }}
            >
              ×
            </button>
          )}
        </article>
      );
    });

    return { laneCount: count, blocks };
  };

  const allStays = blocksFor(null);

  return {
    laneCount: allStays.laneCount,
    overDates,
    dayHandlers,
    blocks: allStays.blocks,
    blocksFor,
  };
}

export function stayLaneStyle(laneCount: number, style: CSSProperties): CSSProperties {
  return { ...style, ["--stay-lanes" as string]: String(laneCount) };
}
