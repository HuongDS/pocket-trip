"use client";

import * as React from "react";
import { KeyRound, LogIn, LogOut, Phone, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import { normalizePhone } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { AuthUser } from "@/types/pockettrip";

export interface AuthSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authUser: AuthUser | null;
  onAuthenticated: (user: AuthUser) => void;
  onLogout: () => void;
}

export function AuthSheet({
  open,
  onOpenChange,
  authUser,
  onAuthenticated,
  onLogout,
}: AuthSheetProps) {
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
      toast.info("Vui lòng nhập tên hiển thị của bạn khi tạo tài khoản.");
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
          ? `Đã tạo tài khoản và đăng nhập: ${data.user.name} (${data.user.phone}).`
          : `Xin chào, ${data.user.name}!`
      );
      onOpenChange(false);
    } catch {
      toast.error("Lỗi kết nối máy chủ khi xác thực tài khoản.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Tài khoản PocketTrip"
      description="Đăng ký số điện thoại để tham gia nhóm và ghi nhận người chi tiêu"
    >
      <div className="space-y-4 pb-2">
        {authUser ? (
          <div className="rounded-xl border border-primary bg-accent p-3.5 text-accent-foreground">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <UserCheck className="size-4 shrink-0" aria-hidden="true" />
                  <span>Đang đăng nhập trên thiết bị này</span>
                </p>
                <p className="mt-1 truncate text-base font-bold text-foreground">
                  {authUser.name}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                  <Phone
                    className="size-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">SĐT: {authUser.phone}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  toast.info("Đã đăng xuất tài khoản.");
                }}
                className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <LogOut className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary p-1">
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

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-user-name"
                className="block text-xs font-semibold text-foreground"
              >
                Họ và tên hiển thị * (sẽ tự động dùng khi được mời vào nhóm)
              </label>
              <Input
                id="auth-user-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: Nguyễn Minh Anh"
                className="touch-target min-h-[44px] bg-background text-foreground"
              />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-user-phone"
              className="block text-xs font-semibold text-foreground"
            >
              Số điện thoại *
            </label>
            <Input
              id="auth-user-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ví dụ: 0912345678"
              className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-user-password"
              className="block text-xs font-semibold text-foreground"
            >
              Mật khẩu *
            </label>
            <Input
              id="auth-user-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu (tối thiểu 4 ký tự)"
              className="touch-target min-h-[44px] bg-background text-foreground"
            />
          </div>

          {mode === "login" ? (
            <div className="rounded-xl bg-secondary/70 p-2.5 text-[11px] text-muted-foreground tabular-nums">
              <p className="flex items-center gap-1 font-semibold text-foreground">
                <KeyRound
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>Tài khoản mẫu có sẵn trên DB (MK: 123456):</span>
              </p>
              <p className="mt-1 tabular-nums">
                • 0901234567 (Bạn) · 0912345678 (Minh Anh) · 0987654321 (Hoàng
                Nam)
              </p>
            </div>
          ) : null}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="touch-target inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="touch-target inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {mode === "register" ? (
                <>
                  <UserPlus className="size-4 shrink-0" aria-hidden="true" />
                  <span>{submitting ? "Đang tạo..." : "Đăng ký ngay"}</span>
                </>
              ) : (
                <>
                  <LogIn className="size-4 shrink-0" aria-hidden="true" />
                  <span>{submitting ? "Đang xử lý..." : "Đăng nhập"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </BottomSheet>
  );
}
