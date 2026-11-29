import { describe, expect, it, vi } from "vitest";
import { calculateTotalSpent } from "@/lib/budget";
import { createEmptyStoreData } from "@/lib/seed";
import {
  clearStore,
  loadOrInitStore,
  saveStore,
  STORAGE_KEY,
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

describe("lib/seed.ts, lib/storage.ts & lib/store.ts (Production Clean Store)", () => {
  describe("createEmptyStoreData", () => {
    it("produces clean schemaVersion 1 empty store with zero mock data", () => {
      const emptyA = createEmptyStoreData();
      const emptyB = createEmptyStoreData();

      expect(emptyA).toEqual(emptyB);
      expect(emptyA.schemaVersion).toBe(1);
      expect(emptyA.trips).toEqual([]);
      expect(emptyA.activeTripId).toBe("");
      expect(emptyA.itineraryItems).toEqual([]);
      expect(emptyA.places).toEqual([]);
      expect(emptyA.expenses).toEqual([]);
      expect(emptyA.members).toEqual([]);
    });
  });

  describe("lib/storage.ts", () => {
    it("uses the exact storage key and runs safely without window in Node SSR", () => {
      expect(STORAGE_KEY).toBe("pockettrip:v1:store");
      const loaded = loadOrInitStore(createEmptyStoreData);
      expect(loaded.activeTripId).toBe("");
      expect(saveStore(loaded).ok).toBe(false);
    });

    it("initializes and persists clean empty store when storage is empty", () => {
      const storage = createMemoryStorage();
      const loaded = loadOrInitStore(createEmptyStoreData, storage);

      expect(loaded.trips).toHaveLength(0);
      const rawPersisted = storage.getItem(STORAGE_KEY);
      expect(rawPersisted).not.toBeNull();
      expect(JSON.parse(rawPersisted as string)).toEqual(loaded);
    });

    it("preserves existing valid user data without invoking factory", () => {
      const trip = createTripRecord({
        id: "trip-real-1",
        title: "Chuyến đi thực tế",
        destination: "Đà Lạt",
        startDate: "2026-12-10",
        endDate: "2026-12-12",
        totalBudget: 5_000_000,
      });
      const existing: PocketTripStoreData = {
        ...createEmptyStoreData(),
        activeTripId: trip.id,
        trips: [trip],
      };

      const storage = createMemoryStorage({
        [STORAGE_KEY]: JSON.stringify(existing),
      });
      const factorySpy = vi.fn(createEmptyStoreData);

      const loaded = loadOrInitStore(factorySpy, storage);
      expect(factorySpy).not.toHaveBeenCalled();
      expect(loaded.activeTripId).toBe("trip-real-1");
      expect(loaded.trips[0].title).toBe("Chuyến đi thực tế");
    });

    it("recovers from corrupt JSON and invalid store shapes by resetting to clean store", () => {
      const corruptStorage = createMemoryStorage({
        [STORAGE_KEY]: "{corrupt-json!!!",
      });
      const recovered = loadOrInitStore(createEmptyStoreData, corruptStorage);
      expect(recovered.trips).toEqual([]);
      expect(JSON.parse(corruptStorage.getItem(STORAGE_KEY) as string)).toEqual(
        recovered
      );
    });

    it("returns ok/error results from saveStore and clearStore", () => {
      const storage = createMemoryStorage();
      const empty = createEmptyStoreData();

      expect(saveStore(empty, storage)).toEqual({ ok: true });
      expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
      expect(clearStore(storage)).toEqual({ ok: true });
      expect(storage.getItem(STORAGE_KEY)).toBeNull();
    });
  });

  describe("lib/store.ts", () => {
    it("creates and adds trips, switches activeTripId, and adds expenses in VND", () => {
      let state = createEmptyStoreData();
      const tripA = createTripRecord({
        id: "trip-a",
        title: "  Đà Lạt 2026  ",
        destination: " Đà Lạt ",
        startDate: "2026-12-10",
        endDate: "2026-12-12",
        totalBudget: 5_000_000,
      });
      const tripB = createTripRecord({
        id: "trip-b",
        title: "Nha Trang 2026",
        destination: "Nha Trang",
        startDate: "2026-12-20",
        endDate: "2026-12-22",
        totalBudget: 4_000_000,
      });

      state = pocketTripReducer(state, addTripAction(tripA));
      expect(state.activeTripId).toBe("trip-a");

      state = pocketTripReducer(state, addTripAction(tripB));
      expect(state.activeTripId).toBe("trip-b");

      state = pocketTripReducer(state, setActiveTripAction("trip-a"));
      expect(state.activeTripId).toBe("trip-a");

      const exp = createExpenseRecord({
        id: "exp-1",
        tripId: "trip-a",
        amount: 250_000,
        category: "food",
        date: "2026-12-10",
        note: "Ăn tối",
      });
      state = pocketTripReducer(state, addExpenseAction(exp));
      expect(calculateTotalSpent(state.expenses, "trip-a")).toBe(250_000);

      const hydrated = pocketTripReducer(
        state,
        hydrateStore({ ...state, activeTripId: "missing" })
      );
      expect(hydrated.activeTripId).toBe("trip-a");

      const reset = pocketTripReducer(state, resetSeedAction());
      expect(reset).toEqual(createEmptyStoreData());
    });
  });
});
