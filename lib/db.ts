import { createHash } from "node:crypto";
import { Pool, type PoolClient, type PoolConfig } from "pg";
import { createEmptyStoreData } from "@/lib/seed";
import {
  generateEntityId,
  normalizePhone,
  resolveDateForTripDay,
  type UpdatePlaceInput,
  type UpdateTrendInput,
} from "@/lib/store";
import type {
  AuthUser,
  ExpenseCategory,
  ExpenseItem,
  ItineraryItem,
  PlaceCategory,
  PlaceItem,
  PlaceStatus,
  PocketTripStoreData,
  TrendItem,
  Trip,
  TripMember,
  TripMemberRole,
} from "@/types/pockettrip";

const PASSWORD_SALT = "pockettrip-dalat-2026-salt";

export function hashPassword(password: string): string {
  return createHash("sha256")
    .update(`${PASSWORD_SALT}:${password}`)
    .digest("hex");
}

function encodePasswordSegment(rawPass: string): string {
  try {
    return encodeURIComponent(decodeURIComponent(rawPass));
  } catch {
    return encodeURIComponent(rawPass);
  }
}

function resolveConnectionString(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    throw new Error(
      "Missing DATABASE_URL environment variable for Supabase PostgreSQL connection."
    );
  }
  const directMatch =
    /^postgres(?:ql)?:\/\/postgres:(.+)@db\.([a-z0-9]+)\.supabase\.co:(\d+)\/(.+)$/i.exec(
      raw
    );
  if (directMatch) {
    const [, pass, projectRef, , dbName] = directMatch;
    const encodedPass = encodePasswordSegment(pass);
    return `postgresql://postgres.${projectRef}:${encodedPass}@aws-0-ap-southeast-1.pooler.supabase.com:6543/${dbName}`;
  }

  const poolerMatch =
    /^postgres(?:ql)?:\/\/([^:]+):(.+)@([a-z0-9.-]+\.pooler\.supabase\.com):(\d+)\/(.+)$/i.exec(
      raw
    );
  if (poolerMatch) {
    const [, user, pass, host, , dbName] = poolerMatch;
    const encodedPass = encodePasswordSegment(pass);
    return `postgresql://${user}:${encodedPass}@${host}:6543/${dbName}`;
  }

  return raw;
}

declare global {
  var __pocketTripPgPool: Pool | undefined;
  var __pocketTripSchemaReady: Promise<void> | undefined;
}

export function getDbPool(): Pool {
  if (!globalThis.__pocketTripPgPool) {
    const config: PoolConfig = {
      connectionString: resolveConnectionString(),
      ssl: { rejectUnauthorized: false },
      max: 2,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
    };
    globalThis.__pocketTripPgPool = new Pool(config);
  }
  return globalThis.__pocketTripPgPool;
}

