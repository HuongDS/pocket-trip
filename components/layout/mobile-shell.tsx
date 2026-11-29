import * as React from "react";

export function MobileShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-testid="mobile-shell"
      className="max-w-[430px] mx-auto min-h-dvh bg-background text-foreground relative flex flex-col overflow-x-hidden sm:border-x sm:border-border sm:shadow-sm"
    >
      {children}
    </div>
  );
}
