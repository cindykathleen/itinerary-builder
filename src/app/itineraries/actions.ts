"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { COVER_MAX_BYTES, coverContentType, coverExtension } from "@/lib/cover-url";
import { executeGraphQL } from "@/lib/graphql/execute";
import { deleteCoverObject, uploadCoverObject } from "@/lib/r2";

const updateItineraryStatusMutation = /* GraphQL */ `
  mutation UpdateItineraryStatus($id: ID!, $status: ItineraryStatus!) {
    updateItineraryStatus(id: $id, status: $status) {
      id
      status
    }
  }
`;

async function updateItineraryStatus(
  formData: FormData,
  status: "active" | "archived" | "trashed",
) {
  const id = String(formData.get("id") ?? "");

  await executeGraphQL(updateItineraryStatusMutation, { id, status });
  revalidatePath("/itineraries");
}

export async function restoreItinerary(formData: FormData) {
  await updateItineraryStatus(formData, "active");
}

export async function archiveItinerary(formData: FormData) {
  await updateItineraryStatus(formData, "archived");
}

export async function deleteItinerary(formData: FormData) {
  await updateItineraryStatus(formData, "trashed");
}

const deleteItineraryPermanentlyMutation = /* GraphQL */ `
  mutation DeleteItinerary($id: ID!) {
    deleteItinerary(id: $id)
  }
`;

export async function permanentlyDeleteItinerary(formData: FormData) {
  const id = String(formData.get("id") ?? "");

  await executeGraphQL(deleteItineraryPermanentlyMutation, { id });
  revalidatePath("/itineraries");
}

const renameItineraryMutation = /* GraphQL */ `
  mutation RenameItinerary($id: ID!, $name: String!) {
    renameItinerary(id: $id, name: $name) {
      id
      name
    }
  }
`;

export async function renameItinerary(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();

  await executeGraphQL(renameItineraryMutation, { id, name });
  revalidatePath("/itineraries");
}

const createItineraryMutation = /* GraphQL */ `
  mutation CreateItinerary(
    $name: String!
    $dateStart: String!
    $dateEnd: String!
  ) {
    createItinerary(
      name: $name
      dateStart: $dateStart
      dateEnd: $dateEnd
    ) {
      id
    }
  }
`;

const saveItineraryScheduleMutation = /* GraphQL */ `
  mutation SaveItinerarySchedule(
    $id: ID!
    $timelineEnabled: Boolean!
    $sectionsEnabled: Boolean!
    $dayStart: String
    $dayEnd: String
    $timeInterval: Int
    $places: [String!]!
    $sections: [String!]
  ) {
    saveItinerarySchedule(
      id: $id
      timelineEnabled: $timelineEnabled
      sectionsEnabled: $sectionsEnabled
      dayStart: $dayStart
      dayEnd: $dayEnd
      timeInterval: $timeInterval
      places: $places
      sections: $sections
    ) {
      id
      scheduleConfigured
      timelineEnabled
      sectionsEnabled
    }
  }
`;

export async function saveItinerarySchedule(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const timelineEnabled = formData.get("timelineEnabled") === "true";
  const sectionsEnabled = formData.get("sectionsEnabled") === "true";
  const dayStart = String(formData.get("dayStart") ?? "");
  const dayEnd = String(formData.get("dayEnd") ?? "");
  const timeInterval = Number(formData.get("timeInterval"));
  const places = [
    ...formData.getAll("places").map((value) => String(value)),
    String(formData.get("placeDraft") ?? ""),
  ];
  const sections = formData.getAll("sections").map((value) => String(value));

  await executeGraphQL(saveItineraryScheduleMutation, {
    id,
    timelineEnabled,
    sectionsEnabled,
    dayStart: timelineEnabled ? dayStart : null,
    dayEnd: timelineEnabled ? dayEnd : null,
    timeInterval: timelineEnabled ? timeInterval : null,
    places,
    sections: sectionsEnabled ? sections : [],
  });
  revalidatePath(`/itineraries/${id}`);
}

const saveItineraryDayHeadingMutation = /* GraphQL */ `
  mutation SaveItineraryDayHeading($id: ID!, $date: String!, $heading: String!) {
    saveItineraryDayHeading(id: $id, date: $date, heading: $heading)
  }
`;

