"use client";

import { Calendar, ChevronDown, MapPin } from "lucide-react";
import { formatDateRangeVN } from "@/lib/format";
import type { Trip } from "@/types/pockettrip";

export interface TopHeaderProps {
  activeTrip: Trip | null;
  onOpenTripSwitcher: () => void;
}

export function TopHeader({ activeTrip, onOpenTripSwitcher }: TopHeaderProps) {
  const title = activeTrip?.title?.trim() || "Chưa có chuyến đi";
  const destination =
    activeTrip?.destination?.trim() || "Nhấn để tạo chuyến đi mới";
  const rawDateRange = activeTrip
    ? formatDateRangeVN(activeTrip.startDate, activeTrip.endDate)
    : "";
  const dateDisplay =
    rawDateRange && rawDateRange !== "--/--/----"
      ? rawDateRange
      : activeTrip
        ? "Chưa chọn ngày"
        : "Bắt đầu ngay";

  return (
    <header className="sticky top-0 z-20 w-full border-b border-border bg-background px-3 py-2.5">
      <button
        type="button"
        onClick={onOpenTripSwitcher}
        aria-label={`Chuyển chuyến đi: ${title}`}
        className="touch-target flex min-h-[52px] w-full items-center justify-between gap-2.5 rounded-xl border border-border bg-secondary/60 px-3 py-2 text-left text-foreground transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold tracking-tight text-foreground">
              {title}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
            <span className="inline-flex max-w-full items-center gap-1 truncate">
              <MapPin
                className="size-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="truncate">{destination}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
              <Calendar
                className="size-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="tabular-nums">{dateDisplay}</span>
            </span>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-background px-2 py-1 text-xs font-medium text-foreground shadow-2xs">
          <span>Đổi</span>
          <ChevronDown className="size-3.5 text-primary" aria-hidden="true" />
        </span>
      </button>
    </header>
  );
}
