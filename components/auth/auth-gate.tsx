"use client";

import * as React from "react";
import { Compass, LogIn, Phone, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { MobileShell } from "@/components/layout/mobile-shell";
import { Input } from "@/components/ui/input";
import { normalizePhone } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { AuthUser } from "@/types/pockettrip";

export interface AuthGateProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = React.useState<"login" | "register">("login");
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedPhone = normalizePhone(phone);
    if (!/^\+?\d{9,15}$/.test(normalizedPhone)) {
      toast.info("Vui lòng nhập số điện thoại hợp lệ (9–15 chữ số).");
      return;
    }

    if (mode === "register" && !name.trim()) {
      toast.info("Vui lòng nhập họ và tên hiển thị của bạn.");
      return;
    }

    if (!password || password.length < 4) {
      toast.info("Mật khẩu phải có ít nhất 4 ký tự.");
      return;
    }

    try {
      setSubmitting(true);
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: normalizedPhone,
          password,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        user?: AuthUser;
        error?: string;
      };

      if (!response.ok || !data.ok || !data.user) {
        toast.error(
          data.error ||
            (mode === "register"
              ? "Không thể tạo tài khoản."
              : "Đăng nhập thất bại.")
        );
        return;
      }

      onAuthenticated(data.user);
      setPassword("");
      toast.success(
        mode === "register"
          ? `Đã tạo tài khoản và đăng nhập: ${data.user.name}.`
          : `Xin chào, ${data.user.name}!`
      );
    } catch {
      toast.error("Lỗi kết nối máy chủ khi xác thực tài khoản.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MobileShell>
      <main className="flex flex-1 flex-col justify-center px-5 py-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 inline-flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <Compass className="size-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            PocketTrip
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Vui lòng đăng nhập hoặc tạo tài khoản bằng số điện thoại để sử dụng
            ứng dụng
          </p>
        </div>

        <section
          aria-label="Xác thực tài khoản"
          className="rounded-2xl border border-border bg-card p-5 shadow-xs"
        >
          <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-secondary p-1">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={cn(
                "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                mode === "login"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <LogIn className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Đăng nhập</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={cn(
                "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                mode === "register"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <UserPlus className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Tạo tài khoản</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="gate-user-name"
                  className="block text-xs font-semibold text-foreground"
                >
                  Họ và tên hiển thị *
                </label>
                <Input
                  id="gate-user-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh Anh"
                  className="touch-target min-h-[44px] bg-background text-foreground"
                />
                <p className="text-[11px] text-muted-foreground">
                  Tên này sẽ tự động hiển thị khi bạn được mời vào nhóm qua SĐT.
                </p>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="gate-user-phone"
                className="flex items-center gap-1 text-xs font-semibold text-foreground"
              >
                <Phone
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>Số điện thoại *</span>
              </label>
              <Input
                id="gate-user-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Nhập số điện thoại của bạn"
                className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="gate-user-password"
                className="block text-xs font-semibold text-foreground"
              >
                Mật khẩu *
              </label>
              <Input
                id="gate-user-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu (tối thiểu 4 ký tự)"
                className="touch-target min-h-[44px] bg-background text-foreground"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="touch-target mt-2 inline-flex min-h-[48px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {mode === "register" ? (
                <>
                  <UserPlus className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    {submitting
                      ? "Đang tạo tài khoản..."
                      : "Đăng ký & Vào ứng dụng"}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    {submitting ? "Đang đăng nhập..." : "Đăng nhập vào ứng dụng"}
                  </span>
                </>
              )}
            </button>
          </form>
        </section>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
          <ShieldCheck
            className="size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>Bảo mật tài khoản · Đồng bộ nhóm qua số điện thoại</span>
        </p>
      </main>
    </MobileShell>
  );
}
