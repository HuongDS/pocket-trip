import { describe, expect, it } from "vitest";
import {
  exportStoreToJSON,
  exportTripExpensesToCSV,
  exportTripItineraryToCSV,
} from "@/lib/export";
import { createEmptyStoreData } from "@/lib/seed";
import {
  addExpenseAction,
  addItineraryItemAction,
  addMemberAction,
  addPlaceAction,
  addTrendAction,
  addTripAction,
  buildGoogleMapsUrl,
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
  getTripDays,
  getTripMembers,
  moveItineraryItemAction,
  pocketTripReducer,
  removeMemberAction,
  setCurrentMemberAction,
  toggleItineraryDoneAction,
  toggleTrendDoneAction,
  updateExpenseAction,
  updateItineraryItemAction,
  updatePlaceAction,
  updateTrendAction,
  updateTripAction,
} from "@/lib/store";

describe("Phase 4 Store CRUD, Group Members, Helpers & Export", () => {
  it("creates, updates, and deletes trips cleanly", () => {
    let state = createEmptyStoreData();
    const trip1 = createTripRecord({
      id: "trip-1",
      title: "Chuyến đi 1",
      destination: "Đà Lạt",
      startDate: "2026-12-10",
      endDate: "2026-12-13",
      totalBudget: 6_000_000,
    });
    state = pocketTripReducer(state, addTripAction(trip1));

    const updated = pocketTripReducer(
      state,
      updateTripAction(trip1.id, {
        title: "Đà Lạt Mùa Hoa Anh Đào",
        totalBudget: 8_000_000,
      })
    );
    expect(updated.trips[0].title).toBe("Đà Lạt Mùa Hoa Anh Đào");
    expect(updated.trips[0].totalBudget).toBe(8_000_000);

    const afterDelete = pocketTripReducer(
      updated,
      deleteTripAction(trip1.id)
    );
    expect(afterDelete.trips).toHaveLength(0);
    expect(afterDelete.activeTripId).toBe("");
  });

  it("handles group member invitations by phone, current member selection, and expense payer assignment", () => {
    let state = createEmptyStoreData();
    const trip = createTripRecord({
      id: "trip-grp",
      title: "Đà Lạt Nhóm Bạn",
      destination: "Đà Lạt",
      startDate: "2026-12-10",
      endDate: "2026-12-12",
      totalBudget: 5_000_000,
    });
    state = pocketTripReducer(state, addTripAction(trip));

    const memberA = createMemberRecord({
      tripId: trip.id,
      name: "Minh Anh",
      phone: "0912345678",
    });
    const memberB = createMemberRecord({
      tripId: trip.id,
      name: "  Ngọc Lan  ",
      phone: "0905 888 999",
    });
    expect(memberB.name).toBe("Ngọc Lan");
    expect(memberB.phone).toBe("0905888999");

    state = pocketTripReducer(state, addMemberAction(memberA));
    state = pocketTripReducer(state, addMemberAction(memberB));
    expect(getTripMembers(state, trip.id)).toHaveLength(2);

    state = pocketTripReducer(
      state,
      setCurrentMemberAction(trip.id, memberB.id)
    );
    const current = getCurrentTripMember(state, trip.id);
    expect(current?.id).toBe(memberB.id);

    const exp = createExpenseRecord({
      tripId: trip.id,
      amount: 250_000,
      category: "food",
      date: "2026-12-11",
      note: "Lẩu bò Ba Toa",
      paidByMemberId: current?.id,
    });
    expect(exp.paidByMemberId).toBe(memberB.id);

    state = pocketTripReducer(state, addExpenseAction(exp));
    expect(state.expenses[0].paidByMemberId).toBe(memberB.id);

    state = pocketTripReducer(
      state,
      updateExpenseAction(exp.id, { paidByMemberId: memberA.id })
    );
    expect(
      state.expenses.find((e) => e.id === exp.id)?.paidByMemberId
    ).toBe(memberA.id);

    state = pocketTripReducer(state, removeMemberAction(memberB.id));
    expect(
      getTripMembers(state, trip.id).some((m) => m.id === memberB.id)
    ).toBe(false);
    expect(getCurrentTripMember(state, trip.id)?.id).toBe(memberA.id);
  });

  it("handles itinerary CRUD, completion toggle, and reordering", () => {
    let state = createEmptyStoreData();
    const tripId = "trip-itin";
    state = pocketTripReducer(
      state,
      addTripAction(
        createTripRecord({
          id: tripId,
          title: "Trip",
          destination: "Đà Lạt",
          startDate: "2026-12-10",
          endDate: "2026-12-11",
          totalBudget: 3_000_000,
        })
      )
    );

    const item1 = createItineraryRecord({
      tripId,
      dayNumber: 1,
      date: "2026-12-10",
      startTime: "08:00",
      title: "Ăn sáng",
      order: 1,
    });
    const item2 = createItineraryRecord({
      tripId,
      dayNumber: 1,
      date: "2026-12-10",
      startTime: "21:00",
      title: "Dạo chợ đêm Đà Lạt",
      order: 2,
    });

    state = pocketTripReducer(state, addItineraryItemAction(item1));
    state = pocketTripReducer(state, addItineraryItemAction(item2));

    state = pocketTripReducer(state, toggleItineraryDoneAction(item2.id));
    expect(
      state.itineraryItems.find((i) => i.id === item2.id)?.isDone
    ).toBe(true);

    state = pocketTripReducer(
      state,
      updateItineraryItemAction(item2.id, {
        title: "Dạo chợ đêm & ăn bánh tráng nướng",
      })
    );
    expect(state.itineraryItems.find((i) => i.id === item2.id)?.title).toBe(
      "Dạo chợ đêm & ăn bánh tráng nướng"
    );

    state = pocketTripReducer(state, moveItineraryItemAction(item2.id, "up"));
    const day1Orders = state.itineraryItems
      .filter((i) => i.tripId === tripId && i.dayNumber === 1)
      .sort((a, b) => a.order - b.order);
    expect(day1Orders[0].id).toBe(item2.id);

    state = pocketTripReducer(state, deleteItineraryItemAction(item2.id));
    expect(state.itineraryItems.some((i) => i.id === item2.id)).toBe(false);
  });

  it("handles place CRUD, Google Maps URL generation, and auto-syncs booked/visited places to expenses", () => {
    let state = createEmptyStoreData();
    const tripId = "trip-place";

    const place = createPlaceRecord({
      tripId,
      name: "Quán Nướng Ngói Cu Đức",
      category: "food",
      status: "planned",
      dayNumber: 2,
      estimatedCost: 350_000,
    });

    state = pocketTripReducer(state, addPlaceAction(place));
    expect(state.places.some((p) => p.id === place.id)).toBe(true);
    // Day 2 place automatically appears in itinerary Day 2
    const syncedItin = state.itineraryItems.find(
      (i) => i.id === `itin-place-${place.id}`
    );
    expect(syncedItin).toBeDefined();
    expect(syncedItin?.dayNumber).toBe(2);
    expect(syncedItin?.placeId).toBe(place.id);
    // Planned place does not create an expense yet
    expect(state.expenses.some((e) => e.id === `exp-place-${place.id}`)).toBe(
      false
    );

    // Updating status to booked with paidByMemberId automatically syncs to expenses
    state = pocketTripReducer(
      state,
      updatePlaceAction(place.id, {
        status: "booked",
        dayNumber: 3,
        paidByMemberId: "mem-1",
        bookingCode: "CD-99",
      })
    );
    const updatedPlace = state.places.find((p) => p.id === place.id)!;
    expect(updatedPlace.status).toBe("booked");
    expect(updatedPlace.dayNumber).toBe(3);
    expect(updatedPlace.paidByMemberId).toBe("mem-1");
    expect(
      state.itineraryItems.find((i) => i.id === `itin-place-${place.id}`)
        ?.dayNumber
    ).toBe(3);

    const syncedExpense = state.expenses.find(
      (e) => e.id === `exp-place-${place.id}`
    );
    expect(syncedExpense).toBeDefined();
    expect(syncedExpense?.amountInBase).toBe(350_000);
    expect(syncedExpense?.dayNumber).toBe(3);
    expect(syncedExpense?.paidByMemberId).toBe("mem-1");
    expect(syncedExpense?.category).toBe("food");

    const generatedUrl = buildGoogleMapsUrl(updatedPlace, "Đà Lạt");
    expect(generatedUrl).toContain(
      "https://www.google.com/maps/search/?api=1&query="
    );
    expect(decodeURIComponent(generatedUrl)).toContain(
      "Quán Nướng Ngói Cu Đức"
    );

    // Deleting the place also removes its synced expense & itinerary item
    state = pocketTripReducer(state, deletePlaceAction(place.id));
    expect(state.places.some((p) => p.id === place.id)).toBe(false);
    expect(state.expenses.some((e) => e.id === `exp-place-${place.id}`)).toBe(
      false
    );
    expect(
      state.itineraryItems.some((i) => i.id === `itin-place-${place.id}`)
    ).toBe(false);
  });

  it("updates and deletes expenses and generates trip days and CSV/JSON exports with payer info", () => {
    let state = createEmptyStoreData();
    const trip = createTripRecord({
      id: "trip-exp",
      title: "Đà Lạt",
      destination: "Đà Lạt",
      startDate: "2026-12-10",
      endDate: "2026-12-13",
      totalBudget: 5_000_000,
    });
    state = pocketTripReducer(state, addTripAction(trip));

    const member = createMemberRecord({
      tripId: trip.id,
      name: "Hương",
      phone: "0901234567",
    });
    state = pocketTripReducer(state, addMemberAction(member));

    const place = createPlaceRecord({
      id: "p-1",
      tripId: trip.id,
      name: "Homestay Đồi Thông",
      category: "hotel",
      status: "planned",
    });
    state = pocketTripReducer(state, addPlaceAction(place));

    const itin = createItineraryRecord({
      tripId: trip.id,
      dayNumber: 1,
      date: "2026-12-10",
      startTime: "14:00",
      title: "Check-in",
      placeId: place.id,
    });
    state = pocketTripReducer(state, addItineraryItemAction(itin));

    const exp = createExpenseRecord({
      tripId: trip.id,
      amount: 1_800_000,
      category: "hotel",
      date: "2026-12-10",
      paidByMemberId: member.id,
    });
    state = pocketTripReducer(state, addExpenseAction(exp));

    state = pocketTripReducer(
      state,
      updateExpenseAction(exp.id, {
        amount: 2_100_000,
        note: "Đã thanh toán đủ 3 đêm",
      })
    );
    const updatedExp = state.expenses.find((e) => e.id === exp.id)!;
    expect(updatedExp.amount).toBe(2_100_000);

    const days = getTripDays(state.trips[0], state.itineraryItems);
    expect(days.map((d) => d.dayNumber)).toEqual([1, 2, 3, 4]);

    const jsonText = exportStoreToJSON(state);
    expect(JSON.parse(jsonText).schemaVersion).toBe(1);

    const tripMembers = getTripMembers(state, trip.id);
    const expCsv = exportTripExpensesToCSV(
      state.trips[0],
      state.expenses,
      tripMembers
    );
    expect(expCsv.startsWith("\uFEFF")).toBe(true);
    expect(expCsv).toContain("Người chi");
    expect(expCsv).toContain("0901234567");
    expect(expCsv).toContain("2100000");

    const itinCsv = exportTripItineraryToCSV(
      state.trips[0],
      state.itineraryItems,
      state.places
    );
    expect(itinCsv.startsWith("\uFEFF")).toBe(true);
    expect(itinCsv).toContain("Homestay Đồi Thông");

    state = pocketTripReducer(state, deleteExpenseAction(exp.id));
    expect(state.expenses.some((e) => e.id === exp.id)).toBe(false);
  });

  it("handles TikTok trend CRUD, completion toggle, and trip deletion cascade", () => {
    let state = createEmptyStoreData();
    const trip = createTripRecord({
      id: "trip-trend",
      title: "Đà Lạt 2026",
      destination: "Đà Lạt",
      startDate: "2026-12-10",
      endDate: "2026-12-12",
      totalBudget: 4_000_000,
    });
    state = pocketTripReducer(state, addTripAction(trip));

    const trend1 = createTrendRecord({
      tripId: trip.id,
      title: "  Biến hình săn mây Cầu Đất  ",
      tiktokUrl: "https://vt.tiktok.com/ZSY123456/",
      description: "Quay góc 0.5x lúc 6h sáng, mặc áo len trắng",
      dayNumber: 1,
    });
    expect(trend1.title).toBe("Biến hình săn mây Cầu Đất");
    expect(trend1.isDone).toBe(false);

    state = pocketTripReducer(state, addTrendAction(trend1));
    expect(state.trends).toHaveLength(1);

    state = pocketTripReducer(state, toggleTrendDoneAction(trend1.id));
    expect(state.trends?.[0].isDone).toBe(true);

    state = pocketTripReducer(
      state,
      updateTrendAction(trend1.id, {
        title: "Biến hình đồi chè Cầu Đất",
        dayNumber: 2,
        description: "Thêm cảnh cầm ly cà phê nóng",
      })
    );
    expect(state.trends?.[0].title).toBe("Biến hình đồi chè Cầu Đất");
    expect(state.trends?.[0].dayNumber).toBe(2);
    expect(state.trends?.[0].description).toBe("Thêm cảnh cầm ly cà phê nóng");

    const trend2 = createTrendRecord({
      tripId: trip.id,
      title: "Trend đi chợ đêm",
      tiktokUrl: "https://www.tiktok.com/@demo/video/123456",
    });
    state = pocketTripReducer(state, addTrendAction(trend2));
    expect(state.trends).toHaveLength(2);

    state = pocketTripReducer(state, deleteTrendAction(trend1.id));
    expect(state.trends).toHaveLength(1);
    expect(state.trends?.[0].id).toBe(trend2.id);

    // Deleting the trip cascades and deletes its trends
    state = pocketTripReducer(state, deleteTripAction(trip.id));
    expect(state.trends).toHaveLength(0);
  });
});
