export type PlaceCategory = "hotel" | "food" | "cafe" | "spot";

export type PlaceStatus = "planned" | "booked" | "visited";

export type TripMemberRole = "owner" | "member";

export type ExpenseCategory =
  | "food"
  | "hotel"
  | "transport"
  | "ticket"
  | "shopping"
  | "other";

export interface Trip {
  id: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  localCurrency: string;
  exchangeRate: number;
  totalBudget: number;
  ownerUserId?: string;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
}

export interface TripMember {
  id: string;
  tripId: string;
  userId?: string;
  name: string;
  phone: string;
  role?: TripMemberRole;
  isCurrentUser?: boolean;
  createdAt: string;
}

export interface ItineraryItem {
  id: string;
  tripId: string;
  dayNumber: number;
  date: string;
  startTime: string;
  title: string;
  placeId?: string;
  notes?: string;
  isDone: boolean;
  order: number;
}

export interface PlaceItem {
  id: string;
  tripId: string;
  name: string;
  category: PlaceCategory;
  status: PlaceStatus;
  dayNumber?: number;
  area?: string;
  mapsUrl?: string;
  estimatedCost?: number;
  paidByMemberId?: string;
  bookingCode?: string;
  notes?: string;
}

export interface ExpenseItem {
  id: string;
  tripId: string;
  amount: number;
  currency: string;
  amountInBase: number;
  category: ExpenseCategory;
  date: string;
  dayNumber?: number;
  note?: string;
  paidByMemberId?: string;
  createdByUserId?: string;
  createdAt: string;
}

export interface TrendItem {
  id: string;
  tripId: string;
  title: string;
  tiktokUrl: string;
  description?: string;
  dayNumber?: number;
  isDone: boolean;
  createdByUserId?: string;
  createdAt: string;
}

export interface PocketTripStoreData {
  schemaVersion: 1;
  activeTripId: string;
  trips: Trip[];
  itineraryItems: ItineraryItem[];
  places: PlaceItem[];
  expenses: ExpenseItem[];
  trends?: TrendItem[];
  members?: TripMember[];
  currentMemberIdByTrip?: Record<string, string>;
}

export interface BudgetSummary {
  totalBudget: number;
  totalSpent: number;
  remainingBalance: number;
  spentPercentage: number;
  rawPercentage: number;
  isOverBudget: boolean;
  isNearLimit: boolean;
}
