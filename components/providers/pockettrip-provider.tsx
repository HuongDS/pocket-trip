"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { createEmptyStoreData } from "@/lib/seed";
import { loadOrInitStore, saveStore, validateStoreData } from "@/lib/storage";
import {
  addExpenseAction,
  addItineraryItemAction,
  addMemberAction,
  addPlaceAction,
  addTripAction,
  createExpenseRecord,
  createItineraryRecord,
  createMemberRecord,
  createPlaceRecord,
  createTripRecord,
  deleteExpenseAction,
  deleteItineraryItemAction,
  deletePlaceAction,
  deleteTripAction,
  getCurrentTripMember,
  getTripMembers,
  hydrateStore,
  moveItineraryItemAction,
  normalizePhone,
  pocketTripReducer,
  removeMemberAction,
  resetSeedAction,
  setActiveTripAction,
  setCurrentMemberAction,
  toggleItineraryDoneAction,
  updateExpenseAction,
  updateItineraryItemAction,
  updateMemberAction,
  updatePlaceAction,
  updateTripAction,
  type NewExpenseInput,
  type NewItineraryInput,
  type NewMemberInput,
  type NewPlaceInput,
  type NewTripInput,
  type PocketTripAction,
  type UpdateExpenseInput,
  type UpdateItineraryInput,
  type UpdateMemberInput,
  type UpdatePlaceInput,
  type UpdateTripInput,
} from "@/lib/store";
import type {
  AuthUser,
  ExpenseItem,
  ItineraryItem,
  PlaceItem,
  PocketTripStoreData,
  Trip,
  TripMember,
} from "@/types/pockettrip";

export const AUTH_STORAGE_KEY = "pockettrip:v1:auth_user";

interface ProviderState {
  store: PocketTripStoreData;
  isHydrated: boolean;
}

export interface PocketTripContextValue {
  state: PocketTripStoreData;
  authUser: AuthUser | null;
  activeTrip: Trip | null;
  activeMembers: TripMember[];
  currentMember: TripMember | null;
  activeItinerary: ItineraryItem[];
  activePlaces: PlaceItem[];
  activeExpenses: ExpenseItem[];
  isHydrated: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  authenticateUser: (user: AuthUser) => void;
  logoutUser: () => void;
  setActiveTrip: (tripId: string) => void;
  addTrip: (input: NewTripInput) => Trip;
  updateTrip: (tripId: string, updates: UpdateTripInput) => void;
  deleteTrip: (tripId: string) => void;
  addMember: (input: NewMemberInput) => TripMember;
  updateMember: (id: string, updates: UpdateMemberInput) => void;
  removeMember: (id: string) => void;
  setCurrentMember: (memberId: string) => void;
  addItineraryItem: (input: NewItineraryInput) => ItineraryItem;
  updateItineraryItem: (id: string, updates: UpdateItineraryInput) => void;
  deleteItineraryItem: (id: string) => void;
  toggleItineraryDone: (id: string) => void;
  moveItineraryItem: (id: string, direction: "up" | "down") => void;
  addPlace: (input: NewPlaceInput) => PlaceItem;
  updatePlace: (id: string, updates: UpdatePlaceInput) => void;
  deletePlace: (id: string) => void;
  addExpense: (input: NewExpenseInput) => ExpenseItem;
  updateExpense: (id: string, updates: UpdateExpenseInput) => void;
  deleteExpense: (id: string) => void;
  importStoreData: (rawJson: string) => { ok: boolean; message: string };
  resetToSeed: () => PocketTripStoreData;
  syncWithDatabase: () => Promise<boolean>;
}

const PocketTripContext = createContext<PocketTripContextValue | null>(null);

function createInitialProviderState(): ProviderState {
  return {
    store: createEmptyStoreData(),
    isHydrated: false,
  };
}

