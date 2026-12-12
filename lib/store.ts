import { createEmptyStoreData } from "@/lib/seed";
import type {
  AuthUser,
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
  TripMemberRole,
} from "@/types/pockettrip";

export interface NewTripInput {
  id?: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  totalBudget: number;
  ownerUserId?: string;
  baseCurrency?: string;
  localCurrency?: string;
  exchangeRate?: number;
  createdAt?: string;
}

export interface UpdateTripInput {
  title?: string;
  destination?: string;
  startDate?: string;
  endDate?: string;
  totalBudget?: number;
}

export interface NewMemberInput {
  id?: string;
  tripId?: string;
  userId?: string;
  name: string;
  phone: string;
  role?: TripMemberRole;
  isCurrentUser?: boolean;
  createdAt?: string;
}

export interface UpdateMemberInput {
  name?: string;
  phone?: string;
}

export interface NewItineraryInput {
  id?: string;
  tripId?: string;
  dayNumber: number;
  date: string;
  startTime: string;
  title: string;
  placeId?: string;
  notes?: string;
  isDone?: boolean;
  order?: number;
}

export interface UpdateItineraryInput {
  dayNumber?: number;
  date?: string;
  startTime?: string;
  title?: string;
  placeId?: string;
  notes?: string;
  isDone?: boolean;
  order?: number;
}

export interface NewPlaceInput {
  id?: string;
  tripId?: string;
  name: string;
  category: PlaceCategory;
  status?: PlaceStatus;
  dayNumber?: number;
  area?: string;
  mapsUrl?: string;
  estimatedCost?: number;
  paidByMemberId?: string;
  bookingCode?: string;
  notes?: string;
}

export interface UpdatePlaceInput {
  name?: string;
  category?: PlaceCategory;
  status?: PlaceStatus;
  dayNumber?: number | null;
  area?: string;
  mapsUrl?: string;
  estimatedCost?: number;
  paidByMemberId?: string;
  bookingCode?: string;
  notes?: string;
}

export interface NewExpenseInput {
  id?: string;
  tripId?: string;
  amount: number;
  category: ExpenseCategory;
  date: string;
  dayNumber?: number;
  note?: string;
  paidByMemberId?: string;
  createdByUserId?: string;
  currency?: string;
  amountInBase?: number;
  createdAt?: string;
}

export interface UpdateExpenseInput {
  amount?: number;
  category?: ExpenseCategory;
  date?: string;
  dayNumber?: number;
  note?: string;
  paidByMemberId?: string;
}

export interface NewTrendInput {
  id?: string;
  tripId?: string;
  title: string;
  tiktokUrl: string;
  description?: string;
  dayNumber?: number;
  isDone?: boolean;
  createdByUserId?: string;
  createdAt?: string;
}

export interface UpdateTrendInput {
  title?: string;
  tiktokUrl?: string;
  description?: string;
  dayNumber?: number | null;
  isDone?: boolean;
}

export type PocketTripAction =
  | { type: "HYDRATE"; payload: PocketTripStoreData }
  | { type: "SET_ACTIVE_TRIP"; payload: { tripId: string } }
  | { type: "ADD_TRIP"; payload: Trip }
  | { type: "UPDATE_TRIP"; payload: { id: string; updates: UpdateTripInput } }
  | { type: "DELETE_TRIP"; payload: { id: string } }
  | { type: "ADD_MEMBER"; payload: TripMember }
  | {
      type: "UPDATE_MEMBER";
      payload: { id: string; updates: UpdateMemberInput };
    }
  | { type: "REMOVE_MEMBER"; payload: { id: string } }
  | {
      type: "SET_CURRENT_MEMBER";
      payload: { tripId: string; memberId: string };
    }
  | { type: "ADD_ITINERARY_ITEM"; payload: ItineraryItem }
  | {
      type: "UPDATE_ITINERARY_ITEM";
      payload: { id: string; updates: UpdateItineraryInput };
    }
  | { type: "DELETE_ITINERARY_ITEM"; payload: { id: string } }
  | { type: "TOGGLE_ITINERARY_DONE"; payload: { id: string } }
  | {
      type: "MOVE_ITINERARY_ITEM";
      payload: { id: string; direction: "up" | "down" };
    }
  | { type: "ADD_PLACE"; payload: PlaceItem }
  | {
      type: "UPDATE_PLACE";
      payload: { id: string; updates: UpdatePlaceInput };
    }
  | { type: "DELETE_PLACE"; payload: { id: string } }
  | { type: "ADD_EXPENSE"; payload: ExpenseItem }
  | {
      type: "UPDATE_EXPENSE";
      payload: { id: string; updates: UpdateExpenseInput };
    }
  | { type: "DELETE_EXPENSE"; payload: { id: string } }
  | { type: "ADD_TREND"; payload: TrendItem }
  | {
      type: "UPDATE_TREND";
      payload: { id: string; updates: UpdateTrendInput };
    }
  | { type: "DELETE_TREND"; payload: { id: string } }
  | { type: "TOGGLE_TREND_DONE"; payload: { id: string } }
  | { type: "RESET_SEED"; payload?: PocketTripStoreData };

