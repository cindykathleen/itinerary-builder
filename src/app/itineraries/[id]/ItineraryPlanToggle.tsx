"use client";

import { useRouter } from "next/navigation";
import { itineraryHref } from "./itinerary-href";
import styles from "./page.module.css";

type ItineraryView = "activities" | "map";
type PlanStyle = "timeline" | "sections";

export default function ItineraryPlanToggle({
  itineraryId,
  plan,
  view,
  stopId,
}: {
  itineraryId: string;
  plan: PlanStyle;
  view: ItineraryView;
  stopId: string | null;
}) {
  const router = useRouter();

  const showPlan = (next: PlanStyle) => {
    if (plan !== next) {
      router.push(itineraryHref(itineraryId, { view, plan: next, stopId }));
    }
  };

  return (
    <div className={styles.nav} role="group" aria-label="Planning style">
      <button type="button" aria-pressed={plan === "timeline"} onClick={() => showPlan("timeline")}>
        Timeline
      </button>
      <button type="button" aria-pressed={plan === "sections"} onClick={() => showPlan("sections")}>
        Sections
      </button>
    </div>
  );
}
