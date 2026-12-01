import { describe, expect, it } from "vitest";
import {
  compareContinuingShares,
  moveSectionActivity,
  normalizeSectionSpan,
  sectionDropIndex,
  sectionSpanCells,
  sectionSpanRuns,
  shiftSectionSpan,
} from "./section-placement";

const sections = [
  { id: "morning", position: 0 },
  { id: "afternoon", position: 1 },
  { id: "night", position: 2 },
];
const days = ["2026-06-01", "2026-06-02", "2026-06-03"];

describe("sectionDropIndex", () => {
  it("inserts before another activity after removing the dragged one", () => {
    expect(sectionDropIndex(["a", "b", "c"], "a", "c")).toBe(1);
  });

  it("appends when there is no activity before the drop", () => {
    expect(sectionDropIndex(["a", "b"], "c", null)).toBe(2);
  });

  it("keeps the activity where it is when dropped on itself", () => {
    expect(sectionDropIndex(["a", "b"], "a", "a")).toBe(0);
  });

  it("appends when the activity it would precede is not in the cell", () => {
    expect(sectionDropIndex(["a", "b"], "c", "missing")).toBe(2);
    expect(sectionDropIndex(["a"], "missing", "missing")).toBe(0);
  });
});

describe("normalizeSectionSpan", () => {
  it("orders the two cells by day, then section", () => {
    expect(normalizeSectionSpan(sections, days, "night", "2026-06-03", "morning", "2026-06-01")).toEqual({
      sectionId: "morning",
      sectionDate: "2026-06-01",
      endSectionId: "night",
      endSectionDate: "2026-06-03",
    });
  });

  it("keeps an afternoon-to-next-morning span instead of filling the rectangle", () => {
    expect(normalizeSectionSpan(sections, days, "morning", "2026-06-02", "afternoon", "2026-06-01")).toEqual({
      sectionId: "afternoon",
      sectionDate: "2026-06-01",
      endSectionId: "morning",
      endSectionDate: "2026-06-02",
    });
  });

  it("stores a single cell without an end", () => {
    expect(normalizeSectionSpan(sections, days, "afternoon", "2026-06-02", "afternoon", "2026-06-02")).toEqual({
      sectionId: "afternoon",
      sectionDate: "2026-06-02",
      endSectionId: null,
      endSectionDate: null,
    });
  });

  it("rejects a cell that is not on the board", () => {
    expect(normalizeSectionSpan(sections, days, "morning", "2026-06-01", "missing", "2026-06-01")).toBeNull();
    expect(
      sectionSpanCells(sections, days, {
        sectionId: "missing",
        sectionDate: "2026-06-01",
        endSectionId: null,
        endSectionDate: null,
      }),
    ).toEqual([]);
    expect(
      sectionSpanRuns(sections, [], {
        sectionId: "morning",
        sectionDate: "2026-06-01",
        endSectionId: null,
        endSectionDate: null,
      }),
    ).toEqual([]);
  });
});

describe("sectionSpanCells", () => {
  it("walks down the first day and wraps into the next morning", () => {
    expect(
      sectionSpanCells(sections, days, {
        sectionId: "afternoon",
        sectionDate: "2026-06-01",
        endSectionId: "morning",
        endSectionDate: "2026-06-02",
      }),
    ).toEqual([
      { sectionId: "afternoon", sectionDate: "2026-06-01" },
      { sectionId: "night", sectionDate: "2026-06-01" },
      { sectionId: "morning", sectionDate: "2026-06-02" },
    ]);
  });
});

describe("sectionSpanRuns", () => {
  it("draws one block per day for a span that wraps overnight", () => {
    expect(
      sectionSpanRuns(sections, days, {
        sectionId: "afternoon",
        sectionDate: "2026-06-01",
        endSectionId: "morning",
        endSectionDate: "2026-06-02",
      }),
    ).toEqual([
      {
        sectionId: "afternoon",
        sectionDate: "2026-06-01",
        endSectionId: "night",
        first: true,
        last: false,
      },
      {
        sectionId: "morning",
        sectionDate: "2026-06-02",
        endSectionId: "morning",
        first: false,
        last: true,
      },
    ]);
  });
});

describe("compareContinuingShares", () => {
  it("stacks the longer span after the shorter one", () => {
    const overnight = {
      name: "Overnight",
      position: 0,
      sectionId: "afternoon",
      sectionDate: "2026-06-01",
      endSectionId: "morning",
      endSectionDate: "2026-06-02",
    };
    const evening = {
      name: "Evening",
      position: 1,
      sectionId: "afternoon",
      sectionDate: "2026-06-01",
      endSectionId: "night",
      endSectionDate: "2026-06-01",
    };

    expect(compareContinuingShares(sections, days, overnight, evening)).toBeGreaterThan(0);
    expect(compareContinuingShares(sections, days, evening, overnight)).toBeLessThan(0);
  });

  it("breaks a length tie by position, then name", () => {
    const later = {
      name: "Zebra",
      position: 2,
      sectionId: "morning",
      sectionDate: "2026-06-01",
      endSectionId: null,
      endSectionDate: null,
    };
    const earlier = {
      name: "Alpha",
      position: 1,
      sectionId: "morning",
      sectionDate: "2026-06-01",
      endSectionId: null,
      endSectionDate: null,
    };
    const sameSpot = { ...earlier, name: "Beta", position: 1 };

    expect(compareContinuingShares(sections, days, later, earlier)).toBeGreaterThan(0);
    expect(compareContinuingShares(sections, days, sameSpot, earlier)).toBeGreaterThan(0);
  });
});

