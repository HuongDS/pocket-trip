"use client";

import * as React from "react";
import { Crown, LogOut, Phone, ShieldAlert, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import { formatVND } from "@/lib/format";
import { normalizePhone } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { ExpenseItem, TripMember } from "@/types/pockettrip";

export interface GroupMembersSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: readonly TripMember[];
  currentMemberId: string;
  isOwner: boolean;
  expenses: readonly ExpenseItem[];
  onInviteByPhone: (
    phone: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onRemoveMember: (memberId: string) => void;
  onLeaveTrip?: () => Promise<boolean>;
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
  isOwner,
  expenses,
  onInviteByPhone,
  onRemoveMember,
  onLeaveTrip,
}: GroupMembersSheetProps) {
  const [phone, setPhone] = React.useState("");
  const [isInviting, setIsInviting] = React.useState(false);
  const [isLeaving, setIsLeaving] = React.useState(false);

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
    if (!isOwner) {
      toast.error("Chỉ Trưởng nhóm mới có quyền mời thành viên.");
      return;
    }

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
      setIsInviting(true);
      const res = await onInviteByPhone(normalizedPhone);
      if (res.ok) {
        setPhone("");
        toast.success(`Đã mời số điện thoại ${normalizedPhone} vào nhóm.`);
      }
    } finally {
      setIsInviting(false);
    }
  };

  const handleLeaveTrip = async () => {
    if (!onLeaveTrip || isOwner) return;
    try {
      setIsLeaving(true);
      const ok = await onLeaveTrip();
      if (ok) {
        toast.success("Bạn đã rời khỏi nhóm chuyến đi.");
        onOpenChange(false);
      }
    } finally {
      setIsLeaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Nhóm chuyến đi"
      description={
        isOwner
          ? "Bạn là Trưởng nhóm — có quyền mời và quản lý thành viên qua SĐT"
          : "Danh sách thành viên cùng tham gia chuyến đi này"
      }
    >
      <div className="space-y-4 pb-2">
        {isOwner ? (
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
                placeholder="Nhập SĐT đã tạo tài khoản"
                className="touch-target min-h-[44px] bg-background text-foreground tabular-nums"
              />
              <p className="text-[11px] text-muted-foreground">
                Tên thành viên sẽ được lấy tự động từ tài khoản gắn với SĐT này.
              </p>
            </div>

            <button
              type="submit"
              disabled={isInviting}
              className="touch-target inline-flex min-h-[44px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
            >
              <UserPlus className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {isInviting
                  ? "Đang tìm tài khoản & mời..."
                  : "Mời vào nhóm theo SĐT"}
              </span>
            </button>
          </form>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-border bg-secondary/50 p-3 text-xs text-muted-foreground">
            <ShieldAlert
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p>
              Bạn đang là <strong className="text-foreground">Thành viên</strong>{" "}
              của chuyến đi này. Chỉ{" "}
              <strong className="text-foreground">Trưởng nhóm</strong> mới có
              quyền mời thêm hoặc xóa thành viên.
            </p>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground">
              Thành viên trong nhóm ({members.length})
            </p>
          </div>

          <div className="space-y-2">
            {members.map((member) => {
              const isMe = member.id === currentMemberId;
              const isMemberOwner = member.role === "owner";
              const memberSpent = spentByMember.get(member.id) ?? 0;

              return (
                <div
                  key={member.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl border p-3.5",
                    isMe
                      ? "border-primary/40 bg-accent/60 text-foreground"
                      : "border-border bg-card text-foreground"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-foreground">
                        {member.name}
                      </span>
                      {isMemberOwner ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          <Crown className="size-3" aria-hidden="true" />
                          <span>Trưởng nhóm</span>
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          Thành viên
                        </span>
                      )}
                      {isMe ? (
                        <span className="shrink-0 rounded-md bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                          Bạn
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
                        <Phone
                          className="size-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span className="tabular-nums">{member.phone}</span>
                      </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        Đã chi: {formatVND(memberSpent)}
                      </span>
                    </div>
                  </div>

                  {isOwner && !isMemberOwner && !isMe ? (
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveMember(member.id);
                        toast.success(`Đã xóa ${member.name} khỏi nhóm.`);
                      }}
                      aria-label={`Xóa thành viên ${member.name}`}
                      className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {!isOwner && onLeaveTrip ? (
          <div className="border-t border-border pt-3">
            <button
              type="button"
              disabled={isLeaving}
              onClick={handleLeaveTrip}
              className="touch-target inline-flex min-h-[44px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {isLeaving ? "Đang rời nhóm..." : "Rời khỏi nhóm chuyến đi này"}
              </span>
            </button>
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}
