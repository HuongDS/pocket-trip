import type { PocketTripStoreData } from "@/types/pockettrip";

export function createEmptyStoreData(): PocketTripStoreData {
  return {
    schemaVersion: 1,
    activeTripId: "",
    trips: [],
    itineraryItems: [],
    places: [],
    expenses: [],
    trends: [],
    members: [],
    currentMemberIdByTrip: {},
  };
}
