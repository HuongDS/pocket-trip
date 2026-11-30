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

  const latestStoreRef = useRef<PocketTripStoreData>(providerState.store);
  const pendingPushCountRef = useRef(0);
  const mutationVersionRef = useRef(0);

  const pushToDatabase = useCallback(
    async (
      storeData: PocketTripStoreData,
      options?: { allowEmpty?: boolean }
    ): Promise<boolean> => {
      if (typeof window === "undefined") {
        return false;
      }
      pendingPushCountRef.current += 1;
      setIsSyncing(true);
      try {
        const response = await fetch("/api/store", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            data: storeData,
            allowEmpty: Boolean(options?.allowEmpty),
          }),
        });
        if (!response.ok) {
          toast.error("Không thể lưu dữ liệu lên cơ sở dữ liệu.");
          return false;
        }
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
        return true;
      } catch {
        toast.error("Lỗi kết nối khi đồng bộ dữ liệu lên máy chủ.");
        return false;
      } finally {
        pendingPushCountRef.current = Math.max(
          0,
          pendingPushCountRef.current - 1
        );
        if (pendingPushCountRef.current === 0) {
          setIsSyncing(false);
        }
      }
    },
    []
  );

  // Explicit helper for ALL user-initiated mutations: updates local state + localStorage + pushes to Supabase DB
  const commitUserActions = useCallback(
    (
      actions: readonly PocketTripAction[],
      options?: { allowEmpty?: boolean; skipRemotePush?: boolean }
    ) => {
      let current = latestStoreRef.current;
      let changed = false;
      for (const action of actions) {
        const next = pocketTripReducer(current, action);
        if (next !== current) {
          current = next;
          changed = true;
        }
        dispatch(action);
      }
      if (!changed) {
        return;
      }
      latestStoreRef.current = current;
      mutationVersionRef.current += 1;
      const saveResult = saveStore(current);
      if (!saveResult.ok) {
        toast.error("Không thể lưu dữ liệu vào bộ nhớ cục bộ.");
      }
      if (!options?.skipRemotePush) {
        void pushToDatabase(current, { allowEmpty: options?.allowEmpty });
      }
    },
    [pushToDatabase]
  );

  const pullFromDatabase = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || pendingPushCountRef.current > 0) {
      return false;
    }
    const versionAtStart = mutationVersionRef.current;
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

      // Discard stale GET response if user performed any local mutation while GET was in-flight
      if (
        mutationVersionRef.current !== versionAtStart ||
        pendingPushCountRef.current > 0
      ) {
        return false;
      }

      const validated = validateStoreData((json as { data: unknown }).data);
      if (!validated) {
        return false;
      }

      const localStore = latestStoreRef.current;
      const remoteData = validated.data;

      // If remote DB is empty but local browser already has trips (e.g., created before sync), push local up to DB!
      if (remoteData.trips.length === 0 && localStore.trips.length > 0) {
        await pushToDatabase(localStore);
        return true;
      }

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

      latestStoreRef.current = mergedStore;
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
      if (pendingPushCountRef.current === 0) {
        setIsSyncing(false);
      }
    }
  }, [pushToDatabase]);

  // Initial local hydration + initial database pull (NEVER pushes empty state on mount!)
  useEffect(() => {
    const loaded = loadOrInitStore(createEmptyStoreData);
    latestStoreRef.current = loaded;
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
    }, 10);
    return () => window.clearTimeout(timer);
  }, [pullFromDatabase]);

  // Periodic background poll + focus sync for multi-user collaboration
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const interval = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        pendingPushCountRef.current === 0
      ) {
        void pullFromDatabase();
      }
    }, 6_000);

    const handleFocus = () => {
      if (pendingPushCountRef.current === 0) {
        void pullFromDatabase();
      }
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [pullFromDatabase]);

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

      const currentActiveTripId =
        latestStoreRef.current.activeTripId ||
        latestStoreRef.current.trips[0]?.id ||
        "";
      if (!currentActiveTripId) {
        void pullFromDatabase();
        return;
      }

      const normalizedAuthPhone = normalizePhone(user.phone);
      const currentTripMembers = getTripMembers(
        latestStoreRef.current,
        currentActiveTripId
      );
      const existingMember = currentTripMembers.find(
        (m) => normalizePhone(m.phone) === normalizedAuthPhone
      );

      if (existingMember) {
        const actions: PocketTripAction[] = [];
        if (existingMember.name !== user.name) {
          actions.push(
            updateMemberAction(existingMember.id, { name: user.name })
          );
        }
        actions.push(
          setCurrentMemberAction(currentActiveTripId, existingMember.id)
        );
        commitUserActions(actions);
      } else {
        const newMember = createMemberRecord({
          tripId: currentActiveTripId,
          name: user.name,
          phone: normalizedAuthPhone,
          isCurrentUser: true,
        });
        commitUserActions([
          addMemberAction(newMember),
          setCurrentMemberAction(currentActiveTripId, newMember.id),
        ]);
      }
    },
    [commitUserActions, pullFromDatabase]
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

  const setActiveTrip = useCallback(
    (tripId: string) => {
      commitUserActions([setActiveTripAction(tripId)], {
        skipRemotePush: true,
      });
    },
    [commitUserActions]
  );

  const addTrip = useCallback(
    (input: NewTripInput): Trip => {
      const trip = createTripRecord(input);
      const actions: PocketTripAction[] = [addTripAction(trip)];
      if (authUser) {
        const ownerMember = createMemberRecord({
          tripId: trip.id,
          name: authUser.name,
          phone: normalizePhone(authUser.phone),
          isCurrentUser: true,
        });
        actions.push(addMemberAction(ownerMember));
        actions.push(setCurrentMemberAction(trip.id, ownerMember.id));
      }
      commitUserActions(actions);
      return trip;
    },
    [authUser, commitUserActions]
  );

  const updateTrip = useCallback(
    (tripId: string, updates: UpdateTripInput) => {
      commitUserActions([updateTripAction(tripId, updates)]);
    },
    [commitUserActions]
  );

  const deleteTrip = useCallback(
    (tripId: string) => {
      commitUserActions([deleteTripAction(tripId)], { allowEmpty: true });
    },
    [commitUserActions]
  );

  const addMember = useCallback(
    (input: NewMemberInput): TripMember => {
      const member = createMemberRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
      });
      commitUserActions([addMemberAction(member)]);
      return member;
    },
    [activeTripId, commitUserActions]
  );

  const updateMember = useCallback(
    (id: string, updates: UpdateMemberInput) => {
      commitUserActions([updateMemberAction(id, updates)]);
    },
    [commitUserActions]
  );

  const removeMember = useCallback(
    (id: string) => {
      commitUserActions([removeMemberAction(id)]);
    },
    [commitUserActions]
  );

  const setCurrentMember = useCallback(
    (memberId: string) => {
      commitUserActions([setCurrentMemberAction(activeTripId, memberId)]);
    },
    [activeTripId, commitUserActions]
  );

  const addItineraryItem = useCallback(
    (input: NewItineraryInput): ItineraryItem => {
      const item = createItineraryRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
      });
      commitUserActions([addItineraryItemAction(item)]);
      return item;
    },
    [activeTripId, commitUserActions]
  );

  const updateItineraryItem = useCallback(
    (id: string, updates: UpdateItineraryInput) => {
      commitUserActions([updateItineraryItemAction(id, updates)]);
    },
    [commitUserActions]
  );

  const deleteItineraryItem = useCallback(
    (id: string) => {
      commitUserActions([deleteItineraryItemAction(id)]);
    },
    [commitUserActions]
  );

  const toggleItineraryDone = useCallback(
    (id: string) => {
      commitUserActions([toggleItineraryDoneAction(id)]);
    },
    [commitUserActions]
  );

  const moveItineraryItem = useCallback(
    (id: string, direction: "up" | "down") => {
      commitUserActions([moveItineraryItemAction(id, direction)]);
    },
    [commitUserActions]
  );

  const addPlace = useCallback(
    (input: NewPlaceInput): PlaceItem => {
      const place = createPlaceRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
      });
      commitUserActions([addPlaceAction(place)]);
      return place;
    },
    [activeTripId, commitUserActions]
  );

  const updatePlace = useCallback(
    (id: string, updates: UpdatePlaceInput) => {
      commitUserActions([updatePlaceAction(id, updates)]);
    },
    [commitUserActions]
  );

  const deletePlace = useCallback(
    (id: string) => {
      commitUserActions([deletePlaceAction(id)]);
    },
    [commitUserActions]
  );

  const addExpense = useCallback(
    (input: NewExpenseInput): ExpenseItem => {
      const expense = createExpenseRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
        paidByMemberId: input.paidByMemberId ?? currentMember?.id,
      });
      commitUserActions([addExpenseAction(expense)]);
      return expense;
    },
    [activeTripId, currentMember?.id, commitUserActions]
  );

  const updateExpense = useCallback(
    (id: string, updates: UpdateExpenseInput) => {
      commitUserActions([updateExpenseAction(id, updates)]);
    },
    [commitUserActions]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      commitUserActions([deleteExpenseAction(id)]);
    },
    [commitUserActions]
  );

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
        commitUserActions([hydrateStore(validated.data)]);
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
    [commitUserActions]
  );

  const resetToSeed = useCallback((): PocketTripStoreData => {
    const empty = createEmptyStoreData();
    commitUserActions([resetSeedAction(empty)], { allowEmpty: true });
    return empty;
  }, [commitUserActions]);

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
