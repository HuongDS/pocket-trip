import { describe, expect, it } from "vitest";
import {
  exportStoreToJSON,
  exportTripExpensesToCSV,
  exportTripItineraryToCSV,
} from "@/lib/export";
import { createSeedData } from "@/lib/seed";
import {
  addExpenseAction,
  addItineraryItemAction,
  addMemberAction,
  addPlaceAction,
  buildGoogleMapsUrl,
  createExpenseRecord,
  createItineraryRecord,
  createMemberRecord,
  createPlaceRecord,
  deleteExpenseAction,
  deleteItineraryItemAction,
  deletePlaceAction,
  deleteTripAction,
  getCurrentTripMember,
  getTripDays,
  getTripMembers,
  moveItineraryItemAction,
  pocketTripReducer,
  removeMemberAction,
  setCurrentMemberAction,
  toggleItineraryDoneAction,
  updateExpenseAction,
  updateItineraryItemAction,
  updatePlaceAction,
  updateTripAction,
} from "@/lib/store";

describe("Phase 4 Store CRUD, Group Members, Helpers & Export", () => {
  it("updates and deletes trips safely while keeping at least one trip", () => {
    const seed = createSeedData();
    const firstId = seed.trips[0].id;
    const secondId = seed.trips[1].id;

    const updated = pocketTripReducer(
      seed,
      updateTripAction(firstId, {
        title: "Đà Lạt Mùa Hoa Anh Đào",
        totalBudget: 8_000_000,
      })
    );
    expect(updated.trips[0].title).toBe("Đà Lạt Mùa Hoa Anh Đào");
    expect(updated.trips[0].totalBudget).toBe(8_000_000);

    const afterDeleteFirst = pocketTripReducer(
      updated,
      deleteTripAction(firstId)
    );
    expect(afterDeleteFirst.trips).toHaveLength(1);
    expect(afterDeleteFirst.activeTripId).toBe(secondId);

    // Deleting the last remaining trip is prevented
    const afterDeleteLast = pocketTripReducer(
      afterDeleteFirst,
      deleteTripAction(secondId)
    );
    expect(afterDeleteLast.trips).toHaveLength(1);
  });

  it("handles group member invitations by phone, current member selection, and expense payer assignment", () => {
    const seed = createSeedData();
    const tripId = seed.activeTripId;

    const initialMembers = getTripMembers(seed, tripId);
    expect(initialMembers.length).toBeGreaterThanOrEqual(3);

    const invited = createMemberRecord({
      tripId,
      name: "  Ngọc Lan  ",
      phone: "0905 888 999",
    });
    expect(invited.name).toBe("Ngọc Lan");
    expect(invited.phone).toBe("0905888999");

    let state = pocketTripReducer(seed, addMemberAction(invited));
    expect(getTripMembers(state, tripId).some((m) => m.id === invited.id)).toBe(
      true
    );

    // Set invited member as the current user (creator)
    state = pocketTripReducer(
      state,
      setCurrentMemberAction(tripId, invited.id)
    );
    const current = getCurrentTripMember(state, tripId);
    expect(current.id).toBe(invited.id);

    // Creating an expense with paidByMemberId = current.id
    const exp = createExpenseRecord({
      tripId,
      amount: 250_000,
      category: "food",
      date: "2026-12-11",
      note: "Lẩu bò Ba Toa",
      paidByMemberId: current.id,
    });
    expect(exp.paidByMemberId).toBe(invited.id);

    state = pocketTripReducer(state, addExpenseAction(exp));
    expect(state.expenses[0].paidByMemberId).toBe(invited.id);

    // Updating payer on an expense
    const otherMemberId = initialMembers[1].id;
    state = pocketTripReducer(
      state,
      updateExpenseAction(exp.id, { paidByMemberId: otherMemberId })
    );
    expect(
      state.expenses.find((e) => e.id === exp.id)?.paidByMemberId
    ).toBe(otherMemberId);

    // Removing the current member falls back safely
    state = pocketTripReducer(state, removeMemberAction(invited.id));
    expect(getTripMembers(state, tripId).some((m) => m.id === invited.id)).toBe(
      false
    );
    expect(getCurrentTripMember(state, tripId).id).not.toBe(invited.id);
  });

  it("handles itinerary CRUD, completion toggle, and reordering", () => {
    const seed = createSeedData();
    const tripId = seed.activeTripId;

    const newItem = createItineraryRecord({
      tripId,
      dayNumber: 1,
      date: "2026-12-10",
      startTime: "21:00",
      title: "Dạo chợ đêm Đà Lạt",
      notes: "Uống sữa đậu nành nóng",
      order: 99,
    });

    let state = pocketTripReducer(seed, addItineraryItemAction(newItem));
    expect(state.itineraryItems.some((i) => i.id === newItem.id)).toBe(true);

    state = pocketTripReducer(state, toggleItineraryDoneAction(newItem.id));
    expect(
      state.itineraryItems.find((i) => i.id === newItem.id)?.isDone
    ).toBe(true);

    state = pocketTripReducer(
      state,
      updateItineraryItemAction(newItem.id, {
        title: "Dạo chợ đêm & ăn bánh tráng nướng",
      })
    );
    expect(state.itineraryItems.find((i) => i.id === newItem.id)?.title).toBe(
      "Dạo chợ đêm & ăn bánh tráng nướng"
    );

    state = pocketTripReducer(
      state,
      moveItineraryItemAction(newItem.id, "up")
    );
    const day1Orders = state.itineraryItems
      .filter((i) => i.tripId === tripId && i.dayNumber === 1)
      .sort((a, b) => a.order - b.order);
    expect(day1Orders[day1Orders.length - 2].id).toBe(newItem.id);

    state = pocketTripReducer(state, deleteItineraryItemAction(newItem.id));
    expect(state.itineraryItems.some((i) => i.id === newItem.id)).toBe(false);
  });

  it("handles place CRUD and Google Maps URL generation", () => {
    const seed = createSeedData();
    const tripId = seed.activeTripId;

    const place = createPlaceRecord({
      tripId,
      name: "Quán Nướng Ngói Cu Đức",
      category: "food",
      status: "planned",
      area: "Nguyễn Lương Bằng, Đà Lạt",
      estimatedCost: 350_000,
    });

    let state = pocketTripReducer(seed, addPlaceAction(place));
    expect(state.places.some((p) => p.id === place.id)).toBe(true);

    state = pocketTripReducer(
      state,
      updatePlaceAction(place.id, { status: "booked", bookingCode: "CD-99" })
    );
    const updatedPlace = state.places.find((p) => p.id === place.id)!;
    expect(updatedPlace.status).toBe("booked");
    expect(updatedPlace.bookingCode).toBe("CD-99");

    const generatedUrl = buildGoogleMapsUrl(updatedPlace, "Đà Lạt");
    expect(generatedUrl).toContain(
      "https://www.google.com/maps/search/?api=1&query="
    );
    expect(decodeURIComponent(generatedUrl)).toContain(
      "Quán Nướng Ngói Cu Đức"
    );

    state = pocketTripReducer(state, deletePlaceAction(place.id));
    expect(state.places.some((p) => p.id === place.id)).toBe(false);
  });

  it("updates and deletes expenses and generates trip days and CSV/JSON exports with payer info", () => {
    const seed = createSeedData();
    const targetExpense = seed.expenses[0];

    let state = pocketTripReducer(
      seed,
      updateExpenseAction(targetExpense.id, {
        amount: 2_100_000,
        note: "Đã thanh toán đủ 3 đêm",
      })
    );
    const updatedExp = state.expenses.find((e) => e.id === targetExpense.id)!;
    expect(updatedExp.amount).toBe(2_100_000);
    expect(updatedExp.amountInBase).toBe(2_100_000);
    expect(updatedExp.note).toBe("Đã thanh toán đủ 3 đêm");

    const days = getTripDays(state.trips[0], state.itineraryItems);
    expect(days.map((d) => d.dayNumber)).toEqual([1, 2, 3, 4]);

    const jsonText = exportStoreToJSON(state);
    expect(JSON.parse(jsonText).schemaVersion).toBe(1);

    const tripMembers = getTripMembers(state, state.trips[0].id);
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

    state = pocketTripReducer(state, deleteExpenseAction(targetExpense.id));
    expect(state.expenses.some((e) => e.id === targetExpense.id)).toBe(false);
  });
});
