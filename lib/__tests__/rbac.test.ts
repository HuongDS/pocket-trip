import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/auth-session";
import {
  canUserEditExpense,
  createExpenseRecord,
  createMemberRecord,
  createTripRecord,
  isUserTripOwner,
} from "@/lib/store";
import type { AuthUser } from "@/types/pockettrip";

describe("RBAC & Auth Session Security", () => {
  const ownerUser: AuthUser = {
    id: "usr-owner",
    name: "Sông Hương",
    phone: "0944787858",
    createdAt: "2026-11-30T00:00:00.000Z",
  };

  const memberUser: AuthUser = {
    id: "usr-member",
    name: "Ngân",
    phone: "0911111111",
    createdAt: "2026-11-30T00:00:00.000Z",
  };

  const outsiderUser: AuthUser = {
    id: "usr-outsider",
    name: "Người Lạ",
    phone: "0999888777",
    createdAt: "2026-11-30T00:00:00.000Z",
  };

  it("signs and verifies session tokens and rejects tampered tokens", () => {
    const token = createSessionToken(ownerUser);
    const verified = verifySessionToken(token);
    expect(verified).toEqual(ownerUser);

    // Tampered token must fail verification
    const tampered = `${token.slice(0, -3)}xxx`;
    expect(verifySessionToken(tampered)).toBeNull();
    expect(verifySessionToken("invalid")).toBeNull();
    expect(verifySessionToken(undefined)).toBeNull();
  });

  it("correctly distinguishes trip owner, member, and outsider", () => {
    const trip = createTripRecord({
      id: "trip-rbac-1",
      title: "Đà Lạt 2026",
      destination: "Đà Lạt",
      startDate: "2026-12-24",
      endDate: "2026-12-26",
      totalBudget: 10_000_000,
      ownerUserId: ownerUser.id,
    });

    const ownerMember = createMemberRecord({
      id: "mem-owner",
      tripId: trip.id,
      userId: ownerUser.id,
      name: ownerUser.name,
      phone: ownerUser.phone,
      role: "owner",
    });

    const regularMember = createMemberRecord({
      id: "mem-member",
      tripId: trip.id,
      userId: memberUser.id,
      name: memberUser.name,
      phone: memberUser.phone,
      role: "member",
    });

    const members = [ownerMember, regularMember];

    expect(isUserTripOwner(trip, members, ownerUser)).toBe(true);
    expect(isUserTripOwner(trip, members, memberUser)).toBe(false);
    expect(isUserTripOwner(trip, members, outsiderUser)).toBe(false);
    expect(isUserTripOwner(trip, members, null)).toBe(false);
  });

  it("enforces expense edit permissions: owner can edit all, member can edit only own/paid expenses", () => {
    const ownerMember = createMemberRecord({
      id: "mem-owner",
      tripId: "trip-1",
      userId: ownerUser.id,
      name: ownerUser.name,
      phone: ownerUser.phone,
      role: "owner",
    });
    const regularMember = createMemberRecord({
      id: "mem-member",
      tripId: "trip-1",
      userId: memberUser.id,
      name: memberUser.name,
      phone: memberUser.phone,
      role: "member",
    });

    const ownerExpense = createExpenseRecord({
      tripId: "trip-1",
      amount: 1_000_000,
      category: "hotel",
      date: "2026-12-24",
      paidByMemberId: ownerMember.id,
      createdByUserId: ownerUser.id,
    });

    const memberExpense = createExpenseRecord({
      tripId: "trip-1",
      amount: 300_000,
      category: "food",
      date: "2026-12-24",
      paidByMemberId: regularMember.id,
      createdByUserId: memberUser.id,
    });

    // Owner can edit both
    expect(canUserEditExpense(ownerExpense, true, ownerMember, ownerUser)).toBe(
      true
    );
    expect(
      canUserEditExpense(memberExpense, true, ownerMember, ownerUser)
    ).toBe(true);

    // Member can edit own expense, cannot edit owner's expense
    expect(
      canUserEditExpense(memberExpense, false, regularMember, memberUser)
    ).toBe(true);
    expect(
      canUserEditExpense(ownerExpense, false, regularMember, memberUser)
    ).toBe(false);
  });
});
