import { NextResponse } from "next/server";
import {
  loadOrSeedStoreFromDatabase,
  saveStoreToDatabase,
} from "@/lib/db";
import { validateStoreData } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { data, updatedAt } = await loadOrSeedStoreFromDatabase();
    return NextResponse.json({
      ok: true,
      data,
      updatedAt,
    });
  } catch (error) {
    console.error("GET /api/store error:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Không thể tải dữ liệu từ cơ sở dữ liệu.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body: unknown = await request.json();
    const payload =
      body && typeof body === "object" && "data" in body
        ? (body as { data: unknown }).data
        : body;
    const allowEmpty =
      Boolean(
        body &&
          typeof body === "object" &&
          "allowEmpty" in body &&
          (body as { allowEmpty?: unknown }).allowEmpty === true
      );

    const validated = validateStoreData(payload);
    if (!validated) {
      return NextResponse.json(
        {
          ok: false,
          error: "Dữ liệu gửi lên không đúng định dạng PocketTripStoreData.",
        },
        { status: 400 }
      );
    }

    const { updatedAt } = await saveStoreToDatabase(validated.data, {
      allowEmpty,
    });
    return NextResponse.json({
      ok: true,
      updatedAt,
    });
  } catch (error) {
    console.error("PUT /api/store error:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Không thể lưu dữ liệu lên cơ sở dữ liệu.",
      },
      { status: 500 }
    );
  }
}
