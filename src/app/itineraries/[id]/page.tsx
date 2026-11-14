import Link from "next/link";
import { notFound } from "next/navigation";
import { executeGraphQL } from "@/lib/graphql/execute";
import { placesForStop } from "@/lib/map-stops";
import { ActivityHighlightProvider } from "./ActivityHighlight";
import ActivitySidebar from "./ActivitySidebar";
import ItineraryEdit from "./ItineraryEdit";
import ItineraryMap from "./ItineraryMap";
import ItineraryPlanToggle from "./ItineraryPlanToggle";
import ItineraryScheduleSetup from "./ItineraryScheduleSetup";
import ItinerarySections from "./ItinerarySections";
import ItineraryTimeline from "./ItineraryTimeline";
import ItineraryViewToggle from "./ItineraryViewToggle";
import { VacationModeButton, VacationModeFrame, VacationModeHide, VacationModeProvider, VacationTodayButton } from "./VacationMode";
import styles from "./page.module.css";

const itineraryQuery = /* GraphQL */ `
  query Itinerary($id: ID!) {
    itinerary(id: $id) {
      id
      name
      dateStart
      dateEnd
      dayStart
      dayEnd
      timeInterval
      timeFormat
      scheduleConfigured
      timelineEnabled
      sectionsEnabled
      photoUrl
      sections {
        id
        name
        position
      }
      daySettings {
        date
        heading
      }
      categories {
        id
        name
        color
        logistics
        stopId
      }
      stops {
        id
        name
      }
      googlePlaces {
        id
        googlePlaceId
        name
        address
        latitude
        longitude
        color
      }
      activities {
        id
        name
        note
        categoryId
        stopId
        googlePlaceId
        googlePlaceName
        googlePlaceAddress
        inSidebar
        startDate
        startTime
        endTime
        sectionId
        sectionDate
        sectionEndId
        sectionEndDate
        stays {
          id
          startDate
          endDate
        }
        position
        sidebarPosition
        createdAt
      }
    }
  }
`;

type ItineraryQuery = {
  itinerary: {
    id: string;
    name: string;
    dateStart: string;
    dateEnd: string;
    dayStart: string;
    dayEnd: string;
    timeInterval: number;
    timeFormat: string;
    scheduleConfigured: boolean;
    timelineEnabled: boolean;
    sectionsEnabled: boolean;
    photoUrl: string | null;
    sections: {
      id: string;
      name: string;
      position: number;
    }[];
    daySettings: {
      date: string;
      heading: string | null;
    }[];
    categories: {
      id: string;
      name: string;
      color: string;
      logistics: boolean;
      stopId: string | null;
    }[];
    stops: {
      id: string;
      name: string;
    }[];
    googlePlaces: {
      id: string;
      googlePlaceId: string;
      name: string;
      address: string;
      latitude: number;
      longitude: number;
      color: string;
    }[];
    activities: {
      id: string;
      name: string;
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
      sectionId: string | null;
      sectionDate: string | null;
      sectionEndId: string | null;
      sectionEndDate: string | null;
      stays: {
        id: string;
        startDate: string;
        endDate: string;
      }[];
      position: number | null;
      sidebarPosition: number | null;
      createdAt: string;
    }[];
  } | null;
};

type ItineraryView = "activities" | "map";
type PlanStyle = "timeline" | "sections";

function parseView(value: string | string[] | undefined): ItineraryView {
  const view = Array.isArray(value) ? value[0] : value;

  if (view === "map") {
    return "map";
  }

  return "activities";
}

function activePlan(
  value: string | string[] | undefined,
  timelineEnabled: boolean,
  sectionsEnabled: boolean,
): PlanStyle {
  const plan = Array.isArray(value) ? value[0] : value;

  if (timelineEnabled && sectionsEnabled) {
    return plan === "sections" ? "sections" : "timeline";
  }

  return sectionsEnabled ? "sections" : "timeline";
}

function parseStop(value: string | string[] | undefined, stops: { id: string }[]) {
  const stop = Array.isArray(value) ? value[0] : value;

  if (!stop || !stops.some((item) => item.id === stop)) {
    return null;
  }

  return stop;
}

