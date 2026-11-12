import { describe, expect, it } from "vitest";
import { assignStayLanes, normalizeStay, shiftStay, stayDates, withMergedStay } from "./stay-placement";

const days = ["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-04"];

describe("stay placement", () => {
  it("orders the two nights of a stay", () => {
    expect(normalizeStay(days, "2026-06-03", "2026-06-01")).toEqual({
      start: "2026-06-01",
      end: "2026-06-03",
    });
  });

  it("keeps a single night when both ends are the same date", () => {
    expect(normalizeStay(days, "2026-06-02", "2026-06-02")).toEqual({
      start: "2026-06-02",
      end: "2026-06-02",
    });
  });

  it("shifts a multi-night stay and keeps it on the board", () => {
    expect(shiftStay(days, "2026-06-01", "2026-06-03", "2026-06-03")).toEqual({
      start: "2026-06-02",
      end: "2026-06-04",
    });
  });

  it("lists each night in the stay", () => {
    expect(stayDates(days, "2026-06-02", "2026-06-04")).toEqual([
      "2026-06-02",
      "2026-06-03",
      "2026-06-04",
    ]);
  });

  it("stacks overlapping stays and reuses a free lane", () => {
    const lanes = assignStayLanes(
      [
        { id: "a", start: "2026-06-01", end: "2026-06-02" },
        { id: "b", start: "2026-06-02", end: "2026-06-03" },
        { id: "c", start: "2026-06-03", end: "2026-06-04" },
      ],
      days,
    );

    expect(lanes.map((item) => [item.stay.id, item.lane])).toEqual([
      ["a", 0],
      ["b", 1],
      ["c", 0],
    ]);
  });

  it("keeps separate stays and merges only when a moved stay overlaps another", () => {
    const stays = [
      { id: "first", start: "2026-06-01", end: "2026-06-01" },
      { id: "second", start: "2026-06-03", end: "2026-06-04" },
    ];

    expect(withMergedStay(stays, "second", { start: "2026-06-04", end: "2026-06-04" }, days)).toEqual([
      { id: "first", start: "2026-06-01", end: "2026-06-01" },
      { id: "second", start: "2026-06-04", end: "2026-06-04" },
    ]);
    expect(withMergedStay(stays, "second", { start: "2026-06-01", end: "2026-06-02" }, days)).toEqual([
      { id: "second", start: "2026-06-01", end: "2026-06-02" },
    ]);
  });
});
