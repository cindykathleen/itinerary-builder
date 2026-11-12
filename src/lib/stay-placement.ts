export const STAY_DRAG = "application/x-itinerary-stay";
export const STAY_BLOCK = "application/x-itinerary-stay-block";

export type StayRange = {
  id: string;
  start: string;
  end: string;
};

export function isAccommodationCategory(category: { name: string; logistics: boolean }) {
  return category.logistics && category.name.trim().toLowerCase() === "accommodations";
}

export function normalizeStay(days: string[], first: string, second: string) {
  const startIndex = days.indexOf(first);
  const endIndex = days.indexOf(second);

  if (startIndex < 0 || endIndex < 0) {
    return null;
  }

  return startIndex <= endIndex
    ? { start: days[startIndex], end: days[endIndex] }
    : { start: days[endIndex], end: days[startIndex] };
}

export function shiftStay(days: string[], start: string, end: string, toStart: string) {
  const startIndex = days.indexOf(start);
  const endIndex = days.indexOf(end);
  let nextStart = days.indexOf(toStart);

  if (startIndex < 0 || endIndex < startIndex || nextStart < 0) {
    return null;
  }

  const length = endIndex - startIndex;

  if (nextStart + length >= days.length) {
    nextStart = days.length - 1 - length;
  }

  if (nextStart < 0) {
    return null;
  }

  return { start: days[nextStart], end: days[nextStart + length] };
}

export function stayDates(days: string[], start: string, end: string) {
  const startIndex = days.indexOf(start);
  const endIndex = days.indexOf(end);

  if (startIndex < 0 || endIndex < startIndex) {
    return [];
  }

  return days.slice(startIndex, endIndex + 1);
}

export function stayCovers(days: string[], stay: { start: string; end: string }, date: string) {
  return stayDates(days, stay.start, stay.end).includes(date);
}

export function withMergedStay(stays: StayRange[], stayId: string, next: { start: string; end: string }, days: string[]) {
  let start = days.indexOf(next.start);
  let end = days.indexOf(next.end);

  if (start < 0 || end < start) {
    return stays;
  }

  const others = stays.filter((stay) => stay.id !== stayId);
  const absorbed = new Set<string>();
  let grew = true;

  while (grew) {
    grew = false;

    for (const stay of others) {
      if (absorbed.has(stay.id)) {
        continue;
      }

      const stayStart = days.indexOf(stay.start);
      const stayEnd = days.indexOf(stay.end);

      if (stayStart < 0 || stayEnd < stayStart || stayStart > end || stayEnd < start) {
        continue;
      }

      start = Math.min(start, stayStart);
      end = Math.max(end, stayEnd);
      absorbed.add(stay.id);
      grew = true;
    }
  }

  return [
    ...others.filter((stay) => !absorbed.has(stay.id)),
    { id: stayId, start: days[start], end: days[end] },
  ];
}

export function assignStayLanes<T extends { id: string; start: string; end: string }>(
  stays: T[],
  days: string[],
) {
  const indexed = stays
    .map((stay) => ({
      stay,
      start: days.indexOf(stay.start),
      end: days.indexOf(stay.end),
    }))
    .filter((item) => item.start >= 0 && item.end >= item.start)
    .sort(
      (left, right) =>
        left.start - right.start || left.end - right.end || left.stay.id.localeCompare(right.stay.id),
    );
  const laneEnds: number[] = [];

  return indexed.map((item) => {
    let lane = laneEnds.findIndex((end) => end < item.start);

    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(item.end);
    } else {
      laneEnds[lane] = item.end;
    }

    return { stay: item.stay, lane };
  });
}
