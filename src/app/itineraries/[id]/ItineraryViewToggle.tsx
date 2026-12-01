"use client";

import { useRouter } from "next/navigation";
import { itineraryHref } from "./itinerary-href";
import styles from "./page.module.css";

type ItineraryView = "activities" | "map";
type PlanStyle = "timeline" | "sections";

export default function ItineraryViewToggle({
  itineraryId,
  view,
  plan,
  stopId,
}: {
  itineraryId: string;
  view: ItineraryView;
  plan: PlanStyle;
  stopId: string | null;
}) {
  const router = useRouter();

  const showActivities = () => {
    if (view !== "activities") {
      router.push(itineraryHref(itineraryId, { view: "activities", plan, stopId }));
    }
  };

  const showMap = () => {
    if (view !== "map") {
      router.push(itineraryHref(itineraryId, { view: "map", plan, stopId }));
    }
  };

  return (
    <div className={styles.nav} role="group" aria-label="Itinerary views">
      <button
        type="button"
        aria-pressed={view === "activities"}
        onClick={showActivities}
      >
        Activities
      </button>
      <button
        type="button"
        aria-pressed={view === "map"}
        onClick={showMap}
      >
        Map
      </button>
    </div>
  );
}
