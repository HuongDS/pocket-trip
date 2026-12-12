import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionUserFromCookies,
} from "@/lib/auth-session";
import { getUserByIdFromDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sessionUser = await getSessionUserFromCookies();
    if (!sessionUser) {
      return NextResponse.json(
        { ok: false, error: "Chưa đăng nhập." },
        { status: 401 }
      );
    }

    const dbUser = await getUserByIdFromDatabase(sessionUser.id);
    if (!dbUser) {
      const res = NextResponse.json(
        { ok: false, error: "Phiên đăng nhập không còn hợp lệ." },
        { status: 401 }
      );
      clearSessionCookie(res);
      return res;
    }

    return NextResponse.json({
      ok: true,
      user: dbUser,
    });
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    return NextResponse.json(
      { ok: false, error: "Không thể kiểm tra phiên đăng nhập." },
      { status: 500 }
    );
  }
}
