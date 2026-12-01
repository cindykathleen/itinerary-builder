"use client";

import { Fragment, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode, RefObject } from "react";
import { useRouter } from "next/navigation";
import { listDays, type TimelineDay } from "@/lib/timeline";
import { itineraryHref } from "./itinerary-href";
import styles from "./page.module.css";

type ItineraryView = "activities" | "map";
type PlanStyle = "timeline" | "sections";

type VacationModeValue = {
  enabled: boolean;
  available: boolean;
  today: string;
  date: string;
  days: TimelineDay[];
  todayInRange: boolean;
  enable: () => void;
  disable: () => void;
  setDate: (iso: string) => void;
  setDateFromScroll: (iso: string) => void;
  takeScrollUpdate: () => boolean;
};

const STORAGE_EVENT = "vacation-mode-change";

const inactive: VacationModeValue = {
  enabled: false,
  available: false,
  today: "",
  date: "",
  days: [],
  todayInRange: false,
  enable: () => {},
  disable: () => {},
  setDate: () => {},
  setDateFromScroll: () => {},
  takeScrollUpdate: () => false,
};

const VacationModeContext = createContext<VacationModeValue>(inactive);

function storageKey(itineraryId: string) {
  return `vacation-mode:${itineraryId}`;
}

function localIso(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

function subscribe(onStoreChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith("vacation-mode:")) {
      onStoreChange();
    }
  };

  window.addEventListener("storage", onStorage);
  window.addEventListener(STORAGE_EVENT, onStoreChange);

  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(STORAGE_EVENT, onStoreChange);
  };
}

function readEnabled(itineraryId: string) {
  return window.localStorage.getItem(storageKey(itineraryId)) === "1";
}

function writeEnabled(itineraryId: string, on: boolean) {
  if (on) {
    window.localStorage.setItem(storageKey(itineraryId), "1");
  } else {
    window.localStorage.removeItem(storageKey(itineraryId));
  }

  window.dispatchEvent(new Event(STORAGE_EVENT));
}

function useStoredEnabled(itineraryId: string) {
  return useSyncExternalStore(subscribe, () => readEnabled(itineraryId), () => false);
}

function useLocalToday() {
  const [today, setToday] = useState("");

  useEffect(() => {
    const update = () => setToday(localIso());
    let timeout = 0;

    const schedule = () => {
      update();
      const now = new Date();
      const next = new Date(now);
      next.setHours(24, 0, 0, 0);
      timeout = window.setTimeout(schedule, next.getTime() - now.getTime() + 500);
    };

    schedule();

    return () => window.clearTimeout(timeout);
  }, []);

  return today;
}

export function useVacationMode() {
  return useContext(VacationModeContext);
}

export function useVacationScroller(scrollerRef: RefObject<HTMLElement | null>) {
  const vacation = useVacationMode();

  useLayoutEffect(() => {
    if (!vacation.enabled || !vacation.date) {
      return;
    }

    const root = scrollerRef.current;

    if (!root || vacation.takeScrollUpdate()) {
      return;
    }

    const panel = root.querySelector<HTMLElement>(
      `[data-vacation-date="${CSS.escape(vacation.date)}"]`,
    );

    if (!panel) {
      return;
    }

    if (Math.abs(root.scrollLeft - panel.offsetLeft) > 1) {
      root.scrollTo({ left: panel.offsetLeft });
    }
  }, [scrollerRef, vacation]);

  useEffect(() => {
    const root = scrollerRef.current;

    if (!vacation.enabled || !root) {
      return;
    }

    let frame = 0;

    const onScroll = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const midpoint = root.scrollLeft + root.clientWidth / 2;
        const panels = root.querySelectorAll<HTMLElement>("[data-vacation-date]");
        let match: string | null = null;

        for (const panel of panels) {
          const start = panel.offsetLeft;
          const end = start + panel.offsetWidth;

          if (midpoint >= start && midpoint < end) {
            match = panel.dataset.vacationDate ?? null;
            break;
          }
        }

        if (match && match !== vacation.date) {
          vacation.setDateFromScroll(match);
        }
      });
    };

    root.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      window.cancelAnimationFrame(frame);
      root.removeEventListener("scroll", onScroll);
    };
  }, [scrollerRef, vacation]);
}