describe("shiftSectionSpan", () => {
  it("keeps the span size when the block moves", () => {
    expect(
      shiftSectionSpan(
        sections,
        days,
        {
          sectionId: "morning",
          sectionDate: "2026-06-01",
          endSectionId: "afternoon",
          endSectionDate: "2026-06-02",
        },
        "afternoon",
        "2026-06-02",
      ),
    ).toEqual({
      sectionId: "afternoon",
      sectionDate: "2026-06-02",
      endSectionId: "night",
      endSectionDate: "2026-06-03",
    });
  });

  it("moves a single cell without inventing an end", () => {
    expect(
      shiftSectionSpan(
        sections,
        days,
        {
          sectionId: "morning",
          sectionDate: "2026-06-01",
          endSectionId: null,
          endSectionDate: null,
        },
        "night",
        "2026-06-01",
      ),
    ).toEqual({
      sectionId: "night",
      sectionDate: "2026-06-01",
      endSectionId: null,
      endSectionDate: null,
    });
  });

  it("rejects a move onto a cell that is not on the board", () => {
    expect(
      shiftSectionSpan(
        sections,
        days,
        {
          sectionId: "morning",
          sectionDate: "2026-06-01",
          endSectionId: null,
          endSectionDate: null,
        },
        "missing",
        "2026-06-01",
      ),
    ).toBeNull();
  });

  it("slides the span back so it stays on the board", () => {
    expect(
      shiftSectionSpan(
        sections,
        days,
        {
          sectionId: "morning",
          sectionDate: "2026-06-01",
          endSectionId: "afternoon",
          endSectionDate: "2026-06-02",
        },
        "night",
        "2026-06-03",
      ),
    ).toEqual({
      sectionId: "afternoon",
      sectionDate: "2026-06-02",
      endSectionId: "night",
      endSectionDate: "2026-06-03",
    });
  });
});

describe("moveSectionActivity", () => {
  const activities = [
    { id: "open", sectionId: null, sectionDate: null, position: null },
    { id: "a", sectionId: "morning", sectionDate: "2026-06-01", position: 0 },
    { id: "b", sectionId: "morning", sectionDate: "2026-06-01", position: 1 },
    { id: "c", sectionId: "night", sectionDate: "2026-06-01", position: 0 },
  ];

  it("appends a sidebar activity to the end of a cell", () => {
    expect(
      moveSectionActivity(activities, {
        id: "open",
        sectionId: "morning",
        sectionDate: "2026-06-01",
        position: 2,
      }).filter((activity) => activity.sectionId === "morning"),
    ).toEqual([
      { id: "a", sectionId: "morning", sectionDate: "2026-06-01", position: 0 },
      { id: "b", sectionId: "morning", sectionDate: "2026-06-01", position: 1 },
      { id: "open", sectionId: "morning", sectionDate: "2026-06-01", position: 2 },
    ]);
  });

  it("moves an activity between cells and closes the gap it left", () => {
    expect(
      moveSectionActivity(activities, {
        id: "c",
        sectionId: "morning",
        sectionDate: "2026-06-01",
        position: 1,
      }).map((activity) => [activity.id, activity.sectionId, activity.position]),
    ).toEqual([
      ["open", null, null],
      ["a", "morning", 0],
      ["c", "morning", 1],
      ["b", "morning", 2],
    ]);
  });

  it("leaves the list alone when the activity is missing", () => {
    expect(
      moveSectionActivity(activities, {
        id: "missing",
        sectionId: "morning",
        sectionDate: "2026-06-01",
        position: 0,
      }),
    ).toBe(activities);
  });

  it("clamps a drop position that is past the end of the cell", () => {
    expect(
      moveSectionActivity(activities, {
        id: "open",
        sectionId: "night",
        sectionDate: "2026-06-01",
        position: 9,
      }).filter((activity) => activity.sectionId === "night"),
    ).toEqual([
      { id: "c", sectionId: "night", sectionDate: "2026-06-01", position: 0 },
      { id: "open", sectionId: "night", sectionDate: "2026-06-01", position: 1 },
    ]);
  });

  it("keeps a span attached to the activity when its anchor moves", () => {
    expect(
      moveSectionActivity(
        [
          {
            id: "a",
            sectionId: "morning",
            sectionDate: "2026-06-01",
            endSectionId: "night",
            endSectionDate: "2026-06-02",
            position: 0,
          },
        ],
        {
          id: "a",
          sectionId: "afternoon",
          sectionDate: "2026-06-02",
          position: 0,
        },
      ),
    ).toEqual([
      {
        id: "a",
        sectionId: "afternoon",
        sectionDate: "2026-06-02",
        endSectionId: "night",
        endSectionDate: "2026-06-02",
        position: 0,
      },
    ]);
  });
});
