import { NextResponse } from "next/server";
import { attachSessionCookie } from "@/lib/auth-session";
import { loginUserFromDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      phone?: unknown;
      password?: unknown;
    };

    const phone = typeof body?.phone === "string" ? body.phone : "";
    const password = typeof body?.password === "string" ? body.password : "";

    const result = await loginUserFromDatabase({ phone, password });
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status }
      );
    }

    const response = NextResponse.json({
      ok: true,
      user: result.user,
    });
    attachSessionCookie(response, result.user);
    return response;
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    return NextResponse.json(
      {
        ok: false,
        error: "Không thể đăng nhập lúc này. Vui lòng thử lại.",
      },
      { status: 500 }
    );
  }
}
