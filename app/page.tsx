"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clapperboard,
  Clock,
  Crown,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  LogIn,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AuthGate } from "@/components/auth/auth-gate";
import { BottomNav, type AppTabKey } from "@/components/layout/bottom-nav";
import { MobileShell } from "@/components/layout/mobile-shell";
import { TopHeader } from "@/components/layout/top-header";
import { usePocketTrip } from "@/components/providers/pockettrip-provider";
import { AuthSheet } from "@/components/sheets/auth-sheet";
import { GroupMembersSheet } from "@/components/sheets/group-members-sheet";
import { ItineraryItemSheet } from "@/components/sheets/itinerary-item-sheet";
import { NewTripSheet } from "@/components/sheets/new-trip-sheet";
import { PlaceItemSheet } from "@/components/sheets/place-item-sheet";
import {
  EXPENSE_CATEGORIES,
  QuickExpenseSheet,
} from "@/components/sheets/quick-expense-sheet";
import {
  normalizeTikTokUrl,
  TrendItemSheet,
} from "@/components/sheets/trend-item-sheet";
import { TripSwitcherSheet } from "@/components/sheets/trip-switcher-sheet";
import { Progress } from "@/components/ui/progress";
import {
  calculateBudgetSummary,
  calculateCategoryBreakdown,
} from "@/lib/budget";
import {
  downloadTextFile,
  exportStoreToJSON,
  exportTripExpensesToCSV,
  exportTripItineraryToCSV,
} from "@/lib/export";
import {
  formatDateRangeVN,
  formatDateVN,
  formatTime24h,
  formatVND,
} from "@/lib/format";
import {
  buildGoogleMapsUrl,
  canUserEditExpense,
  getTripDays,
} from "@/lib/store";
import { cn } from "@/lib/utils";
import type {
  ExpenseCategory,
  ExpenseItem,
  ItineraryItem,
  PlaceCategory,
  PlaceItem,
  PlaceStatus,
  TrendItem,
  TripMember,
} from "@/types/pockettrip";

const PLACE_CATEGORY_LABELS: Record<PlaceCategory, string> = {
  hotel: "Khách sạn",
  food: "Quán ăn",
  cafe: "Cà phê",
  spot: "Tham quan",
};

const PLACE_STATUS_LABELS: Record<PlaceStatus, string> = {
  planned: "Dự phòng",
  booked: "Đã đặt",
  visited: "Đã ghé",
};

const NEXT_PLACE_STATUS: Record<PlaceStatus, PlaceStatus> = {
  planned: "booked",
  booked: "visited",
  visited: "planned",
};

const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  food: "Ăn uống",
  hotel: "Khách sạn",
  transport: "Di chuyển",
  ticket: "Vé / Tham quan",
  shopping: "Mua sắm",
  other: "Khác",
};

