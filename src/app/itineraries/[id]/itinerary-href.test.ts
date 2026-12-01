import { describe, expect, it } from "vitest";
import { itineraryHref } from "./itinerary-href";

describe("itineraryHref", () => {
  it("keeps the activities timeline address free of extra params", () => {
    expect(itineraryHref("trip", { view: "activities", plan: "timeline" })).toBe("/itineraries/trip");
  });

  it("records the sections plan and the map view", () => {
    expect(itineraryHref("trip", { view: "map", plan: "sections", stopId: "kyoto" })).toBe(
      "/itineraries/trip?view=map&plan=sections&stop=kyoto",
    );
  });
});