export async function ensureDatabaseSchema(): Promise<void> {
  if (!globalThis.__pocketTripSchemaReady) {
    globalThis.__pocketTripSchemaReady = (async () => {
      const pool = getDbPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS pockettrip_users (
          id TEXT PRIMARY KEY,
          phone TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS pockettrip_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS pockettrip_trips (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          destination TEXT NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          base_currency TEXT NOT NULL DEFAULT 'VND',
          local_currency TEXT NOT NULL DEFAULT 'VND',
          exchange_rate DOUBLE PRECISION NOT NULL DEFAULT 1,
          total_budget BIGINT NOT NULL DEFAULT 0,
          owner_user_id TEXT,
          created_at TEXT NOT NULL,
          sort_index INTEGER NOT NULL DEFAULT 0
        );

        ALTER TABLE pockettrip_trips
          ADD COLUMN IF NOT EXISTS owner_user_id TEXT;

        CREATE TABLE IF NOT EXISTS pockettrip_members (
          id TEXT PRIMARY KEY,
          trip_id TEXT NOT NULL,
          user_id TEXT,
          name TEXT NOT NULL,
          phone TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'member',
          is_current_user BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TEXT NOT NULL,
          sort_index INTEGER NOT NULL DEFAULT 0
        );

        ALTER TABLE pockettrip_members
          ADD COLUMN IF NOT EXISTS user_id TEXT;

        ALTER TABLE pockettrip_members
          ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member';

        CREATE TABLE IF NOT EXISTS pockettrip_itinerary_items (
          id TEXT PRIMARY KEY,
          trip_id TEXT NOT NULL,
          day_number INTEGER NOT NULL,
          date TEXT NOT NULL,
          start_time TEXT NOT NULL,
          title TEXT NOT NULL,
          place_id TEXT,
          notes TEXT,
          is_done BOOLEAN NOT NULL DEFAULT FALSE,
          item_order DOUBLE PRECISION NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS pockettrip_places (
          id TEXT PRIMARY KEY,
          trip_id TEXT NOT NULL,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          status TEXT NOT NULL,
          day_number INTEGER,
          area TEXT,
          maps_url TEXT,
          estimated_cost BIGINT,
          paid_by_member_id TEXT,
          booking_code TEXT,
          notes TEXT,
          sort_index INTEGER NOT NULL DEFAULT 0
        );

        ALTER TABLE pockettrip_places
          ADD COLUMN IF NOT EXISTS day_number INTEGER;

        ALTER TABLE pockettrip_places
          ADD COLUMN IF NOT EXISTS paid_by_member_id TEXT;

        CREATE TABLE IF NOT EXISTS pockettrip_expenses (
          id TEXT PRIMARY KEY,
          trip_id TEXT NOT NULL,
          amount BIGINT NOT NULL,
          currency TEXT NOT NULL DEFAULT 'VND',
          amount_in_base BIGINT NOT NULL,
          category TEXT NOT NULL,
          date TEXT NOT NULL,
          day_number INTEGER,
          note TEXT,
          paid_by_member_id TEXT,
          created_by_user_id TEXT,
          created_at TEXT NOT NULL,
          sort_index INTEGER NOT NULL DEFAULT 0
        );

        ALTER TABLE pockettrip_expenses
          ADD COLUMN IF NOT EXISTS created_by_user_id TEXT;

        CREATE TABLE IF NOT EXISTS pockettrip_trends (
          id TEXT PRIMARY KEY,
          trip_id TEXT NOT NULL,
          title TEXT NOT NULL,
          tiktok_url TEXT NOT NULL,
          description TEXT,
          day_number INTEGER,
          is_done BOOLEAN NOT NULL DEFAULT FALSE,
          created_by_user_id TEXT,
          created_at TEXT NOT NULL,
          sort_index INTEGER NOT NULL DEFAULT 0
        );

        ALTER TABLE pockettrip_trends
          ADD COLUMN IF NOT EXISTS sort_index INTEGER NOT NULL DEFAULT 0;
      `);

      // Non-destructive backfill for existing records (preserves all existing rows!)
      await pool.query(`
        UPDATE pockettrip_members m
        SET user_id = u.id
        FROM pockettrip_users u
        WHERE m.user_id IS NULL AND m.phone = u.phone;
      `);

      await pool.query(`
        UPDATE pockettrip_trips t
        SET owner_user_id = first_mem.user_id
        FROM (
          SELECT DISTINCT ON (trip_id) trip_id, user_id
          FROM pockettrip_members
          WHERE user_id IS NOT NULL
          ORDER BY trip_id, sort_index ASC, created_at ASC
        ) AS first_mem
        WHERE t.id = first_mem.trip_id AND t.owner_user_id IS NULL;
      `);

      await pool.query(`
        UPDATE pockettrip_members m
        SET role = 'owner'
        FROM pockettrip_trips t
        WHERE m.trip_id = t.id
          AND t.owner_user_id IS NOT NULL
          AND m.user_id = t.owner_user_id
          AND m.role <> 'owner';
      `);
    })().catch((err) => {
      globalThis.__pocketTripSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__pocketTripSchemaReady;
}

export async function getUserByIdFromDatabase(
  userId: string
): Promise<AuthUser | null> {
  await ensureDatabaseSchema();
  const pool = getDbPool();
  const res = await pool.query(
    `SELECT id, phone, name, created_at FROM pockettrip_users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  if (res.rows.length === 0) {
    return null;
  }
  const row = res.rows[0];
  return {
    id: String(row.id),
    phone: String(row.phone),
    name: String(row.name),
    createdAt: String(row.created_at),
  };
}

export async function registerUserInDatabase(input: {
  name: string;
  phone: string;
  password: string;
}): Promise<
  | { ok: true; user: AuthUser }
  | { ok: false; error: string; status: number }
> {
  await ensureDatabaseSchema();
  const pool = getDbPool();
  const trimmedName = input.name.trim();
  const normalizedPhone = normalizePhone(input.phone);

  if (!trimmedName) {
    return {
      ok: false,
      error: "Vui lòng nhập họ và tên của bạn.",
      status: 400,
    };
  }
  if (!/^\+?\d{9,15}$/.test(normalizedPhone)) {
    return {
      ok: false,
      error: "Số điện thoại không hợp lệ (cần 9–15 chữ số).",
      status: 400,
    };
  }
  if (!input.password || input.password.length < 4) {
    return {
      ok: false,
      error: "Mật khẩu phải có ít nhất 4 ký tự.",
      status: 400,
    };
  }

  const existing = await pool.query(
    `SELECT id FROM pockettrip_users WHERE phone = $1 LIMIT 1`,
    [normalizedPhone]
  );
  if (existing.rows.length > 0) {
    return {
      ok: false,
      error: "Số điện thoại này đã được đăng ký tài khoản. Vui lòng đăng nhập.",
      status: 409,
    };
  }

  const id = generateEntityId("usr");
  const createdAt = new Date().toISOString();
  const passwordHash = hashPassword(input.password);

  await pool.query(
    `INSERT INTO pockettrip_users (id, phone, name, password_hash, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, normalizedPhone, trimmedName, passwordHash, createdAt]
  );

  return {
    ok: true,
    user: {
      id,
      name: trimmedName,
      phone: normalizedPhone,
      createdAt,
    },
  };
}

export async function loginUserFromDatabase(input: {
  phone: string;
  password: string;
}): Promise<
  | { ok: true; user: AuthUser }
  | { ok: false; error: string; status: number }
> {
  await ensureDatabaseSchema();
  const pool = getDbPool();
  const normalizedPhone = normalizePhone(input.phone);

  if (!/^\+?\d{9,15}$/.test(normalizedPhone)) {
    return {
      ok: false,
      error: "Vui lòng nhập số điện thoại hợp lệ.",
      status: 400,
    };
  }

  const res = await pool.query(
    `SELECT id, phone, name, password_hash, created_at
     FROM pockettrip_users
     WHERE phone = $1
     LIMIT 1`,
    [normalizedPhone]
  );

  if (res.rows.length === 0) {
    return {
      ok: false,
      error: "Số điện thoại này chưa đăng ký tài khoản.",
      status: 404,
    };
  }

  const row = res.rows[0];
  const expectedHash = String(row.password_hash);
  const actualHash = hashPassword(input.password ?? "");

  if (actualHash !== expectedHash) {
    return {
      ok: false,
      error: "Mật khẩu không chính xác.",
      status: 401,
    };
  }

  return {
    ok: true,
    user: {
      id: String(row.id),
      name: String(row.name),
      phone: String(row.phone),
      createdAt: String(row.created_at),
    },
  };
}

export async function lookupUserByPhoneInDatabase(
  rawPhone: string
): Promise<
  | { ok: true; user: AuthUser }
  | { ok: false; error: string; status: number }
> {
  await ensureDatabaseSchema();
  const pool = getDbPool();
  const normalizedPhone = normalizePhone(rawPhone);

  if (!/^\+?\d{9,15}$/.test(normalizedPhone)) {
    return {
      ok: false,
      error: "Vui lòng nhập số điện thoại hợp lệ (9–15 chữ số).",
      status: 400,
    };
  }

  const res = await pool.query(
    `SELECT id, phone, name, created_at
     FROM pockettrip_users
     WHERE phone = $1
     LIMIT 1`,
    [normalizedPhone]
  );

  if (res.rows.length === 0) {
    return {
      ok: false,
      error:
        "Số điện thoại này chưa tạo tài khoản trên hệ thống. Người được mời cần đăng ký tài khoản với SĐT này trước.",
      status: 404,
    };
  }

  const row = res.rows[0];
  return {
    ok: true,
    user: {
      id: String(row.id),
      name: String(row.name),
      phone: String(row.phone),
      createdAt: String(row.created_at),
    },
  };
}

export async function loadUserStoreFromDatabase(user: AuthUser): Promise<{
  data: PocketTripStoreData;
  updatedAt: string;
}> {
  await ensureDatabaseSchema();
  const pool = getDbPool();
  const normalizedPhone = normalizePhone(user.phone);

  // Strictly load ONLY trips where this user is the owner OR an invited member
  const tripsRes = await pool.query(
    `SELECT DISTINCT t.*
     FROM pockettrip_trips t
     LEFT JOIN pockettrip_members m ON m.trip_id = t.id
     WHERE t.owner_user_id = $1
        OR m.user_id = $1
        OR m.phone = $2
     ORDER BY t.sort_index ASC, t.created_at ASC`,
    [user.id, normalizedPhone]
  );

  if (tripsRes.rows.length === 0) {
    return {
      data: createEmptyStoreData(),
      updatedAt: new Date().toISOString(),
    };
  }

  const allowedTripIds = tripsRes.rows.map((r) => String(r.id));

  const [membersRes, itinRes, placesRes, expensesRes, trendsRes] =
    await Promise.all([
      pool.query(
        `SELECT * FROM pockettrip_members
         WHERE trip_id = ANY($1::text[])
         ORDER BY sort_index ASC, created_at ASC`,
        [allowedTripIds]
      ),
      pool.query(
        `SELECT * FROM pockettrip_itinerary_items
         WHERE trip_id = ANY($1::text[])
         ORDER BY day_number ASC, item_order ASC, start_time ASC`,
        [allowedTripIds]
      ),
      pool.query(
        `SELECT * FROM pockettrip_places
         WHERE trip_id = ANY($1::text[])
         ORDER BY sort_index ASC`,
        [allowedTripIds]
      ),
      pool.query(
        `SELECT * FROM pockettrip_expenses
         WHERE trip_id = ANY($1::text[])
         ORDER BY sort_index ASC, created_at DESC`,
        [allowedTripIds]
      ),
      pool.query(
        `SELECT * FROM pockettrip_trends
         WHERE trip_id = ANY($1::text[])
         ORDER BY is_done ASC, sort_index ASC, created_at DESC`,
        [allowedTripIds]
      ),
    ]);

  const trips: Trip[] = tripsRes.rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    destination: String(row.destination),
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    baseCurrency: String(row.base_currency || "VND"),
    localCurrency: String(row.local_currency || "VND"),
    exchangeRate: Number(row.exchange_rate) || 1,
    totalBudget: Number(row.total_budget) || 0,
    ...(row.owner_user_id ? { ownerUserId: String(row.owner_user_id) } : {}),
    createdAt: String(row.created_at),
  }));

  const members: TripMember[] = membersRes.rows.map((row) => {
    const rowUserId = row.user_id ? String(row.user_id) : undefined;
    const rowPhone = String(row.phone);
    const isMe =
      rowUserId === user.id || normalizePhone(rowPhone) === normalizedPhone;
    const role: TripMemberRole = row.role === "owner" ? "owner" : "member";
    return {
      id: String(row.id),
      tripId: String(row.trip_id),
      ...(rowUserId ? { userId: rowUserId } : {}),
      name: String(row.name),
      phone: rowPhone,
      role,
      ...(isMe ? { isCurrentUser: true } : {}),
      createdAt: String(row.created_at),
    };
  });

  const itineraryItems: ItineraryItem[] = itinRes.rows.map((row) => ({
    id: String(row.id),
    tripId: String(row.trip_id),
    dayNumber: Number(row.day_number) || 1,
    date: String(row.date),
    startTime: String(row.start_time),
    title: String(row.title),
    ...(row.place_id ? { placeId: String(row.place_id) } : {}),
    ...(row.notes ? { notes: String(row.notes) } : {}),
    isDone: Boolean(row.is_done),
    order: Number(row.item_order) || 1,
  }));

  const places: PlaceItem[] = placesRes.rows.map((row) => ({
    id: String(row.id),
    tripId: String(row.trip_id),
    name: String(row.name),
    category: String(row.category) as PlaceCategory,
    status: String(row.status) as PlaceStatus,
    ...(row.day_number !== null && row.day_number !== undefined
      ? { dayNumber: Number(row.day_number) }
      : {}),
    ...(row.area ? { area: String(row.area) } : {}),
    ...(row.maps_url ? { mapsUrl: String(row.maps_url) } : {}),
    ...(row.estimated_cost !== null && row.estimated_cost !== undefined
      ? { estimatedCost: Number(row.estimated_cost) }
      : {}),
    ...(row.paid_by_member_id
      ? { paidByMemberId: String(row.paid_by_member_id) }
      : {}),
    ...(row.booking_code ? { bookingCode: String(row.booking_code) } : {}),
    ...(row.notes ? { notes: String(row.notes) } : {}),
  }));

  const expenses: ExpenseItem[] = expensesRes.rows.map((row) => ({
    id: String(row.id),
    tripId: String(row.trip_id),
    amount: Number(row.amount) || 0,
    currency: String(row.currency || "VND"),
    amountInBase: Number(row.amount_in_base) || 0,
    category: String(row.category) as ExpenseCategory,
    date: String(row.date),
    ...(row.day_number !== null && row.day_number !== undefined
      ? { dayNumber: Number(row.day_number) }
      : {}),
    ...(row.note ? { note: String(row.note) } : {}),
    ...(row.paid_by_member_id
      ? { paidByMemberId: String(row.paid_by_member_id) }
      : {}),
    ...(row.created_by_user_id
      ? { createdByUserId: String(row.created_by_user_id) }
      : {}),
    createdAt: String(row.created_at),
  }));

  const trends: TrendItem[] = trendsRes.rows.map((row) => ({
    id: String(row.id),
    tripId: String(row.trip_id),
    title: String(row.title),
    tiktokUrl: String(row.tiktok_url),
    ...(row.description ? { description: String(row.description) } : {}),
    ...(row.day_number !== null && row.day_number !== undefined
      ? { dayNumber: Number(row.day_number) }
      : {}),
    isDone: Boolean(row.is_done),
    ...(row.created_by_user_id
      ? { createdByUserId: String(row.created_by_user_id) }
      : {}),
    createdAt: String(row.created_at),
  }));

  const currentMemberIdByTrip: Record<string, string> = {};
  for (const m of members) {
    if (m.isCurrentUser) {
      currentMemberIdByTrip[m.tripId] = m.id;
    }
  }

  return {
    data: {
      schemaVersion: 1,
      activeTripId: trips[0].id,
      trips,
      itineraryItems,
      places,
      expenses,
      trends,
      members,
      currentMemberIdByTrip,
    },
    updatedAt: new Date().toISOString(),
  };
}

export interface TripAccessInfo {
  tripId: string;
  tripStartDate: string;
  ownerUserId: string | null;
  isMember: boolean;
  isOwner: boolean;
  callerMemberId: string | null;
}

async function getTripAccess(
  client: PoolClient,
  tripId: string,
  user: AuthUser
): Promise<TripAccessInfo | null> {
  const tripRes = await client.query(
    `SELECT id, start_date, owner_user_id FROM pockettrip_trips WHERE id = $1 LIMIT 1`,
    [tripId]
  );
  if (tripRes.rows.length === 0) {
    return null;
  }
  const tripRow = tripRes.rows[0];
  const ownerUserId = tripRow.owner_user_id
    ? String(tripRow.owner_user_id)
    : null;
  const normalizedPhone = normalizePhone(user.phone);

  const memRes = await client.query(
    `SELECT id, role, user_id FROM pockettrip_members
     WHERE trip_id = $1 AND (user_id = $2 OR phone = $3)
     LIMIT 1`,
    [tripId, user.id, normalizedPhone]
  );

  const callerMember = memRes.rows[0] ?? null;
  const isOwner =
    ownerUserId === user.id || callerMember?.role === "owner";
  const isMember = isOwner || Boolean(callerMember);

  return {
    tripId: String(tripRow.id),
    tripStartDate: String(tripRow.start_date || ""),
    ownerUserId,
    isMember,
    isOwner,
    callerMemberId: callerMember ? String(callerMember.id) : null,
  };
}

function mapPlaceCategoryToExpenseCategory(
  category: PlaceCategory
): ExpenseCategory {
  switch (category) {
    case "hotel":
      return "hotel";
    case "food":
    case "cafe":
      return "food";
    case "spot":
      return "ticket";
    default:
      return "other";
  }
}

async function syncPlaceLinkedItineraryInDb(
  client: PoolClient,
  place: {
    id: string;
    tripId: string;
    name: string;
    status: PlaceStatus;
    dayNumber?: number | null;
    notes?: string | null;
  },
  tripStartDate: string
): Promise<void> {
  const linkedItinId = `itin-place-${place.id}`;
  const validDay =
    typeof place.dayNumber === "number" &&
    Number.isFinite(place.dayNumber) &&
    place.dayNumber >= 1
      ? Math.round(place.dayNumber)
      : null;

  if (!validDay) {
    await client.query(`DELETE FROM pockettrip_itinerary_items WHERE id = $1`, [
      linkedItinId,
    ]);
    return;
  }

  const targetDate = resolveDateForTripDay(tripStartDate, validDay);
  const maxOrderRes = await client.query(
    `SELECT COALESCE(MAX(item_order), 0) + 1 AS next_order
     FROM pockettrip_itinerary_items
     WHERE trip_id = $1 AND day_number = $2`,
    [place.tripId, validDay]
  );
  const nextOrder = Number(maxOrderRes.rows[0]?.next_order ?? 1);

  await client.query(
    `INSERT INTO pockettrip_itinerary_items
      (id, trip_id, day_number, date, start_time, title, place_id, notes, is_done, item_order)
     VALUES ($1, $2, $3, $4, '09:00', $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET
       day_number = EXCLUDED.day_number,
       date = EXCLUDED.date,
       title = EXCLUDED.title,
       notes = COALESCE(EXCLUDED.notes, pockettrip_itinerary_items.notes)`,
    [
      linkedItinId,
      place.tripId,
      validDay,
      targetDate,
      place.name,
      place.id,
      place.notes ?? null,
      place.status === "visited",
      nextOrder,
    ]
  );
}

async function syncPlaceLinkedExpenseInDb(
  client: PoolClient,
  place: {
    id: string;
    tripId: string;
    name: string;
    category: PlaceCategory;
    status: PlaceStatus;
    dayNumber?: number | null;
    estimatedCost?: number;
    paidByMemberId?: string;
    bookingCode?: string;
  },
  tripStartDate: string,
  actorUserId: string
): Promise<void> {
  const linkedExpenseId = `exp-place-${place.id}`;
  const isPaid = place.status === "booked" || place.status === "visited";
  const cost =
    typeof place.estimatedCost === "number" && place.estimatedCost > 0
      ? Math.round(place.estimatedCost)
      : 0;

  if (!isPaid || cost <= 0) {
    await client.query(`DELETE FROM pockettrip_expenses WHERE id = $1`, [
      linkedExpenseId,
    ]);
    return;
  }

  const statusLabel = place.status === "booked" ? "Đã đặt" : "Đã ghé";
  const noteText = `${statusLabel}: ${place.name}${
    place.bookingCode ? ` (Mã: ${place.bookingCode})` : ""
  }`;
  const expenseCategory = mapPlaceCategoryToExpenseCategory(place.category);
  const targetDay =
    typeof place.dayNumber === "number" && place.dayNumber >= 1
      ? Math.round(place.dayNumber)
      : 1;
  const targetDate = resolveDateForTripDay(tripStartDate, targetDay);
  const nowIso = new Date().toISOString();

  await client.query(
    `INSERT INTO pockettrip_expenses
      (id, trip_id, amount, currency, amount_in_base, category, date, day_number, note, paid_by_member_id, created_by_user_id, created_at, sort_index)
     VALUES ($1, $2, $3, 'VND', $3, $4, $5, $6, $7, $8, $9, $10, 0)
     ON CONFLICT (id) DO UPDATE SET
       amount = EXCLUDED.amount,
       amount_in_base = EXCLUDED.amount_in_base,
       category = EXCLUDED.category,
       date = EXCLUDED.date,
       day_number = EXCLUDED.day_number,
       note = EXCLUDED.note,
       paid_by_member_id = COALESCE(EXCLUDED.paid_by_member_id, pockettrip_expenses.paid_by_member_id)`,
    [
      linkedExpenseId,
      place.tripId,
      cost,
      expenseCategory,
      targetDate,
      targetDay,
      noteText,
      place.paidByMemberId ?? null,
      actorUserId,
      nowIso,
    ]
  );
}

export type AuthorizedMutationPayload =
  | {
      type: "CREATE_TRIP";
      trip: Trip;
      ownerMember: TripMember;
    }
  | {
      type: "UPDATE_TRIP";
      tripId: string;
      updates: {
        title?: string;
        destination?: string;
        startDate?: string;
        endDate?: string;
        totalBudget?: number;
      };
    }
  | {
      type: "DELETE_TRIP";
      tripId: string;
    }
  | {
      type: "INVITE_MEMBER";
      tripId: string;
      phone: string;
    }
  | {
      type: "REMOVE_MEMBER";
      tripId: string;
      memberId: string;
    }
  | {
      type: "LEAVE_TRIP";
      tripId: string;
    }
  | {
      type: "ADD_ITINERARY_ITEM";
      item: ItineraryItem;
    }
  | {
      type: "UPDATE_ITINERARY_ITEM";
      tripId: string;
      id: string;
      updates: Partial<ItineraryItem>;
    }
  | {
      type: "DELETE_ITINERARY_ITEM";
      tripId: string;
      id: string;
    }
  | {
      type: "TOGGLE_ITINERARY_DONE";
      tripId: string;
      id: string;
    }
  | {
      type: "MOVE_ITINERARY_ITEM";
      tripId: string;
      id: string;
      direction: "up" | "down";
    }
  | {
      type: "ADD_PLACE";
      place: PlaceItem;
    }
  | {
      type: "UPDATE_PLACE";
      tripId: string;
      id: string;
      updates: UpdatePlaceInput;
    }
  | {
      type: "DELETE_PLACE";
      tripId: string;
      id: string;
    }
  | {
      type: "ADD_EXPENSE";
      expense: ExpenseItem;
    }
  | {
      type: "UPDATE_EXPENSE";
      tripId: string;
      id: string;
      updates: Partial<ExpenseItem>;
    }
  | {
      type: "DELETE_EXPENSE";
      tripId: string;
      id: string;
    }
  | {
      type: "ADD_TREND";
      trend: TrendItem;
    }
  | {
      type: "UPDATE_TREND";
      tripId: string;
      id: string;
      updates: UpdateTrendInput;
    }
  | {
      type: "DELETE_TREND";
      tripId: string;
      id: string;
    }
  | {
      type: "TOGGLE_TREND_DONE";
      tripId: string;
      id: string;
    };

export type MutationResult =
  | { ok: true; data: PocketTripStoreData; updatedAt: string; message?: string }
  | { ok: false; error: string; status: number };

export async function executeAuthorizedMutation(
  user: AuthUser,
  payload: AuthorizedMutationPayload
): Promise<MutationResult> {
  await ensureDatabaseSchema();
  const pool = getDbPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    switch (payload.type) {
      case "CREATE_TRIP": {
        const { trip, ownerMember } = payload;
        const maxSortRes = await client.query(
          `SELECT COALESCE(MAX(sort_index), -1) + 1 AS next_sort FROM pockettrip_trips`
        );
        const nextSort = Number(maxSortRes.rows[0]?.next_sort ?? 0);

        await client.query(
          `INSERT INTO pockettrip_trips
            (id, title, destination, start_date, end_date, base_currency, local_currency, exchange_rate, total_budget, owner_user_id, created_at, sort_index)
           VALUES ($1, $2, $3, $4, $5, 'VND', 'VND', 1, $6, $7, $8, $9)`,
          [
            trip.id,
            trip.title.trim(),
            trip.destination.trim(),
            trip.startDate,
            trip.endDate,
            Math.max(0, Math.round(trip.totalBudget || 0)),
            user.id,
            trip.createdAt || new Date().toISOString(),
            nextSort,
          ]
        );

        await client.query(
          `INSERT INTO pockettrip_members
            (id, trip_id, user_id, name, phone, role, is_current_user, created_at, sort_index)
           VALUES ($1, $2, $3, $4, $5, 'owner', TRUE, $6, 0)`,
          [
            ownerMember.id,
            trip.id,
            user.id,
            user.name,
            normalizePhone(user.phone),
            ownerMember.createdAt || new Date().toISOString(),
          ]
        );
        break;
      }

      case "UPDATE_TRIP": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy chuyến đi.", status: 404 };
        }
        if (!access.isOwner) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Chỉ Trưởng nhóm mới có quyền chỉnh sửa thông tin chuyến đi.",
            status: 403,
          };
        }

        const curRes = await client.query(
          `SELECT title, destination, start_date, end_date, total_budget FROM pockettrip_trips WHERE id = $1`,
          [payload.tripId]
        );
        const cur = curRes.rows[0];
        const u = payload.updates;
        await client.query(
          `UPDATE pockettrip_trips
           SET title = $1, destination = $2, start_date = $3, end_date = $4, total_budget = $5
           WHERE id = $6`,
          [
            u.title !== undefined ? u.title.trim() : cur.title,
            u.destination !== undefined ? u.destination.trim() : cur.destination,
            u.startDate !== undefined ? u.startDate : cur.start_date,
            u.endDate !== undefined ? u.endDate : cur.end_date,
            u.totalBudget !== undefined
              ? Math.max(0, Math.round(u.totalBudget))
              : Number(cur.total_budget),
            payload.tripId,
          ]
        );
        break;
      }

      case "DELETE_TRIP": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy chuyến đi.", status: 404 };
        }
        if (!access.isOwner) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Chỉ Trưởng nhóm mới có quyền xóa chuyến đi này.",
            status: 403,
          };
        }

        await client.query(
          `DELETE FROM pockettrip_trends WHERE trip_id = $1`,
          [payload.tripId]
        );
        await client.query(
          `DELETE FROM pockettrip_expenses WHERE trip_id = $1`,
          [payload.tripId]
        );
        await client.query(
          `DELETE FROM pockettrip_places WHERE trip_id = $1`,
          [payload.tripId]
        );
        await client.query(
          `DELETE FROM pockettrip_itinerary_items WHERE trip_id = $1`,
          [payload.tripId]
        );
        await client.query(
          `DELETE FROM pockettrip_members WHERE trip_id = $1`,
          [payload.tripId]
        );
        await client.query(`DELETE FROM pockettrip_trips WHERE id = $1`, [
          payload.tripId,
        ]);
        break;
      }

      case "INVITE_MEMBER": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy chuyến đi.", status: 404 };
        }
        if (!access.isOwner) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Chỉ Trưởng nhóm mới có quyền mời thêm thành viên.",
            status: 403,
          };
        }

        const normalizedPhone = normalizePhone(payload.phone);
        const userRes = await client.query(
          `SELECT id, name, phone FROM pockettrip_users WHERE phone = $1 LIMIT 1`,
          [normalizedPhone]
        );
        if (userRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error:
              "Số điện thoại này chưa tạo tài khoản trên hệ thống. Người được mời cần đăng ký trước.",
            status: 404,
          };
        }
        const targetUser = userRes.rows[0];

        const dupRes = await client.query(
          `SELECT id FROM pockettrip_members WHERE trip_id = $1 AND (user_id = $2 OR phone = $3) LIMIT 1`,
          [payload.tripId, String(targetUser.id), normalizedPhone]
        );
        if (dupRes.rows.length > 0) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Số điện thoại này đã có trong nhóm chuyến đi.",
            status: 409,
          };
        }

        const maxSortRes = await client.query(
          `SELECT COALESCE(MAX(sort_index), -1) + 1 AS next_sort FROM pockettrip_members WHERE trip_id = $1`,
          [payload.tripId]
        );
        const nextSort = Number(maxSortRes.rows[0]?.next_sort ?? 1);

        await client.query(
          `INSERT INTO pockettrip_members
            (id, trip_id, user_id, name, phone, role, is_current_user, created_at, sort_index)
           VALUES ($1, $2, $3, $4, $5, 'member', FALSE, $6, $7)`,
          [
            generateEntityId("mem"),
            payload.tripId,
            String(targetUser.id),
            String(targetUser.name),
            String(targetUser.phone),
            new Date().toISOString(),
            nextSort,
          ]
        );
        break;
      }

      case "REMOVE_MEMBER": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy chuyến đi.", status: 404 };
        }
        if (!access.isOwner) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Chỉ Trưởng nhóm mới có quyền xóa thành viên khỏi nhóm.",
            status: 403,
          };
        }

        const memRes = await client.query(
          `SELECT id, role, user_id FROM pockettrip_members WHERE id = $1 AND trip_id = $2 LIMIT 1`,
          [payload.memberId, payload.tripId]
        );
        if (memRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy thành viên.", status: 404 };
        }
        const target = memRes.rows[0];
        if (target.role === "owner" || target.user_id === access.ownerUserId) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Không thể xóa Trưởng nhóm khỏi chuyến đi.",
            status: 400,
          };
        }

        await client.query(
          `DELETE FROM pockettrip_members WHERE id = $1 AND trip_id = $2`,
          [payload.memberId, payload.tripId]
        );
        break;
      }

      case "LEAVE_TRIP": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không phải thành viên của chuyến đi này.",
            status: 403,
          };
        }
        if (access.isOwner) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error:
              "Trưởng nhóm không thể rời nhóm. Nếu muốn kết thúc, hãy xóa chuyến đi.",
            status: 400,
          };
        }
        await client.query(
          `DELETE FROM pockettrip_members WHERE trip_id = $1 AND (user_id = $2 OR phone = $3)`,
          [payload.tripId, user.id, normalizePhone(user.phone)]
        );
        break;
      }

      case "ADD_ITINERARY_ITEM": {
        const access = await getTripAccess(client, payload.item.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền thêm lịch trình cho chuyến đi này.",
            status: 403,
          };
        }
        const it = payload.item;
        await client.query(
          `INSERT INTO pockettrip_itinerary_items
            (id, trip_id, day_number, date, start_time, title, place_id, notes, is_done, item_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            it.id,
            it.tripId,
            Math.max(1, Math.round(it.dayNumber || 1)),
            it.date,
            it.startTime || "08:00",
            it.title.trim(),
            it.placeId ?? null,
            it.notes ?? null,
            Boolean(it.isDone),
            it.order || Date.now(),
          ]
        );
        break;
      }

      case "UPDATE_ITINERARY_ITEM": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền sửa lịch trình của chuyến đi này.",
            status: 403,
          };
        }
        const curRes = await client.query(
          `SELECT * FROM pockettrip_itinerary_items WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        if (curRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy hoạt động.", status: 404 };
        }
        const cur = curRes.rows[0];
        const u = payload.updates;
        await client.query(
          `UPDATE pockettrip_itinerary_items
           SET day_number = $1, date = $2, start_time = $3, title = $4, place_id = $5, notes = $6, is_done = $7, item_order = $8
           WHERE id = $9 AND trip_id = $10`,
          [
            u.dayNumber !== undefined
              ? Math.max(1, Math.round(u.dayNumber))
              : cur.day_number,
            u.date !== undefined ? u.date : cur.date,
            u.startTime !== undefined ? u.startTime : cur.start_time,
            u.title !== undefined ? u.title.trim() : cur.title,
            u.placeId !== undefined ? u.placeId || null : cur.place_id,
            u.notes !== undefined ? u.notes || null : cur.notes,
            u.isDone !== undefined ? Boolean(u.isDone) : cur.is_done,
            u.order !== undefined ? u.order : cur.item_order,
            payload.id,
            payload.tripId,
          ]
        );
        break;
      }

      case "DELETE_ITINERARY_ITEM": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền xóa hoạt động của chuyến đi này.",
            status: 403,
          };
        }
        await client.query(
          `DELETE FROM pockettrip_itinerary_items WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        break;
      }

      case "TOGGLE_ITINERARY_DONE": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền cập nhật lịch trình này.",
            status: 403,
          };
        }
        await client.query(
          `UPDATE pockettrip_itinerary_items SET is_done = NOT is_done WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        break;
      }

      case "MOVE_ITINERARY_ITEM": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền sắp xếp lịch trình này.",
            status: 403,
          };
        }
        const targetRes = await client.query(
          `SELECT id, day_number FROM pockettrip_itinerary_items WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        if (targetRes.rows.length > 0) {
          const dayNum = Number(targetRes.rows[0].day_number);
          const dayItemsRes = await client.query(
            `SELECT id FROM pockettrip_itinerary_items
             WHERE trip_id = $1 AND day_number = $2
             ORDER BY item_order ASC, start_time ASC`,
            [payload.tripId, dayNum]
          );
          const ids = dayItemsRes.rows.map((r) => String(r.id));
          const idx = ids.indexOf(payload.id);
          const swapIdx = payload.direction === "up" ? idx - 1 : idx + 1;
          if (idx !== -1 && swapIdx >= 0 && swapIdx < ids.length) {
            const [moved] = ids.splice(idx, 1);
            ids.splice(swapIdx, 0, moved);
            for (let i = 0; i < ids.length; i++) {
              await client.query(
                `UPDATE pockettrip_itinerary_items SET item_order = $1 WHERE id = $2 AND trip_id = $3`,
                [i + 1, ids[i], payload.tripId]
              );
            }
          }
        }
        break;
      }

      case "ADD_PLACE": {
        const access = await getTripAccess(client, payload.place.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền thêm địa điểm cho chuyến đi này.",
            status: 403,
          };
        }
        const p = payload.place;
        const maxSortRes = await client.query(
          `SELECT COALESCE(MAX(sort_index), -1) + 1 AS next_sort FROM pockettrip_places WHERE trip_id = $1`,
          [p.tripId]
        );
        const nextSort = Number(maxSortRes.rows[0]?.next_sort ?? 0);
        const validDay =
          typeof p.dayNumber === "number" && p.dayNumber >= 1
            ? Math.round(p.dayNumber)
            : null;

        await client.query(
          `INSERT INTO pockettrip_places
            (id, trip_id, name, category, status, day_number, area, maps_url, estimated_cost, paid_by_member_id, booking_code, notes, sort_index)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [
            p.id,
            p.tripId,
            p.name.trim(),
            p.category,
            p.status,
            validDay,
            p.area ?? null,
            p.mapsUrl ?? null,
            p.estimatedCost !== undefined ? Math.round(p.estimatedCost) : null,
            p.paidByMemberId ?? null,
            p.bookingCode ?? null,
            p.notes ?? null,
            nextSort,
          ]
        );

        await syncPlaceLinkedItineraryInDb(client, p, access.tripStartDate);
        await syncPlaceLinkedExpenseInDb(
          client,
          p,
          access.tripStartDate,
          user.id
        );
        break;
      }

      case "UPDATE_PLACE": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền sửa địa điểm của chuyến đi này.",
            status: 403,
          };
        }
        const curRes = await client.query(
          `SELECT * FROM pockettrip_places WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        if (curRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy địa điểm.", status: 404 };
        }
        const cur = curRes.rows[0];
        const u = payload.updates;

        const nextName = u.name !== undefined ? u.name.trim() : String(cur.name);
        const nextCategory = (u.category ?? cur.category) as PlaceCategory;
        const nextStatus = (u.status ?? cur.status) as PlaceStatus;
        const nextDayNumber =
          u.dayNumber === null
            ? null
            : u.dayNumber !== undefined && u.dayNumber >= 1
              ? Math.round(u.dayNumber)
              : cur.day_number !== null && cur.day_number !== undefined
                ? Number(cur.day_number)
                : null;
        const nextArea =
          u.area !== undefined ? u.area.trim() || null : cur.area;
        const nextMapsUrl =
          u.mapsUrl !== undefined ? u.mapsUrl.trim() || null : cur.maps_url;
        const nextEstimatedCost =
          u.estimatedCost !== undefined
            ? u.estimatedCost >= 0
              ? Math.round(u.estimatedCost)
              : null
            : cur.estimated_cost !== null && cur.estimated_cost !== undefined
              ? Number(cur.estimated_cost)
              : null;
        const nextPaidBy =
          u.paidByMemberId !== undefined
            ? u.paidByMemberId.trim() || null
            : cur.paid_by_member_id;
        const nextBookingCode =
          u.bookingCode !== undefined
            ? u.bookingCode.trim() || null
            : cur.booking_code;
        const nextNotes =
          u.notes !== undefined ? u.notes.trim() || null : cur.notes;

        await client.query(
          `UPDATE pockettrip_places
           SET name = $1, category = $2, status = $3, day_number = $4, area = $5, maps_url = $6, estimated_cost = $7, paid_by_member_id = $8, booking_code = $9, notes = $10
           WHERE id = $11 AND trip_id = $12`,
          [
            nextName,
            nextCategory,
            nextStatus,
            nextDayNumber,
            nextArea,
            nextMapsUrl,
            nextEstimatedCost,
            nextPaidBy,
            nextBookingCode,
            nextNotes,
            payload.id,
            payload.tripId,
          ]
        );

        await syncPlaceLinkedItineraryInDb(
          client,
          {
            id: payload.id,
            tripId: payload.tripId,
            name: nextName,
            status: nextStatus,
            dayNumber: nextDayNumber,
            notes: nextNotes,
          },
          access.tripStartDate
        );

        await syncPlaceLinkedExpenseInDb(
          client,
          {
            id: payload.id,
            tripId: payload.tripId,
            name: nextName,
            category: nextCategory,
            status: nextStatus,
            dayNumber: nextDayNumber,
            estimatedCost: nextEstimatedCost ?? undefined,
            paidByMemberId: nextPaidBy ?? undefined,
            bookingCode: nextBookingCode ?? undefined,
          },
          access.tripStartDate,
          user.id
        );
        break;
      }

      case "DELETE_PLACE": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền xóa địa điểm của chuyến đi này.",
            status: 403,
          };
        }
        await client.query(
          `DELETE FROM pockettrip_places WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        await client.query(
          `DELETE FROM pockettrip_itinerary_items WHERE id = $1 AND trip_id = $2`,
          [`itin-place-${payload.id}`, payload.tripId]
        );
        await client.query(
          `DELETE FROM pockettrip_expenses WHERE id = $1 AND trip_id = $2`,
          [`exp-place-${payload.id}`, payload.tripId]
        );
        break;
      }

      case "ADD_EXPENSE": {
        const access = await getTripAccess(
          client,
          payload.expense.tripId,
          user
        );
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền ghi chi tiêu cho chuyến đi này.",
            status: 403,
          };
        }
        const e = payload.expense;
        const amount = Math.max(0, Math.round(e.amount || 0));
        const payerId = e.paidByMemberId || access.callerMemberId || null;

        await client.query(
          `INSERT INTO pockettrip_expenses
            (id, trip_id, amount, currency, amount_in_base, category, date, day_number, note, paid_by_member_id, created_by_user_id, created_at, sort_index)
           VALUES ($1, $2, $3, 'VND', $3, $4, $5, $6, $7, $8, $9, $10, 0)`,
          [
            e.id,
            e.tripId,
            amount,
            e.category,
            e.date,
            e.dayNumber ?? null,
            e.note ?? null,
            payerId,
            user.id,
            e.createdAt || new Date().toISOString(),
          ]
        );
        break;
      }

      case "UPDATE_EXPENSE": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền sửa chi tiêu của chuyến đi này.",
            status: 403,
          };
        }
        const curRes = await client.query(
          `SELECT * FROM pockettrip_expenses WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        if (curRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy khoản chi.", status: 404 };
        }
        const cur = curRes.rows[0];
        const canEdit =
          access.isOwner ||
          (cur.created_by_user_id && cur.created_by_user_id === user.id) ||
          (access.callerMemberId &&
            cur.paid_by_member_id === access.callerMemberId);

        if (!canEdit) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error:
              "Chỉ Trưởng nhóm hoặc người tạo / người chi khoản này mới được chỉnh sửa.",
            status: 403,
          };
        }

        const u = payload.updates;
        const nextAmount =
          u.amount !== undefined
            ? Math.max(0, Math.round(u.amount))
            : Number(cur.amount);

        await client.query(
          `UPDATE pockettrip_expenses
           SET amount = $1, amount_in_base = $1, category = $2, date = $3, day_number = $4, note = $5, paid_by_member_id = $6
           WHERE id = $7 AND trip_id = $8`,
          [
            nextAmount,
            u.category ?? cur.category,
            u.date ?? cur.date,
            u.dayNumber !== undefined ? u.dayNumber : cur.day_number,
            u.note !== undefined ? u.note.trim() || null : cur.note,
            u.paidByMemberId !== undefined
              ? u.paidByMemberId.trim() || null
              : cur.paid_by_member_id,
            payload.id,
            payload.tripId,
          ]
        );
        break;
      }

      case "DELETE_EXPENSE": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền xóa chi tiêu của chuyến đi này.",
            status: 403,
          };
        }
        const curRes = await client.query(
          `SELECT created_by_user_id, paid_by_member_id FROM pockettrip_expenses WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        if (curRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy khoản chi.", status: 404 };
        }
        const cur = curRes.rows[0];
        const canDelete =
          access.isOwner ||
          (cur.created_by_user_id && cur.created_by_user_id === user.id) ||
          (access.callerMemberId &&
            cur.paid_by_member_id === access.callerMemberId);

        if (!canDelete) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error:
              "Chỉ Trưởng nhóm hoặc người tạo / người chi khoản này mới được xóa.",
            status: 403,
          };
        }

        await client.query(
          `DELETE FROM pockettrip_expenses WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        break;
      }

      case "ADD_TREND": {
        const access = await getTripAccess(client, payload.trend.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền thêm trend cho chuyến đi này.",
            status: 403,
          };
        }
        const tr = payload.trend;
        const validDay =
          typeof tr.dayNumber === "number" && tr.dayNumber >= 1
            ? Math.round(tr.dayNumber)
            : null;

        await client.query(
          `INSERT INTO pockettrip_trends
            (id, trip_id, title, tiktok_url, description, day_number, is_done, created_by_user_id, created_at, sort_index)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0)`,
          [
            tr.id,
            tr.tripId,
            tr.title.trim(),
            tr.tiktokUrl.trim(),
            tr.description?.trim() || null,
            validDay,
            Boolean(tr.isDone),
            user.id,
            tr.createdAt || new Date().toISOString(),
          ]
        );
        break;
      }

      case "UPDATE_TREND": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền chỉnh sửa trend của chuyến đi này.",
            status: 403,
          };
        }
        const curRes = await client.query(
          `SELECT * FROM pockettrip_trends WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        if (curRes.rows.length === 0) {
          await client.query("ROLLBACK");
          return { ok: false, error: "Không tìm thấy trend.", status: 404 };
        }
        const cur = curRes.rows[0];
        const u = payload.updates;
        const nextDay =
          u.dayNumber === null
            ? null
            : u.dayNumber !== undefined && u.dayNumber >= 1
              ? Math.round(u.dayNumber)
              : cur.day_number !== null && cur.day_number !== undefined
                ? Number(cur.day_number)
                : null;

        await client.query(
          `UPDATE pockettrip_trends
           SET title = $1, tiktok_url = $2, description = $3, day_number = $4, is_done = $5
           WHERE id = $6 AND trip_id = $7`,
          [
            u.title !== undefined ? u.title.trim() : cur.title,
            u.tiktokUrl !== undefined ? u.tiktokUrl.trim() : cur.tiktok_url,
            u.description !== undefined
              ? u.description.trim() || null
              : cur.description,
            nextDay,
            u.isDone !== undefined ? Boolean(u.isDone) : cur.is_done,
            payload.id,
            payload.tripId,
          ]
        );
        break;
      }

      case "DELETE_TREND": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền xóa trend của chuyến đi này.",
            status: 403,
          };
        }
        await client.query(
          `DELETE FROM pockettrip_trends WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        break;
      }

      case "TOGGLE_TREND_DONE": {
        const access = await getTripAccess(client, payload.tripId, user);
        if (!access || !access.isMember) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: "Bạn không có quyền cập nhật trạng thái trend này.",
            status: 403,
          };
        }
        await client.query(
          `UPDATE pockettrip_trends SET is_done = NOT is_done WHERE id = $1 AND trip_id = $2`,
          [payload.id, payload.tripId]
        );
        break;
      }
    }

    await client.query("COMMIT");
    const fresh = await loadUserStoreFromDatabase(user);
    return {
      ok: true,
      data: fresh.data,
      updatedAt: fresh.updatedAt,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("executeAuthorizedMutation error:", error);
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Không thể thực hiện thay đổi trên cơ sở dữ liệu.",
      status: 500,
    };
  } finally {
    client.release();
  }
}
