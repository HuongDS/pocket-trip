"use client";

import * as React from "react";
import { CalendarDays, Clapperboard, Link2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import { formatDateVN } from "@/lib/format";
import type {
  NewTrendInput,
  TripDayOption,
  UpdateTrendInput,
} from "@/lib/store";
import { cn } from "@/lib/utils";
import type { TrendItem } from "@/types/pockettrip";

export interface TrendItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTrend?: TrendItem | null;
  tripDays?: readonly TripDayOption[];
  onAdd: (input: NewTrendInput) => void;
  onUpdate: (id: string, updates: UpdateTrendInput) => void;
  onDelete: (id: string) => void;
}

export function normalizeTikTokUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function TrendItemForm({
  onOpenChange,
  editingTrend,
  tripDays = [],
  onAdd,
  onUpdate,
  onDelete,
}: Omit<TrendItemSheetProps, "open">) {
  const [title, setTitle] = React.useState(editingTrend?.title ?? "");
  const [tiktokUrl, setTiktokUrl] = React.useState(
    editingTrend?.tiktokUrl ?? ""
  );
  const [description, setDescription] = React.useState(
    editingTrend?.description ?? ""
  );
  const [dayNumber, setDayNumber] = React.useState<number | null>(
    editingTrend?.dayNumber ?? null
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.info("Vui lòng nhập tên trend hoặc ý tưởng clip.");
      return;
    }

    const normalizedUrl = normalizeTikTokUrl(tiktokUrl);
    if (!normalizedUrl || !isValidHttpUrl(normalizedUrl)) {
      toast.info("Vui lòng dán link clip TikTok hợp lệ.");
      return;
    }

    if (editingTrend) {
      onUpdate(editingTrend.id, {
        title: trimmedTitle,
        tiktokUrl: normalizedUrl,
        description: description.trim(),
        dayNumber,
      });
      toast.success("Đã cập nhật ghi chú trend.");
    } else {
      onAdd({
        title: trimmedTitle,
        tiktokUrl: normalizedUrl,
        description: description.trim() || undefined,
        dayNumber: dayNumber ?? undefined,
      });
      toast.success("Đã lưu trend TikTok mới.");
    }

    onOpenChange(false);
  };

  const handleDelete = () => {
    if (!editingTrend) return;
    onDelete(editingTrend.id);
    toast.success("Đã xóa trend khỏi danh sách.");
    onOpenChange(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label
          htmlFor="trend-title"
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
        >
          <Clapperboard
            className="size-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>Tên trend / Ý tưởng clip *</span>
        </label>
        <Input
          id="trend-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="VD: Biến hình săn mây Cầu Đất, CapCut transition..."
          className="min-h-[44px] rounded-xl text-sm"
          required
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="trend-url"
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
        >
          <Link2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>Link clip TikTok *</span>
        </label>
        <Input
          id="trend-url"
          type="url"
          inputMode="url"
          value={tiktokUrl}
          onChange={(e) => setTiktokUrl(e.target.value)}
          placeholder="https://vt.tiktok.com/... hoặc https://www.tiktok.com/..."
          className="min-h-[44px] rounded-xl text-sm"
          required
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="trend-description"
          className="text-xs font-semibold text-foreground"
        >
          Mô tả chi tiết (góc quay, trang phục, đạo cụ, nhạc...)
        </label>
        <textarea
          id="trend-description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="VD: Quay lúc 6h sáng ở đồi chè, mặc áo len trắng, lấy góc rộng 0.5x rồi cắt nhịp lúc giơ ly cà phê..."
          className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
      </div>

      {tripDays.length > 0 ? (
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <CalendarDays
              className="size-3.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>Ngày dự kiến quay (tuỳ chọn)</span>
          </span>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setDayNumber(null)}
              className={cn(
                "touch-target min-h-[40px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                dayNumber === null
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-secondary/50 text-foreground hover:bg-muted"
              )}
            >
              Chưa xếp ngày
            </button>
            {tripDays.map((day) => {
              const isSelected = dayNumber === day.dayNumber;
              return (
                <button
                  key={day.dayNumber}
                  type="button"
                  onClick={() => setDayNumber(day.dayNumber)}
                  className={cn(
                    "touch-target min-h-[40px] shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums",
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary/50 text-foreground hover:bg-muted"
                  )}
                >
                  <span>Ngày {day.dayNumber}</span>
                  {day.date ? (
                    <span className="ml-1 opacity-80">
                      ({formatDateVN(day.date).slice(0, 5)})
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex items-center gap-2 pt-2">
        {editingTrend ? (
          <button
            type="button"
            onClick={handleDelete}
            aria-label="Xóa trend này"
            className="touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/10 px-3 text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="touch-target inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-border bg-secondary px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="touch-target inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {editingTrend ? "Cập nhật" : "Lưu trend"}
        </button>
      </div>
    </form>
  );
}

export function TrendItemSheet({
  open,
  onOpenChange,
  editingTrend,
  tripDays,
  onAdd,
  onUpdate,
  onDelete,
}: TrendItemSheetProps) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editingTrend ? "Chỉnh sửa Trend TikTok" : "Thêm Trend TikTok mới"}
      description="Lưu lại link clip TikTok và mô tả chi tiết để không bỏ sót ý tưởng quay trong chuyến đi."
    >
      <TrendItemForm
        key={`${editingTrend?.id ?? "new"}-${open ? "open" : "closed"}`}
        onOpenChange={onOpenChange}
        editingTrend={editingTrend}
        tripDays={tripDays}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </BottomSheet>
  );
}
