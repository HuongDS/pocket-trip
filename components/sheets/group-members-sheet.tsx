"use client";

import * as React from "react";
import { Check, Phone, Trash2, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import { formatVND } from "@/lib/format";
import { normalizePhone, type NewMemberInput } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { AuthUser, ExpenseItem, TripMember } from "@/types/pockettrip";

export interface GroupMembersSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: readonly TripMember[];
  currentMemberId: string;
  expenses: readonly ExpenseItem[];
  onInviteMember: (input: NewMemberInput) => void;
  onSelectCurrentMember: (memberId: string) => void;
  onRemoveMember: (memberId: string) => void;
  onOpenAuthSheet?: () => void;
}

function isValidVietnameseOrIntlPhone(raw: string): boolean {
  const cleaned = normalizePhone(raw);
  return /^\+?\d{9,15}$/.test(cleaned);
}

export function GroupMembersSheet({
  open,
  onOpenChange,
  members,
  currentMemberId,
  expenses,
  onInviteMember,
  onSelectCurrentMember,
  onRemoveMember,
  onOpenAuthSheet,
}: GroupMembersSheetProps) {
  const [phone, setPhone] = React.useState("");
  const [isLookingUp, setIsLookingUp] = React.useState(false);

  const spentByMember = React.useMemo(() => {
    const map = new Map<string, number>();
    const defaultMemberId = members[0]?.id ?? "";
    for (const exp of expenses) {
      const payerId =
        exp.paidByMemberId && members.some((m) => m.id === exp.paidByMemberId)
          ? exp.paidByMemberId
          : defaultMemberId;
      if (payerId) {
        map.set(payerId, (map.get(payerId) ?? 0) + exp.amountInBase);
      }
    }
    return map;
  }, [expenses, members]);

  const handleInviteSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    const normalizedPhone = normalizePhone(phone);
    if (!isValidVietnameseOrIntlPhone(normalizedPhone)) {
      toast.info("Vui lòng nhập số điện thoại hợp lệ (9–15 chữ số).");
      return;
    }

    const isDuplicate = members.some(
      (m) => normalizePhone(m.phone) === normalizedPhone
    );
    if (isDuplicate) {
      toast.info("Số điện thoại này đã có trong nhóm chuyến đi.");
      return;
    }

    try {
      setIsLookingUp(true);
      const response = await fetch(
        `/api/users/lookup?phone=${encodeURIComponent(normalizedPhone)}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );
      const data = (await response.json()) as {
        ok?: boolean;
        user?: AuthUser;
        error?: string;
      };

      if (!response.ok || !data.ok || !data.user) {
        toast.error(
          data.error ||
            "Không tìm thấy tài khoản nào đăng ký với số điện thoại này."
        );
        return;
      }

      onInviteMember({
        name: data.user.name,
        phone: data.user.phone,
      });
      setPhone("");
      toast.success(
        `Đã mời ${data.user.name} (${data.user.phone}) vào nhóm chuyến đi.`
      );
    } catch {
      toast.error("Không thể tra cứu tài khoản theo số điện thoại lúc này.");
    } finally {
      setIsLookingUp(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Nhóm chuyến đi & Mời theo SĐT"
      description="Nhập SĐT đã đăng ký tài khoản — hệ thống tự động lấy tên của người dùng đó"
    >
      <div className="space-y-4 pb-2">
        <form
          onSubmit={handleInviteSubmit}
          className="space-y-2.5 rounded-xl border border-border bg-secondary/40 p-3"
        >
          <p className="text-xs font-semibold text-foreground">
            Mời thành viên qua Số điện thoại đã đăng ký tài khoản
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="invite-member-phone"
              className="block text-xs font-medium text-foreground"
            >
              Số điện thoại người nhận lời mời *
            </label>
            <Input
              id="invite-member-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Nhập SĐT đã tạo tài khoản (VD: 0938112233)"
              className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
            />
            <p className="text-[11px] text-muted-foreground">
              Tên thành viên sẽ được lấy tự động từ tài khoản gắn với SĐT này.
            </p>
          </div>

          <button
            type="submit"
            disabled={isLookingUp}
            className="touch-target inline-flex min-h-[44px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserPlus className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {isLookingUp
                ? "Đang tìm tài khoản theo SĐT..."
                : "Mời vào nhóm theo SĐT"}
            </span>
          </button>

          {onOpenAuthSheet ? (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onOpenAuthSheet();
              }}
              className="touch-target inline-flex min-h-[44px] min-w-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span>Chưa có tài khoản? Mở trang Đăng ký / Đăng nhập</span>
            </button>
          ) : null}
        </form>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground">
              Thành viên trong nhóm ({members.length})
            </p>
            <span className="text-[11px] text-muted-foreground">
              Người tạo khoản chi
            </span>
          </div>

          <div className="space-y-2">
            {members.map((member) => {
              const isMe = member.id === currentMemberId;
              const memberSpent = spentByMember.get(member.id) ?? 0;

              return (
                <div
                  key={member.id}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-xl border p-3",
                    isMe
                      ? "border-primary bg-accent text-accent-foreground"
                      : "border-border bg-card text-foreground"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-foreground">
                        {member.name}
                      </span>
                      {isMe ? (
                        <span className="shrink-0 rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                          Người tạo (Tôi)
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                      <Phone
                        className="size-3 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">{member.phone}</span>
                    </p>
                    <p className="mt-1 text-xs font-semibold text-foreground tabular-nums">
                      Đã chi: {formatVND(memberSpent)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCurrentMember(member.id);
                        toast.success(
                          `Đã đặt "${member.name}" làm người tạo khoản chi mặc định.`
                        );
                      }}
                      aria-label={
                        isMe
                          ? `Đang chọn ${member.name} là người tạo`
                          : `Đặt ${member.name} làm người tạo`
                      }
                      className={cn(
                        "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        isMe
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-secondary text-foreground hover:bg-muted"
                      )}
                    >
                      {isMe ? (
                        <>
                          <Check className="size-3.5" aria-hidden="true" />
                          <span>Đang chọn</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="size-3.5" aria-hidden="true" />
                          <span>Chọn tôi</span>
                        </>
                      )}
                    </button>

                    {members.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveMember(member.id);
                          toast.success(`Đã xóa ${member.name} khỏi nhóm.`);
                        }}
                        aria-label={`Xóa thành viên ${member.name}`}
                        className="touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-secondary text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
