import { NextResponse } from "next/server";
import { getSessionUserFromCookies } from "@/lib/auth-session";
import { lookupUserByPhoneInDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const sessionUser = await getSessionUserFromCookies();
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Vui lòng đăng nhập để tra cứu thành viên." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const phone = searchParams.get("phone") ?? "";

    const result = await lookupUserByPhoneInDatabase(phone);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      user: result.user,
    });
  } catch (error) {
    console.error("GET /api/users/lookup error:", error);
    return NextResponse.json(
      {
        ok: false,
        error: "Không thể tra cứu số điện thoại lúc này.",
      },
      { status: 500 }
    );
  }
}
