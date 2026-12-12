import type {
  ExpenseCategory,
  ExpenseItem,
  ItineraryItem,
  PlaceCategory,
  PlaceItem,
  PlaceStatus,
  PocketTripStoreData,
  TrendItem,
  Trip,
  TripMember,
} from "@/types/pockettrip";

export const STORAGE_KEY = "pockettrip:v1:store";

const VALID_PLACE_CATEGORIES = new Set<PlaceCategory>([
  "hotel",
  "food",
  "cafe",
  "spot",
]);

const VALID_PLACE_STATUSES = new Set<PlaceStatus>([
  "planned",
  "booked",
  "visited",
]);

const VALID_EXPENSE_CATEGORIES = new Set<ExpenseCategory>([
  "food",
  "hotel",
  "transport",
  "ticket",
  "shopping",
  "other",
]);

export type StorageAdapter = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

export type SaveStoreResult = { ok: true } | { ok: false; error: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getDefaultStorage(): StorageAdapter | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidTrip(value: unknown): value is Trip {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isNonEmptyString(value.id) &&
    typeof value.title === "string" &&
    typeof value.destination === "string" &&
    typeof value.startDate === "string" &&
    typeof value.endDate === "string" &&
    typeof value.totalBudget === "number" &&
    Number.isFinite(value.totalBudget) &&
    value.totalBudget >= 0
  );
}

export function isValidTripMember(value: unknown): value is TripMember {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.tripId) &&
    isNonEmptyString(value.name) &&
    typeof value.phone === "string" &&
    typeof value.createdAt === "string"
  );
}

export function isValidItineraryItem(value: unknown): value is ItineraryItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.tripId) &&
    typeof value.dayNumber === "number" &&
    Number.isFinite(value.dayNumber) &&
    typeof value.order === "number" &&
    Number.isFinite(value.order) &&
    typeof value.date === "string" &&
    typeof value.startTime === "string" &&
    typeof value.title === "string" &&
    typeof value.isDone === "boolean"
  );
}

export function isValidPlaceItem(value: unknown): value is PlaceItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.tripId) &&
    typeof value.name === "string" &&
    typeof value.category === "string" &&
    VALID_PLACE_CATEGORIES.has(value.category as PlaceCategory) &&
    typeof value.status === "string" &&
    VALID_PLACE_STATUSES.has(value.status as PlaceStatus)
  );
}

export function isValidExpenseItem(value: unknown): value is ExpenseItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.tripId) &&
    typeof value.amount === "number" &&
    Number.isFinite(value.amount) &&
    value.amount >= 0 &&
    typeof value.amountInBase === "number" &&
    Number.isFinite(value.amountInBase) &&
    value.amountInBase >= 0 &&
    typeof value.currency === "string" &&
    typeof value.category === "string" &&
    VALID_EXPENSE_CATEGORIES.has(value.category as ExpenseCategory) &&
    typeof value.date === "string" &&
    typeof value.createdAt === "string"
  );
}

export function isValidTrendItem(value: unknown): value is TrendItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.tripId) &&
    typeof value.title === "string" &&
    typeof value.tiktokUrl === "string" &&
    typeof value.isDone === "boolean" &&
    typeof value.createdAt === "string"
  );
}

export function validateStoreData(
  raw: unknown
): { data: PocketTripStoreData; hadDanglingActiveTrip: boolean } | null {
  if (!isRecord(raw) || raw.schemaVersion !== 1) {
    return null;
  }

  if (!Array.isArray(raw.trips)) {
    return null;
  }

  if (!raw.trips.every(isValidTrip)) {
    return null;
  }

  if (
    !Array.isArray(raw.itineraryItems) ||
    !raw.itineraryItems.every(isValidItineraryItem)
  ) {
    return null;
  }

  if (!Array.isArray(raw.places) || !raw.places.every(isValidPlaceItem)) {
    return null;
  }

  if (!Array.isArray(raw.expenses) || !raw.expenses.every(isValidExpenseItem)) {
    return null;
  }

  if (
    raw.members !== undefined &&
    (!Array.isArray(raw.members) || !raw.members.every(isValidTripMember))
  ) {
    return null;
  }

  if (
    raw.trends !== undefined &&
    (!Array.isArray(raw.trends) || !raw.trends.every(isValidTrendItem))
  ) {
    return null;
  }

  const trips = raw.trips as Trip[];
  if (trips.length === 0) {
    return {
      data: {
        schemaVersion: 1,
        activeTripId: "",
        trips: [],
        itineraryItems: raw.itineraryItems,
        places: raw.places,
        expenses: raw.expenses,
        ...(Array.isArray(raw.trends) ? { trends: raw.trends } : {}),
        ...(Array.isArray(raw.members) ? { members: raw.members } : {}),
        currentMemberIdByTrip: {},
      },
      hadDanglingActiveTrip:
        typeof raw.activeTripId === "string" && raw.activeTripId.length > 0,
    };
  }

  const hasActiveTrip =
    typeof raw.activeTripId === "string" &&
    trips.some((trip) => trip.id === raw.activeTripId);
  const activeTripId = hasActiveTrip
    ? (raw.activeTripId as string)
    : trips[0].id;

  const currentMemberMap: Record<string, string> | undefined = isRecord(
    raw.currentMemberIdByTrip
  )
    ? Object.fromEntries(
        Object.entries(raw.currentMemberIdByTrip).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string"
        )
      )
    : undefined;

  return {
    data: {
      schemaVersion: 1,
      activeTripId,
      trips,
      itineraryItems: raw.itineraryItems,
      places: raw.places,
      expenses: raw.expenses,
      ...(Array.isArray(raw.trends) ? { trends: raw.trends } : {}),
      ...(Array.isArray(raw.members) ? { members: raw.members } : {}),
      ...(currentMemberMap ? { currentMemberIdByTrip: currentMemberMap } : {}),
    },
    hadDanglingActiveTrip: !hasActiveTrip,
  };
}

export function getUserStorageKey(userId?: string | null): string {
  return userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
}

export function saveStore(
  data: PocketTripStoreData,
  storage?: StorageAdapter,
  storageKey: string = STORAGE_KEY
): SaveStoreResult {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) {
    return {
      ok: false,
      error: new Error("Storage is unavailable"),
    };
  }
  try {
    targetStorage.setItem(storageKey, JSON.stringify(data));
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

export function clearStore(
  storage?: StorageAdapter,
  storageKey: string = STORAGE_KEY
): SaveStoreResult {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) {
    return {
      ok: false,
      error: new Error("Storage is unavailable"),
    };
  }
  try {
    targetStorage.removeItem(storageKey);
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

export function loadOrInitStore(
  seedFactory: () => PocketTripStoreData,
  storage?: StorageAdapter,
  storageKey: string = STORAGE_KEY
): PocketTripStoreData {
  const targetStorage = storage ?? getDefaultStorage();
  if (!targetStorage) {
    return seedFactory();
  }

  let rawText: string | null = null;
  try {
    rawText = targetStorage.getItem(storageKey);
  } catch {
    return seedFactory();
  }

  if (rawText === null || rawText.trim().length === 0) {
    const seed = seedFactory();
    saveStore(seed, targetStorage, storageKey);
    return seed;
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    const validated = validateStoreData(parsed);
    if (!validated) {
      const seed = seedFactory();
      saveStore(seed, targetStorage, storageKey);
      return seed;
    }
    if (validated.hadDanglingActiveTrip) {
      saveStore(validated.data, targetStorage, storageKey);
    }
    return validated.data;
  } catch {
    const seed = seedFactory();
    saveStore(seed, targetStorage, storageKey);
    return seed;
  }
}
