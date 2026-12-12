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
import type { AuthorizedMutationPayload } from "@/lib/db";
import { createEmptyStoreData } from "@/lib/seed";
import {
  getUserStorageKey,
  loadOrInitStore,
  saveStore,
  validateStoreData,
} from "@/lib/storage";
import {
  addExpenseAction,
  addItineraryItemAction,
  addMemberAction,
  addPlaceAction,
  addTrendAction,
  addTripAction,
  createExpenseRecord,
  createItineraryRecord,
  createMemberRecord,
  createPlaceRecord,
  createTrendRecord,
  createTripRecord,
  deleteExpenseAction,
  deleteItineraryItemAction,
  deletePlaceAction,
  deleteTrendAction,
  deleteTripAction,
  getCurrentTripMember,
  getTripMembers,
  hydrateStore,
  isUserTripOwner,
  moveItineraryItemAction,
  normalizePhone,
  pocketTripReducer,
  removeMemberAction,
  setActiveTripAction,
  setCurrentMemberAction,
  toggleItineraryDoneAction,
  toggleTrendDoneAction,
  updateExpenseAction,
  updateItineraryItemAction,
  updatePlaceAction,
  updateTrendAction,
  updateTripAction,
  type NewExpenseInput,
  type NewItineraryInput,
  type NewPlaceInput,
  type NewTrendInput,
  type NewTripInput,
  type PocketTripAction,
  type UpdateExpenseInput,
  type UpdateItineraryInput,
  type UpdatePlaceInput,
  type UpdateTrendInput,
  type UpdateTripInput,
} from "@/lib/store";
import type {
  AuthUser,
  ExpenseItem,
  ItineraryItem,
  PlaceItem,
  PocketTripStoreData,
  TrendItem,
  Trip,
  TripMember,
  TripMemberRole,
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
  isActiveTripOwner: boolean;
  activeTripRole: TripMemberRole | null;
  activeItinerary: ItineraryItem[];
  activePlaces: PlaceItem[];
  activeExpenses: ExpenseItem[];
  activeTrends: TrendItem[];
  isHydrated: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  authenticateUser: (user: AuthUser) => void;
  logoutUser: () => void;
  setActiveTrip: (tripId: string) => void;
  addTrip: (input: NewTripInput) => Trip;
  updateTrip: (tripId: string, updates: UpdateTripInput) => void;
  deleteTrip: (tripId: string) => void;
  inviteMemberByPhone: (
    phone: string
  ) => Promise<{ ok: boolean; error?: string }>;
  removeMember: (memberId: string) => void;
  leaveTrip: (tripId: string) => Promise<boolean>;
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
  addTrend: (input: NewTrendInput) => TrendItem;
  updateTrend: (id: string, updates: UpdateTrendInput) => void;
  deleteTrend: (id: string) => void;
  toggleTrendDone: (id: string) => void;
  syncWithDatabase: () => Promise<boolean>;
}

const PocketTripContext = createContext<PocketTripContextValue | null>(null);

