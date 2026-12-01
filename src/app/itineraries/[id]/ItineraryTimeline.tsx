"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, DragEvent, PointerEvent as ReactPointerEvent } from "react";
import {
  activityFrame,
  boundaryIndex,
  clamp,
  DAY_MINUTES,
  daySlices,
  formatTime,
  layoutOverlaps,
  listDays,
  listSlots,
  minutesToTime,
  overlapBox,
  placementCellKeys,
  scheduledRange,
  toMinutes,
  type TimelineDay,
} from "@/lib/timeline";
import { STAY_BLOCK, STAY_DRAG } from "@/lib/stay-placement";
import { deleteActivity, scheduleActivity, unscheduleActivity, updateActivity } from "../actions";
import { stayLaneStyle, useAccommodationStays } from "./AccommodationStays";
import { closeDialogOnEscape } from "../dialog";
import dialogStyles from "../dialog.module.css";
import ActivityDetailDialog, { stayWhen, timelineWhen, type ActivityDetail } from "./ActivityDetailDialog";
import ActivityEditDialog, { type EditableActivity } from "./ActivityEditDialog";
import { useActivityHighlight } from "./ActivityHighlight";
import { useVacationMode, useVacationScroller, VacationDayNav } from "./VacationMode";
import ActivityCreate, { type ActivitySlot } from "./ActivityCreate";
import { categoryTextColor } from "./CategoryItem";
import type { CategoryOption } from "./CategorySelect";
import type { StopOption } from "./StopSelect";
import BlockNote from "./BlockNote";
import DayHeader from "./DayHeader";
import styles from "./ItineraryTimeline.module.css";

type TimelineActivity = {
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
  startDate: string | null;
  startTime: string | null;
  endTime: string | null;
  stays: { id: string; startDate: string; endDate: string }[];
};

function NowLine({
  active,
  dayStartMinutes,
  dayEndBoundary,
  timeInterval,
  rowCount,
}: {
  active: boolean;
  dayStartMinutes: number;
  dayEndBoundary: number;
  timeInterval: number;
  rowCount: number;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!active) {
      return;
    }

    const update = () => setNow(new Date());
    const id = window.setInterval(update, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        update();
      }
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active]);

  if (!active || timeInterval <= 0) {
    return null;
  }

  const minutes = now.getHours() * 60 + now.getMinutes();

  if (minutes < dayStartMinutes || minutes >= dayEndBoundary) {
    return null;
  }

  return (
    <div className={styles.nowLineTrack} style={{ gridColumn: 2, gridRow: `2 / ${rowCount + 2}` }}>
      <div className={styles.nowLine} style={{ top: ((minutes - dayStartMinutes) / timeInterval) * 40 }} />
    </div>
  );
}

function hasDragType(dataTransfer: DataTransfer, type: string) {
  return Array.from(dataTransfer.types).includes(type);
}

