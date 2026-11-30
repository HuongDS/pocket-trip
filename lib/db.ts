import { createHash } from "node:crypto";
import { Pool, type PoolConfig } from "pg";
import { createEmptyStoreData } from "@/lib/seed";
import { generateEntityId, normalizePhone } from "@/lib/store";
import type {
  AuthUser,
  ExpenseCategory,
  ExpenseItem,
  ItineraryItem,
  PlaceCategory,
  PlaceItem,
  PlaceStatus,
  PocketTripStoreData,
  Trip,
  TripMember,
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
          created_at TEXT NOT NULL,
          sort_index INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS pockettrip_members (
          id TEXT PRIMARY KEY,
          trip_id TEXT NOT NULL,
          name TEXT NOT NULL,
          phone TEXT NOT NULL,
          is_current_user BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TEXT NOT NULL,
          sort_index INTEGER NOT NULL DEFAULT 0
        );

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
          area TEXT,
          maps_url TEXT,
          estimated_cost BIGINT,
          paid_by_member_id TEXT,
          booking_code TEXT,
          notes TEXT,
          sort_index INTEGER NOT NULL DEFAULT 0
        );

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
          created_at TEXT NOT NULL,
          sort_index INTEGER NOT NULL DEFAULT 0
        );
      `);
    })().catch((err) => {
      globalThis.__pocketTripSchemaReady = undefined;
      throw err;
    });
  }
  return globalThis.__pocketTripSchemaReady;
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

export async function saveStoreToDatabase(
  data: PocketTripStoreData,
  options?: { allowEmpty?: boolean }
): Promise<{ updatedAt: string }> {
  await ensureDatabaseSchema();
  const pool = getDbPool();
  const client = await pool.connect();
  const updatedAt = new Date().toISOString();

  try {
    await client.query("BEGIN");

    // Safety guard: never wipe existing trips in DB with an empty trips array unless explicitly deleting the last trip
    if (data.trips.length === 0 && !options?.allowEmpty) {
      const existingCountRes = await client.query(
        "SELECT COUNT(*) AS cnt FROM pockettrip_trips"
      );
      const existingCount = Number(existingCountRes.rows[0]?.cnt ?? 0);
      if (existingCount > 0) {
        await client.query("ROLLBACK");
        return { updatedAt };
      }
    }

    await client.query("DELETE FROM pockettrip_trips");
    await client.query("DELETE FROM pockettrip_members");
    await client.query("DELETE FROM pockettrip_itinerary_items");
    await client.query("DELETE FROM pockettrip_places");
    await client.query("DELETE FROM pockettrip_expenses");

    for (let i = 0; i < data.trips.length; i++) {
      const t = data.trips[i];
      await client.query(
        `INSERT INTO pockettrip_trips
          (id, title, destination, start_date, end_date, base_currency, local_currency, exchange_rate, total_budget, created_at, sort_index)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          t.id,
          t.title,
          t.destination,
          t.startDate,
          t.endDate,
          t.baseCurrency || "VND",
          t.localCurrency || "VND",
          t.exchangeRate || 1,
          Math.round(t.totalBudget),
          t.createdAt,
          i,
        ]
      );
    }

    const members = data.members ?? [];
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      await client.query(
        `INSERT INTO pockettrip_members
          (id, trip_id, name, phone, is_current_user, created_at, sort_index)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          m.id,
          m.tripId,
          m.name,
          m.phone,
          Boolean(m.isCurrentUser),
          m.createdAt,
          i,
        ]
      );
    }

    for (const item of data.itineraryItems) {
      await client.query(
        `INSERT INTO pockettrip_itinerary_items
          (id, trip_id, day_number, date, start_time, title, place_id, notes, is_done, item_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          item.id,
          item.tripId,
          item.dayNumber,
          item.date,
          item.startTime,
          item.title,
          item.placeId ?? null,
          item.notes ?? null,
          Boolean(item.isDone),
          item.order,
        ]
      );
    }

    for (let i = 0; i < data.places.length; i++) {
      const p = data.places[i];
      await client.query(
        `INSERT INTO pockettrip_places
          (id, trip_id, name, category, status, area, maps_url, estimated_cost, paid_by_member_id, booking_code, notes, sort_index)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          p.id,
          p.tripId,
          p.name,
          p.category,
          p.status,
          p.area ?? null,
          p.mapsUrl ?? null,
          p.estimatedCost !== undefined ? Math.round(p.estimatedCost) : null,
          p.paidByMemberId ?? null,
          p.bookingCode ?? null,
          p.notes ?? null,
          i,
        ]
      );
    }

    for (let i = 0; i < data.expenses.length; i++) {
      const e = data.expenses[i];
      await client.query(
        `INSERT INTO pockettrip_expenses
          (id, trip_id, amount, currency, amount_in_base, category, date, day_number, note, paid_by_member_id, created_at, sort_index)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          e.id,
          e.tripId,
          Math.round(e.amount),
          e.currency || "VND",
          Math.round(e.amountInBase),
          e.category,
          e.date,
          e.dayNumber ?? null,
          e.note ?? null,
          e.paidByMemberId ?? null,
          e.createdAt,
          i,
        ]
      );
    }

    await client.query(
      `INSERT INTO pockettrip_meta (key, value, updated_at)
       VALUES ('active_trip_id', $1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
      [data.activeTripId, updatedAt]
    );

    await client.query(
      `INSERT INTO pockettrip_meta (key, value, updated_at)
       VALUES ('current_member_map', $1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
      [JSON.stringify(data.currentMemberIdByTrip ?? {}), updatedAt]
    );

    await client.query(
      `INSERT INTO pockettrip_meta (key, value, updated_at)
       VALUES ('last_synced_at', $1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
      [updatedAt, updatedAt]
    );

    await client.query("COMMIT");
    return { updatedAt };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function loadOrSeedStoreFromDatabase(): Promise<{
  data: PocketTripStoreData;
  updatedAt: string;
}> {
  await ensureDatabaseSchema();
  const pool = getDbPool();

  const tripsRes = await pool.query(
    `SELECT * FROM pockettrip_trips ORDER BY sort_index ASC, created_at ASC`
  );

  if (tripsRes.rows.length === 0) {
    return {
      data: createEmptyStoreData(),
      updatedAt: new Date().toISOString(),
    };
  }

  const [membersRes, itinRes, placesRes, expensesRes, metaRes] =
    await Promise.all([
      pool.query(
        `SELECT * FROM pockettrip_members ORDER BY sort_index ASC, created_at ASC`
      ),
      pool.query(
        `SELECT * FROM pockettrip_itinerary_items ORDER BY day_number ASC, item_order ASC, start_time ASC`
      ),
      pool.query(`SELECT * FROM pockettrip_places ORDER BY sort_index ASC`),
      pool.query(`SELECT * FROM pockettrip_expenses ORDER BY sort_index ASC`),
      pool.query(`SELECT key, value FROM pockettrip_meta`),
    ]);

  const metaMap = new Map<string, string>();
  for (const row of metaRes.rows) {
    metaMap.set(String(row.key), String(row.value));
  }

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
    createdAt: String(row.created_at),
  }));

  const members: TripMember[] = membersRes.rows.map((row) => ({
    id: String(row.id),
    tripId: String(row.trip_id),
    name: String(row.name),
    phone: String(row.phone),
    ...(row.is_current_user ? { isCurrentUser: true } : {}),
    createdAt: String(row.created_at),
  }));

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
    createdAt: String(row.created_at),
  }));

  const savedActiveId = metaMap.get("active_trip_id");
  const activeTripId =
    savedActiveId && trips.some((t) => t.id === savedActiveId)
      ? savedActiveId
      : trips[0].id;

  let currentMemberIdByTrip: Record<string, string> = {};
  const rawCurrentMap = metaMap.get("current_member_map");
  if (rawCurrentMap) {
    try {
      const parsed = JSON.parse(rawCurrentMap);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        currentMemberIdByTrip = parsed as Record<string, string>;
      }
    } catch {
      currentMemberIdByTrip = {};
    }
  }

  const updatedAt =
    metaMap.get("last_synced_at") ?? new Date().toISOString();

  return {
    data: {
      schemaVersion: 1,
      activeTripId,
      trips,
      itineraryItems,
      places,
      expenses,
      members,
      currentMemberIdByTrip,
    },
    updatedAt,
  };
}