function createInitialProviderState(): ProviderState {
  return {
    store: createEmptyStoreData(),
    isHydrated: false,
  };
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

  const authUserRef = useRef<AuthUser | null>(null);
  const latestStoreRef = useRef<PocketTripStoreData>(providerState.store);
  const pendingMutationCountRef = useRef(0);
  const mutationVersionRef = useRef(0);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  const applyServerStore = useCallback(
    (remoteData: PocketTripStoreData, updatedAt?: string, userId?: string) => {
      const localStore = latestStoreRef.current;
      const keepLocalActiveTrip =
        Boolean(localStore.activeTripId) &&
        remoteData.trips.some((t) => t.id === localStore.activeTripId);

      const mergedStore: PocketTripStoreData = {
        ...remoteData,
        activeTripId: keepLocalActiveTrip
          ? localStore.activeTripId
          : remoteData.activeTripId,
      };

      latestStoreRef.current = mergedStore;
      const targetUserId = userId ?? authUserRef.current?.id;
      if (targetUserId) {
        saveStore(mergedStore, undefined, getUserStorageKey(targetUserId));
      }
      dispatch(hydrateStore(mergedStore));
      setLastSyncedAt(updatedAt ?? new Date().toISOString());
    },
    []
  );

  const pullFromDatabase = useCallback(
    async (explicitUserId?: string): Promise<boolean> => {
      if (
        typeof window === "undefined" ||
        pendingMutationCountRef.current > 0
      ) {
        return false;
      }
      const targetUserId = explicitUserId ?? authUserRef.current?.id;
      if (!targetUserId) {
        return false;
      }

      const versionAtStart = mutationVersionRef.current;
      try {
        setIsSyncing(true);
        const response = await fetch("/api/store", {
          method: "GET",
          cache: "no-store",
        });

        if (response.status === 401) {
          setAuthUser(null);
          latestStoreRef.current = createEmptyStoreData();
          dispatch(hydrateStore(createEmptyStoreData()));
          return false;
        }
        if (!response.ok) {
          return false;
        }

        const json = (await response.json()) as {
          ok?: boolean;
          data?: unknown;
          updatedAt?: string;
        };
        if (!json?.ok || !json.data) {
          return false;
        }

        if (
          mutationVersionRef.current !== versionAtStart ||
          pendingMutationCountRef.current > 0
        ) {
          return false;
        }

        const validated = validateStoreData(json.data);
        if (!validated) {
          return false;
        }

        applyServerStore(validated.data, json.updatedAt, targetUserId);
        return true;
      } catch {
        return false;
      } finally {
        if (pendingMutationCountRef.current === 0) {
          setIsSyncing(false);
        }
      }
    },
    [applyServerStore]
  );

  const sendAuthorizedMutation = useCallback(
    async (
      payload: AuthorizedMutationPayload,
      optimisticActions?: readonly PocketTripAction[]
    ): Promise<{ ok: boolean; error?: string }> => {
      if (typeof window === "undefined") {
        return { ok: false, error: "Client unavailable" };
      }
      const userId = authUserRef.current?.id;
      if (!userId) {
        toast.error("Vui lòng đăng nhập để thực hiện thao tác này.");
        return { ok: false, error: "Chưa đăng nhập." };
      }

      if (optimisticActions && optimisticActions.length > 0) {
        let next = latestStoreRef.current;
        for (const action of optimisticActions) {
          next = pocketTripReducer(next, action);
          dispatch(action);
        }
        latestStoreRef.current = next;
        saveStore(next, undefined, getUserStorageKey(userId));
      }

      mutationVersionRef.current += 1;
      pendingMutationCountRef.current += 1;
      setIsSyncing(true);

      try {
        const response = await fetch("/api/store", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const json = (await response.json()) as {
          ok?: boolean;
          data?: unknown;
          updatedAt?: string;
          error?: string;
        };

        if (response.status === 401) {
          setAuthUser(null);
          latestStoreRef.current = createEmptyStoreData();
          dispatch(hydrateStore(createEmptyStoreData()));
          toast.error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
          return { ok: false, error: json.error || "Chưa đăng nhập." };
        }

        if (!response.ok || !json.ok) {
          const errMsg =
            json.error || "Bạn không có quyền hoặc thao tác không hợp lệ.";
          toast.error(errMsg);
          // Re-sync authoritative state from server to roll back optimistic state
          pendingMutationCountRef.current = Math.max(
            0,
            pendingMutationCountRef.current - 1
          );
          await pullFromDatabase(userId);
          return { ok: false, error: errMsg };
        }

        if (json.data) {
          const validated = validateStoreData(json.data);
          if (validated) {
            applyServerStore(validated.data, json.updatedAt, userId);
          }
        }
        return { ok: true };
      } catch {
        toast.error("Lỗi kết nối máy chủ khi lưu dữ liệu.");
        return { ok: false, error: "Lỗi kết nối máy chủ." };
      } finally {
        pendingMutationCountRef.current = Math.max(
          0,
          pendingMutationCountRef.current - 1
        );
        if (pendingMutationCountRef.current === 0) {
          setIsSyncing(false);
        }
      }
    },
    [applyServerStore, pullFromDatabase]
  );

  // Initial session check via HTTP-only cookie (/api/auth/me)
  useEffect(() => {
    let active = true;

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

    async function bootstrapSession() {
      try {
        const res = await fetch("/api/auth/me", {
          method: "GET",
          cache: "no-store",
        });
        if (!active) return;

        if (!res.ok) {
          setAuthUser(null);
          authUserRef.current = null;
          latestStoreRef.current = createEmptyStoreData();
          dispatch(hydrateStore(createEmptyStoreData()));
          return;
        }

        const json = (await res.json()) as { ok?: boolean; user?: AuthUser };
        if (!json?.ok || !json.user) {
          setAuthUser(null);
          authUserRef.current = null;
          latestStoreRef.current = createEmptyStoreData();
          dispatch(hydrateStore(createEmptyStoreData()));
          return;
        }

        const verifiedUser = json.user;
        setAuthUser(verifiedUser);
        authUserRef.current = verifiedUser;

        // Hydrate user-scoped local cache first for fast render, then pull fresh from Supabase DB
        const cached = loadOrInitStore(
          createEmptyStoreData,
          undefined,
          getUserStorageKey(verifiedUser.id)
        );
        latestStoreRef.current = cached;
        dispatch(hydrateStore(cached));

        await pullFromDatabase(verifiedUser.id);
      } catch {
        if (!active) return;
        setAuthUser(null);
        authUserRef.current = null;
        latestStoreRef.current = createEmptyStoreData();
        dispatch(hydrateStore(createEmptyStoreData()));
      }
    }

    void bootstrapSession();
    return () => {
      active = false;
    };
  }, [pullFromDatabase]);

  // Periodic background poll + focus sync (only when logged in)
  useEffect(() => {
    if (typeof window === "undefined" || !authUser) {
      return;
    }
    const interval = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        pendingMutationCountRef.current === 0
      ) {
        void pullFromDatabase();
      }
    }, 6_000);

    const handleFocus = () => {
      if (pendingMutationCountRef.current === 0) {
        void pullFromDatabase();
      }
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [authUser, pullFromDatabase]);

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
        (m) =>
          m.userId === authUser.id ||
          normalizePhone(m.phone) === normalizedAuthPhone
      );
      if (matched) {
        return matched;
      }
    }
    return getCurrentTripMember(providerState.store, activeTripId);
  }, [authUser, activeMembers, providerState.store, activeTripId]);

  const isActiveTripOwner = useMemo(
    () => isUserTripOwner(activeTrip, activeMembers, authUser),
    [activeTrip, activeMembers, authUser]
  );

  const activeTripRole: TripMemberRole | null = useMemo(() => {
    if (!activeTrip || !authUser) return null;
    return isActiveTripOwner ? "owner" : "member";
  }, [activeTrip, authUser, isActiveTripOwner]);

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

  const activeTrends = useMemo(
    () =>
      (providerState.store.trends ?? [])
        .filter((trend) => trend.tripId === activeTripId)
        .sort((a, b) => {
          if (a.isDone !== b.isDone) {
            return a.isDone ? 1 : -1;
          }
          return String(b.createdAt ?? "").localeCompare(
            String(a.createdAt ?? "")
          );
        }),
    [providerState.store.trends, activeTripId]
  );

  // IMPORTANT: Authenticate ONLY sets session & loads THIS user's trips. NEVER auto-adds user to any trip!
  const authenticateUser = useCallback(
    (user: AuthUser) => {
      setAuthUser(user);
      authUserRef.current = user;
      latestStoreRef.current = createEmptyStoreData();
      dispatch(hydrateStore(createEmptyStoreData()));
      void pullFromDatabase(user.id);
    },
    [pullFromDatabase]
  );

  const logoutUser = useCallback(() => {
    setAuthUser(null);
    authUserRef.current = null;
    latestStoreRef.current = createEmptyStoreData();
    dispatch(hydrateStore(createEmptyStoreData()));
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      } catch {
        // ignore
      }
      void fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    }
  }, []);

  const setActiveTrip = useCallback((tripId: string) => {
    const next = pocketTripReducer(
      latestStoreRef.current,
      setActiveTripAction(tripId)
    );
    latestStoreRef.current = next;
    dispatch(setActiveTripAction(tripId));
    if (authUserRef.current?.id) {
      saveStore(next, undefined, getUserStorageKey(authUserRef.current.id));
    }
  }, []);

  const addTrip = useCallback(
    (input: NewTripInput): Trip => {
      const user = authUserRef.current;
      const trip = createTripRecord({
        ...input,
        ownerUserId: user?.id,
      });
      const ownerMember = createMemberRecord({
        tripId: trip.id,
        userId: user?.id,
        name: user?.name ?? "Trưởng nhóm",
        phone: user?.phone ?? "",
        role: "owner",
        isCurrentUser: true,
      });

      void sendAuthorizedMutation(
        { type: "CREATE_TRIP", trip, ownerMember },
        [
          addTripAction(trip),
          addMemberAction(ownerMember),
          setCurrentMemberAction(trip.id, ownerMember.id),
        ]
      );
      return trip;
    },
    [sendAuthorizedMutation]
  );

  const updateTrip = useCallback(
    (tripId: string, updates: UpdateTripInput) => {
      void sendAuthorizedMutation(
        { type: "UPDATE_TRIP", tripId, updates },
        [updateTripAction(tripId, updates)]
      );
    },
    [sendAuthorizedMutation]
  );

  const deleteTrip = useCallback(
    (tripId: string) => {
      void sendAuthorizedMutation(
        { type: "DELETE_TRIP", tripId },
        [deleteTripAction(tripId)]
      );
    },
    [sendAuthorizedMutation]
  );

  const inviteMemberByPhone = useCallback(
    async (phone: string): Promise<{ ok: boolean; error?: string }> => {
      if (!activeTripId) {
        return { ok: false, error: "Chưa chọn chuyến đi nào." };
      }
      return sendAuthorizedMutation({
        type: "INVITE_MEMBER",
        tripId: activeTripId,
        phone,
      });
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const removeMember = useCallback(
    (memberId: string) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "REMOVE_MEMBER", tripId: activeTripId, memberId },
        [removeMemberAction(memberId)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const leaveTrip = useCallback(
    async (tripId: string): Promise<boolean> => {
      const res = await sendAuthorizedMutation({
        type: "LEAVE_TRIP",
        tripId,
      });
      return res.ok;
    },
    [sendAuthorizedMutation]
  );

  const addItineraryItem = useCallback(
    (input: NewItineraryInput): ItineraryItem => {
      const item = createItineraryRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
      });
      void sendAuthorizedMutation(
        { type: "ADD_ITINERARY_ITEM", item },
        [addItineraryItemAction(item)]
      );
      return item;
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const updateItineraryItem = useCallback(
    (id: string, updates: UpdateItineraryInput) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "UPDATE_ITINERARY_ITEM", tripId: activeTripId, id, updates },
        [updateItineraryItemAction(id, updates)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const deleteItineraryItem = useCallback(
    (id: string) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "DELETE_ITINERARY_ITEM", tripId: activeTripId, id },
        [deleteItineraryItemAction(id)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const toggleItineraryDone = useCallback(
    (id: string) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "TOGGLE_ITINERARY_DONE", tripId: activeTripId, id },
        [toggleItineraryDoneAction(id)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const moveItineraryItem = useCallback(
    (id: string, direction: "up" | "down") => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "MOVE_ITINERARY_ITEM", tripId: activeTripId, id, direction },
        [moveItineraryItemAction(id, direction)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const addPlace = useCallback(
    (input: NewPlaceInput): PlaceItem => {
      const place = createPlaceRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
      });
      void sendAuthorizedMutation(
        { type: "ADD_PLACE", place },
        [addPlaceAction(place)]
      );
      return place;
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const updatePlace = useCallback(
    (id: string, updates: UpdatePlaceInput) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "UPDATE_PLACE", tripId: activeTripId, id, updates },
        [updatePlaceAction(id, updates)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const deletePlace = useCallback(
    (id: string) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "DELETE_PLACE", tripId: activeTripId, id },
        [deletePlaceAction(id)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const addExpense = useCallback(
    (input: NewExpenseInput): ExpenseItem => {
      const expense = createExpenseRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
        paidByMemberId: input.paidByMemberId ?? currentMember?.id,
        createdByUserId: authUserRef.current?.id,
      });
      void sendAuthorizedMutation(
        { type: "ADD_EXPENSE", expense },
        [addExpenseAction(expense)]
      );
      return expense;
    },
    [activeTripId, currentMember?.id, sendAuthorizedMutation]
  );

  const updateExpense = useCallback(
    (id: string, updates: UpdateExpenseInput) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "UPDATE_EXPENSE", tripId: activeTripId, id, updates },
        [updateExpenseAction(id, updates)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "DELETE_EXPENSE", tripId: activeTripId, id },
        [deleteExpenseAction(id)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const addTrend = useCallback(
    (input: NewTrendInput): TrendItem => {
      const trend = createTrendRecord({
        ...input,
        tripId: input.tripId ?? activeTripId,
        createdByUserId: authUserRef.current?.id,
      });
      void sendAuthorizedMutation(
        { type: "ADD_TREND", trend },
        [addTrendAction(trend)]
      );
      return trend;
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const updateTrend = useCallback(
    (id: string, updates: UpdateTrendInput) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "UPDATE_TREND", tripId: activeTripId, id, updates },
        [updateTrendAction(id, updates)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const deleteTrend = useCallback(
    (id: string) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "DELETE_TREND", tripId: activeTripId, id },
        [deleteTrendAction(id)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const toggleTrendDone = useCallback(
    (id: string) => {
      if (!activeTripId) return;
      void sendAuthorizedMutation(
        { type: "TOGGLE_TREND_DONE", tripId: activeTripId, id },
        [toggleTrendDoneAction(id)]
      );
    },
    [activeTripId, sendAuthorizedMutation]
  );

  const value = useMemo<PocketTripContextValue>(
    () => ({
      state: providerState.store,
      authUser,
      activeTrip,
      activeMembers,
      currentMember,
      isActiveTripOwner,
      activeTripRole,
      activeItinerary,
      activePlaces,
      activeExpenses,
      activeTrends,
      isHydrated: providerState.isHydrated,
      isSyncing,
      lastSyncedAt,
      authenticateUser,
      logoutUser,
      setActiveTrip,
      addTrip,
      updateTrip,
      deleteTrip,
      inviteMemberByPhone,
      removeMember,
      leaveTrip,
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
      addTrend,
      updateTrend,
      deleteTrend,
      toggleTrendDone,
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
      isActiveTripOwner,
      activeTripRole,
      activeItinerary,
      activePlaces,
      activeExpenses,
      activeTrends,
      authenticateUser,
      logoutUser,
      setActiveTrip,
      addTrip,
      updateTrip,
      deleteTrip,
      inviteMemberByPhone,
      removeMember,
      leaveTrip,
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
      addTrend,
      updateTrend,
      deleteTrend,
      toggleTrendDone,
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