export default async function ItineraryPage({
  params,
  searchParams,
}: PageProps<"/itineraries/[id]">) {
  const { id } = await params;
  const { view: viewParam, stop: stopParam, plan: planParam } = await searchParams;
  const view = parseView(viewParam);
  const { itinerary } = await executeGraphQL<ItineraryQuery>(itineraryQuery, {
    id,
  });

  if (!itinerary) {
    notFound();
  }

  const categories = itinerary.categories.map((category) => ({
    id: category.id,
    name: category.name,
    color: category.color,
    logistics: category.logistics,
    stopId: category.stopId,
  }));
  const stops = itinerary.stops.map((stop) => ({
    id: stop.id,
    name: stop.name,
  }));
  const stopId = parseStop(stopParam, stops);
  const plan = activePlan(planParam, itinerary.timelineEnabled, itinerary.sectionsEnabled);
  const bothStyles = itinerary.timelineEnabled && itinerary.sectionsEnabled;
  const categoryColors = new Map(categories.map((category) => [category.id, category.color]));
  const mapPlaces = placesForStop(
    itinerary.googlePlaces.map((place) => ({
      id: place.id,
      googlePlaceId: place.googlePlaceId,
      name: place.name,
      address: place.address,
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      activities: itinerary.activities
        .filter((activity) => activity.googlePlaceId === place.googlePlaceId)
        .map((activity) => ({
          id: activity.id,
          name: activity.name,
          stopId: activity.stopId,
          onTimeline:
            plan === "sections"
              ? activity.sectionId !== null
              : Boolean(activity.startDate && activity.startTime && activity.endTime),
          createdAt: activity.createdAt,
          color: categoryColors.get(activity.categoryId ?? "") ?? "#E0E6ED",
        })),
    })),
    stopId,
  );
  const sidebarItems = itinerary.activities
    .filter((activity) => activity.inSidebar)
    .map((activity) => ({
      id: activity.id,
      name: activity.name,
      note: activity.note,
      categoryId: activity.categoryId,
      stopId: activity.stopId,
      googlePlaceId: activity.googlePlaceId,
      googlePlaceName: activity.googlePlaceName,
      googlePlaceAddress: activity.googlePlaceAddress,
      startDate: activity.startDate,
      placed: activity.sectionId !== null,
      sidebarPosition: activity.sidebarPosition,
    }));

  const side =
    view === "activities" ? (
      <ActivitySidebar
        itineraryId={itinerary.id}
        categories={categories}
        stops={stops}
        activities={sidebarItems}
        plan={plan}
      />
    ) : (
      <section className={`${styles.side} ${styles.mapPanel}`} aria-label="Map">
        <ItineraryMap
          apiKey={process.env.GOOGLE_PLACES_API_KEY ?? ""}
          itineraryId={itinerary.id}
          stops={stops}
          stopId={stopId}
          plan={plan}
          places={mapPlaces}
        />
      </section>
    );

  const board = itinerary.scheduleConfigured && plan === "sections" ? (
        <ItinerarySections
          itineraryId={itinerary.id}
          dateStart={itinerary.dateStart}
          dateEnd={itinerary.dateEnd}
          sections={itinerary.sections.map((section) => ({
            id: section.id,
            name: section.name,
            position: section.position,
          }))}
          categories={categories}
          stops={stops}
          daySettings={itinerary.daySettings.map((day) => ({
            date: day.date.slice(0, 10),
            heading: day.heading,
          }))}
          activities={itinerary.activities.map((activity) => ({
            id: activity.id,
            name: activity.name,
            note: activity.note,
            categoryId: activity.categoryId,
            stopId: activity.stopId,
            googlePlaceId: activity.googlePlaceId,
            googlePlaceName: activity.googlePlaceName,
            googlePlaceAddress: activity.googlePlaceAddress,
            color:
              categories.find((category) => category.id === activity.categoryId)?.color ??
              "#E0E6ED",
            inSidebar: activity.inSidebar,
            sectionId: activity.sectionId,
            sectionDate: activity.sectionDate?.slice(0, 10) ?? null,
            sectionEndId: activity.sectionEndId,
            sectionEndDate: activity.sectionEndDate?.slice(0, 10) ?? null,
            stays: activity.stays.map((stay) => ({
              id: stay.id,
              startDate: stay.startDate.slice(0, 10),
              endDate: stay.endDate.slice(0, 10),
            })),
            position: activity.position,
          }))}
        />
      ) : itinerary.scheduleConfigured ? (
        <ItineraryTimeline
          itineraryId={itinerary.id}
          dateStart={itinerary.dateStart}
          dateEnd={itinerary.dateEnd}
          dayStart={itinerary.dayStart}
          dayEnd={itinerary.dayEnd}
          timeInterval={itinerary.timeInterval}
          timeFormat={itinerary.timeFormat}
          categories={categories}
          stops={stops}
          daySettings={itinerary.daySettings.map((day) => ({
            date: day.date.slice(0, 10),
            heading: day.heading,
          }))}
          activities={itinerary.activities.map((activity) => ({
            id: activity.id,
            name: activity.name,
            note: activity.note,
            categoryId: activity.categoryId,
            stopId: activity.stopId,
            googlePlaceId: activity.googlePlaceId,
            googlePlaceName: activity.googlePlaceName,
            googlePlaceAddress: activity.googlePlaceAddress,
            color:
              categories.find((category) => category.id === activity.categoryId)?.color ??
              "#E0E6ED",
            inSidebar: activity.inSidebar,
            startDate: activity.startDate,
            startTime: activity.startTime,
            endTime: activity.endTime,
            stays: activity.stays.map((stay) => ({
              id: stay.id,
              startDate: stay.startDate.slice(0, 10),
              endDate: stay.endDate.slice(0, 10),
            })),
          }))}
        />
      ) : (
        <ItineraryScheduleSetup itineraryId={itinerary.id} />
      );

  return (
    <VacationModeProvider
      itineraryId={itinerary.id}
      dateStart={itinerary.dateStart}
      dateEnd={itinerary.dateEnd}
      scheduleConfigured={itinerary.scheduleConfigured}
      view={view}
      plan={plan}
      stopId={stopId}
    >
      <main className={`page ${styles.page}`}>
        <header className={styles.header}>
          <div className={styles.titleRow}>
            <Link href="/itineraries" className={styles.back} aria-label="Back to itineraries">
              <span className={styles.backIcon} aria-hidden="true" />
            </Link>
            <h1 className={styles.title}>{itinerary.name}</h1>
            <VacationModeButton />
          </div>
          <div className={styles.controls}>
            <VacationModeHide>
              <ItineraryEdit
                itinerary={{
                  id: itinerary.id,
                  name: itinerary.name,
                  dateStart: itinerary.dateStart,
                  dateEnd: itinerary.dateEnd,
                  dayStart: itinerary.dayStart,
                  dayEnd: itinerary.dayEnd,
                  timeInterval: itinerary.timeInterval,
                  timelineEnabled: itinerary.timelineEnabled,
                  sectionsEnabled: itinerary.sectionsEnabled,
                  photoUrl: itinerary.photoUrl,
                  sections: itinerary.sections.map((section) => ({
                    id: section.id,
                    name: section.name,
                    position: section.position,
                  })),
                }}
              />
            </VacationModeHide>
            {bothStyles ? (
              <ItineraryPlanToggle
                itineraryId={itinerary.id}
                plan={plan}
                view={view}
                stopId={stopId}
              />
            ) : null}
            <VacationModeHide>
              <ItineraryViewToggle
                itineraryId={itinerary.id}
                view={view}
                plan={plan}
                stopId={stopId}
              />
            </VacationModeHide>
            <VacationTodayButton />
          </div>
        </header>

        <ActivityHighlightProvider>
          <VacationModeFrame side={side} board={board} />
        </ActivityHighlightProvider>
      </main>
    </VacationModeProvider>
  );
}
