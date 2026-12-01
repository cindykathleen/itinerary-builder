type ItineraryView = "activities" | "map";
type PlanStyle = "timeline" | "sections";

export function itineraryHref(
  itineraryId: string,
  params: {
    view?: ItineraryView;
    plan?: PlanStyle;
    stopId?: string | null;
  },
) {
  const search = new URLSearchParams();

  if (params.view === "map") {
    search.set("view", "map");
  }

  if (params.plan === "sections") {
    search.set("plan", "sections");
  }

  if (params.stopId) {
    search.set("stop", params.stopId);
  }

  const query = search.toString();
  return query ? `/itineraries/${itineraryId}?${query}` : `/itineraries/${itineraryId}`;
}
