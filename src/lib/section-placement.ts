export type SectionPlacement = {
  id: string;
  sectionId: string | null;
  sectionDate: string | null;
  position: number | null;
};

export type SectionSpan = {
  sectionId: string;
  sectionDate: string;
  endSectionId: string | null;
  endSectionDate: string | null;
};

export type SectionSpanCell = {
  sectionId: string;
  sectionDate: string;
};

export type SectionSpanRun = {
  sectionId: string;
  sectionDate: string;
  endSectionId: string;
  first: boolean;
  last: boolean;
};

function orderedSections(sections: readonly { id: string; position: number }[]) {
  return [...sections].sort((left, right) => left.position - right.position || left.id.localeCompare(right.id));
}

function cellIndex(
  sections: readonly { id: string }[],
  days: readonly string[],
  sectionId: string,
  date: string,
) {
  const section = sections.findIndex((item) => item.id === sectionId);
  const day = days.indexOf(date);

  if (section < 0 || day < 0) {
    return -1;
  }

  return day * sections.length + section;
}

function cellAt(
  sections: readonly { id: string }[],
  days: readonly string[],
  index: number,
): SectionSpanCell | null {
  if (sections.length === 0 || index < 0 || index >= days.length * sections.length) {
    return null;
  }

  return {
    sectionId: sections[index % sections.length].id,
    sectionDate: days[Math.floor(index / sections.length)],
  };
}

export function sectionSpanCells(
  sections: readonly { id: string; position: number }[],
  days: readonly string[],
  span: SectionSpan,
): SectionSpanCell[] {
  const ordered = orderedSections(sections);
  const start = cellIndex(ordered, days, span.sectionId, span.sectionDate);
  const end = cellIndex(
    ordered,
    days,
    span.endSectionId ?? span.sectionId,
    span.endSectionDate ?? span.sectionDate,
  );

  if (start < 0 || end < 0) {
    return [];
  }

  const cells: SectionSpanCell[] = [];

  for (let index = Math.min(start, end); index <= Math.max(start, end); index += 1) {
    const cell = cellAt(ordered, days, index);

    if (cell) {
      cells.push(cell);
    }
  }

  return cells;
}

export function sectionSpanRuns(
  sections: readonly { id: string; position: number }[],
  days: readonly string[],
  span: SectionSpan,
): SectionSpanRun[] {
  const runs: SectionSpanRun[] = [];

  for (const cell of sectionSpanCells(sections, days, span)) {
    const current = runs.at(-1);

    if (current && current.sectionDate === cell.sectionDate) {
      current.endSectionId = cell.sectionId;
      continue;
    }

    runs.push({
      sectionId: cell.sectionId,
      sectionDate: cell.sectionDate,
      endSectionId: cell.sectionId,
      first: false,
      last: false,
    });
  }

  if (runs[0]) {
    runs[0].first = true;
    runs[runs.length - 1].last = true;
  }

  return runs;
}

export function normalizeSectionSpan(
  sections: readonly { id: string; position: number }[],
  days: readonly string[],
  startSectionId: string,
  startDate: string,
  endSectionId: string,
  endDate: string,
): SectionSpan | null {
  const ordered = orderedSections(sections);
  const start = cellIndex(ordered, days, startSectionId, startDate);
  const end = cellIndex(ordered, days, endSectionId, endDate);

  if (start < 0 || end < 0) {
    return null;
  }

  const from = cellAt(ordered, days, Math.min(start, end));
  const to = cellAt(ordered, days, Math.max(start, end));

  if (!from || !to) {
    return null;
  }

  if (from.sectionId === to.sectionId && from.sectionDate === to.sectionDate) {
    return { sectionId: from.sectionId, sectionDate: from.sectionDate, endSectionId: null, endSectionDate: null };
  }

  return {
    sectionId: from.sectionId,
    sectionDate: from.sectionDate,
    endSectionId: to.sectionId,
    endSectionDate: to.sectionDate,
  };
}

export function shiftSectionSpan(
  sections: readonly { id: string; position: number }[],
  days: readonly string[],
  span: SectionSpan,
  nextSectionId: string,
  nextDate: string,
): SectionSpan | null {
  const ordered = orderedSections(sections);
  const start = cellIndex(ordered, days, span.sectionId, span.sectionDate);
  const end = cellIndex(
    ordered,
    days,
    span.endSectionId ?? span.sectionId,
    span.endSectionDate ?? span.sectionDate,
  );
  const next = cellIndex(ordered, days, nextSectionId, nextDate);

  if (start < 0 || end < 0 || next < 0) {
    return null;
  }

  const length = Math.abs(end - start);
  const last = ordered.length * days.length - 1;
  let from = next;
  let to = next + length;

  if (to > last) {
    from -= to - last;
    to = last;
  }

  from = Math.max(0, from);
  const startCell = cellAt(ordered, days, from);
  const endCell = cellAt(ordered, days, to);

  if (!startCell || !endCell) {
    return null;
  }

  return normalizeSectionSpan(
    ordered,
    days,
    startCell.sectionId,
    startCell.sectionDate,
    endCell.sectionId,
    endCell.sectionDate,
  );
}

export function compareContinuingShares(
  sections: readonly { id: string; position: number }[],
  days: readonly string[],
  left: SectionSpan & { position: number | null; name: string },
  right: SectionSpan & { position: number | null; name: string },
) {
  const byLength = sectionSpanCells(sections, days, left).length - sectionSpanCells(sections, days, right).length;

  return byLength || (left.position ?? 0) - (right.position ?? 0) || left.name.localeCompare(right.name);
}

export function sectionDropIndex(
  cellIds: readonly string[],
  draggedId: string,
  beforeId: string | null,
) {
  if (beforeId === draggedId) {
    const current = cellIds.indexOf(draggedId);
    return current < 0 ? 0 : current;
  }

  const without = cellIds.filter((id) => id !== draggedId);

  if (!beforeId) {
    return without.length;
  }

  const index = without.indexOf(beforeId);
  return index < 0 ? without.length : index;
}

export function moveSectionActivity<T extends SectionPlacement>(
  activities: T[],
  move: { id: string; sectionId: string; sectionDate: string; position: number },
): T[] {
  const moving = activities.find((activity) => activity.id === move.id);

  if (!moving) {
    return activities;
  }

  const rest = activities.filter((activity) => activity.id !== move.id);
  const groups = new Map<string, T[]>();

  for (const activity of rest) {
    if (!activity.sectionId || !activity.sectionDate) {
      continue;
    }

    const key = `${activity.sectionId}\u001f${activity.sectionDate}`;
    const group = groups.get(key) ?? [];
    group.push(activity);
    groups.set(key, group);
  }

  const targetKey = `${move.sectionId}\u001f${move.sectionDate}`;
  const target = [...(groups.get(targetKey) ?? [])].sort(
    (left, right) => (left.position ?? 0) - (right.position ?? 0),
  );
  const index = Math.max(0, Math.min(move.position, target.length));
  target.splice(index, 0, {
    ...moving,
    sectionId: move.sectionId,
    sectionDate: move.sectionDate,
    position: index,
  });
  groups.set(targetKey, target);

  const placed = [...groups.values()].flatMap((group) =>
    [...group]
      .sort((left, right) => (left.position ?? 0) - (right.position ?? 0))
      .map((activity, position) => ({ ...activity, position })),
  );
  const loose = rest.filter((activity) => !activity.sectionId || !activity.sectionDate);

  return [...loose, ...placed];
}