function dateAtX(root: HTMLElement, clientX: number) {
  const seen = new Map<string, DOMRect>();

  for (const cell of root.querySelectorAll<HTMLElement>("[data-date]")) {
    const date = cell.dataset.date;

    if (!date || seen.has(date)) {
      continue;
    }

    seen.set(date, cell.getBoundingClientRect());
  }

  const columns = [...seen.entries()];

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

function cellAtPoint(root: HTMLElement, clientX: number, clientY: number) {
  const cells = root.querySelectorAll<HTMLElement>("[data-date][data-minutes]");

  for (const cell of cells) {
    const rect = cell.getBoundingClientRect();

    if (clientX >= rect.left && clientX < rect.right && clientY >= rect.top && clientY < rect.bottom) {
      return cell;
    }
  }

  return null;
}

export default function ItineraryTimeline({
  itineraryId,
  dateStart,
  dateEnd,
  dayStart,
  dayEnd,
  timeInterval,
  timeFormat,
  daySettings,
  activities,
  categories,
  stops,
}: {
  itineraryId: string;
  dateStart: string;
  dateEnd: string;
  dayStart: string;
  dayEnd: string;
  timeInterval: number;
  timeFormat: string;
  daySettings: { date: string; heading: string | null }[];
  activities: TimelineActivity[];
  categories: CategoryOption[];
  stops: StopOption[];
}) {
  const days = listDays(dateStart, dateEnd);
  const slots = listSlots(dayStart, dayEnd, timeInterval);
  const headings = new Map(daySettings.map((day) => [day.date, day.heading?.trim() ?? ""]));
  const boundaryMinutes = (index: number) => {
    if (index < slots.length) {
      return slots[index];
    }

    return slots[slots.length - 1] + timeInterval;
  };
  const timelineRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const nowAligned = useRef<string | null>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);
  const createRef = useRef<HTMLDialogElement>(null);
  const draggedIdRef = useRef<string | null>(null);
  const addUnscheduledRef = useRef<(id: string) => void>(() => {});
  const [items, setItems] = useState(activities);
  const [activitySource, setActivitySource] = useState(activities);

  if (activities !== activitySource) {
    setActivitySource(activities);
    setItems(activities);
  }
  const [overKeys, setOverKeys] = useState<string[]>([]);
  const [pointerKey, setPointerKey] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dropBlocked, setDropBlocked] = useState(false);
  const [movePreview, setMovePreview] = useState<{
    id: string;
    date: string;
    startTime: string;
    endTime: string;
  } | null>(null);
  const [pendingRemove, setPendingRemove] = useState<TimelineActivity | null>(null);
  const [editing, setEditing] = useState<EditableActivity | null>(null);
  const [editToken, setEditToken] = useState(0);
  const [pendingCreate, setPendingCreate] = useState<ActivitySlot | null>(null);
  const [draft, setDraft] = useState<{ date: string; startIndex: number; endIndex: number } | null>(null);
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const vacation = useVacationMode();
  const readOnly = vacation.enabled;
  useVacationScroller(scrollerRef);
  const highlight = useActivityHighlight();
  const openDetail = (activity: TimelineActivity) => {
    setDetail({
      name: activity.name,
      when: timelineWhen(activity, days, timeFormat) || stayWhen(activity.stays, days),
      placeId: activity.googlePlaceId,
      placeName: activity.googlePlaceName,
      placeAddress: activity.googlePlaceAddress,
      note: activity.note,
    });
  };
  const stays = useAccommodationStays({
    itineraryId,
    days,
    boardRef: timelineRef,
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
  const hoveredId = highlight?.hoveredId ?? null;
  const hoveredPlaceId = highlight?.hoveredPlaceId ?? null;
  const axisKey = overKeys[0] ?? (dragging ? null : pointerKey);
  const axisSeparator = axisKey?.indexOf("|") ?? -1;
  const axisDate = axisKey && axisSeparator >= 0 ? axisKey.slice(0, axisSeparator) : null;
  const axisMinutes = new Set<number>();

  if (overKeys.length > 0) {
    for (const key of overKeys) {
      axisMinutes.add(Number(key.slice(key.indexOf("|") + 1)));
    }
  } else if (axisSeparator >= 0 && axisKey) {
    axisMinutes.add(Number(axisKey.slice(axisSeparator + 1)));
  }

  useEffect(() => {
    const timeline = timelineRef.current;

    if (!timeline || highlight?.source === "timeline") {
      return;
    }

    const block = hoveredId
      ? timeline.querySelector<HTMLElement>(`[data-activity-id="${CSS.escape(hoveredId)}"]`)
      : hoveredPlaceId
        ? timeline.querySelector<HTMLElement>(`[data-place-id="${CSS.escape(hoveredPlaceId)}"]`)
        : null;

    if (!block) {
      return;
    }

    const corner = timeline.querySelector<HTMLElement>(`.${CSS.escape(styles.corner)}`);
    const timelineRect = timeline.getBoundingClientRect();
    const blockRect = block.getBoundingClientRect();
    const cornerRect = corner?.getBoundingClientRect();
    const viewTop = timelineRect.top + (cornerRect?.height ?? 0);
    const viewLeft = timelineRect.left + (cornerRect?.width ?? 0);
    let top = 0;
    let left = 0;

    if (blockRect.top < viewTop) {
      top = blockRect.top - viewTop;
    } else if (blockRect.bottom > timelineRect.bottom) {
      top = blockRect.bottom - timelineRect.bottom;
    }

    if (blockRect.left < viewLeft) {
      left = blockRect.left - viewLeft;
    } else if (blockRect.right > timelineRect.right) {
      left = blockRect.right - timelineRect.right;
    }

    if (top !== 0 || left !== 0) {
      timeline.scrollBy({ top, left });
    }
  }, [highlight?.source, hoveredId, hoveredPlaceId]);

  useLayoutEffect(() => {
    if (!readOnly || vacation.date === "" || vacation.date !== vacation.today) {
      if (vacation.date !== vacation.today) {
        nowAligned.current = null;
      }

      return;
    }

    if (nowAligned.current === vacation.today) {
      return;
    }

    const panel = scrollerRef.current?.querySelector<HTMLElement>(
      `[data-vacation-date="${CSS.escape(vacation.today)}"]`,
    );
    const line = panel?.querySelector<HTMLElement>(`.${CSS.escape(styles.nowLine)}`);

    if (!panel || !line) {
      return;
    }

    const top = line.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
    panel.scrollTop = Math.max(0, top - panel.clientHeight * 0.3);
    nowAligned.current = vacation.today;
  }, [readOnly, vacation.date, vacation.today]);

  useEffect(() => {
    const rememberDrag = (event: globalThis.DragEvent) => {
      draggedIdRef.current = event.dataTransfer?.getData("text/plain") || null;
    };
    const stopDragging = () => {
      draggedIdRef.current = null;
      timelineRef.current?.classList.remove(styles.dragging);
      setDragging(false);
      setDropBlocked(false);
      setOverKeys([]);
    };
    const addToItinerary = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;

      if (id) {
        addUnscheduledRef.current(id);
      }
    };
    window.addEventListener("dragstart", rememberDrag);
    window.addEventListener("dragend", stopDragging);
    window.addEventListener("activity-add-to-itinerary", addToItinerary);
    return () => {
      window.removeEventListener("dragstart", rememberDrag);
      window.removeEventListener("dragend", stopDragging);
      window.removeEventListener("activity-add-to-itinerary", addToItinerary);
    };
  }, []);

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

  const dayStartMinutes = toMinutes(dayStart) ?? slots[0] ?? 0;
  const dayEndBoundary = slots.length > 0 ? boundaryMinutes(slots.length) : 0;

  const selectionRange = (anchorIndex: number, pointerIndex: number) => {
    if (pointerIndex >= anchorIndex) {
      return { startIndex: anchorIndex, endIndex: pointerIndex + 1 };
    }

    return { startIndex: pointerIndex, endIndex: anchorIndex + 1 };
  };

  const beginCreate = (event: ReactPointerEvent<HTMLDivElement>, day: TimelineDay, minutes: number) => {
    if (event.button !== 0) {
      return;
    }

    const anchorIndex = slots.indexOf(minutes);

    if (anchorIndex < 0) {
      return;
    }

    event.preventDefault();
    const originX = event.clientX;
    const originY = event.clientY;
    let moved = false;
    let scrolledThisFrame = false;
    let selection = { startIndex: anchorIndex, endIndex: anchorIndex + 1 };

    const slotIndexAt = (clientY: number) => {
      const root = timelineRef.current;

      if (!root) {
        return anchorIndex;
      }

      const cells = [...root.querySelectorAll<HTMLElement>(`[data-date="${day.iso}"][data-minutes]`)];

      if (cells.length === 0) {
        return anchorIndex;
      }

      const first = cells[0].getBoundingClientRect();
      const last = cells[cells.length - 1].getBoundingClientRect();

      if (clientY < first.top) {
        return 0;
      }

      if (clientY >= last.bottom) {
        return cells.length - 1;
      }

      const match = cells.find((cell) => {
        const rect = cell.getBoundingClientRect();
        return clientY >= rect.top && clientY < rect.bottom;
      });
      const index = match?.dataset.minutes ? slots.indexOf(Number(match.dataset.minutes)) : -1;

      return index < 0 ? anchorIndex : index;
    };

    const onMove = (pointerEvent: PointerEvent) => {
      if (!moved) {
        if (Math.hypot(pointerEvent.clientX - originX, pointerEvent.clientY - originY) < 4) {
          return;
        }

        moved = true;
      }

      const scroller = timelineRef.current;

      if (scroller && !scrolledThisFrame) {
        const rect = scroller.getBoundingClientRect();
        const header = scroller.querySelector(`.${styles.day}`);
        const headerBottom = header?.getBoundingClientRect().bottom ?? rect.top;
        const edge = 36;
        let deltaY = 0;

        if (pointerEvent.clientY >= headerBottom && pointerEvent.clientY < headerBottom + edge) {
          deltaY = -18;
        } else if (pointerEvent.clientY > rect.bottom - edge) {
          deltaY = 18;
        }

        if (deltaY !== 0) {
          scroller.scrollTop += deltaY;
          scrolledThisFrame = true;
          requestAnimationFrame(() => {
            scrolledThisFrame = false;
          });
        }
      }

      selection = selectionRange(anchorIndex, slotIndexAt(pointerEvent.clientY));
      setDraft({ date: day.iso, ...selection });
    };

    const onUp = (pointerEvent: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);

      const startMinutes = slots[selection.startIndex];
      const endMinutes = boundaryMinutes(selection.endIndex);

      if (
        pointerEvent.type === "pointercancel" ||
        startMinutes === undefined ||
        endMinutes <= startMinutes
      ) {
        setDraft(null);
        return;
      }

      setDraft({ date: day.iso, ...selection });
      setPendingCreate({
        date: day.iso,
        startTime: minutesToTime(startMinutes),
        endTime: minutesToTime(endMinutes),
        label: `${day.label}, ${formatTime(startMinutes, timeFormat)} – ${formatTime(endMinutes, timeFormat)}`,
      });
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const canPlace = (id: string, date: string, startTime: string) => {
    const activity = items.find((item) => item.id === id);
    const placement = activity
      ? scheduledRange(activity, date, startTime, dayEnd, timeInterval, days)
      : null;

    return placement !== null;
  };

  const placeActivity = async (id: string, date: string, startTime: string) => {
    const current = items.find((activity) => activity.id === id);
    const placement = current
      ? scheduledRange(current, date, startTime, dayEnd, timeInterval, days)
      : null;

    if (!current || !placement) {
      return;
    }

    if (
      current.startDate === placement.date &&
      current.startTime === placement.startTime &&
      current.endTime === placement.endTime
    ) {
      return;
    }

    const previous = items;
    setItems((currentItems) =>
      currentItems.map((activity) =>
        activity.id === id
          ? {
              ...activity,
              startDate: placement.date,
              startTime: placement.startTime,
              endTime: placement.endTime,
            }
          : activity,
      ),
    );

    try {
      await scheduleActivity({ itineraryId, id, ...placement });
    } catch {
      setItems(previous);
    }
  };

  useLayoutEffect(() => {
    addUnscheduledRef.current = (id: string) => {
    const activity = items.find((item) => item.id === id);

    if (!activity || activity.startDate) {
      return;
    }

    const starts = days.flatMap((day, dayIndex) =>
      slots.map((minutes) => ({
        date: day.iso,
        startTime: minutesToTime(minutes),
        absolute: dayIndex * DAY_MINUTES + minutes,
      })),
    );
    const occupiedUntil = items.reduce((latest, item) => {
      if (!item.startDate || !item.endTime) {
        return latest;
      }

      const endMinutes = toMinutes(item.endTime);
      const dayIndex = days.findIndex((day) => day.iso === item.startDate);

      if (endMinutes === null || dayIndex < 0) {
        return latest;
      }

      return Math.max(latest, dayIndex * DAY_MINUTES + endMinutes);
    }, -1);
    const slot =
      starts.find(
        (start) =>
          start.absolute >= occupiedUntil &&
          scheduledRange(activity, start.date, start.startTime, dayEnd, timeInterval, days),
      ) ??
      starts.find((start) =>
        scheduledRange(activity, start.date, start.startTime, dayEnd, timeInterval, days),
      );

    if (slot) {
      void placeActivity(activity.id, slot.date, slot.startTime);
    }
    };
  });

  const editPlacedActivity = (activity: TimelineActivity) => {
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

  const placeBlockNote = (block: HTMLElement) => {
    const note = block.querySelector<HTMLElement>(`.${styles.blockNote}`);
    const timeline = timelineRef.current;

    if (!note || !timeline) {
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
    const timelineRect = timeline.getBoundingClientRect();
    const visibleRight = timelineRect.left + timeline.clientWidth;
    const fitsRight = blockRect.right + 2 + noteWidth <= visibleRight;
    note.classList.toggle(styles.blockNoteLeft, !fitsRight);
  };

  const saveActivityNote = async (activity: TimelineActivity, note: string) => {
    const next = note.trim();

    if ((activity.note?.trim() ?? "") === next) {
      return;
    }

    const previous = items;
    setItems((currentItems) =>
      currentItems.map((item) => (item.id === activity.id ? { ...item, note: next || null } : item)),
    );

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

  const movePlacedActivity = (activity: TimelineActivity, event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest("[data-no-drag]")) {
      return;
    }

    event.preventDefault();
    const originX = event.clientX;
    const originY = event.clientY;
    let moved = false;
    let next: { date: string; startTime: string; endTime: string } | null = null;
    let scrolledThisFrame = false;

    const onMove = (pointerEvent: PointerEvent) => {
      if (!moved) {
        if (Math.hypot(pointerEvent.clientX - originX, pointerEvent.clientY - originY) < 4) {
          return;
        }

        moved = true;
        timelineRef.current?.classList.add(styles.dragging);
        setDragging(true);
      }

      const scroller = timelineRef.current;

      if (scroller && !scrolledThisFrame) {
        const rect = scroller.getBoundingClientRect();
        const header = scroller.querySelector(`.${styles.day}`);
        const headerBottom = header?.getBoundingClientRect().bottom ?? rect.top;
        const edge = 36;
        let deltaY = 0;
        let deltaX = 0;

        if (pointerEvent.clientY >= headerBottom && pointerEvent.clientY < headerBottom + edge) {
          deltaY = -18;
        } else if (pointerEvent.clientY > rect.bottom - edge) {
          deltaY = 18;
        }

        if (pointerEvent.clientX < rect.left + edge) {
          deltaX = -18;
        } else if (pointerEvent.clientX > rect.right - edge) {
          deltaX = 18;
        }

        if (deltaX !== 0 || deltaY !== 0) {
          scroller.scrollTop += deltaY;
          scroller.scrollLeft += deltaX;
          scrolledThisFrame = true;
          requestAnimationFrame(() => {
            scrolledThisFrame = false;
          });
        }
      }

      const cell = timelineRef.current
        ? cellAtPoint(timelineRef.current, pointerEvent.clientX, pointerEvent.clientY)
        : null;

      if (!cell?.dataset.date || !cell.dataset.minutes) {
        return;
      }

      const placement = scheduledRange(
        activity,
        cell.dataset.date,
        minutesToTime(Number(cell.dataset.minutes)),
        dayEnd,
        timeInterval,
        days,
      );

      if (!placement) {
        next = null;
        setOverKeys([]);
        setMovePreview(null);
        setDropBlocked(true);
        return;
      }

      next = placement;
      setDropBlocked(false);
      setOverKeys(placementCellKeys(placement, days, dayStartMinutes, dayEndBoundary, slots));
      setMovePreview({ id: activity.id, ...placement });
    };

    const onUp = (pointerEvent: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      timelineRef.current?.classList.remove(styles.dragging);
      setDragging(false);
      setDropBlocked(false);
      setOverKeys([]);
      setMovePreview(null);

      if (!moved) {
        if (pointerEvent.type === "pointerup") {
          editPlacedActivity(activity);
        }

        return;
      }

      if (!next) {
        return;
      }

      void placeActivity(activity.id, next.date, next.startTime);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const resizeActivity = (
    activity: TimelineActivity,
    edge: "start" | "end",
    event: ReactPointerEvent<HTMLElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const frame = activityFrame(activity, days);
    const startIndex = frame ? slots.indexOf(frame.startMinutes) : -1;
    const endIndex = frame ? boundaryIndex(minutesToTime(frame.endClock), slots) : -1;

    if (
      !frame ||
      startIndex < 0 ||
      endIndex < 0 ||
      !activity.startDate ||
      (frame.extraDays === 0 && endIndex <= startIndex)
    ) {
      return;
    }

    const row =
      (event.currentTarget.closest(`.${styles.grid}`)?.querySelector(`.${styles.cell}`) as
        | HTMLElement
        | null)?.offsetHeight || 36;
    const originY = event.clientY;
    const originStart = startIndex;
    const originEnd = endIndex;
    let nextStart = originStart;
    let nextEnd = originEnd;
    const previous = items;

    const apply = (clientY: number) => {
      const delta = Math.round((clientY - originY) / row);

      if (edge === "end") {
        nextStart = originStart;
        nextEnd = clamp(
          originEnd + delta,
          frame.extraDays > 0 ? 1 : originStart + 1,
          slots.length,
        );
      } else {
        nextStart = clamp(
          originStart + delta,
          0,
          frame.extraDays > 0 ? slots.length - 1 : originEnd - 1,
        );
        nextEnd = originEnd;
      }

      const startTime = minutesToTime(slots[nextStart]);
      const endTime = minutesToTime(frame.extraDays * DAY_MINUTES + boundaryMinutes(nextEnd));
      setItems((current) =>
        current.map((item) =>
          item.id === activity.id ? { ...item, startTime, endTime } : item,
        ),
      );
    };

    const onMove = (pointerEvent: PointerEvent) => apply(pointerEvent.clientY);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const startTime = minutesToTime(slots[nextStart]);
      const endTime = minutesToTime(frame.extraDays * DAY_MINUTES + boundaryMinutes(nextEnd));
      const originalEnd = activity.endTime ?? minutesToTime(boundaryMinutes(originEnd));

      if (startTime === activity.startTime && endTime === originalEnd) {
        return;
      }

      void scheduleActivity({
        itineraryId,
        id: activity.id,
        date: activity.startDate ?? "",
        startTime,
        endTime,
      }).catch(() => setItems(previous));
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const resizeActivityDays = (
    activity: TimelineActivity,
    edge: "start" | "end",
    event: ReactPointerEvent<HTMLElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const frame = activityFrame(activity, days);

    if (!frame || !activity.startTime) {
      return;
    }

    const originEnd = frame.startIndex + frame.extraDays;
    let nextStart = frame.startIndex;
    let nextEnd = originEnd;
    const previous = items;
    let scrolledThisFrame = false;

    const apply = (clientX: number) => {
      const root = timelineRef.current;
      const date = root ? dateAtX(root, clientX) : null;
      const column = date ? days.findIndex((day) => day.iso === date) : -1;

      if (column < 0) {
        return;
      }

      const candidateStart = edge === "end" ? frame.startIndex : clamp(column, 0, originEnd);
      const candidateEnd = edge === "end" ? clamp(column, frame.startIndex, days.length - 1) : originEnd;
      const extraDays = candidateEnd - candidateStart;
      const endTime = minutesToTime(extraDays * DAY_MINUTES + frame.endClock);
      const placement = {
        date: days[candidateStart].iso,
        startTime: activity.startTime ?? "",
        endTime,
      };

      nextStart = candidateStart;
      nextEnd = candidateEnd;
      setItems((current) =>
        current.map((item) =>
          item.id === activity.id
            ? { ...item, startDate: placement.date, endTime: placement.endTime }
            : item,
        ),
      );
    };

    const onMove = (pointerEvent: PointerEvent) => {
      const scroller = timelineRef.current;

      if (scroller && !scrolledThisFrame) {
        const rect = scroller.getBoundingClientRect();
        const edgeDistance = 36;
        let deltaX = 0;

        if (pointerEvent.clientX < rect.left + edgeDistance) {
          deltaX = -18;
        } else if (pointerEvent.clientX > rect.right - edgeDistance) {
          deltaX = 18;
        }

        if (deltaX !== 0) {
          scroller.scrollLeft += deltaX;
          scrolledThisFrame = true;
          requestAnimationFrame(() => {
            scrolledThisFrame = false;
          });
        }
      }

      apply(pointerEvent.clientX);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const startDate = days[nextStart]?.iso;
      const endTime = minutesToTime((nextEnd - nextStart) * DAY_MINUTES + frame.endClock);

      if (!startDate || (startDate === activity.startDate && endTime === activity.endTime)) {
        return;
      }

      void scheduleActivity({
        itineraryId,
        id: activity.id,
        date: startDate,
        startTime: activity.startTime ?? "",
        endTime,
      }).catch(() => setItems(previous));
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const allowDrop = (event: DragEvent<HTMLDivElement>, date: string, minutes: number) => {
    const id = draggedIdRef.current;

    if (
      hasDragType(event.dataTransfer, STAY_BLOCK) ||
      !id ||
      !hasDragType(event.dataTransfer, "text/plain") ||
      !canPlace(id, date, minutesToTime(minutes))
    ) {
      event.dataTransfer.dropEffect = "none";
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  };

  const removePlacedActivity = async () => {
    const activity = pendingRemove;

    if (!activity) {
      return;
    }

    const previous = items;
    confirmRef.current?.close();
    setItems((current) =>
      activity.inSidebar
        ? current.map((item) =>
            item.id === activity.id
              ? { ...item, startDate: null, startTime: null, endTime: null }
              : item,
          )
        : current.filter((item) => item.id !== activity.id),
    );

    try {
      if (activity.inSidebar) {
        await unscheduleActivity({ itineraryId, id: activity.id, plan: "timeline" });
        return;
      }

      const formData = new FormData();
      formData.set("itineraryId", itineraryId);
      formData.set("id", activity.id);
      await deleteActivity(formData);
    } catch {
      setItems(previous);
    }
  };

  const overlapLayout = layoutOverlaps(
    items.map((activity) =>
      movePreview?.id === activity.id
        ? {
            ...activity,
            startDate: movePreview.date,
            startTime: movePreview.startTime,
            endTime: movePreview.endTime,
          }
        : activity,
    ),
    days,
    dayStartMinutes,
    dayEndBoundary,
  );

  const panels = readOnly ? days.map((day) => [day]) : [days];

  return (
    <section
      ref={timelineRef}
      className={[
        styles.timeline,
        readOnly ? styles.timelineVacation : "",
        dragging ? styles.dragging : "",
        dropBlocked ? styles.dragBlocked : "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-label="Timeline"
      onDragEnter={(event) => {
        if (readOnly) {
          return;
        }

        if (hasDragType(event.dataTransfer, "text/plain") && !hasDragType(event.dataTransfer, STAY_DRAG)) {
          timelineRef.current?.classList.add(styles.dragging);
          setDragging(true);
        }
      }}
    >
      <div
        ref={readOnly ? scrollerRef : undefined}
        className={readOnly ? styles.vacationScroller : styles.vacationPass}
      >
      {panels.map((columns) => {
        const focused = readOnly;
        const stayPanel = stays.blocksFor(focused ? columns[0].iso : null);

        return (
          <div
            key={focused ? columns[0].iso : "all"}
            className={focused ? styles.vacationPanel : styles.vacationPass}
            data-vacation-date={focused ? columns[0].iso : undefined}
            aria-hidden={focused && columns[0].iso !== vacation.date ? true : undefined}
            inert={focused && columns[0].iso !== vacation.date ? true : undefined}
          >
      <div
        className={styles.grid}
        style={stayLaneStyle(stayPanel.laneCount, {
          gridTemplateColumns: `96px repeat(${columns.length}, minmax(${focused ? "0" : "175px"}, 1fr))`,
          gridTemplateRows: `auto repeat(${slots.length}, 40px)`,
          minWidth: focused ? 0 : `calc(96px + ${columns.length} * 175px)`,
        })}
      >
        <div className={styles.corner}>
          <span className={styles.srOnly}>Time</span>
        </div>
        {columns.map((day, column) => (
          <div
            key={day.iso}
            className={[
              styles.day,
              axisDate === day.iso ? styles.axis : "",
              stays.overDates.includes(day.iso) ? styles.dayStayOver : "",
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
              <div className={styles.date}>{day.label}</div>
            )}
          </div>
        ))}
        {stayPanel.blocks}
        <NowLine
          active={focused && columns[0].iso === vacation.today}
          dayStartMinutes={dayStartMinutes}
          dayEndBoundary={dayEndBoundary}
          timeInterval={timeInterval}
          rowCount={slots.length}
        />
        {slots.map((minutes, row) => (
          <div
            key={minutes}
            className={[styles.time, axisMinutes.has(minutes) ? styles.axis : ""].filter(Boolean).join(" ")}
            style={{ gridColumn: 1, gridRow: row + 2 }}
          >
            {formatTime(minutes, timeFormat)}
          </div>
        ))}
        {slots.map((minutes, row) =>
          columns.map((day, column) => {
            const key = `${day.iso}|${minutes}`;
            const dayEndMinutes = toMinutes(dayEnd);
            const canDrop = !readOnly && dayEndMinutes !== null && minutes <= dayEndMinutes;

            return (
              <div
                key={key}
                className={[
                  styles.cell,
                  column === 0 ? styles.cellFirst : "",
                  canDrop ? styles.cellClickable : "",
                  overKeys.includes(key) ? styles.cellOver : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ gridColumn: column + 2, gridRow: row + 2 }}
                data-date={canDrop ? day.iso : undefined}
                data-minutes={canDrop ? minutes : undefined}
                onPointerEnter={canDrop ? () => setPointerKey(key) : undefined}
                onPointerLeave={
                  canDrop
                    ? () => setPointerKey((current) => (current === key ? null : current))
                    : undefined
                }
                onPointerDown={canDrop ? (event) => beginCreate(event, day, minutes) : undefined}
                onDragEnter={
                  canDrop
                    ? (event) => {
                        const id = draggedIdRef.current;
                        const activity = id ? items.find((item) => item.id === id) : undefined;
                        const placement =
                          activity &&
                          hasDragType(event.dataTransfer, "text/plain") &&
                          !hasDragType(event.dataTransfer, STAY_BLOCK)
                            ? scheduledRange(
                                activity,
                                day.iso,
                                minutesToTime(minutes),
                                dayEnd,
                                timeInterval,
                                days,
                              )
                            : null;

                        if (!activity || !placement) {
                          setOverKeys([]);
                          setDropBlocked(true);
                          return;
                        }

                        setDropBlocked(false);
                        setOverKeys(
                          placementCellKeys(placement, days, dayStartMinutes, dayEndBoundary, slots),
                        );
                      }
                    : undefined
                }
                onDragOver={canDrop ? (event) => allowDrop(event, day.iso, minutes) : undefined}
                onDragLeave={
                  canDrop
                    ? (event) => {
                        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
                          return;
                        }

                        const next = event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null;
                        const nextKey =
                          next?.dataset.date && next.dataset.minutes
                            ? `${next.dataset.date}|${next.dataset.minutes}`
                            : null;

                        setOverKeys((current) => (nextKey && current.includes(nextKey) ? current : []));
                      }
                    : undefined
                }
                onDrop={
                  canDrop
                    ? (event) => {
                        if (hasDragType(event.dataTransfer, STAY_BLOCK)) {
                          return;
                        }

                        event.preventDefault();
                        setOverKeys([]);
                        const id = event.dataTransfer.getData("text/plain");

                        if (!canPlace(id, day.iso, minutesToTime(minutes))) {
                          return;
                        }

                        void placeActivity(id, day.iso, minutesToTime(minutes));
                      }
                    : undefined
                }
              />
            );
          }),
        )}
        {draft
          ? columns.map((day, column) => {
              if (day.iso !== draft.date) {
                return null;
              }

              return (
                <div
                  key="draft"
                  className={styles.draft}
                  style={{
                    gridColumn: column + 2,
                    gridRow: `${draft.startIndex + 2} / ${draft.endIndex + 2}`,
                  }}
                >
                  <span>
                    {formatTime(slots[draft.startIndex], timeFormat)} –{" "}
                    {formatTime(boundaryMinutes(draft.endIndex), timeFormat)}
                  </span>
                </div>
              );
            })
          : null}
        {items.map((activity) => {
          const shown =
            movePreview?.id === activity.id
              ? {
                  ...activity,
                  startDate: movePreview.date,
                  startTime: movePreview.startTime,
                  endTime: movePreview.endTime,
                }
              : activity;

          if (!shown.startDate || !shown.startTime) {
            return null;
          }

          const frame = activityFrame(shown, days);

          if (!frame) {
            return null;
          }

          return daySlices(frame, dayStartMinutes, dayEndBoundary).map((slice, index, slices) => {
            const startIndex = slots.indexOf(slice.startMinutes);
            const endIndex = boundaryIndex(minutesToTime(slice.endMinutes), slots);
            const first = index === 0;
            const last = index === slices.length - 1;

            const column = columns.findIndex((day) => day.iso === days[slice.dayIndex]?.iso);

            if (startIndex < 0 || endIndex <= startIndex || column < 0) {
              return null;
            }

            const note = activity.note?.trim() ?? "";
            const overlap = overlapLayout.get(`${activity.id}:${slice.dayIndex}`);

            return (
              <div
                key={`${activity.id}-${slice.dayIndex}`}
                data-activity-id={activity.id}
                className={[
                  styles.block,
                  readOnly ? styles.blockReadOnly : "",
                  overlap && overlap.columns > 1 ? styles.blockOverlap : "",
                  movePreview?.id === activity.id ? styles.blockMoving : "",
                  hoveredId === activity.id ||
                  (hoveredPlaceId !== null && activity.googlePlaceId === hoveredPlaceId)
                    ? styles.blockHighlighted
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-label={activity.name}
                aria-describedby={note ? `activity-note-${activity.id}-${slice.dayIndex}` : undefined}
                data-place-id={activity.googlePlaceId ?? undefined}
                tabIndex={readOnly ? 0 : undefined}
                style={{
                  gridColumn: column + 2,
                  gridRow: `${startIndex + 2} / ${endIndex + 2}`,
                  backgroundColor: activity.color,
                  color: categoryTextColor(activity.color) ?? "var(--text-primary)",
                  ...overlapBox(overlap),
                }}
                onPointerEnter={(event) => {
                  if (!readOnly) {
                    placeBlockNote(event.currentTarget);
                  }

                  highlight?.setHoveredId(activity.id, "timeline");
                }}
                onPointerLeave={() => highlight?.setHoveredId(null, "timeline")}
                onFocusCapture={(event) => {
                  if (!readOnly) {
                    placeBlockNote(event.currentTarget);
                  }
                }}
                onClick={
                  readOnly
                    ? () => {
                        openDetail(activity);
                      }
                    : undefined
                }
                onKeyDown={
                  readOnly
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openDetail(activity);
                        }
                      }
                    : undefined
                }
                onPointerDown={(event) => {
                  if (readOnly || event.button !== 0 || (event.target as HTMLElement).closest("[data-no-drag]")) {
                    return;
                  }

                  movePlacedActivity(activity, event);
                }}
              >
                {!readOnly && first && days.length > 1 ? (
                  <span
                    className={`${styles.resizeHandle} ${styles.resizeLeft}`}
                    data-no-drag
                    onPointerDown={(event) => resizeActivityDays(activity, "start", event)}
                  />
                ) : null}
                {!readOnly && first ? (
                  <span
                    className={`${styles.resizeHandle} ${styles.resizeTop}`}
                    data-no-drag
                    onPointerDown={(event) => resizeActivity(activity, "start", event)}
                  />
                ) : null}
                <span className={styles.blockName} style={{ "--lines": endIndex - startIndex } as CSSProperties}>
                  {activity.name}
                </span>
                {note ? (
                  <span className={styles.noteMark} aria-hidden="true">
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none">
                      <path
                        d="M4 2.75h5.15L12.25 5.9V13.25H4V2.75Z"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M9 2.75V6h3.25"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M6 8.25h4M6 10.5h2.75"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                ) : null}
                {!readOnly && note ? (
                  <BlockNote
                    activity={activity}
                    noteKey={slice.dayIndex}
                    onPlace={placeBlockNote}
                    onCommit={saveActivityNote}
                  />
                ) : null}
                {readOnly ? null : (
                <button
                  className={styles.blockDelete}
                  type="button"
                  data-no-drag
                  aria-label={`Remove ${activity.name}`}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => setPendingRemove(activity)}
                >
                  ×
                </button>
                )}
                {!readOnly && last ? (
                  <span
                    className={`${styles.resizeHandle} ${styles.resizeBottom}`}
                    data-no-drag
                    onPointerDown={(event) => resizeActivity(activity, "end", event)}
                  />
                ) : null}
                {!readOnly && last && days.length > 1 ? (
                  <span
                    className={`${styles.resizeHandle} ${styles.resizeRight}`}
                    data-no-drag
                    onPointerDown={(event) => resizeActivityDays(activity, "end", event)}
                  />
                ) : null}
              </div>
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
        />
      ) : null}

      {readOnly ? null : (
      <ActivityCreate
        itineraryId={itineraryId}
        categories={categories}
        stops={stops}
        dialogRef={createRef}
        slot={pendingCreate}
        onDismiss={() => {
          setPendingCreate(null);
          setDraft(null);
        }}
      />
      )}

      <ActivityDetailDialog detail={detail} onClose={() => setDetail(null)} />

      <dialog
        ref={confirmRef}
        className={dialogStyles.dialog}
        aria-labelledby="timeline-remove-title"
        onClose={() => setPendingRemove(null)}
        onKeyDown={closeDialogOnEscape}
      >
        <form className={dialogStyles.form} action={removePlacedActivity}>
          <div className={dialogStyles.header}>
            <p id="timeline-remove-title" className={dialogStyles.title}>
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
            <button
              className="secondary"
              type="button"
              onClick={() => confirmRef.current?.close()}
            >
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
