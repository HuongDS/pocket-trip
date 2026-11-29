"use client";

import { Check, MapPin, Plus } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { formatDateRangeVN, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Trip } from "@/types/pockettrip";

export interface TripSwitcherSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trips: readonly Trip[];
  activeTripId: string;
  onSelectTrip: (tripId: string) => void;
  onOpenNewTrip: () => void;
}

export function TripSwitcherSheet({
  open,
  onOpenChange,
  trips,
  activeTripId,
  onSelectTrip,
  onOpenNewTrip,
}: TripSwitcherSheetProps) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Chọn chuyến đi"
      description="Chuyển đổi nhanh giữa các chuyến đi đã lưu trên thiết bị"
    >
      <div className="space-y-2.5 pb-2">
        {trips.length === 0 ? (
          <div className="rounded-xl border border-border bg-secondary/40 p-4 text-center">
            <p className="text-sm font-semibold text-foreground">
              Chưa có chuyến đi nào
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Nhấn nút bên dưới để tạo chuyến đi đầu tiên của bạn.
            </p>
          </div>
        ) : null}
        {trips.map((trip) => {
          const isCurrent = trip.id === activeTripId;
          const dateRange = formatDateRangeVN(trip.startDate, trip.endDate);
          const safeDateRange =
            dateRange && dateRange !== "--/--/----"
              ? dateRange
              : "Chưa chọn ngày";

          return (
            <button
              key={trip.id}
              type="button"
              aria-current={isCurrent ? "true" : "false"}
              data-state={isCurrent ? "active" : "inactive"}
              onClick={() => {
                onSelectTrip(trip.id);
                onOpenChange(false);
              }}
              className={cn(
                "touch-target flex min-h-[60px] w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                isCurrent
                  ? "border-primary bg-accent text-accent-foreground"
                  : "border-border bg-card text-foreground hover:bg-secondary"
              )}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {trip.title}
                  </span>
                  {isCurrent ? (
                    <span className="shrink-0 rounded-md bg-primary px-1.5 py-0.5 text-[11px] font-medium text-primary-foreground">
                      Đang chọn
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted-foreground tabular-nums">
                  <MapPin
                    className="size-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span className="truncate">{trip.destination}</span>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0 tabular-nums">{safeDateRange}</span>
                </p>
                <p className="mt-0.5 text-xs font-medium text-foreground tabular-nums">
                  Ngân sách: {formatVND(trip.totalBudget)}
                </p>
              </div>

              {isCurrent ? (
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check
                    className="lucide-check size-4"
                    data-icon="check"
                    aria-hidden="true"
                  />
                </span>
              ) : null}
            </button>
          );
        })}

        <div className="pt-2">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onOpenNewTrip();
            }}
            className="touch-target inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-primary bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            <span>+ Tạo chuyến đi mới</span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