export async function saveItineraryDayHeading(
  itineraryId: string,
  date: string,
  heading: string,
) {
  await executeGraphQL(saveItineraryDayHeadingMutation, {
    id: itineraryId,
    date,
    heading,
  });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const updateItineraryMutation = /* GraphQL */ `
  mutation UpdateItinerary(
    $id: ID!
    $name: String!
    $dateStart: String!
    $dateEnd: String!
    $timelineEnabled: Boolean!
    $sectionsEnabled: Boolean!
    $dayStart: String
    $dayEnd: String
    $timeInterval: Int
    $sections: [ItinerarySectionInput!]
  ) {
    updateItinerary(
      id: $id
      name: $name
      dateStart: $dateStart
      dateEnd: $dateEnd
      timelineEnabled: $timelineEnabled
      sectionsEnabled: $sectionsEnabled
      dayStart: $dayStart
      dayEnd: $dayEnd
      timeInterval: $timeInterval
      sections: $sections
    ) {
      id
      name
    }
  }
`;

export async function updateItinerary(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const dateStart = String(formData.get("dateStart") ?? "");
  const dateEnd = String(formData.get("dateEnd") ?? "");
  const timelineEnabled = formData.get("timelineEnabled") === "true";
  const sectionsEnabled = formData.get("sectionsEnabled") === "true";
  const dayStart = String(formData.get("dayStart") ?? "");
  const dayEnd = String(formData.get("dayEnd") ?? "");
  const timeInterval = Number(formData.get("timeInterval"));
  const sectionNames = formData.getAll("sections").map((value) => String(value));
  const sectionIds = formData.getAll("sectionIds").map((value) => String(value));

  await executeGraphQL(updateItineraryMutation, {
    id,
    name,
    dateStart,
    dateEnd,
    timelineEnabled,
    sectionsEnabled,
    dayStart: timelineEnabled ? dayStart : null,
    dayEnd: timelineEnabled ? dayEnd : null,
    timeInterval: timelineEnabled ? timeInterval : null,
    sections: sectionsEnabled
      ? sectionNames.map((sectionName, index) => ({
          id: sectionIds[index] || null,
          name: sectionName,
        }))
      : null,
  });
  revalidatePath("/itineraries");
  revalidatePath(`/itineraries/${id}`);
}

const setItineraryCoverMutation = /* GraphQL */ `
  mutation SetItineraryCover($id: ID!, $photoUrl: String) {
    setItineraryCover(id: $id, photoUrl: $photoUrl) {
      id
      photoUrl
    }
  }
`;

function revalidateCover(id: string) {
  revalidatePath("/itineraries");
  revalidatePath(`/itineraries/${id}`);
}

function coverUploadMessage(error: unknown) {
  const detail = error instanceof Error ? error.message : "";
  if (/bad record mac|EPROTO|ECONNRESET|ETIMEDOUT|socket hang up/i.test(detail)) {
    return "The cover could not be uploaded. Please try again.";
  }
  return detail && detail !== "The cover could not be uploaded."
    ? detail
    : "The cover could not be uploaded.";
}

export async function uploadItineraryCover(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a JPEG, PNG, or WebP image." };
  }

  if (file.size > COVER_MAX_BYTES) {
    return { error: "Cover images must be 5 MB or smaller." };
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const contentType = coverContentType(bytes, file.type);

  if (!contentType) {
    return { error: "Cover images must be JPEG, PNG, or WebP." };
  }

  let photoUrl: string;

  try {
    photoUrl = await uploadCoverObject(bytes, contentType, coverExtension(contentType));
  } catch (error) {
    console.error("Cover upload failed.", error);
    return { error: coverUploadMessage(error) };
  }

  try {
    await executeGraphQL(setItineraryCoverMutation, { id, photoUrl });
  } catch (error) {
    await deleteCoverObject(photoUrl).catch(() => {});
    return {
      error: error instanceof Error ? error.message : "The cover could not be saved.",
    };
  }

  revalidateCover(id);
}

export async function removeItineraryCover(formData: FormData) {
  const id = String(formData.get("id") ?? "");

  await executeGraphQL(setItineraryCoverMutation, { id, photoUrl: null });
  revalidateCover(id);
}

const createCategoryMutation = /* GraphQL */ `
  mutation CreateCategory(
    $itineraryId: ID!
    $name: String!
    $color: String!
    $stopId: ID
  ) {
    createCategory(
      itineraryId: $itineraryId
      name: $name
      color: $color
      stopId: $stopId
    ) {
      id
      name
      color
      stopId
    }
  }
`;

export async function createCategory(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const color = String(formData.get("color") ?? "").trim();
  const stopId = String(formData.get("stopId") ?? "").trim() || null;

  await executeGraphQL(createCategoryMutation, { itineraryId, name, color, stopId });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const updateCategoryMutation = /* GraphQL */ `
  mutation UpdateCategory($id: ID!, $name: String!, $color: String!) {
    updateCategory(id: $id, name: $name, color: $color) {
      id
      name
      color
    }
  }
`;

export async function updateCategory(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const color = String(formData.get("color") ?? "").trim();

  await executeGraphQL(updateCategoryMutation, { id, name, color });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const deleteCategoryMutation = /* GraphQL */ `
  mutation DeleteCategory($id: ID!) {
    deleteCategory(id: $id)
  }
`;

const createStopMutation = /* GraphQL */ `
  mutation CreateStop($itineraryId: ID!, $name: String!) {
    createStop(itineraryId: $itineraryId, name: $name) {
      id
      name
    }
  }
`;

export async function createStop(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const name = String(formData.get("name") ?? "").trim();

  await executeGraphQL(createStopMutation, { itineraryId, name });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const updateStopMutation = /* GraphQL */ `
  mutation UpdateStop($id: ID!, $name: String!) {
    updateStop(id: $id, name: $name) {
      id
      name
    }
  }
`;

export async function updateStop(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();

  await executeGraphQL(updateStopMutation, { id, name });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const deleteStopMutation = /* GraphQL */ `
  mutation DeleteStop($id: ID!) {
    deleteStop(id: $id)
  }
`;

export async function deleteStop(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const id = String(formData.get("id") ?? "");

  await executeGraphQL(deleteStopMutation, { id });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const reorderSidebarActivityMutation = /* GraphQL */ `
  mutation ReorderSidebarActivity(
    $id: ID!
    $itineraryId: ID!
    $beforeId: ID
    $plan: PlanningStyle!
  ) {
    reorderSidebarActivity(id: $id, itineraryId: $itineraryId, beforeId: $beforeId, plan: $plan)
  }
`;

export async function reorderSidebarActivity(input: {
  itineraryId: string;
  id: string;
  beforeId: string | null;
  plan: "timeline" | "sections";
}) {
  await executeGraphQL(reorderSidebarActivityMutation, input);
  revalidatePath(`/itineraries/${input.itineraryId}`);
}

export async function deleteCategory(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const id = String(formData.get("id") ?? "");

  await executeGraphQL(deleteCategoryMutation, { id });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const createActivityMutation = /* GraphQL */ `
  mutation CreateActivity(
    $itineraryId: ID!
    $name: String!
    $note: String!
    $categoryId: ID
    $stopId: ID
    $googlePlaceId: String
    $sessionToken: String
    $inSidebar: Boolean
    $date: String
    $startTime: String
    $endTime: String
    $sectionId: ID
  ) {
    createActivity(
      itineraryId: $itineraryId
      name: $name
      note: $note
      categoryId: $categoryId
      stopId: $stopId
      googlePlaceId: $googlePlaceId
      sessionToken: $sessionToken
      inSidebar: $inSidebar
      date: $date
      startTime: $startTime
      endTime: $endTime
      sectionId: $sectionId
    ) {
      id
      name
      note
      categoryId
      stopId
    }
  }
`;

export async function createActivity(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const stopId = String(formData.get("stopId") ?? "").trim();
  const googlePlaceId = String(formData.get("googlePlaceId") ?? "").trim();
  const sessionToken = String(formData.get("sessionToken") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim();
  const startTime = String(formData.get("startTime") ?? "").trim();
  const endTime = String(formData.get("endTime") ?? "").trim();
  const sectionId = String(formData.get("sectionId") ?? "").trim();
  const inSidebar = formData.get("inSidebar") !== "false";

  await executeGraphQL(createActivityMutation, {
    itineraryId,
    name,
    note,
    categoryId: categoryId || null,
    stopId: stopId || null,
    googlePlaceId: googlePlaceId || null,
    sessionToken: sessionToken || null,
    inSidebar,
    date: date || null,
    startTime: startTime || null,
    endTime: endTime || null,
    sectionId: sectionId || null,
  });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const updateActivityMutation = /* GraphQL */ `
  mutation UpdateActivity(
    $id: ID!
    $name: String!
    $note: String!
    $categoryId: ID
    $stopId: ID
    $googlePlaceId: String
    $sessionToken: String
    $inSidebar: Boolean
  ) {
    updateActivity(
      id: $id
      name: $name
      note: $note
      categoryId: $categoryId
      stopId: $stopId
      googlePlaceId: $googlePlaceId
      sessionToken: $sessionToken
      inSidebar: $inSidebar
    ) {
      id
      name
      note
      categoryId
      stopId
    }
  }
`;

export async function updateActivity(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const stopId = String(formData.get("stopId") ?? "").trim();
  const googlePlaceId = String(formData.get("googlePlaceId") ?? "").trim();
  const sessionToken = String(formData.get("sessionToken") ?? "").trim();
  const inSidebarValue = formData.get("inSidebar");
  const inSidebar =
    inSidebarValue === "true" ? true : inSidebarValue === "false" ? false : null;

  await executeGraphQL(updateActivityMutation, {
    id,
    name,
    note,
    categoryId: categoryId || null,
    stopId: stopId || null,
    googlePlaceId: googlePlaceId || null,
    sessionToken: sessionToken || null,
    inSidebar,
  });
  revalidatePath(`/itineraries/${itineraryId}`);
}

const deleteActivityMutation = /* GraphQL */ `
  mutation DeleteActivity($id: ID!) {
    deleteActivity(id: $id)
  }
`;

const scheduleActivityMutation = /* GraphQL */ `
  mutation ScheduleActivity(
    $id: ID!
    $itineraryId: ID!
    $date: String!
    $startTime: String!
    $endTime: String!
  ) {
    scheduleActivity(
      id: $id
      itineraryId: $itineraryId
      date: $date
      startTime: $startTime
      endTime: $endTime
    )
  }
`;

export async function scheduleActivity(input: {
  itineraryId: string;
  id: string;
  date: string;
  startTime: string;
  endTime: string;
}) {
  await executeGraphQL(scheduleActivityMutation, input);
  revalidatePath(`/itineraries/${input.itineraryId}`);
}

const unscheduleActivityMutation = /* GraphQL */ `
  mutation UnscheduleActivity($id: ID!, $itineraryId: ID!, $plan: PlanningStyle!) {
    unscheduleActivity(id: $id, itineraryId: $itineraryId, plan: $plan)
  }
`;

export async function unscheduleActivity(input: {
  itineraryId: string;
  id: string;
  plan: "timeline" | "sections";
}) {
  await executeGraphQL(unscheduleActivityMutation, input);
  revalidatePath(`/itineraries/${input.itineraryId}`);
}

const placeActivityInSectionMutation = /* GraphQL */ `
  mutation PlaceActivityInSection(
    $id: ID!
    $itineraryId: ID!
    $date: String!
    $sectionId: ID!
    $position: Int!
    $endDate: String
    $endSectionId: ID
  ) {
    placeActivityInSection(
      id: $id
      itineraryId: $itineraryId
      date: $date
      sectionId: $sectionId
      position: $position
      endDate: $endDate
      endSectionId: $endSectionId
    )
  }
`;

const saveActivityStayMutation = /* GraphQL */ `
  mutation SaveActivityStay(
    $id: ID!
    $itineraryId: ID!
    $stayId: ID
    $startDate: String!
    $endDate: String!
  ) {
    saveActivityStay(
      id: $id
      itineraryId: $itineraryId
      stayId: $stayId
      startDate: $startDate
      endDate: $endDate
    )
  }
`;

const deleteActivityStayMutation = /* GraphQL */ `
  mutation DeleteActivityStay($id: ID!, $itineraryId: ID!, $stayId: ID!) {
    deleteActivityStay(id: $id, itineraryId: $itineraryId, stayId: $stayId)
  }
`;

export async function saveActivityStay(input: {
  itineraryId: string;
  id: string;
  stayId: string | null;
  startDate: string;
  endDate: string;
}) {
  const result = await executeGraphQL<{ saveActivityStay: string }>(saveActivityStayMutation, input);
  revalidatePath(`/itineraries/${input.itineraryId}`);
  return result.saveActivityStay;
}

export async function deleteActivityStay(input: { itineraryId: string; id: string; stayId: string }) {
  await executeGraphQL(deleteActivityStayMutation, input);
  revalidatePath(`/itineraries/${input.itineraryId}`);
}

export async function placeActivityInSection(input: {
  itineraryId: string;
  id: string;
  date: string;
  sectionId: string;
  position: number;
  endDate?: string | null;
  endSectionId?: string | null;
}) {
  await executeGraphQL(placeActivityInSectionMutation, input);
  revalidatePath(`/itineraries/${input.itineraryId}`);
}

export async function deleteActivity(formData: FormData) {
  const itineraryId = String(formData.get("itineraryId") ?? "");
  const id = String(formData.get("id") ?? "");

  await executeGraphQL(deleteActivityMutation, { id });
  revalidatePath(`/itineraries/${itineraryId}`);
}

export async function createItinerary(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const dateStart = String(formData.get("dateStart") ?? "");
  const dateEnd = String(formData.get("dateEnd") ?? "");

  await executeGraphQL(createItineraryMutation, {
    name,
    dateStart,
    dateEnd,
  });
  revalidatePath("/itineraries");
  redirect("/itineraries");
}
