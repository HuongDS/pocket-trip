import { describe, expect, it, vi } from "vitest";
import { calculateTotalSpent } from "@/lib/budget";
import { createSeedData, SEED_CREATED_AT } from "@/lib/seed";
import {
  clearStore,
  loadOrInitStore,
  saveStore,
  STORAGE_KEY,
  validateStoreData,
  type StorageAdapter,
} from "@/lib/storage";
import {
  addExpenseAction,
  addTripAction,
  createExpenseRecord,
  createTripRecord,
  hydrateStore,
  pocketTripReducer,
  resetSeedAction,
  setActiveTripAction,
} from "@/lib/store";
import type { PocketTripStoreData } from "@/types/pockettrip";

function createMemoryStorage(
  initial: Record<string, string> = {}
): StorageAdapter & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string): string | null {
      return data.has(key) ? (data.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
    removeItem(key: string): void {
      data.delete(key);
    },
  };
}

describe("lib/seed.ts, lib/storage.ts & lib/store.ts", () => {
  describe("createSeedData", () => {
    it("produces deterministic schemaVersion 1 Dalat seed data with >= 2 trips", () => {
      const seedA = createSeedData();
      const seedB = createSeedData();

      expect(seedA).toEqual(seedB);
      expect(seedA.schemaVersion).toBe(1);
      expect(seedA.trips.length).toBeGreaterThanOrEqual(2);
      expect(seedA.activeTripId).toBe("trip-dalat-01");
      expect(seedA.trips[0].createdAt).toBe(SEED_CREATED_AT);
      expect(seedA.trips[0].destination).toContain("Đà Lạt");
      expect(seedA.trips[1].id).toBe("trip-dalat-02");
    });

    it("returns fresh deep-cloned arrays and objects on every call", () => {
      const seed1 = createSeedData();
      seed1.trips[0].title = "Mutated";
      seed1.expenses.push({
        id: "extra",
        tripId: "trip-dalat-01",
        amount: 1000,
        currency: "VND",
        amountInBase: 1000,
        category: "other",
        date: "2026-12-10",
        createdAt: SEED_CREATED_AT,
      });

      const seed2 = createSeedData();
      expect(seed2.trips[0].title).not.toBe("Mutated");
      expect(seed2.expenses.some((e) => e.id === "extra")).toBe(false);
    });

    it("maintains valid cross-references and covers all categories/statuses in VND", () => {
      const seed = createSeedData();
      const tripIds = new Set(seed.trips.map((t) => t.id));
      const placeIds = new Set(seed.places.map((p) => p.id));

      for (const item of seed.itineraryItems) {
        expect(tripIds.has(item.tripId)).toBe(true);
        if (item.placeId !== undefined) {
          expect(placeIds.has(item.placeId)).toBe(true);
        }
      }

      const placeCategories = new Set(seed.places.map((p) => p.category));
      expect(placeCategories).toEqual(new Set(["hotel", "food", "cafe", "spot"]));

      const placeStatuses = new Set(seed.places.map((p) => p.status));
      expect(placeStatuses).toEqual(new Set(["planned", "booked", "visited"]));

      const expenseCategories = new Set(seed.expenses.map((e) => e.category));
      expect(expenseCategories).toEqual(
        new Set(["food", "hotel", "transport", "ticket", "shopping", "other"])
      );

      for (const expense of seed.expenses) {
        expect(tripIds.has(expense.tripId)).toBe(true);
        expect(expense.currency).toBe("VND");
        expect(expense.amountInBase).toBe(expense.amount);
      }

      expect(calculateTotalSpent(seed.expenses, "trip-dalat-01")).toBe(3_100_000);
      expect(calculateTotalSpent(seed.expenses, "trip-dalat-02")).toBe(1_000_000);
    });
  });

  describe("lib/storage.ts", () => {
    it("uses the exact storage key and runs safely without window in Node SSR", () => {
      expect(STORAGE_KEY).toBe("pockettrip:v1:store");
      const loaded = loadOrInitStore(createSeedData);
      expect(loaded.activeTripId).toBe("trip-dalat-01");
      expect(saveStore(loaded).ok).toBe(false);
    });

    it("initializes and persists seed data when storage is empty", () => {
      const storage = createMemoryStorage();
      const loaded = loadOrInitStore(createSeedData, storage);

      expect(loaded.trips).toHaveLength(2);
      const rawPersisted = storage.getItem(STORAGE_KEY);
      expect(rawPersisted).not.toBeNull();
      expect(JSON.parse(rawPersisted as string)).toEqual(loaded);
    });

    it("preserves existing valid data without invoking seedFactory", () => {
      const existing = createSeedData();
      existing.activeTripId = "trip-dalat-02";
      existing.trips[1].title = "Custom Dalat Trip";

      const storage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify(existing),
      });
      const seedSpy = vi.fn(createSeedData);

      const loaded = loadOrInitStore(seedSpy, storage);
      expect(seedSpy).not.toHaveBeenCalled();
      expect(loaded.activeTripId).toBe("trip-dalat-02");
      expect(loaded.trips[1].title).toBe("Custom Dalat Trip");
    });

    it("recovers from corrupt JSON and invalid store shapes by re-seeding", () => {
      const corruptStorage = createMemoryStorage({
        [STORAGE_KEY]: "{corrupt-json!!!",
      });
      const recoveredFromCorrupt = loadOrInitStore(createSeedData, corruptStorage);
      expect(recoveredFromCorrupt.activeTripId).toBe("trip-dalat-01");
      expect(JSON.parse(corruptStorage.getItem(STORAGE_KEY) as string)).toEqual(
        recoveredFromCorrupt
      );

      const wrongVersionStorage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify({ ...createSeedData(), schemaVersion: 99 }),
      });
      expect(loadOrInitStore(createSeedData, wrongVersionStorage).schemaVersion).toBe(
        1
      );

      const emptyTripsStorage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify({ ...createSeedData(), trips: [] }),
      });
      expect(loadOrInitStore(createSeedData, emptyTripsStorage).trips.length).toBe(
        2
      );

      const nonArrayFieldsStorage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify({
          ...createSeedData(),
          expenses: "not-an-array",
        }),
      });
      expect(
        Array.isArray(loadOrInitStore(createSeedData, nonArrayFieldsStorage).expenses)
      ).toBe(true);
    });

    it("rejects partial or malformed itineraryItems, places, and expenses and recovers to seed data", () => {
      const base = createSeedData();

      const partialItineraryPayload = {
        ...base,
        itineraryItems: [
          { id: "bad-1", tripId: "trip-dalat-01" },
          { id: "bad-2", tripId: "trip-dalat-01" },
        ],
      };
      expect(validateStoreData(partialItineraryPayload)).toBeNull();

      const itineraryStorage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify(partialItineraryPayload),
      });
      const recoveredItinerary = loadOrInitStore(createSeedData, itineraryStorage);
      expect(recoveredItinerary).toEqual(base);
      expect(
        JSON.parse(itineraryStorage.getItem(STORAGE_KEY) as string)
      ).toEqual(base);

      const badItineraryTypesPayload = {
        ...base,
        itineraryItems: [
          {
            ...base.itineraryItems[0],
            dayNumber: "1",
          },
        ],
      };
      expect(validateStoreData(badItineraryTypesPayload)).toBeNull();

      const partialPlacesPayload = {
        ...base,
        places: [{ id: "bad-place-1", tripId: "trip-dalat-01", name: "Test" }],
      };
      expect(validateStoreData(partialPlacesPayload)).toBeNull();

      const invalidPlaceCategoryPayload = {
        ...base,
        places: [
          {
            ...base.places[0],
            category: "museum",
          },
        ],
      };
      expect(validateStoreData(invalidPlaceCategoryPayload)).toBeNull();

      const placesStorage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify(partialPlacesPayload),
      });
      expect(loadOrInitStore(createSeedData, placesStorage)).toEqual(base);

      const partialExpensesPayload = {
        ...base,
        expenses: [{ id: "bad-exp-1", tripId: "trip-dalat-01", amount: 50_000 }],
      };
      expect(validateStoreData(partialExpensesPayload)).toBeNull();

      const negativeExpensePayload = {
        ...base,
        expenses: [
          {
            ...base.expenses[0],
            amount: -100,
          },
        ],
      };
      expect(validateStoreData(negativeExpensePayload)).toBeNull();

      const invalidExpenseCategoryPayload = {
        ...base,
        expenses: [
          {
            ...base.expenses[0],
            category: "unknown",
          },
        ],
      };
      expect(validateStoreData(invalidExpenseCategoryPayload)).toBeNull();

      const expensesStorage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify(partialExpensesPayload),
      });
      expect(loadOrInitStore(createSeedData, expensesStorage)).toEqual(base);
    });

    it("preserves trip boundary tolerance (totalBudget: 0, string dates, empty child arrays)", () => {
      const base = createSeedData();
      const boundaryPayload = {
        schemaVersion: 1,
        activeTripId: "missing-trip",
        trips: [
          {
            ...base.trips[0],
            totalBudget: 0,
            startDate: "invalid-date",
            endDate: "invalid-date",
          },
        ],
        itineraryItems: [],
        places: [],
        expenses: [],
      };

      const validated = validateStoreData(boundaryPayload);
      expect(validated).not.toBeNull();
      expect(validated?.hadDanglingActiveTrip).toBe(true);
      expect(validated?.data.activeTripId).toBe(base.trips[0].id);
      expect(validated?.data.trips[0].totalBudget).toBe(0);
    });

    it("falls back dangling activeTripId to trips[0].id while preserving valid trips", () => {
      const existing = createSeedData();
      existing.activeTripId = "non-existent-trip";
      existing.trips[0].title = "Kept Trip Title";

      const storage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify(existing),
      });
      const loaded = loadOrInitStore(createSeedData, storage);

      expect(loaded.activeTripId).toBe("trip-dalat-01");
      expect(loaded.trips[0].title).toBe("Kept Trip Title");
      expect(
        (JSON.parse(storage.getItem(STORAGE_KEY) as string) as PocketTripStoreData)
          .activeTripId
      ).toBe("trip-dalat-01");
    });

    it("returns ok/error results from saveStore and clearStore", () => {
      const storage = createMemoryStorage();
      const seed = createSeedData();

      expect(saveStore(seed, storage)).toEqual({ ok: true });
      expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
      expect(clearStore(storage)).toEqual({ ok: true });
      expect(storage.getItem(STORAGE_KEY)).toBeNull();

      const failingStorage: StorageAdapter = {
        getItem: () => null,
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
        removeItem: () => {
          throw new Error("SecurityError");
        },
      };

      const saveResult = saveStore(seed, failingStorage);
      expect(saveResult.ok).toBe(false);
      if (!saveResult.ok) {
        expect(saveResult.error).toBeInstanceOf(Error);
      }

      const clearResult = clearStore(failingStorage);
      expect(clearResult.ok).toBe(false);
    });
  });

  describe("lib/store.ts", () => {
    it("handles SET_ACTIVE_TRIP immutably and ignores unknown or same ids", () => {
      const state = createSeedData();

      const same = pocketTripReducer(state, setActiveTripAction("trip-dalat-01"));
      expect(same).toBe(state);

      const unknown = pocketTripReducer(state, setActiveTripAction("missing-trip"));
      expect(unknown).toBe(state);

      const switched = pocketTripReducer(state, setActiveTripAction("trip-dalat-02"));
      expect(switched).not.toBe(state);
      expect(switched.activeTripId).toBe("trip-dalat-02");
      expect(state.activeTripId).toBe("trip-dalat-01");
    });

    it("creates and adds a new trip with VND defaults and switches activeTripId", () => {
      const state = createSeedData();
      const newTrip = createTripRecord({
        id: "trip-dalat-03",
        title: "  Đà Lạt Mùa Hoa  ",
        destination: " Đà Lạt ",
        startDate: "2027-01-10",
        endDate: "2027-01-12",
        totalBudget: 4_200_000.4,
        createdAt: SEED_CREATED_AT,
      });

      expect(newTrip).toEqual({
        id: "trip-dalat-03",
        title: "Đà Lạt Mùa Hoa",
        destination: "Đà Lạt",
        startDate: "2027-01-10",
        endDate: "2027-01-12",
        baseCurrency: "VND",
        localCurrency: "VND",
        exchangeRate: 1,
        totalBudget: 4_200_000,
        createdAt: SEED_CREATED_AT,
      });

      const next = pocketTripReducer(state, addTripAction(newTrip));
      expect(next.trips).toHaveLength(3);
      expect(next.activeTripId).toBe("trip-dalat-03");
      expect(state.trips).toHaveLength(2);
    });

    it("creates and prepends a new expense in VND and supports HYDRATE & RESET_SEED", () => {
      const state = createSeedData();
      const newExpense = createExpenseRecord({
        id: "exp-new-1",
        tripId: "trip-dalat-01",
        amount: 150_000,
        category: "food",
        date: "2026-12-11",
        note: "  Bánh tráng nướng  ",
        createdAt: SEED_CREATED_AT,
      });

      expect(newExpense.currency).toBe("VND");
      expect(newExpense.amountInBase).toBe(150_000);
      expect(newExpense.note).toBe("Bánh tráng nướng");

      const afterExpense = pocketTripReducer(state, addExpenseAction(newExpense));
      expect(afterExpense.expenses[0]).toEqual(newExpense);
      expect(afterExpense.expenses).toHaveLength(state.expenses.length + 1);
      expect(state.expenses).toHaveLength(8);

      const hydrated = pocketTripReducer(
        state,
        hydrateStore({ ...afterExpense, activeTripId: "dangling-id" })
      );
      expect(hydrated.activeTripId).toBe("trip-dalat-01");

      const reset = pocketTripReducer(afterExpense, resetSeedAction());
      expect(reset).toEqual(createSeedData());
    });

    it("persists and reloads dispatch mutations through saveStore -> loadOrInitStore roundtrip", () => {
      const storage = createMemoryStorage();
      const initial = loadOrInitStore(createSeedData, storage);

      const trip = createTripRecord({
        id: "trip-roundtrip",
        title: "Roundtrip Dalat",
        destination: "Đà Lạt",
        startDate: "2026-12-25",
        endDate: "2026-12-27",
        totalBudget: 5_000_000,
        createdAt: SEED_CREATED_AT,
      });
      const withTrip = pocketTripReducer(initial, addTripAction(trip));
      const expense = createExpenseRecord({
        id: "exp-roundtrip",
        tripId: trip.id,
        amount: 350_000,
        category: "transport",
        date: "2026-12-25",
        createdAt: SEED_CREATED_AT,
      });
      const withExpense = pocketTripReducer(withTrip, addExpenseAction(expense));

      expect(saveStore(withExpense, storage)).toEqual({ ok: true });

      const reloaded = loadOrInitStore(createSeedData, storage);
      expect(reloaded.activeTripId).toBe("trip-roundtrip");
      expect(reloaded.trips.some((t) => t.id === "trip-roundtrip")).toBe(true);
      expect(calculateTotalSpent(reloaded.expenses, "trip-roundtrip")).toBe(
        350_000
      );
    });
  });
});
