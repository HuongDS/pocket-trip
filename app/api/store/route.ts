import { NextResponse } from "next/server";
import { getSessionUserFromCookies } from "@/lib/auth-session";
import {
  executeAuthorizedMutation,
  getUserByIdFromDatabase,
  loadUserStoreFromDatabase,
  type AuthorizedMutationPayload,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sessionUser = await getSessionUserFromCookies();
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Vui lòng đăng nhập để xem dữ liệu chuyến đi." },
        { status: 401 }
      );
    }

    const dbUser = await getUserByIdFromDatabase(sessionUser.id);
    if (!dbUser) {
      return NextResponse.json(
        { ok: false, error: "Phiên đăng nhập không hợp lệ." },
        { status: 401 }
      );
    }

    const { data, updatedAt } = await loadUserStoreFromDatabase(dbUser);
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

export async function POST(request: Request) {
  try {
    const sessionUser = await getSessionUserFromCookies();
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Vui lòng đăng nhập để thực hiện thao tác này." },
        { status: 401 }
      );
    }

    const dbUser = await getUserByIdFromDatabase(sessionUser.id);
    if (!dbUser) {
      return NextResponse.json(
        { ok: false, error: "Phiên đăng nhập không hợp lệ." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as AuthorizedMutationPayload | null;
    if (!body || typeof body !== "object" || typeof body.type !== "string") {
      return NextResponse.json(
        { ok: false, error: "Yêu cầu thay đổi dữ liệu không hợp lệ." },
        { status: 400 }
      );
    }

    const result = await executeAuthorizedMutation(dbUser, body);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      data: result.data,
      updatedAt: result.updatedAt,
    });
  } catch (error) {
    console.error("POST /api/store error:", error);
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