export function VacationModeProvider({
  itineraryId,
  dateStart,
  dateEnd,
  scheduleConfigured,
  view,
  plan,
  stopId,
  children,
}: {
  itineraryId: string;
  dateStart: string;
  dateEnd: string;
  scheduleConfigured: boolean;
  view: ItineraryView;
  plan: PlanStyle;
  stopId: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const stored = useStoredEnabled(itineraryId);
  const today = useLocalToday();
  const days = useMemo(
    () => listDays(dateStart.slice(0, 10), dateEnd.slice(0, 10)),
    [dateStart, dateEnd],
  );
  const available = scheduleConfigured && days.length > 0;
  const enabled = available && stored;
  const todayInRange = today !== "" && days.some((day) => day.iso === today);
  const fallback = todayInRange ? today : (days[0]?.iso ?? "");
  const [date, setDateState] = useState("");
  const scrollUpdate = useRef(false);
  const picked = useRef(false);

  useEffect(() => {
    if (!enabled || today === "") {
      return;
    }

    setDateState((current) => {
      if (picked.current && current && days.some((day) => day.iso === current)) {
        return current;
      }

      return fallback;
    });
  }, [enabled, today, fallback, days]);

  useEffect(() => {
    if (enabled && view === "map") {
      router.replace(itineraryHref(itineraryId, { view: "activities", plan, stopId }));
    }
  }, [enabled, view, router, itineraryId, plan, stopId]);

  const setDate = useCallback((iso: string) => {
    picked.current = true;
    scrollUpdate.current = false;
    setDateState(iso);
  }, []);

  const setDateFromScroll = useCallback((iso: string) => {
    picked.current = true;
    scrollUpdate.current = true;
    setDateState(iso);
  }, []);

  const takeScrollUpdate = useCallback(() => {
    const wasScroll = scrollUpdate.current;
    scrollUpdate.current = false;

    return wasScroll;
  }, []);

  const enable = useCallback(() => {
    picked.current = false;
    scrollUpdate.current = false;
    setDateState(todayInRange ? today : (days[0]?.iso ?? ""));
    writeEnabled(itineraryId, true);

    if (view === "map") {
      router.replace(itineraryHref(itineraryId, { view: "activities", plan, stopId }));
    }
  }, [todayInRange, today, days, itineraryId, view, router, plan, stopId]);

  const disable = useCallback(() => {
    writeEnabled(itineraryId, false);
  }, [itineraryId]);

  const value = useMemo<VacationModeValue>(
    () => ({
      enabled,
      available,
      today,
      date,
      days,
      todayInRange,
      enable,
      disable,
      setDate,
      setDateFromScroll,
      takeScrollUpdate,
    }),
    [
      enabled,
      available,
      today,
      date,
      days,
      todayInRange,
      enable,
      disable,
      setDate,
      setDateFromScroll,
      takeScrollUpdate,
    ],
  );

  return <VacationModeContext.Provider value={value}>{children}</VacationModeContext.Provider>;
}

export function VacationModeHide({ children }: { children: ReactNode }) {
  const { enabled } = useVacationMode();

  if (enabled) {
    return null;
  }

  return children;
}

export function VacationModeFrame({ side, board }: { side: ReactNode; board: ReactNode }) {
  const { enabled } = useVacationMode();

  if (!enabled) {
    return (
      <>
        <Fragment key="side">{side}</Fragment>
        <Fragment key="board">{board}</Fragment>
      </>
    );
  }

  return <div className={styles.vacationFrame}>{board}</div>;
}

function placeVacationTip(button: HTMLButtonElement) {
  const tip = button.querySelector<HTMLElement>("[data-vacation-tip]");

  if (!tip) {
    return;
  }

  const buttonBox = button.getBoundingClientRect();
  const header = button.closest("header");
  const controls = header?.lastElementChild;
  const limit =
    controls instanceof HTMLElement && controls !== button.parentElement
      ? controls.getBoundingClientRect().left - 8
      : window.innerWidth - 16;

  tip.dataset.place = limit - buttonBox.right >= tip.offsetWidth + 8 ? "right" : "below";
}

export function VacationModeButton() {
  const vacation = useVacationMode();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const label = vacation.enabled ? "Exit vacation mode" : "Enter vacation mode";

  useLayoutEffect(() => {
    const button = buttonRef.current;

    if (!button) {
      return;
    }

    const place = () => placeVacationTip(button);
    place();
    window.addEventListener("resize", place);

    return () => window.removeEventListener("resize", place);
  }, [label, vacation.available]);

  if (!vacation.available) {
    return null;
  }

  return (
    <button
      ref={buttonRef}
      className={styles.vacationIcon}
      type="button"
      aria-label={label}
      onClick={vacation.enabled ? vacation.disable : vacation.enable}
      onMouseEnter={(event) => placeVacationTip(event.currentTarget)}
      onFocus={(event) => placeVacationTip(event.currentTarget)}
    >
      {vacation.enabled ? (
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            d="M6 6l12 12M18 6L6 18"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
          <path
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"
          />
        </svg>
      )}
      <span className={styles.vacationTip} role="tooltip" data-vacation-tip data-place="right" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

export function VacationTodayButton() {
  const vacation = useVacationMode();

  if (!vacation.enabled || !vacation.todayInRange || vacation.date === vacation.today) {
    return null;
  }

  return (
    <button className="secondary" type="button" onClick={() => vacation.setDate(vacation.today)}>
      Today
    </button>
  );
}

export function VacationDayNav({ date, label }: { date: string; label: string }) {
  const vacation = useVacationMode();
  const index = vacation.days.findIndex((day) => day.iso === date);
  const currentIndex = index >= 0 ? index : 0;

  return (
    <div className={styles.vacationDayNav}>
      <button
        className={styles.vacationStep}
        type="button"
        aria-label="Previous day"
        disabled={currentIndex <= 0}
        onClick={() => {
          const previous = vacation.days[currentIndex - 1];

          if (previous) {
            vacation.setDate(previous.iso);
          }
        }}
      >
        <span className={styles.vacationPrev} aria-hidden="true" />
      </button>
      <span className={styles.vacationDayLabel}>{label}</span>
      <button
        className={styles.vacationStep}
        type="button"
        aria-label="Next day"
        disabled={currentIndex >= vacation.days.length - 1}
        onClick={() => {
          const next = vacation.days[currentIndex + 1];

          if (next) {
            vacation.setDate(next.iso);
          }
        }}
      >
        <span className={styles.vacationNext} aria-hidden="true" />
      </button>
    </div>
  );
}