export default function HomePage() {
  const {
    state,
    authUser,
    activeTrip,
    activeMembers,
    currentMember,
    isActiveTripOwner,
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
    isHydrated,
    isSyncing,
    syncWithDatabase,
  } = usePocketTrip();

  const [activeTab, setActiveTab] = React.useState<AppTabKey>("overview");
  const [switcherOpen, setSwitcherOpen] = React.useState(false);
  const [groupSheetOpen, setGroupSheetOpen] = React.useState(false);
  const [authSheetOpen, setAuthSheetOpen] = React.useState(false);

  // Trip sheet state
  const [tripSheetOpen, setTripSheetOpen] = React.useState(false);
  const [editingTripMode, setEditingTripMode] = React.useState(false);

  // Quick expense sheet state
  const [quickExpenseOpen, setQuickExpenseOpen] = React.useState(false);
  const [editingExpense, setEditingExpense] =
    React.useState<ExpenseItem | null>(null);

  // Itinerary sheet & filter state
  const [selectedItineraryDay, setSelectedItineraryDay] = React.useState<
    number | "all"
  >("all");
  const [itinerarySheetOpen, setItinerarySheetOpen] = React.useState(false);
  const [editingItineraryItem, setEditingItineraryItem] =
    React.useState<ItineraryItem | null>(null);

  // Place sheet & filter state
  const [selectedPlaceCategory, setSelectedPlaceCategory] = React.useState<
    PlaceCategory | "all"
  >("all");
  const [selectedPlaceStatus, setSelectedPlaceStatus] = React.useState<
    PlaceStatus | "all"
  >("all");
  const [placeSheetOpen, setPlaceSheetOpen] = React.useState(false);
  const [editingPlace, setEditingPlace] = React.useState<PlaceItem | null>(
    null
  );

  // Expense filter state
  const [selectedExpenseCategory, setSelectedExpenseCategory] = React.useState<
    ExpenseCategory | "all"
  >("all");
  const [selectedExpenseDay, setSelectedExpenseDay] = React.useState<
    number | "all"
  >("all");
  const [selectedExpensePayer, setSelectedExpensePayer] = React.useState<
    string | "all"
  >("all");

  // Trend TikTok sheet & filter state
  const [trendFilter, setTrendFilter] = React.useState<
    "all" | "pending" | "done"
  >("all");
  const [trendSheetOpen, setTrendSheetOpen] = React.useState(false);
  const [editingTrend, setEditingTrend] = React.useState<TrendItem | null>(
    null
  );

  const tripDays = React.useMemo(
    () => getTripDays(activeTrip, activeItinerary),
    [activeTrip, activeItinerary]
  );

  const memberMap = React.useMemo(
    () => new Map<string, TripMember>(activeMembers.map((m) => [m.id, m])),
    [activeMembers]
  );

  const resolveExpensePayer = React.useCallback(
    (expense: ExpenseItem): { id: string; name: string; phone: string } => {
      if (expense.paidByMemberId && memberMap.has(expense.paidByMemberId)) {
        return memberMap.get(expense.paidByMemberId)!;
      }
      if (currentMember) {
        return currentMember;
      }
      if (authUser) {
        return {
          id: authUser.id,
          name: authUser.name,
          phone: authUser.phone,
        };
      }
      return {
        id: "unknown",
        name: "Chưa chọn người chi",
        phone: "",
      };
    },
    [memberMap, currentMember, authUser]
  );

  const spentByMember = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const m of activeMembers) {
      map.set(m.id, 0);
    }
    for (const exp of activeExpenses) {
      const payer = resolveExpensePayer(exp);
      map.set(payer.id, (map.get(payer.id) ?? 0) + exp.amountInBase);
    }
    return map;
  }, [activeMembers, activeExpenses, resolveExpensePayer]);

  const handleSelectTrip = React.useCallback(
    (tripId: string) => {
      setSelectedItineraryDay("all");
      setSelectedExpenseDay("all");
      setSelectedExpensePayer("all");
      setTrendFilter("all");
      setActiveTrip(tripId);
    },
    [setActiveTrip]
  );

  const budgetSummary = React.useMemo(() => {
    if (!activeTrip) {
      return {
        totalBudget: 0,
        totalSpent: 0,
        remainingBalance: 0,
        spentPercentage: 0,
        rawPercentage: 0,
        isOverBudget: false,
        isNearLimit: false,
      };
    }
    return calculateBudgetSummary(activeTrip, activeExpenses);
  }, [activeTrip, activeExpenses]);

  const categoryBreakdown = React.useMemo(
    () => calculateCategoryBreakdown(activeExpenses, activeTrip?.id),
    [activeExpenses, activeTrip?.id]
  );

  const placeMap = React.useMemo(
    () => new Map(activePlaces.map((p) => [p.id, p])),
    [activePlaces]
  );

  const filteredItinerary = React.useMemo(() => {
    if (selectedItineraryDay === "all") {
      return activeItinerary;
    }
    return activeItinerary.filter(
      (item) => item.dayNumber === selectedItineraryDay
    );
  }, [activeItinerary, selectedItineraryDay]);

  const filteredPlaces = React.useMemo(() => {
    return activePlaces.filter((place) => {
      if (
        selectedPlaceCategory !== "all" &&
        place.category !== selectedPlaceCategory
      ) {
        return false;
      }
      if (
        selectedPlaceStatus !== "all" &&
        place.status !== selectedPlaceStatus
      ) {
        return false;
      }
      return true;
    });
  }, [activePlaces, selectedPlaceCategory, selectedPlaceStatus]);

  const filteredExpenses = React.useMemo(() => {
    return activeExpenses.filter((expense) => {
      if (
        selectedExpenseCategory !== "all" &&
        expense.category !== selectedExpenseCategory
      ) {
        return false;
      }
      if (
        selectedExpenseDay !== "all" &&
        expense.dayNumber !== selectedExpenseDay
      ) {
        return false;
      }
      if (selectedExpensePayer !== "all") {
        const payer = resolveExpensePayer(expense);
        if (payer.id !== selectedExpensePayer) {
          return false;
        }
      }
      return true;
    });
  }, [
    activeExpenses,
    selectedExpenseCategory,
    selectedExpenseDay,
    selectedExpensePayer,
    resolveExpensePayer,
  ]);

  const filteredTrends = React.useMemo(() => {
    if (trendFilter === "pending") {
      return activeTrends.filter((trend) => !trend.isDone);
    }
    if (trendFilter === "done") {
      return activeTrends.filter((trend) => trend.isDone);
    }
    return activeTrends;
  }, [activeTrends, trendFilter]);

  const completedTrendsCount = React.useMemo(
    () => activeTrends.filter((trend) => trend.isDone).length,
    [activeTrends]
  );

  const safeDateRange = React.useMemo(() => {
    if (!activeTrip) return "Chưa chọn ngày";
    const formatted = formatDateRangeVN(
      activeTrip.startDate,
      activeTrip.endDate
    );
    return formatted && formatted !== "--/--/----"
      ? formatted
      : "Chưa chọn ngày";
  }, [activeTrip]);

  const handleOpenCreateTrip = () => {
    setEditingTripMode(false);
    setTripSheetOpen(true);
  };

  const handleOpenEditTrip = () => {
    if (!activeTrip) return;
    if (!isActiveTripOwner) {
      toast.info("Chỉ Trưởng nhóm mới có quyền chỉnh sửa chuyến đi.");
      return;
    }
    setEditingTripMode(true);
    setTripSheetOpen(true);
  };

  const handleOpenQuickAddExpense = () => {
    if (!activeTrip) {
      toast.info(
        "Bạn chưa tham gia chuyến đi nào. Hãy tạo chuyến đi mới trước."
      );
      return;
    }
    setEditingExpense(null);
    setQuickExpenseOpen(true);
  };

  const handleOpenEditExpense = (expense: ExpenseItem) => {
    if (!canUserEditExpense(expense, isActiveTripOwner, currentMember, authUser)) {
      toast.info(
        "Chỉ Trưởng nhóm hoặc người tạo / người chi khoản này mới được sửa."
      );
      return;
    }
    setEditingExpense(expense);
    setQuickExpenseOpen(true);
  };

  const handleOpenAddItinerary = () => {
    if (!activeTrip) {
      toast.info(
        "Bạn chưa tham gia chuyến đi nào. Hãy tạo chuyến đi mới trước."
      );
      return;
    }
    setEditingItineraryItem(null);
    setItinerarySheetOpen(true);
  };

  const handleOpenEditItinerary = (item: ItineraryItem) => {
    setEditingItineraryItem(item);
    setItinerarySheetOpen(true);
  };

  const handleOpenAddPlace = () => {
    if (!activeTrip) {
      toast.info(
        "Bạn chưa tham gia chuyến đi nào. Hãy tạo chuyến đi mới trước."
      );
      return;
    }
    setEditingPlace(null);
    setPlaceSheetOpen(true);
  };

  const handleOpenEditPlace = (place: PlaceItem) => {
    setEditingPlace(place);
    setPlaceSheetOpen(true);
  };

  const handleOpenAddTrend = () => {
    if (!activeTrip) {
      toast.info(
        "Bạn chưa tham gia chuyến đi nào. Hãy tạo chuyến đi mới trước."
      );
      return;
    }
    setEditingTrend(null);
    setTrendSheetOpen(true);
  };

  const handleOpenEditTrend = (trend: TrendItem) => {
    setEditingTrend(trend);
    setTrendSheetOpen(true);
  };

  if (!isHydrated) {
    return (
      <MobileShell>
        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <p className="text-sm font-medium text-muted-foreground">
            Đang kiểm tra phiên đăng nhập...
          </p>
        </main>
      </MobileShell>
    );
  }

  if (!authUser) {
    return <AuthGate onAuthenticated={authenticateUser} />;
  }

  return (
    <MobileShell>
      <TopHeader
        activeTrip={activeTrip}
        onOpenTripSwitcher={() => setSwitcherOpen(true)}
      />

      <main className="flex-1 space-y-4 px-4 pt-4 pb-44 tabular-nums">
        {activeTab === "overview" ? (
          !activeTrip ? (
            <section
              aria-labelledby="empty-trip-heading"
              className="space-y-4 rounded-2xl border border-border bg-card p-5 text-center shadow-xs"
            >
              <div className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
                <Users className="size-6" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="empty-trip-heading"
                  className="text-base font-bold text-foreground"
                >
                  Xin chào, {authUser.name}!
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Bạn chưa tham gia chuyến đi nào. Hãy tự tạo chuyến đi mới để
                  làm <strong className="text-foreground">Trưởng nhóm</strong>,
                  hoặc gửi số điện thoại của bạn cho Trưởng nhóm để được mời vào
                  nhóm.
                </p>
              </div>
              <div className="rounded-xl bg-secondary/70 px-3 py-2.5 text-xs tabular-nums">
                <span className="text-muted-foreground">Số điện thoại của bạn: </span>
                <strong className="font-semibold text-foreground">
                  {authUser.phone}
                </strong>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleOpenCreateTrip}
                  className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  <span>Tạo chuyến đi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAuthSheetOpen(true)}
                  className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <LogIn className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>Tài khoản</span>
                </button>
              </div>
            </section>
          ) : (
          <>
            <section
              aria-labelledby="budget-hero-heading"
              className="rounded-2xl border border-border bg-card p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="budget-hero-heading"
                    className="text-xs font-semibold text-muted-foreground"
                  >
                    Số dư còn lại
                  </h2>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-foreground tabular-nums">
                    {formatVND(budgetSummary.remainingBalance)}
                  </p>
                </div>
                <span
                  className={
                    budgetSummary.isOverBudget
                      ? "shrink-0 rounded-lg bg-destructive px-2.5 py-1 text-xs font-semibold text-destructive-foreground tabular-nums"
                      : "shrink-0 rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground tabular-nums"
                  }
                >
                  {budgetSummary.isOverBudget
                    ? "Vượt ngân sách"
                    : `Đã dùng ${budgetSummary.spentPercentage}%`}
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                <Progress
                  value={budgetSummary.spentPercentage}
                  aria-label="Tiến độ chi tiêu ngân sách"
                />
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="rounded-xl bg-secondary/70 p-2.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      Tổng đã chi
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                      {formatVND(budgetSummary.totalSpent)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-secondary/70 p-2.5 text-right">
                    <p className="text-xs font-medium text-muted-foreground">
                      Tổng ngân sách
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                      {formatVND(budgetSummary.totalBudget)}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section
              aria-labelledby="trip-group-heading"
              className="rounded-2xl border border-border bg-card p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2
                    id="trip-group-heading"
                    className="flex items-center gap-1.5 text-sm font-semibold text-foreground"
                  >
                    <Users
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>Nhóm chuyến đi ({activeMembers.length})</span>
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums">
                    Vai trò của bạn:{" "}
                    <strong className="text-foreground">
                      {isActiveTripOwner ? "Trưởng nhóm" : "Thành viên"}
                    </strong>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAuthSheetOpen(true)}
                    className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-xl border border-border bg-secondary px-2.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <LogIn
                      className="size-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>Tài khoản</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupSheetOpen(true)}
                    className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {isActiveTripOwner ? (
                      <>
                        <UserPlus
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Mời SĐT</span>
                      </>
                    ) : (
                      <>
                        <Users
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Xem nhóm</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {activeMembers.map((member) => {
                  const isMe = member.id === currentMember?.id;
                  const isMemberOwner = member.role === "owner";
                  const memberSpent = spentByMember.get(member.id) ?? 0;
                  return (
                    <div
                      key={member.id}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs tabular-nums",
                        isMe
                          ? "border-primary/40 bg-accent/60 text-foreground"
                          : "border-border bg-secondary/40 text-foreground"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-semibold text-foreground">
                            {member.name}
                          </span>
                          {isMemberOwner ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                              <Crown className="size-2.5" aria-hidden="true" />
                              <span>Trưởng nhóm</span>
                            </span>
                          ) : null}
                          {isMe ? (
                            <span className="shrink-0 rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                              Bạn
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1 text-muted-foreground tabular-nums">
                          <Phone
                            className="size-3 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span className="tabular-nums">{member.phone}</span>
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold text-foreground tabular-nums">
                        Đã chi: {formatVND(memberSpent)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section
              aria-labelledby="trip-overview-summary"
              className="rounded-2xl border border-border bg-card p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2
                    id="trip-overview-summary"
                    className="text-sm font-semibold text-foreground"
                  >
                    Tóm tắt chuyến đi
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                    {safeDateRange}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleOpenCreateTrip}
                    className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Tạo mới</span>
                  </button>
                  {isActiveTripOwner ? (
                    <button
                      type="button"
                      onClick={handleOpenEditTrip}
                      aria-label="Chỉnh sửa chuyến đi"
                      className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Pencil
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Sửa</span>
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                <div className="rounded-xl border border-border bg-secondary/40 p-2">
                  <p className="text-base font-bold text-foreground tabular-nums">
                    {activeItinerary.length}
                  </p>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Hoạt động
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-secondary/40 p-2">
                  <p className="text-base font-bold text-foreground tabular-nums">
                    {activePlaces.length}
                  </p>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Địa điểm
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-secondary/40 p-2">
                  <p className="text-base font-bold text-foreground tabular-nums">
                    {activeExpenses.length}
                  </p>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Khoản chi
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-secondary/40 p-2">
                  <p className="text-base font-bold text-foreground tabular-nums">
                    {activeTrends.length}
                  </p>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Trend
                  </p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenQuickAddExpense}
                  className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  <span>Nhập khoản chi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("itinerary")}
                  className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <CalendarDays
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Xem lịch trình</span>
                </button>
              </div>
            </section>

            <section
              aria-labelledby="trip-trends-heading"
              className="rounded-2xl border border-border bg-card p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2
                    id="trip-trends-heading"
                    className="flex items-center gap-1.5 text-sm font-semibold text-foreground"
                  >
                    <Clapperboard
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>Trend TikTok cần quay</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {activeTrends.length > 0
                      ? `Đã quay ${completedTrendsCount}/${activeTrends.length} trend`
                      : "Lưu link clip TikTok & mô tả để không bỏ sót"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddTrend}
                  className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Thêm Trend</span>
                </button>
              </div>

              {activeTrends.length > 0 ? (
                <div
                  role="tablist"
                  aria-label="Lọc trạng thái trend TikTok"
                  className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-secondary/70 p-1"
                >
                  {(
                    [
                      { key: "all", label: `Tất cả (${activeTrends.length})` },
                      {
                        key: "pending",
                        label: `Chưa quay (${activeTrends.length - completedTrendsCount})`,
                      },
                      {
                        key: "done",
                        label: `Đã quay (${completedTrendsCount})`,
                      },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      role="tab"
                      aria-selected={trendFilter === option.key}
                      onClick={() => setTrendFilter(option.key)}
                      className={cn(
                        "min-h-[36px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors tabular-nums",
                        trendFilter === option.key
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : null}

              {filteredTrends.length === 0 ? (
                <div className="mt-3 rounded-xl border border-dashed border-border bg-secondary/30 p-4 text-center">
                  <p className="text-xs font-medium text-muted-foreground">
                    {activeTrends.length === 0
                      ? "Chưa có trend nào được lưu. Bấm “Thêm Trend” để lưu link TikTok và ghi chú cách quay!"
                      : "Không có trend nào trong mục này."}
                  </p>
                </div>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {filteredTrends.map((trend) => {
                    const href = normalizeTikTokUrl(trend.tiktokUrl);
                    return (
                      <article
                        key={trend.id}
                        className={cn(
                          "rounded-xl border p-3 transition-colors",
                          trend.isDone
                            ? "border-border bg-secondary/35 opacity-80"
                            : "border-border bg-background"
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => toggleTrendDone(trend.id)}
                            aria-label={
                              trend.isDone
                                ? `Đánh dấu chưa quay: ${trend.title}`
                                : `Đánh dấu đã quay: ${trend.title}`
                            }
                            className="touch-target -ml-1.5 -mt-1 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            {trend.isDone ? (
                              <CheckCircle2
                                className="size-5 text-primary"
                                aria-hidden="true"
                              />
                            ) : (
                              <Circle
                                className="size-5 text-muted-foreground"
                                aria-hidden="true"
                              />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3
                                className={cn(
                                  "text-sm font-semibold leading-snug text-foreground",
                                  trend.isDone &&
                                    "text-muted-foreground line-through"
                                )}
                              >
                                {trend.title}
                              </h3>
                              {trend.dayNumber ? (
                                <span className="shrink-0 rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-accent-foreground tabular-nums">
                                  Ngày {trend.dayNumber}
                                </span>
                              ) : null}
                            </div>

                            {trend.description ? (
                              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                                {trend.description}
                              </p>
                            ) : null}

                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="touch-target inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              >
                                <ExternalLink
                                  className="size-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>Mở clip TikTok</span>
                              </a>

                              <button
                                type="button"
                                onClick={() => handleOpenEditTrend(trend)}
                                className="touch-target inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-border bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                              >
                                <Pencil
                                  className="size-3 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>Sửa</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
          )
        ) : null}

        {activeTab === "itinerary" ? (
          <section
            aria-labelledby="itinerary-tab-heading"
            className="space-y-3"
          >
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h1
                    id="itinerary-tab-heading"
                    className="text-base font-semibold text-foreground"
                  >
                    Lịch trình theo ngày
                  </h1>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {activeItinerary.length} hoạt động trong chuyến đi
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddItinerary}
                  className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  <span>Thêm</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedItineraryDay("all")}
                  className={cn(
                    "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                    selectedItineraryDay === "all"
                      ? "border-primary bg-accent text-accent-foreground"
                      : "border-border bg-secondary/60 text-foreground hover:bg-secondary"
                  )}
                >
                  Tất cả
                </button>
                {tripDays.map((day) => {
                  const active = selectedItineraryDay === day.dayNumber;
                  return (
                    <button
                      key={day.dayNumber}
                      type="button"
                      onClick={() => setSelectedItineraryDay(day.dayNumber)}
                      className={cn(
                        "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "border-primary bg-accent text-accent-foreground"
                          : "border-border bg-secondary/60 text-foreground hover:bg-secondary"
                      )}
                    >
                      Ngày {day.dayNumber}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredItinerary.length === 0 ? (
              <div className="rounded-2xl border border-border bg-card p-6 text-center">
                <p className="text-sm font-semibold text-foreground">
                  Chưa có hoạt động nào trong lịch trình
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Nhấn nút Thêm để tạo mốc thời gian và hoạt động mới.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredItinerary.map((item) => {
                  const formattedDate = formatDateVN(item.date);
                  const safeDate =
                    formattedDate !== "--/--/----" ? formattedDate : "";
                  const linkedPlace = item.placeId
                    ? placeMap.get(item.placeId)
                    : undefined;

                  return (
                    <article
                      key={item.id}
                      className="rounded-xl border border-border bg-card p-3.5 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-primary tabular-nums">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Clock
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="tabular-nums">
                            Ngày {item.dayNumber} ·{" "}
                            {formatTime24h(item.startTime)}
                          </span>
                        </span>
                        {safeDate ? (
                          <span className="text-muted-foreground tabular-nums">
                            {safeDate}
                          </span>
                        ) : null}
                      </div>

                      <h2
                        className={cn(
                          "mt-1.5 text-sm font-semibold text-foreground",
                          item.isDone && "line-through"
                        )}
                      >
                        {item.title}
                      </h2>

                      {item.notes ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.notes}
                        </p>
                      ) : null}

                      {linkedPlace ? (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-secondary/70 px-2.5 py-1.5 text-xs">
                          <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium text-foreground">
                            <MapPin
                              className="size-3.5 shrink-0 text-primary"
                              aria-hidden="true"
                            />
                            <span className="truncate">{linkedPlace.name}</span>
                          </span>
                          <a
                            href={buildGoogleMapsUrl(
                              linkedPlace,
                              activeTrip?.destination
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Chỉ đường Google Maps tới ${linkedPlace.name}`}
                            className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            <span>Bản đồ</span>
                            <ExternalLink
                              className="size-3 shrink-0"
                              aria-hidden="true"
                            />
                          </a>
                        </div>
                      ) : null}

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                        <button
                          type="button"
                          onClick={() => toggleItineraryDone(item.id)}
                          aria-label={
                            item.isDone
                              ? `Đánh dấu chưa xong: ${item.title}`
                              : `Đánh dấu hoàn thành: ${item.title}`
                          }
                          className={cn(
                            "touch-target inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                            item.isDone
                              ? "border-primary bg-accent text-accent-foreground"
                              : "border-border bg-secondary text-foreground hover:bg-muted"
                          )}
                        >
                          {item.isDone ? (
                            <CheckCircle2
                              className="size-4 shrink-0 text-primary"
                              aria-hidden="true"
                            />
                          ) : (
                            <Circle
                              className="size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {item.isDone ? "Đã hoàn thành" : "Sắp diễn ra"}
                          </span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveItineraryItem(item.id, "up")}
                            aria-label={`Chuyển lên: ${item.title}`}
                            className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-secondary text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            <ArrowUp className="size-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItineraryItem(item.id, "down")}
                            aria-label={`Chuyển xuống: ${item.title}`}
                            className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-secondary text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            <ArrowDown className="size-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditItinerary(item)}
                            aria-label={`Chỉnh sửa: ${item.title}`}
                            className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-secondary px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {activeTab === "places" ? (
          <section aria-labelledby="places-tab-heading" className="space-y-3">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h1
                    id="places-tab-heading"
                    className="text-base font-semibold text-foreground"
                  >
                    Danh sách Địa điểm
                  </h1>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {activePlaces.length} địa điểm đã lưu
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddPlace}
                  className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  <span>Thêm</span>
                </button>
              </div>

              <div className="mt-3 space-y-3 border-t border-border pt-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Phân loại địa điểm
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { key: "all", label: "Tất cả" },
                        { key: "hotel", label: "Khách sạn" },
                        { key: "food", label: "Quán ăn" },
                        { key: "cafe", label: "Cà phê" },
                        { key: "spot", label: "Tham quan" },
                      ] as const
                    ).map((cat) => {
                      const active = selectedPlaceCategory === cat.key;
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => setSelectedPlaceCategory(cat.key)}
                          className={cn(
                            "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                            active
                              ? "border-primary bg-accent text-accent-foreground"
                              : "border-border bg-secondary/60 text-foreground hover:bg-secondary"
                          )}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Trạng thái địa điểm
                  </p>
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-secondary p-1">
                    {(
                      [
                        { key: "all", label: "Tất cả" },
                        { key: "planned", label: "Dự phòng" },
                        { key: "booked", label: "Đã đặt" },
                        { key: "visited", label: "Đã ghé" },
                      ] as const
                    ).map((st) => {
                      const active = selectedPlaceStatus === st.key;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => setSelectedPlaceStatus(st.key)}
                          className={cn(
                            "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg px-1.5 py-1.5 text-center text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                            active
                              ? "bg-background text-primary shadow-2xs"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <span className="truncate">{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {filteredPlaces.length === 0 ? (
              <div className="rounded-2xl border border-border bg-card p-6 text-center">
                <p className="text-sm font-semibold text-foreground">
                  Chưa có địa điểm nào phù hợp
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Nhấn nút Thêm để lưu khách sạn, quán ăn hoặc điểm tham quan.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredPlaces.map((place) => {
                  const mapsHref = buildGoogleMapsUrl(
                    place,
                    activeTrip?.destination
                  );
                  const isPaidPlace =
                    place.status === "booked" || place.status === "visited";
                  const placePayer = place.paidByMemberId
                    ? memberMap.get(place.paidByMemberId)
                    : currentMember;

                  return (
                    <article
                      key={place.id}
                      className="rounded-xl border border-border bg-card p-3.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h2 className="text-sm font-semibold text-foreground">
                            {place.name}
                          </h2>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <MapPin
                                className="size-3.5 shrink-0 text-primary"
                                aria-hidden="true"
                              />
                              <span>{PLACE_CATEGORY_LABELS[place.category]}</span>
                            </span>
                            {place.dayNumber ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground tabular-nums">
                                <CalendarDays
                                  className="size-3 shrink-0 text-primary"
                                  aria-hidden="true"
                                />
                                <span>Ngày {place.dayNumber}</span>
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const nextStatus = NEXT_PLACE_STATUS[place.status];
                            const nextIsPaid =
                              nextStatus === "booked" ||
                              nextStatus === "visited";
                            updatePlace(place.id, {
                              status: nextStatus,
                              ...(nextIsPaid && !place.paidByMemberId
                                ? { paidByMemberId: currentMember?.id ?? "" }
                                : {}),
                            });
                            toast.success(
                              `Đã chuyển "${place.name}" sang ${PLACE_STATUS_LABELS[nextStatus]}.`
                            );
                          }}
                          aria-label={`Đổi trạng thái ${place.name}: hiện tại ${PLACE_STATUS_LABELS[place.status]}`}
                          className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          {PLACE_STATUS_LABELS[place.status]}
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground tabular-nums">
                        {typeof place.estimatedCost === "number" ? (
                          <span className="font-semibold tabular-nums">
                            {isPaidPlace ? "Đã chi" : "Dự kiến"}:{" "}
                            {formatVND(place.estimatedCost)}
                          </span>
                        ) : null}
                        {place.bookingCode ? (
                          <span className="rounded-md bg-secondary px-2 py-0.5 font-medium tabular-nums">
                            Mã: {place.bookingCode}
                          </span>
                        ) : null}
                      </div>

                      {isPaidPlace && placePayer ? (
                        <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
                          <UserCheck
                            className="size-3 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span className="tabular-nums">
                            Người chi: {placePayer.name}
                            {placePayer.phone ? ` (${placePayer.phone})` : ""}
                          </span>
                        </p>
                      ) : null}

                      {place.notes ? (
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {place.notes}
                        </p>
                      ) : null}

                      <div className="mt-3 flex items-center gap-2 border-t border-border pt-2.5">
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Mở Google Maps cho ${place.name}`}
                          className="touch-target inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <MapPin
                            className="size-3.5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>Mở Google Maps</span>
                          <ExternalLink
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                        </a>

                        <button
                          type="button"
                          onClick={() => handleOpenEditPlace(place)}
                          aria-label={`Chỉnh sửa ${place.name}`}
                          className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          <span>Sửa</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {activeTab === "expenses" ? (
          <section aria-labelledby="expenses-tab-heading" className="space-y-3">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h1
                    id="expenses-tab-heading"
                    className="text-base font-semibold text-foreground"
                  >
                    Sổ chi tiêu
                  </h1>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    Số dư còn lại: {formatVND(budgetSummary.remainingBalance)}
                  </p>
                </div>
                <span className="rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground tabular-nums">
                  {formatVND(budgetSummary.totalSpent)}
                </span>
              </div>

              <div className="mt-3 space-y-2 border-t border-border pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground">
                    Người chi trong nhóm ({activeMembers.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => setGroupSheetOpen(true)}
                    className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-border bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {isActiveTripOwner ? (
                      <>
                        <UserPlus
                          className="size-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Mời SĐT</span>
                      </>
                    ) : (
                      <>
                        <Users
                          className="size-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>Xem nhóm</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedExpensePayer("all")}
                    className={cn(
                      "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      selectedExpensePayer === "all"
                        ? "border-primary bg-accent text-accent-foreground"
                        : "border-border bg-secondary/60 text-foreground hover:bg-secondary"
                    )}
                  >
                    Tất cả người chi
                  </button>
                  {activeMembers.map((member) => {
                    const active = selectedExpensePayer === member.id;
                    const memberSpent = spentByMember.get(member.id) ?? 0;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setSelectedExpensePayer(member.id)}
                        className={cn(
                          "touch-target inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          active
                            ? "border-primary bg-accent text-accent-foreground"
                            : "border-border bg-secondary/60 text-foreground hover:bg-secondary"
                        )}
                      >
                        <span>{member.name}</span>
                        <span className="text-muted-foreground tabular-nums">
                          ({formatVND(memberSpent)})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-border pt-3">
                <p className="text-xs font-semibold text-foreground">
                  Cơ cấu chi tiêu theo danh mục
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {EXPENSE_CATEGORIES.map((cat) => {
                    const catSpent = categoryBreakdown[cat.key] ?? 0;
                    const pct =
                      budgetSummary.totalSpent > 0
                        ? Math.round(
                            (catSpent / budgetSummary.totalSpent) * 100
                          )
                        : 0;
                    return (
                      <div
                        key={cat.key}
                        className="rounded-xl border border-border bg-secondary/40 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-1 text-xs">
                          <span className="truncate font-medium text-muted-foreground">
                            {cat.label}
                          </span>
                          <span className="shrink-0 font-semibold text-foreground tabular-nums">
                            {pct}%
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-bold text-foreground tabular-nums">
                          {formatVND(catSpent)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedExpenseCategory("all")}
                  className={cn(
                    "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    selectedExpenseCategory === "all"
                      ? "border-primary bg-accent text-accent-foreground"
                      : "border-border bg-secondary/60 text-foreground hover:bg-secondary"
                  )}
                >
                  Tất cả
                </button>
                {EXPENSE_CATEGORIES.map((cat) => {
                  const active = selectedExpenseCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setSelectedExpenseCategory(cat.key)}
                      className={cn(
                        "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        active
                          ? "border-primary bg-accent text-accent-foreground"
                          : "border-border bg-secondary/60 text-foreground hover:bg-secondary"
                      )}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredExpenses.length === 0 ? (
              <div className="rounded-2xl border border-border bg-card p-6 text-center">
                <p className="text-sm font-semibold text-foreground">
                  Chưa có khoản chi tiêu nào
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Nhấn nút + Chi tiêu để ghi khoản chi mới trong dưới 5 giây.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredExpenses.map((expense) => {
                  const formattedDate = formatDateVN(expense.date);
                  const safeDate =
                    formattedDate !== "--/--/----" ? formattedDate : "";
                  const payer = resolveExpensePayer(expense);
                  return (
                    <article
                      key={expense.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-2xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <ReceiptText
                            className="size-3.5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <h2 className="truncate text-sm font-semibold text-foreground">
                            {expense.note ||
                              EXPENSE_CATEGORY_LABELS[expense.category]}
                          </h2>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          {EXPENSE_CATEGORY_LABELS[expense.category]}
                          {safeDate ? ` · ${safeDate}` : ""}
                        </p>
                        <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
                          <UserCheck
                            className="size-3 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span className="tabular-nums">
                            Người chi: {payer.name}
                            {payer.phone ? ` (${payer.phone})` : ""}
                          </span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <p className="text-sm font-bold text-foreground tabular-nums">
                          {formatVND(expense.amountInBase)}
                        </p>
                        {canUserEditExpense(
                          expense,
                          isActiveTripOwner,
                          currentMember,
                          authUser
                        ) ? (
                          <button
                            type="button"
                            onClick={() => handleOpenEditExpense(expense)}
                            aria-label={`Chỉnh sửa khoản chi ${expense.note || EXPENSE_CATEGORY_LABELS[expense.category]}`}
                            className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-secondary text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {activeTab === "settings" ? (
          <section aria-labelledby="settings-tab-heading" className="space-y-3">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <h1
                  id="settings-tab-heading"
                  className="text-base font-semibold text-foreground"
                >
                  Cài đặt & Sao lưu dữ liệu
                </h1>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Dữ liệu được lưu trữ cục bộ bền vững và hỗ trợ xuất/nhập file
                JSON hoặc bảng tính CSV.
              </p>

              <div className="mt-3 rounded-xl bg-secondary/70 p-3 text-xs text-foreground">
                <div className="flex items-center justify-between py-1">
                  <span className="font-medium text-muted-foreground">
                    Đơn vị tiền tệ mặc định
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    VND (₫)
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="font-medium text-muted-foreground">
                    Số chuyến đi đã lưu
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {state.trips.length} chuyến đi
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="font-medium text-muted-foreground">
                    Thành viên nhóm hiện tại
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {activeMembers.length} thành viên
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setAuthSheetOpen(true)}
                  className="touch-target inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <LogIn
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>
                    {authUser
                      ? `Tài khoản: ${authUser.name} (${authUser.phone})`
                      : "Đăng nhập / Tạo tài khoản (theo SĐT)"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const ok = await syncWithDatabase();
                    if (ok) {
                      toast.success(
                        "Đã đồng bộ dữ liệu mới nhất từ Supabase PostgreSQL."
                      );
                    } else {
                      toast.error(
                        "Không thể kết nối tới cơ sở dữ liệu, đang dùng dữ liệu cục bộ."
                      );
                    }
                  }}
                  className="touch-target inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-primary bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <RotateCcw
                    className={cn(
                      "size-4 shrink-0 text-primary",
                      isSyncing && "animate-spin"
                    )}
                    aria-hidden="true"
                  />
                  <span>
                    {isSyncing
                      ? "Đang đồng bộ Supabase DB..."
                      : "Đồng bộ ngay với Supabase DB"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const json = exportStoreToJSON(state);
                    downloadTextFile(
                      "pockettrip-backup.json",
                      json,
                      "application/json;charset=utf-8"
                    );
                    toast.success("Đã xuất file sao lưu JSON.");
                  }}
                  className="touch-target inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Download className="size-4 shrink-0" aria-hidden="true" />
                  <span>Xuất toàn bộ dữ liệu (.JSON)</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!activeTrip) return;
                      const csv = exportTripExpensesToCSV(
                        activeTrip,
                        activeExpenses,
                        activeMembers
                      );
                      downloadTextFile(
                        `pockettrip-chitieu-${activeTrip.id}.csv`,
                        csv,
                        "text/csv;charset=utf-8"
                      );
                      toast.success("Đã xuất bảng chi tiêu CSV.");
                    }}
                    className="touch-target inline-flex min-h-[48px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <FileSpreadsheet
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>Xuất Chi tiêu (.CSV)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!activeTrip) return;
                      const csv = exportTripItineraryToCSV(
                        activeTrip,
                        activeItinerary,
                        activePlaces
                      );
                      downloadTextFile(
                        `pockettrip-lichtrinh-${activeTrip.id}.csv`,
                        csv,
                        "text/csv;charset=utf-8"
                      );
                      toast.success("Đã xuất lịch trình CSV.");
                    }}
                    className="touch-target inline-flex min-h-[48px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <FileText
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>Xuất Lịch trình (.CSV)</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : null}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenQuickAdd={handleOpenQuickAddExpense}
      />

      <TripSwitcherSheet
        open={switcherOpen}
        onOpenChange={setSwitcherOpen}
        trips={state.trips}
        activeTripId={activeTrip?.id ?? state.activeTripId}
        onSelectTrip={handleSelectTrip}
        onOpenNewTrip={handleOpenCreateTrip}
      />

      <AuthSheet
        open={authSheetOpen}
        onOpenChange={setAuthSheetOpen}
        authUser={authUser}
        onAuthenticated={authenticateUser}
        onLogout={logoutUser}
      />

      <GroupMembersSheet
        open={groupSheetOpen}
        onOpenChange={setGroupSheetOpen}
        members={activeMembers}
        currentMemberId={currentMember?.id ?? ""}
        isOwner={isActiveTripOwner}
        expenses={activeExpenses}
        onInviteByPhone={inviteMemberByPhone}
        onRemoveMember={removeMember}
        onLeaveTrip={
          activeTrip && !isActiveTripOwner
            ? () => leaveTrip(activeTrip.id)
            : undefined
        }
      />

      <NewTripSheet
        open={tripSheetOpen}
        onOpenChange={setTripSheetOpen}
        editingTrip={editingTripMode ? activeTrip : null}
        canDelete={isActiveTripOwner && state.trips.length > 0}
        onCreateTrip={addTrip}
        onUpdateTrip={updateTrip}
        onDeleteTrip={deleteTrip}
      />

      <QuickExpenseSheet
        open={quickExpenseOpen}
        onOpenChange={setQuickExpenseOpen}
        editingExpense={editingExpense}
        tripDays={tripDays}
        members={activeMembers}
        defaultPayerId={currentMember?.id ?? ""}
        defaultDate={
          activeTrip?.startDate ?? new Date().toISOString().slice(0, 10)
        }
        onAddExpense={addExpense}
        onUpdateExpense={updateExpense}
        onDeleteExpense={deleteExpense}
      />

      <ItineraryItemSheet
        open={itinerarySheetOpen}
        onOpenChange={setItinerarySheetOpen}
        editingItem={editingItineraryItem}
        defaultDayNumber={
          typeof selectedItineraryDay === "number" ? selectedItineraryDay : 1
        }
        tripDays={tripDays}
        places={activePlaces}
        onAdd={addItineraryItem}
        onUpdate={updateItineraryItem}
        onDelete={deleteItineraryItem}
      />

      <PlaceItemSheet
        open={placeSheetOpen}
        onOpenChange={setPlaceSheetOpen}
        editingPlace={editingPlace}
        tripDays={tripDays}
        members={activeMembers}
        defaultPayerId={currentMember?.id ?? ""}
        onAdd={addPlace}
        onUpdate={updatePlace}
        onDelete={deletePlace}
      />

      <TrendItemSheet
        open={trendSheetOpen}
        onOpenChange={setTrendSheetOpen}
        editingTrend={editingTrend}
        tripDays={tripDays}
        onAdd={addTrend}
        onUpdate={updateTrend}
        onDelete={deleteTrend}
      />
    </MobileShell>
  );
}