function loadStoredAuthUser(): AuthUser | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (
      parsed &&
      typeof parsed.id === "string" &&
      typeof parsed.name === "string" &&
      typeof parsed.phone === "string"
    ) {
      return {
        id: parsed.id,
        name: parsed.name,
        phone: parsed.phone,
        createdAt:
          typeof parsed.createdAt === "string"
            ? parsed.createdAt
            : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function providerReducer(
  state: ProviderState,
  action: PocketTripAction
): ProviderState {
  const nextStore = pocketTripReducer(state.store, action);
  if (action.type === "HYDRATE") {
    return {
      store: nextStore,
      isHydrated: true,
    };
  }
  if (nextStore === state.store) {
    return state;
  }
  return {
    ...state,
    store: nextStore,
  };
}

export function PocketTripProvider({ children }: { children: ReactNode }) {
  const [providerState, dispatch] = useReducer(
    providerReducer,
    undefined,
    createInitialProviderState
  );
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const skipNextRemotePushRef = useRef<PocketTripStoreData | null>(null);
  const latestStoreRef = useRef<PocketTripStoreData>(providerState.store);
  const isPushingRef = useRef(false);

  useEffect(() => {
    latestStoreRef.current = providerState.store;
  }, [providerState.store]);

  const pullFromDatabase = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || isPushingRef.current) {
      return false;
    }
    try {
      setIsSyncing(true);
      const response = await fetch("/api/store", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        return false;
      }
      const json: unknown = await response.json();
      if (
        !json ||
        typeof json !== "object" ||
        !("ok" in json) ||
        !(json as { ok: boolean }).ok ||
        !("data" in json)
      ) {
        return false;
      }

      const validated = validateStoreData((json as { data: unknown }).data);
      if (!validated) {
        return false;
      }

      const localStore = latestStoreRef.current;
      const remoteData = validated.data;
      const keepLocalActiveTrip = remoteData.trips.some(
        (t) => t.id === localStore.activeTripId
      );
      const mergedCurrentMemberMap: Record<string, string> = {
        ...(remoteData.currentMemberIdByTrip ?? {}),
        ...(localStore.currentMemberIdByTrip ?? {}),
      };

      const mergedStore: PocketTripStoreData = {
        ...remoteData,
        activeTripId: keepLocalActiveTrip
          ? localStore.activeTripId
          : remoteData.activeTripId,
        currentMemberIdByTrip: mergedCurrentMemberMap,
      };

      skipNextRemotePushRef.current = mergedStore;
      saveStore(mergedStore);
      dispatch(hydrateStore(mergedStore));
      if (
        "updatedAt" in json &&
        typeof (json as { updatedAt: unknown }).updatedAt === "string"
      ) {
        setLastSyncedAt((json as { updatedAt: string }).updatedAt);
      } else {
        setLastSyncedAt(new Date().toISOString());
      }
      return true;
    } catch {
      return false;
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const pushToDatabase = useCallback(
    async (storeData: PocketTripStoreData): Promise<void> => {
      if (typeof window === "undefined") {
        return;
      }
      try {
        isPushingRef.current = true;
        setIsSyncing(true);
        const response = await fetch("/api/store", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: storeData }),
        });
        if (response.ok) {
          const json: unknown = await response.json();
          if (
            json &&
            typeof json === "object" &&
            "updatedAt" in json &&
            typeof (json as { updatedAt: unknown }).updatedAt === "string"
          ) {
            setLastSyncedAt((json as { updatedAt: string }).updatedAt);
          } else {
            setLastSyncedAt(new Date().toISOString());
          }
        }
      } catch {
        // Offline fallback: data is already saved in localStorage
      } finally {
        isPushingRef.current = false;
        setIsSyncing(false);
      }
    },
    []
  );

  // Initial local hydration + initial database pull
  useEffect(() => {
    const loaded = loadOrInitStore(createEmptyStoreData);
    skipNextRemotePushRef.current = loaded;
    dispatch(hydrateStore(loaded));

    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      const host = window.location.hostname;
      const isLocalDev =
        host === "localhost" ||
        host === "127.0.0.1" ||
        host.startsWith("192.168.");
      if (isLocalDev) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => regs.forEach((r) => void r.unregister()))
          .catch(() => undefined);
      } else {
        navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      }
    }

    const timer = window.setTimeout(() => {
      const storedUser = loadStoredAuthUser();
      if (storedUser) {
        setAuthUser(storedUser);
      }
      void pullFromDatabase();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [pullFromDatabase]);

  // Periodic background poll + focus sync for multi-user collaboration
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void pullFromDatabase();
      }
    }, 6_000);

    const handleFocus = () => {
      void pullFromDatabase();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [pullFromDatabase]);

  // Persist local mutations to localStorage AND push to Supabase PostgreSQL
  useEffect(() => {
    if (!providerState.isHydrated) {
      return;
    }
    if (skipNextRemotePushRef.current === providerState.store) {
      skipNextRemotePushRef.current = null;
      return;
    }
    skipNextRemotePushRef.current = null;
    const result = saveStore(providerState.store);
    if (!result.ok) {
      toast.error("Không thể lưu dữ liệu vào bộ nhớ cục bộ.");
    }
    void pushToDatabase(providerState.store);
  }, [providerState.store, providerState.isHydrated, pushToDatabase]);

  const activeTrip = useMemo(
    () =>
      providerState.store.trips.find(
        (trip) => trip.id === providerState.store.activeTripId
      ) ??
      providerState.store.trips[0] ??
      null,
    [providerState.store.trips, providerState.store.activeTripId]
  );

  const activeTripId = activeTrip?.id ?? providerState.store.activeTripId;

  const activeMembers = useMemo(
    () => getTripMembers(providerState.store, activeTripId),
    [providerState.store, activeTripId]
  );

  const currentMember = useMemo(() => {
    if (authUser) {
      const normalizedAuthPhone = normalizePhone(authUser.phone);
      const matched = activeMembers.find(
        (m) => normalizePhone(m.phone) === normalizedAuthPhone
      );
      if (matched) {
        return matched;
      }
    }
    return getCurrentTripMember(providerState.store, activeTripId);
  }, [authUser, activeMembers, providerState.store, activeTripId]);

  const activeItinerary = useMemo(
    () =>
      providerState.store.itineraryItems
        .filter((item) => item.tripId === activeTripId)
        .sort((a, b) => {
          const dayA = Number.isFinite(a.dayNumber) ? a.dayNumber : 0;
          const dayB = Number.isFinite(b.dayNumber) ? b.dayNumber : 0;
          if (dayA !== dayB) {
            return dayA - dayB;
          }
          const orderA = Number.isFinite(a.order) ? a.order : 0;
          const orderB = Number.isFinite(b.order) ? b.order : 0;
          if (orderA !== orderB) {
            return orderA - orderB;
          }
          return String(a.startTime ?? "").localeCompare(
            String(b.startTime ?? "")
          );
        }),
    [providerState.store.itineraryItems, activeTripId]
  );

  const activePlaces = useMemo(
    () =>
      providerState.store.places.filter(
        (place) => place.tripId === activeTripId
      ),
    [providerState.store.places, activeTripId]
  );

  const activeExpenses = useMemo(
    () =>
      providerState.store.expenses.filter(
        (expense) => expense.tripId === activeTripId
      ),
    [providerState.store.expenses, activeTripId]
  );

  const authenticateUser = useCallback(
    (user: AuthUser) => {
      setAuthUser(user);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
        } catch {
          // ignore localStorage write errors
        }
      }

      if (!activeTripId) {
        return;
      }

      const normalizedAuthPhone = normalizePhone(user.phone);
      const currentTripMembers = getTripMembers(
        latestStoreRef.current,
        activeTripId
      );
      const existingMember = currentTripMembers.find(
        (m) => normalizePhone(m.phone) === normalizedAuthPhone
      );

      if (existingMember) {
        if (existingMember.name !== user.name) {
          dispatch(updateMemberAction(existingMember.id, { name: user.name }));
        }
        dispatch(setCurrentMemberAction(activeTripId, existingMember.id));
      } else {
        const newMember = createMemberRecord({
          tripId: activeTripId,
          name: user.name,
          phone: normalizedAuthPhone,
          isCurrentUser: true,
        });
        dispatch(addMemberAction(newMember));
        dispatch(setCurrentMemberAction(activeTripId, newMember.id));
      }
    },
    [activeTripId]
  );

  const logoutUser = useCallback(() => {
    setAuthUser(null);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }, []);

  const setActiveTrip = useCallback((tripId: string) => {
    dispatch(setActiveTripAction(tripId));
  }, []);

  const addTrip = useCallback(
    (input: NewTripInput): Trip => {
      const trip = createTripRecord(input);
      dispatch(addTripAction(trip));
      if (authUser) {
        const ownerMember = createMemberRecord({
          tripId: trip.id,
          name: authUser.name,
          phone: normalizePhone(authUser.phone),
          isCurrentUser: true,
        });
        dispatch(addMemberAction(ownerMember));
        dispatch(setCurrentMemberAction(trip.id, ownerMember.id));
      }
      return trip;
    },
    [authUser]
  );

  const updateTrip = useCallback(
    (tripId: string, updates: UpdateTripInput) => {
      dispatch(updateTripAction(tripId, updates));
    },
    []
  );

  const deleteTrip = useCallback((tripId: string) => {
    dispatch(deleteTripAction(tripId));
  }, []);

  const addMember = useCallback(
    (input: NewMemberInput): TripMember => {
      const member = createMemberRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
      });
      dispatch(addMemberAction(member));
      return member;
    },
    [activeTripId]
  );

  const updateMember = useCallback(
    (id: string, updates: UpdateMemberInput) => {
      dispatch(updateMemberAction(id, updates));
    },
    []
  );

  const removeMember = useCallback((id: string) => {
    dispatch(removeMemberAction(id));
  }, []);

  const setCurrentMember = useCallback(
    (memberId: string) => {
      dispatch(setCurrentMemberAction(activeTripId, memberId));
    },
    [activeTripId]
  );

  const addItineraryItem = useCallback(
    (input: NewItineraryInput): ItineraryItem => {
      const item = createItineraryRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
      });
      dispatch(addItineraryItemAction(item));
      return item;
    },
    [activeTripId]
  );

  const updateItineraryItem = useCallback(
    (id: string, updates: UpdateItineraryInput) => {
      dispatch(updateItineraryItemAction(id, updates));
    },
    []
  );

  const deleteItineraryItem = useCallback((id: string) => {
    dispatch(deleteItineraryItemAction(id));
  }, []);

  const toggleItineraryDone = useCallback((id: string) => {
    dispatch(toggleItineraryDoneAction(id));
  }, []);

  const moveItineraryItem = useCallback(
    (id: string, direction: "up" | "down") => {
      dispatch(moveItineraryItemAction(id, direction));
    },
    []
  );

  const addPlace = useCallback(
    (input: NewPlaceInput): PlaceItem => {
      const place = createPlaceRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
      });
      dispatch(addPlaceAction(place));
      return place;
    },
    [activeTripId]
  );

  const updatePlace = useCallback((id: string, updates: UpdatePlaceInput) => {
    dispatch(updatePlaceAction(id, updates));
  }, []);

  const deletePlace = useCallback((id: string) => {
    dispatch(deletePlaceAction(id));
  }, []);

  const addExpense = useCallback(
    (input: NewExpenseInput): ExpenseItem => {
      const expense = createExpenseRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
        paidByMemberId: input.paidByMemberId ?? currentMember?.id,
      });
      dispatch(addExpenseAction(expense));
      return expense;
    },
    [activeTripId, currentMember?.id]
  );

  const updateExpense = useCallback(
    (id: string, updates: UpdateExpenseInput) => {
      dispatch(updateExpenseAction(id, updates));
    },
    []
  );

  const deleteExpense = useCallback((id: string) => {
    dispatch(deleteExpenseAction(id));
  }, []);

  const importStoreData = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      try {
        const parsed: unknown = JSON.parse(rawJson);
        const validated = validateStoreData(parsed);
        if (!validated) {
          return {
            ok: false,
            message:
              "Định dạng file JSON không hợp lệ hoặc thiếu dữ liệu bắt buộc.",
          };
        }
        dispatch(hydrateStore(validated.data));
        return {
          ok: true,
          message: `Đã khôi phục ${validated.data.trips.length} chuyến đi từ file sao lưu.`,
        };
      } catch {
        return {
          ok: false,
          message:
            "Không thể đọc file JSON. Vui lòng kiểm tra lại file sao lưu.",
        };
      }
    },
    []
  );

  const resetToSeed = useCallback((): PocketTripStoreData => {
    const empty = createEmptyStoreData();
    dispatch(resetSeedAction(empty));
    return empty;
  }, []);

  const value = useMemo<PocketTripContextValue>(
    () => ({
      state: providerState.store,
      authUser,
      activeTrip,
      activeMembers,
      currentMember,
      activeItinerary,
      activePlaces,
      activeExpenses,
      isHydrated: providerState.isHydrated,
      isSyncing,
      lastSyncedAt,
      authenticateUser,
      logoutUser,
      setActiveTrip,
      addTrip,
      updateTrip,
      deleteTrip,
      addMember,
      updateMember,
      removeMember,
      setCurrentMember,
      addItineraryItem,
      updateItineraryItem,
      deleteItineraryItem,
      toggleItineraryDone,
      moveItineraryItem,
      addPlace,
      updatePlace,
      deletePlace,
      addExpense,
      updateExpense,
      deleteExpense,
      importStoreData,
      resetToSeed,
      syncWithDatabase: pullFromDatabase,
    }),
    [
      providerState.store,
      providerState.isHydrated,
      authUser,
      isSyncing,
      lastSyncedAt,
      activeTrip,
      activeMembers,
      currentMember,
      activeItinerary,
      activePlaces,
      activeExpenses,
      authenticateUser,
      logoutUser,
      setActiveTrip,
      addTrip,
      updateTrip,
      deleteTrip,
      addMember,
      updateMember,
      removeMember,
      setCurrentMember,
      addItineraryItem,
      updateItineraryItem,
      deleteItineraryItem,
      toggleItineraryDone,
      moveItineraryItem,
      addPlace,
      updatePlace,
      deletePlace,
      addExpense,
      updateExpense,
      deleteExpense,
      importStoreData,
      resetToSeed,
      pullFromDatabase,
    ]
  );

  return (
    <PocketTripContext.Provider value={value}>
      {children}
    </PocketTripContext.Provider>
  );
}

export function usePocketTrip(): PocketTripContextValue {
  const context = useContext(PocketTripContext);
  if (!context) {
    throw new Error(
      "usePocketTrip must be used within a <PocketTripProvider>"
    );
  }
  return context;
}