export function generateEntityId(prefix: string): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  const timestampPart = Date.now().toString(36);
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${timestampPart}-${randomPart}`;
}

function sanitizeNonNegativeInteger(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  const rounded = Math.round(value);
  return rounded === 0 ? 0 : rounded;
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, "").trim();
}

export function createTripRecord(
  input: NewTripInput,
  defaults?: { id?: string; createdAt?: string }
): Trip {
  const baseCurrency = input.baseCurrency ?? "VND";
  const localCurrency = input.localCurrency ?? baseCurrency;
  const exchangeRate =
    typeof input.exchangeRate === "number" &&
    Number.isFinite(input.exchangeRate) &&
    input.exchangeRate > 0
      ? input.exchangeRate
      : 1;

  return {
    id: input.id ?? defaults?.id ?? generateEntityId("trip"),
    title: input.title.trim(),
    destination: input.destination.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    baseCurrency,
    localCurrency,
    exchangeRate,
    totalBudget: sanitizeNonNegativeInteger(input.totalBudget),
    ...(input.ownerUserId ? { ownerUserId: input.ownerUserId } : {}),
    createdAt:
      input.createdAt ?? defaults?.createdAt ?? new Date().toISOString(),
  };
}

export function createMemberRecord(
  input: NewMemberInput & { tripId: string },
  defaults?: { id?: string; createdAt?: string }
): TripMember {
  return {
    id: input.id ?? defaults?.id ?? generateEntityId("mem"),
    tripId: input.tripId,
    ...(input.userId ? { userId: input.userId } : {}),
    name: input.name.trim(),
    phone: normalizePhone(input.phone),
    role: input.role ?? "member",
    ...(input.isCurrentUser ? { isCurrentUser: true } : {}),
    createdAt:
      input.createdAt ?? defaults?.createdAt ?? new Date().toISOString(),
  };
}

export function isUserTripOwner(
  trip: Trip | null,
  members: readonly TripMember[],
  user: AuthUser | null
): boolean {
  if (!trip || !user) return false;
  if (trip.ownerUserId && trip.ownerUserId === user.id) {
    return true;
  }
  const normalizedPhone = normalizePhone(user.phone);
  const matched = members.find(
    (m) =>
      m.tripId === trip.id &&
      (m.userId === user.id || normalizePhone(m.phone) === normalizedPhone)
  );
  return matched?.role === "owner";
}

export function canUserEditExpense(
  expense: ExpenseItem,
  isOwner: boolean,
  currentMember: TripMember | null,
  user: AuthUser | null
): boolean {
  if (isOwner) return true;
  if (user && expense.createdByUserId && expense.createdByUserId === user.id) {
    return true;
  }
  if (
    currentMember &&
    expense.paidByMemberId &&
    expense.paidByMemberId === currentMember.id
  ) {
    return true;
  }
  return false;
}

export function getTripMembers(
  store: Pick<PocketTripStoreData, "members">,
  tripId: string
): TripMember[] {
  if (!tripId) {
    return [];
  }
  return (store.members ?? []).filter((m) => m.tripId === tripId);
}

export function getCurrentTripMember(
  store: Pick<PocketTripStoreData, "members" | "currentMemberIdByTrip">,
  tripId: string
): TripMember | null {
  const members = getTripMembers(store, tripId);
  if (members.length === 0) {
    return null;
  }
  const preferredId = store.currentMemberIdByTrip?.[tripId];
  if (preferredId) {
    const matched = members.find((m) => m.id === preferredId);
    if (matched) return matched;
  }
  return members.find((m) => m.isCurrentUser) ?? members[0];
}

export function createItineraryRecord(
  input: NewItineraryInput & { tripId: string },
  defaults?: { id?: string }
): ItineraryItem {
  const trimmedPlaceId = input.placeId?.trim();
  const trimmedNotes = input.notes?.trim();

  return {
    id: input.id ?? defaults?.id ?? generateEntityId("itin"),
    tripId: input.tripId,
    dayNumber: Math.max(1, Math.round(input.dayNumber || 1)),
    date: input.date,
    startTime: input.startTime || "08:00",
    title: input.title.trim(),
    ...(trimmedPlaceId ? { placeId: trimmedPlaceId } : {}),
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    isDone: Boolean(input.isDone),
    order:
      typeof input.order === "number" && Number.isFinite(input.order)
        ? input.order
        : Date.now(),
  };
}

export function createPlaceRecord(
  input: NewPlaceInput & { tripId: string },
  defaults?: { id?: string }
): PlaceItem {
  const trimmedArea = input.area?.trim();
  const trimmedMapsUrl = input.mapsUrl?.trim();
  const trimmedBookingCode = input.bookingCode?.trim();
  const trimmedNotes = input.notes?.trim();
  const trimmedPaidBy = input.paidByMemberId?.trim();
  const validDayNumber =
    typeof input.dayNumber === "number" &&
    Number.isFinite(input.dayNumber) &&
    input.dayNumber >= 1
      ? Math.round(input.dayNumber)
      : undefined;

  return {
    id: input.id ?? defaults?.id ?? generateEntityId("place"),
    tripId: input.tripId,
    name: input.name.trim(),
    category: input.category,
    status: input.status ?? "planned",
    ...(validDayNumber !== undefined ? { dayNumber: validDayNumber } : {}),
    ...(trimmedArea ? { area: trimmedArea } : {}),
    ...(trimmedMapsUrl ? { mapsUrl: trimmedMapsUrl } : {}),
    ...(input.estimatedCost !== undefined && input.estimatedCost >= 0
      ? { estimatedCost: sanitizeNonNegativeInteger(input.estimatedCost) }
      : {}),
    ...(trimmedPaidBy ? { paidByMemberId: trimmedPaidBy } : {}),
    ...(trimmedBookingCode ? { bookingCode: trimmedBookingCode } : {}),
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
  };
}

export function resolveDateForTripDay(
  tripStartDate: string | undefined,
  dayNumber: number | undefined
): string {
  const safeDay =
    typeof dayNumber === "number" && Number.isFinite(dayNumber) && dayNumber >= 1
      ? Math.round(dayNumber)
      : 1;
  if (tripStartDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(tripStartDate.trim());
    if (m) {
      const baseUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      const d = new Date(baseUtc + (safeDay - 1) * 86_400_000);
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(d.getUTCDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function mapPlaceCategoryToExpenseCategory(
  category: PlaceCategory
): ExpenseCategory {
  switch (category) {
    case "hotel":
      return "hotel";
    case "food":
    case "cafe":
      return "food";
    case "spot":
      return "ticket";
    default:
      return "other";
  }
}

function syncPlaceItineraryList(
  itineraryItems: readonly ItineraryItem[],
  place: PlaceItem,
  tripStartDate?: string
): ItineraryItem[] {
  const linkedItinId = `itin-place-${place.id}`;
  const validDay =
    typeof place.dayNumber === "number" &&
    Number.isFinite(place.dayNumber) &&
    place.dayNumber >= 1
      ? Math.round(place.dayNumber)
      : null;

  if (!validDay) {
    return itineraryItems.filter((item) => item.id !== linkedItinId);
  }

  const targetDate = resolveDateForTripDay(tripStartDate, validDay);
  const existing = itineraryItems.find((item) => item.id === linkedItinId);

  if (existing) {
    return itineraryItems.map((item) =>
      item.id === linkedItinId
        ? {
            ...item,
            dayNumber: validDay,
            date: targetDate,
            title: place.name,
            placeId: place.id,
            ...(place.notes ? { notes: place.notes } : {}),
          }
        : item
    );
  }

  const sameDayCount = itineraryItems.filter(
    (item) => item.tripId === place.tripId && item.dayNumber === validDay
  ).length;

  const newItin: ItineraryItem = {
    id: linkedItinId,
    tripId: place.tripId,
    dayNumber: validDay,
    date: targetDate,
    startTime: "09:00",
    title: place.name,
    placeId: place.id,
    ...(place.notes ? { notes: place.notes } : {}),
    isDone: place.status === "visited",
    order: sameDayCount + 1,
  };

  return [...itineraryItems, newItin];
}

function syncPlaceExpenseList(
  expenses: readonly ExpenseItem[],
  place: PlaceItem,
  tripStartDate?: string
): ExpenseItem[] {
  const linkedExpenseId = `exp-place-${place.id}`;
  const isPaidStatus = place.status === "booked" || place.status === "visited";
  const cost =
    typeof place.estimatedCost === "number" && place.estimatedCost > 0
      ? sanitizeNonNegativeInteger(place.estimatedCost)
      : 0;

  if (!isPaidStatus || cost <= 0) {
    return expenses.filter((e) => e.id !== linkedExpenseId);
  }

  const statusLabel = place.status === "booked" ? "Đã đặt" : "Đã ghé";
  const noteText = `${statusLabel}: ${place.name}${
    place.bookingCode ? ` (Mã: ${place.bookingCode})` : ""
  }`;
  const expenseCategory = mapPlaceCategoryToExpenseCategory(place.category);
  const targetDay =
    typeof place.dayNumber === "number" && place.dayNumber >= 1
      ? Math.round(place.dayNumber)
      : 1;
  const targetDate = resolveDateForTripDay(tripStartDate, targetDay);
  const existing = expenses.find((e) => e.id === linkedExpenseId);

  if (existing) {
    return expenses.map((e) =>
      e.id === linkedExpenseId
        ? {
            ...e,
            amount: cost,
            amountInBase: cost,
            category: expenseCategory,
            date: targetDate,
            dayNumber: targetDay,
            note: noteText,
            ...(place.paidByMemberId
              ? { paidByMemberId: place.paidByMemberId }
              : {}),
          }
        : e
    );
  }

  const newExpense: ExpenseItem = {
    id: linkedExpenseId,
    tripId: place.tripId,
    amount: cost,
    currency: "VND",
    amountInBase: cost,
    category: expenseCategory,
    date: targetDate,
    dayNumber: targetDay,
    note: noteText,
    ...(place.paidByMemberId ? { paidByMemberId: place.paidByMemberId } : {}),
    createdAt: new Date().toISOString(),
  };

  return [newExpense, ...expenses];
}

export function createExpenseRecord(
  input: NewExpenseInput & { tripId: string },
  defaults?: { id?: string; createdAt?: string }
): ExpenseItem {
  const amount = sanitizeNonNegativeInteger(input.amount);
  const amountInBase =
    input.amountInBase !== undefined
      ? sanitizeNonNegativeInteger(input.amountInBase)
      : amount;
  const trimmedNote = input.note?.trim();
  const trimmedPaidBy = input.paidByMemberId?.trim();
  const trimmedCreatedBy = input.createdByUserId?.trim();

  return {
    id: input.id ?? defaults?.id ?? generateEntityId("exp"),
    tripId: input.tripId,
    amount,
    currency: input.currency ?? "VND",
    amountInBase,
    category: input.category,
    date: input.date,
    ...(input.dayNumber !== undefined ? { dayNumber: input.dayNumber } : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(trimmedPaidBy ? { paidByMemberId: trimmedPaidBy } : {}),
    ...(trimmedCreatedBy ? { createdByUserId: trimmedCreatedBy } : {}),
    createdAt:
      input.createdAt ?? defaults?.createdAt ?? new Date().toISOString(),
  };
}

export interface TripDayOption {
  dayNumber: number;
  date: string;
}

export function getTripDays(
  trip: Pick<Trip, "startDate" | "endDate"> | null,
  itineraryItems: readonly ItineraryItem[] = []
): TripDayOption[] {
  const days: TripDayOption[] = [];
  if (trip) {
    const startMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trip.startDate.trim());
    const endMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trip.endDate.trim());
    if (startMatch && endMatch) {
      const startUtc = Date.UTC(
        Number(startMatch[1]),
        Number(startMatch[2]) - 1,
        Number(startMatch[3])
      );
      const endUtc = Date.UTC(
        Number(endMatch[1]),
        Number(endMatch[2]) - 1,
        Number(endMatch[3])
      );
      if (
        Number.isFinite(startUtc) &&
        Number.isFinite(endUtc) &&
        endUtc >= startUtc
      ) {
        const totalDays = Math.min(
          30,
          Math.floor((endUtc - startUtc) / 86_400_000) + 1
        );
        for (let i = 0; i < totalDays; i++) {
          const d = new Date(startUtc + i * 86_400_000);
          const yyyy = d.getUTCFullYear();
          const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
          const dd = String(d.getUTCDate()).padStart(2, "0");
          days.push({
            dayNumber: i + 1,
            date: `${yyyy}-${mm}-${dd}`,
          });
        }
      }
    }
  }

  for (const item of itineraryItems) {
    if (
      typeof item.dayNumber === "number" &&
      Number.isFinite(item.dayNumber) &&
      item.dayNumber >= 1 &&
      !days.some((d) => d.dayNumber === item.dayNumber)
    ) {
      days.push({
        dayNumber: item.dayNumber,
        date: item.date || trip?.startDate || "2026-12-10",
      });
    }
  }

  if (days.length === 0) {
    days.push({
      dayNumber: 1,
      date: trip?.startDate || "2026-12-10",
    });
  }

  return days.sort((a, b) => a.dayNumber - b.dayNumber);
}

export function buildGoogleMapsUrl(
  place: Pick<PlaceItem, "name" | "area" | "mapsUrl">,
  destination?: string
): string {
  const rawUrl = place.mapsUrl?.trim();
  if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
    return rawUrl;
  }
  const queryParts = [place.name, place.area, destination]
    .map((p) => p?.trim())
    .filter(Boolean);
  const query = queryParts.join(", ") || "Đà Lạt";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function hydrateStore(payload: PocketTripStoreData): PocketTripAction {
  return { type: "HYDRATE", payload };
}

export function setActiveTripAction(tripId: string): PocketTripAction {
  return { type: "SET_ACTIVE_TRIP", payload: { tripId } };
}

export function addTripAction(trip: Trip): PocketTripAction {
  return { type: "ADD_TRIP", payload: trip };
}

export function updateTripAction(
  id: string,
  updates: UpdateTripInput
): PocketTripAction {
  return { type: "UPDATE_TRIP", payload: { id, updates } };
}

export function deleteTripAction(id: string): PocketTripAction {
  return { type: "DELETE_TRIP", payload: { id } };
}

export function addMemberAction(member: TripMember): PocketTripAction {
  return { type: "ADD_MEMBER", payload: member };
}

export function updateMemberAction(
  id: string,
  updates: UpdateMemberInput
): PocketTripAction {
  return { type: "UPDATE_MEMBER", payload: { id, updates } };
}

export function removeMemberAction(id: string): PocketTripAction {
  return { type: "REMOVE_MEMBER", payload: { id } };
}

export function setCurrentMemberAction(
  tripId: string,
  memberId: string
): PocketTripAction {
  return { type: "SET_CURRENT_MEMBER", payload: { tripId, memberId } };
}

export function addItineraryItemAction(
  item: ItineraryItem
): PocketTripAction {
  return { type: "ADD_ITINERARY_ITEM", payload: item };
}

export function updateItineraryItemAction(
  id: string,
  updates: UpdateItineraryInput
): PocketTripAction {
  return { type: "UPDATE_ITINERARY_ITEM", payload: { id, updates } };
}

export function deleteItineraryItemAction(id: string): PocketTripAction {
  return { type: "DELETE_ITINERARY_ITEM", payload: { id } };
}

export function toggleItineraryDoneAction(id: string): PocketTripAction {
  return { type: "TOGGLE_ITINERARY_DONE", payload: { id } };
}

export function moveItineraryItemAction(
  id: string,
  direction: "up" | "down"
): PocketTripAction {
  return { type: "MOVE_ITINERARY_ITEM", payload: { id, direction } };
}

export function addPlaceAction(place: PlaceItem): PocketTripAction {
  return { type: "ADD_PLACE", payload: place };
}

export function updatePlaceAction(
  id: string,
  updates: UpdatePlaceInput
): PocketTripAction {
  return { type: "UPDATE_PLACE", payload: { id, updates } };
}

export function deletePlaceAction(id: string): PocketTripAction {
  return { type: "DELETE_PLACE", payload: { id } };
}

export function addExpenseAction(expense: ExpenseItem): PocketTripAction {
  return { type: "ADD_EXPENSE", payload: expense };
}

export function updateExpenseAction(
  id: string,
  updates: UpdateExpenseInput
): PocketTripAction {
  return { type: "UPDATE_EXPENSE", payload: { id, updates } };
}

export function deleteExpenseAction(id: string): PocketTripAction {
  return { type: "DELETE_EXPENSE", payload: { id } };
}

export function createTrendRecord(
  input: NewTrendInput & { tripId: string },
  defaults?: { id?: string; createdAt?: string }
): TrendItem {
  const trimmedDesc = input.description?.trim();
  const trimmedCreatedBy = input.createdByUserId?.trim();
  const validDayNumber =
    typeof input.dayNumber === "number" &&
    Number.isFinite(input.dayNumber) &&
    input.dayNumber >= 1
      ? Math.round(input.dayNumber)
      : undefined;

  return {
    id: input.id ?? defaults?.id ?? generateEntityId("trend"),
    tripId: input.tripId,
    title: input.title.trim(),
    tiktokUrl: input.tiktokUrl.trim(),
    ...(trimmedDesc ? { description: trimmedDesc } : {}),
    ...(validDayNumber !== undefined ? { dayNumber: validDayNumber } : {}),
    isDone: Boolean(input.isDone),
    ...(trimmedCreatedBy ? { createdByUserId: trimmedCreatedBy } : {}),
    createdAt:
      input.createdAt ?? defaults?.createdAt ?? new Date().toISOString(),
  };
}

export function addTrendAction(trend: TrendItem): PocketTripAction {
  return { type: "ADD_TREND", payload: trend };
}

export function updateTrendAction(
  id: string,
  updates: UpdateTrendInput
): PocketTripAction {
  return { type: "UPDATE_TREND", payload: { id, updates } };
}

export function deleteTrendAction(id: string): PocketTripAction {
  return { type: "DELETE_TREND", payload: { id } };
}

export function toggleTrendDoneAction(id: string): PocketTripAction {
  return { type: "TOGGLE_TREND_DONE", payload: { id } };
}

export function resetSeedAction(
  payload?: PocketTripStoreData
): PocketTripAction {
  return payload
    ? { type: "RESET_SEED", payload }
    : { type: "RESET_SEED" };
}

export function pocketTripReducer(
  state: PocketTripStoreData,
  action: PocketTripAction
): PocketTripStoreData {
  switch (action.type) {
    case "HYDRATE": {
      if (action.payload.trips.length === 0) {
        if (action.payload.activeTripId === "") {
          return action.payload;
        }
        return {
          ...action.payload,
          activeTripId: "",
        };
      }
      const hasActive = action.payload.trips.some(
        (trip) => trip.id === action.payload.activeTripId
      );
      if (hasActive) {
        return action.payload;
      }
      return {
        ...action.payload,
        activeTripId: action.payload.trips[0].id,
      };
    }

    case "SET_ACTIVE_TRIP": {
      const targetId = action.payload.tripId;
      if (targetId === state.activeTripId) {
        return state;
      }
      const exists = state.trips.some((trip) => trip.id === targetId);
      if (!exists) {
        return state;
      }
      return {
        ...state,
        activeTripId: targetId,
      };
    }

    case "ADD_TRIP": {
      return {
        ...state,
        trips: [...state.trips, action.payload],
        activeTripId: action.payload.id,
      };
    }

    case "UPDATE_TRIP": {
      const { id, updates } = action.payload;
      return {
        ...state,
        trips: state.trips.map((trip) =>
          trip.id === id
            ? {
                ...trip,
                ...(updates.title !== undefined
                  ? { title: updates.title.trim() }
                  : {}),
                ...(updates.destination !== undefined
                  ? { destination: updates.destination.trim() }
                  : {}),
                ...(updates.startDate !== undefined
                  ? { startDate: updates.startDate }
                  : {}),
                ...(updates.endDate !== undefined
                  ? { endDate: updates.endDate }
                  : {}),
                ...(updates.totalBudget !== undefined
                  ? {
                      totalBudget: sanitizeNonNegativeInteger(
                        updates.totalBudget
                      ),
                    }
                  : {}),
              }
            : trip
        ),
      };
    }

    case "DELETE_TRIP": {
      const targetId = action.payload.id;
      const remainingTrips = state.trips.filter((t) => t.id !== targetId);
      const nextActiveId =
        remainingTrips.length === 0
          ? ""
          : state.activeTripId === targetId
            ? remainingTrips[0].id
            : state.activeTripId;
      const nextCurrentMap = { ...(state.currentMemberIdByTrip ?? {}) };
      delete nextCurrentMap[targetId];
      return {
        ...state,
        trips: remainingTrips,
        activeTripId: nextActiveId,
        itineraryItems: state.itineraryItems.filter(
          (i) => i.tripId !== targetId
        ),
        places: state.places.filter((p) => p.tripId !== targetId),
        expenses: state.expenses.filter((e) => e.tripId !== targetId),
        ...(state.trends
          ? { trends: state.trends.filter((tr) => tr.tripId !== targetId) }
          : {}),
        ...(state.members
          ? { members: state.members.filter((m) => m.tripId !== targetId) }
          : {}),
        ...(state.currentMemberIdByTrip
          ? { currentMemberIdByTrip: nextCurrentMap }
          : {}),
      };
    }

    case "ADD_MEMBER": {
      const newMember = action.payload;
      const existingAll = state.members ?? [];
      return {
        ...state,
        members: [...existingAll, newMember],
      };
    }

    case "UPDATE_MEMBER": {
      const { id, updates } = action.payload;
      const existingAll = state.members ?? [];
      return {
        ...state,
        members: existingAll.map((member) =>
          member.id === id
            ? {
                ...member,
                ...(updates.name !== undefined
                  ? { name: updates.name.trim() }
                  : {}),
                ...(updates.phone !== undefined
                  ? { phone: normalizePhone(updates.phone) }
                  : {}),
              }
            : member
        ),
      };
    }

    case "REMOVE_MEMBER": {
      const existingAll = state.members ?? [];
      const target = existingAll.find((m) => m.id === action.payload.id);
      if (!target) {
        return state;
      }
      const nextMembers = existingAll.filter(
        (m) => m.id !== action.payload.id
      );
      const remainingForTrip = nextMembers.filter(
        (m) => m.tripId === target.tripId
      );
      const currentMap = { ...(state.currentMemberIdByTrip ?? {}) };
      if (currentMap[target.tripId] === target.id) {
        if (remainingForTrip[0]) {
          currentMap[target.tripId] = remainingForTrip[0].id;
        } else {
          delete currentMap[target.tripId];
        }
      }
      return {
        ...state,
        members: nextMembers,
        currentMemberIdByTrip: currentMap,
      };
    }

    case "SET_CURRENT_MEMBER": {
      const { tripId, memberId } = action.payload;
      const existingAll = state.members ?? [];
      const hasTarget = existingAll.some(
        (m) => m.tripId === tripId && m.id === memberId
      );
      if (!hasTarget) {
        return state;
      }
      return {
        ...state,
        members: existingAll.map((m) =>
          m.tripId === tripId ? { ...m, isCurrentUser: m.id === memberId } : m
        ),
        currentMemberIdByTrip: {
          ...(state.currentMemberIdByTrip ?? {}),
          [tripId]: memberId,
        },
      };
    }

    case "ADD_ITINERARY_ITEM": {
      return {
        ...state,
        itineraryItems: [...state.itineraryItems, action.payload],
      };
    }

    case "UPDATE_ITINERARY_ITEM": {
      const { id, updates } = action.payload;
      return {
        ...state,
        itineraryItems: state.itineraryItems.map((item) => {
          if (item.id !== id) return item;
          const nextPlaceId =
            updates.placeId !== undefined
              ? updates.placeId.trim() || undefined
              : item.placeId;
          const nextNotes =
            updates.notes !== undefined
              ? updates.notes.trim() || undefined
              : item.notes;
          return {
            ...item,
            ...(updates.dayNumber !== undefined
              ? { dayNumber: Math.max(1, Math.round(updates.dayNumber)) }
              : {}),
            ...(updates.date !== undefined ? { date: updates.date } : {}),
            ...(updates.startTime !== undefined
              ? { startTime: updates.startTime }
              : {}),
            ...(updates.title !== undefined
              ? { title: updates.title.trim() }
              : {}),
            ...(updates.isDone !== undefined ? { isDone: updates.isDone } : {}),
            ...(updates.order !== undefined ? { order: updates.order } : {}),
            placeId: nextPlaceId,
            notes: nextNotes,
          };
        }),
      };
    }

    case "DELETE_ITINERARY_ITEM": {
      return {
        ...state,
        itineraryItems: state.itineraryItems.filter(
          (item) => item.id !== action.payload.id
        ),
      };
    }

    case "TOGGLE_ITINERARY_DONE": {
      return {
        ...state,
        itineraryItems: state.itineraryItems.map((item) =>
          item.id === action.payload.id
            ? { ...item, isDone: !item.isDone }
            : item
        ),
      };
    }

    case "MOVE_ITINERARY_ITEM": {
      const target = state.itineraryItems.find(
        (item) => item.id === action.payload.id
      );
      if (!target) return state;

      const sameDayItems = state.itineraryItems
        .filter(
          (item) =>
            item.tripId === target.tripId && item.dayNumber === target.dayNumber
        )
        .sort((a, b) => {
          if (a.order !== b.order) return a.order - b.order;
          return a.startTime.localeCompare(b.startTime);
        });

      const currentIdx = sameDayItems.findIndex(
        (item) => item.id === target.id
      );
      if (currentIdx === -1) return state;
      const swapIdx =
        action.payload.direction === "up" ? currentIdx - 1 : currentIdx + 1;
      if (swapIdx < 0 || swapIdx >= sameDayItems.length) {
        return state;
      }

      const reordered = [...sameDayItems];
      const [moved] = reordered.splice(currentIdx, 1);
      reordered.splice(swapIdx, 0, moved);

      const orderMap = new Map<string, number>();
      reordered.forEach((item, idx) => {
        orderMap.set(item.id, idx + 1);
      });

      return {
        ...state,
        itineraryItems: state.itineraryItems.map((item) =>
          orderMap.has(item.id)
            ? { ...item, order: orderMap.get(item.id)! }
            : item
        ),
      };
    }

    case "ADD_PLACE": {
      const place = action.payload;
      const trip = state.trips.find((t) => t.id === place.tripId);
      const nextExpenses = syncPlaceExpenseList(
        state.expenses,
        place,
        trip?.startDate
      );
      const nextItinerary = syncPlaceItineraryList(
        state.itineraryItems,
        place,
        trip?.startDate
      );
      return {
        ...state,
        places: [...state.places, place],
        expenses: nextExpenses,
        itineraryItems: nextItinerary,
      };
    }

    case "UPDATE_PLACE": {
      const { id, updates } = action.payload;
      let updatedPlace: PlaceItem | null = null;
      const nextPlaces = state.places.map((place) => {
        if (place.id !== id) return place;
        const nextDayNumber =
          updates.dayNumber === null
            ? undefined
            : updates.dayNumber !== undefined && updates.dayNumber >= 1
              ? Math.round(updates.dayNumber)
              : place.dayNumber;
        const merged: PlaceItem = {
          ...place,
          ...(updates.name !== undefined
            ? { name: updates.name.trim() }
            : {}),
          ...(updates.category !== undefined
            ? { category: updates.category }
            : {}),
          ...(updates.status !== undefined ? { status: updates.status } : {}),
          dayNumber: nextDayNumber,
          ...(updates.area !== undefined
            ? { area: updates.area.trim() || undefined }
            : {}),
          ...(updates.mapsUrl !== undefined
            ? { mapsUrl: updates.mapsUrl.trim() || undefined }
            : {}),
          ...(updates.estimatedCost !== undefined
            ? {
                estimatedCost:
                  updates.estimatedCost >= 0
                    ? sanitizeNonNegativeInteger(updates.estimatedCost)
                    : undefined,
              }
            : {}),
          ...(updates.paidByMemberId !== undefined
            ? {
                paidByMemberId:
                  updates.paidByMemberId.trim() || undefined,
              }
            : {}),
          ...(updates.bookingCode !== undefined
            ? { bookingCode: updates.bookingCode.trim() || undefined }
            : {}),
          ...(updates.notes !== undefined
            ? { notes: updates.notes.trim() || undefined }
            : {}),
        };
        updatedPlace = merged;
        return merged;
      });

      if (!updatedPlace) {
        return state;
      }

      const finalPlace = updatedPlace as PlaceItem;
      const trip = state.trips.find((t) => t.id === finalPlace.tripId);
      const nextExpenses = syncPlaceExpenseList(
        state.expenses,
        finalPlace,
        trip?.startDate
      );
      const nextItinerary = syncPlaceItineraryList(
        state.itineraryItems,
        finalPlace,
        trip?.startDate
      );

      return {
        ...state,
        places: nextPlaces,
        expenses: nextExpenses,
        itineraryItems: nextItinerary,
      };
    }

    case "DELETE_PLACE": {
      const linkedExpenseId = `exp-place-${action.payload.id}`;
      const linkedItinId = `itin-place-${action.payload.id}`;
      return {
        ...state,
        places: state.places.filter((place) => place.id !== action.payload.id),
        expenses: state.expenses.filter((exp) => exp.id !== linkedExpenseId),
        itineraryItems: state.itineraryItems.filter(
          (item) => item.id !== linkedItinId
        ),
      };
    }

    case "ADD_EXPENSE": {
      return {
        ...state,
        expenses: [action.payload, ...state.expenses],
      };
    }

    case "UPDATE_EXPENSE": {
      const { id, updates } = action.payload;
      return {
        ...state,
        expenses: state.expenses.map((expense) => {
          if (expense.id !== id) return expense;
          const nextAmount =
            updates.amount !== undefined
              ? sanitizeNonNegativeInteger(updates.amount)
              : expense.amount;
          return {
            ...expense,
            amount: nextAmount,
            amountInBase: nextAmount,
            ...(updates.category !== undefined
              ? { category: updates.category }
              : {}),
            ...(updates.date !== undefined ? { date: updates.date } : {}),
            ...(updates.dayNumber !== undefined
              ? { dayNumber: updates.dayNumber }
              : {}),
            ...(updates.note !== undefined
              ? { note: updates.note.trim() || undefined }
              : {}),
            ...(updates.paidByMemberId !== undefined
              ? {
                  paidByMemberId:
                    updates.paidByMemberId.trim() || undefined,
                }
              : {}),
          };
        }),
      };
    }

    case "DELETE_EXPENSE": {
      return {
        ...state,
        expenses: state.expenses.filter(
          (expense) => expense.id !== action.payload.id
        ),
      };
    }

    case "ADD_TREND": {
      const existing = state.trends ?? [];
      return {
        ...state,
        trends: [action.payload, ...existing],
      };
    }

    case "UPDATE_TREND": {
      const { id, updates } = action.payload;
      const existing = state.trends ?? [];
      return {
        ...state,
        trends: existing.map((trend) => {
          if (trend.id !== id) return trend;
          const nextDayNumber =
            updates.dayNumber === null
              ? undefined
              : updates.dayNumber !== undefined && updates.dayNumber >= 1
                ? Math.round(updates.dayNumber)
                : trend.dayNumber;
          return {
            ...trend,
            ...(updates.title !== undefined
              ? { title: updates.title.trim() }
              : {}),
            ...(updates.tiktokUrl !== undefined
              ? { tiktokUrl: updates.tiktokUrl.trim() }
              : {}),
            ...(updates.description !== undefined
              ? { description: updates.description.trim() || undefined }
              : {}),
            dayNumber: nextDayNumber,
            ...(updates.isDone !== undefined
              ? { isDone: Boolean(updates.isDone) }
              : {}),
          };
        }),
      };
    }

    case "DELETE_TREND": {
      const existing = state.trends ?? [];
      return {
        ...state,
        trends: existing.filter((trend) => trend.id !== action.payload.id),
      };
    }

    case "TOGGLE_TREND_DONE": {
      const existing = state.trends ?? [];
      return {
        ...state,
        trends: existing.map((trend) =>
          trend.id === action.payload.id
            ? { ...trend, isDone: !trend.isDone }
            : trend
        ),
      };
    }

    case "RESET_SEED": {
      return action.payload ?? createEmptyStoreData();
    }

    default:
      return state;
  }
}
