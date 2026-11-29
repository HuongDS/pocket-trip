"use client";

import * as React from "react";
import {
  CalendarDays,
  Compass,
  MapPinned,
  Plus,
  ReceiptText,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type AppTabKey =
  | "overview"
  | "itinerary"
  | "places"
  | "expenses"
  | "settings";

export interface NavItemConfig {
  key: AppTabKey;
  label: string;
  ariaLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: readonly NavItemConfig[] = [
  {
    key: "overview",
    label: "Tổng quan",
    ariaLabel: "Tổng quan",
    icon: Compass,
  },
  {
    key: "itinerary",
    label: "Lịch trình",
    ariaLabel: "Lịch trình",
    icon: CalendarDays,
  },
  {
    key: "places",
    label: "Địa điểm",
    ariaLabel: "Địa điểm",
    icon: MapPinned,
  },
  {
    key: "expenses",
    label: "Chi tiêu",
    ariaLabel: "Chi tiêu",
    icon: ReceiptText,
  },
  {
    key: "settings",
    label: "Cài đặt",
    ariaLabel: "Cài đặt / Sao lưu",
    icon: Settings,
  },
];

export interface BottomNavProps {
  activeTab: AppTabKey;
  onSelectTab: (tab: AppTabKey) => void;
  onOpenQuickAdd: () => void;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  onOpenQuickAdd,
}: BottomNavProps) {
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const nextIndex = (index + 1) % NAV_ITEMS.length;
      onSelectTab(NAV_ITEMS[nextIndex].key);
      tabRefs.current[nextIndex]?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prevIndex = (index - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
      onSelectTab(NAV_ITEMS[prevIndex].key);
      tabRefs.current[prevIndex]?.focus();
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-[430px] flex-col">
      <div className="flex justify-end px-4 pb-2.5">
        <button
          type="button"
          onClick={onOpenQuickAdd}
          aria-label="Ghi chi tiêu nhanh"
          className="touch-target pointer-events-auto inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="size-5 shrink-0" aria-hidden="true" />
          <span>Chi tiêu</span>
        </button>
      </div>

      <nav
        aria-label="Điều hướng chính"
        style={{
          paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))",
        }}
        className="pointer-events-auto w-full border-t border-border bg-background px-1 pt-1.5 pb-safe shadow-xs"
      >
        <div role="tablist" className="grid grid-cols-5 gap-0.5">
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-label={item.ariaLabel}
                aria-selected={isActive ? "true" : "false"}
                aria-current={isActive ? "page" : undefined}
                data-state={isActive ? "active" : "inactive"}
                onClick={() => onSelectTab(item.key)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  "touch-target flex min-h-[48px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "bg-accent font-semibold text-accent-foreground"
                    : "font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon
                  className={cn(
                    "size-4 shrink-0",
                    isActive ? "text-primary" : "text-muted-foreground"
                  )}
                  aria-hidden="true"
                />
                <span className="w-full truncate text-[11px] leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
