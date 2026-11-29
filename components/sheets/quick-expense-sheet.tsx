"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import type {
  NewExpenseInput,
  TripDayOption,
  UpdateExpenseInput,
} from "@/lib/store";
import { cn } from "@/lib/utils";
import type {
  ExpenseCategory,
  ExpenseItem,
  TripMember,
} from "@/types/pockettrip";

export interface QuickExpenseSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingExpense?: ExpenseItem | null;
  tripDays?: readonly TripDayOption[];
  members?: readonly TripMember[];
  defaultPayerId?: string;
  defaultDate?: string;
  onAddExpense?: (input: NewExpenseInput) => void;
  onUpdateExpense?: (id: string, updates: UpdateExpenseInput) => void;
  onDeleteExpense?: (id: string) => void;
}

interface CategoryOption {
  key: ExpenseCategory;
  label: string;
}

export const EXPENSE_CATEGORIES: readonly CategoryOption[] = [
  { key: "food", label: "Ăn uống" },
  { key: "hotel", label: "Khách sạn" },
  { key: "transport", label: "Di chuyển" },
  { key: "ticket", label: "Vé / Tham quan" },
  { key: "shopping", label: "Mua sắm" },
  { key: "other", label: "Khác" },
];

function parsePositiveAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("-")) {
    return null;
  }
  const digitsOnly = trimmed.replace(/[.,\s]/g, "");
  if (!/^\d+$/.test(digitsOnly)) {
    return null;
  }
  const value = Number.parseInt(digitsOnly, 10);
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

function QuickExpenseForm({
  onOpenChange,
  editingExpense,
  tripDays = [],
  members = [],
  defaultPayerId = "",
  defaultDate = "2026-12-10",
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}: Omit<QuickExpenseSheetProps, "open">) {
  const initialPayerId =
    (editingExpense?.paidByMemberId &&
    members.some((m) => m.id === editingExpense.paidByMemberId)
      ? editingExpense.paidByMemberId
      : defaultPayerId) ||
    members[0]?.id ||
    "";

  const [amount, setAmount] = React.useState(
    editingExpense ? String(editingExpense.amountInBase) : ""
  );
  const [category, setCategory] = React.useState<ExpenseCategory>(
    editingExpense?.category ?? "food"
  );
  const [paidByMemberId, setPaidByMemberId] =
    React.useState<string>(initialPayerId);
  const [note, setNote] = React.useState(editingExpense?.note ?? "");
  const [selectedDay, setSelectedDay] = React.useState<number>(
    editingExpense?.dayNumber ?? tripDays[0]?.dayNumber ?? 1
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedAmount = parsePositiveAmount(amount);
    if (parsedAmount === null) {
      toast.info("Vui lòng nhập số tiền hợp lệ lớn hơn 0 ₫.");
      return;
    }

    const matchedDay = tripDays.find((d) => d.dayNumber === selectedDay);
    const expenseDate =
      matchedDay?.date ?? editingExpense?.date ?? defaultDate;
    const resolvedPayerId =
      paidByMemberId || defaultPayerId || members[0]?.id || undefined;

    if (editingExpense && onUpdateExpense) {
      onUpdateExpense(editingExpense.id, {
        amount: parsedAmount,
        category,
        date: expenseDate,
        dayNumber: selectedDay,
        note: note.trim(),
        paidByMemberId: resolvedPayerId,
      });
      toast.success("Đã cập nhật khoản chi tiêu.");
    } else if (onAddExpense) {
      onAddExpense({
        amount: parsedAmount,
        amountInBase: parsedAmount,
        currency: "VND",
        category,
        date: expenseDate,
        dayNumber: selectedDay,
        note: note.trim() || undefined,
        paidByMemberId: resolvedPayerId,
      });
      toast.success("Đã ghi khoản chi tiêu mới.");
    }
    onOpenChange(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5 pb-2">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="quick-expense-amount"
            className="block text-xs font-semibold text-foreground"
          >
            Số tiền (VND)
          </label>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums">
            VND (₫)
          </span>
        </div>
        <Input
          id="quick-expense-amount"
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Ví dụ: 120000"
          className="touch-target min-h-[48px] bg-background text-base font-semibold text-foreground tabular-nums"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="quick-expense-payer"
          className="block text-xs font-semibold text-foreground"
        >
          Người chi (mặc định là người tạo)
        </label>
        <select
          id="quick-expense-payer"
          value={paidByMemberId}
          onChange={(e) => setPaidByMemberId(e.target.value)}
          className="touch-target flex min-h-[44px] w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-medium text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
        >
          {members.length === 0 ? (
            <option value="">Bạn (Trưởng nhóm)</option>
          ) : (
            members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name} ({member.phone})
                {member.id === defaultPayerId ? " — Người tạo" : ""}
              </option>
            ))
          )}
        </select>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-foreground">
          Danh mục chi tiêu
        </p>
        <div className="grid grid-cols-2 gap-2">
          {EXPENSE_CATEGORIES.map((item) => {
            const isSelected = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setCategory(item.key)}
                className={cn(
                  "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary"
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {tripDays.length > 1 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-foreground">Ngày chi tiêu</p>
          <div className="flex flex-wrap gap-1.5">
            {tripDays.map((d) => {
              const active = selectedDay === d.dayNumber;
              return (
                <button
                  key={d.dayNumber}
                  type="button"
                  onClick={() => setSelectedDay(d.dayNumber)}
                  className={cn(
                    "touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-primary bg-accent text-accent-foreground"
                      : "border-border bg-card text-foreground hover:bg-secondary"
                  )}
                >
                  Ngày {d.dayNumber}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="quick-expense-note"
          className="block text-xs font-semibold text-foreground"
        >
          Ghi chú
        </label>
        <Input
          id="quick-expense-note"
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Mô tả khoản chi (ví dụ: Cà phê Túi Mơ To)"
          className="touch-target min-h-[44px] bg-background text-foreground"
        />
      </div>

      <div className="flex items-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="touch-target inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="touch-target inline-flex min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
        >
          {editingExpense ? "Cập nhật" : "Lưu khoản chi"}
        </button>
      </div>

      {editingExpense && onDeleteExpense ? (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => {
              onDeleteExpense(editingExpense.id);
              toast.success("Đã xóa khoản chi tiêu.");
              onOpenChange(false);
            }}
            className="touch-target inline-flex min-h-[44px] min-w-[44px] w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="size-4 shrink-0" aria-hidden="true" />
            <span>Xóa khoản chi này</span>
          </button>
        </div>
      ) : null}
    </form>
  );
}

export function QuickExpenseSheet({
  open,
  onOpenChange,
  editingExpense = null,
  tripDays = [],
  members = [],
  defaultPayerId = "",
  defaultDate = "2026-12-10",
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}: QuickExpenseSheetProps) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editingExpense ? "Chỉnh sửa khoản chi" : "Ghi chi tiêu nhanh"}
      description="Nhập nhanh khoản chi bằng VND (₫) dưới 5 giây"
    >
      <QuickExpenseForm
        key={`${open ? "open" : "closed"}-${editingExpense?.id ?? "new"}-${defaultPayerId}`}
        onOpenChange={onOpenChange}
        editingExpense={editingExpense}
        tripDays={tripDays}
        members={members}
        defaultPayerId={defaultPayerId}
        defaultDate={defaultDate}
        onAddExpense={onAddExpense}
        onUpdateExpense={onUpdateExpense}
        onDeleteExpense={onDeleteExpense}
      />
    </BottomSheet>
  );
}
