import React from "react";
import { cn } from "@/lib/utils";

export function BrandMark({
  className,
  showWordmark = true,
}: {
  className?: string;
  showWordmark?: boolean;
}) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span className="inline-flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/25">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect x="4" y="14" width="5.5" height="5.5" rx="1.5" fill="currentColor" />
          <rect x="9.5" y="9" width="5.5" height="5.5" rx="1.5" fill="currentColor" fillOpacity="0.92" />
          <rect x="14.5" y="4" width="5.5" height="5.5" rx="1.5" fill="currentColor" fillOpacity="0.82" />
        </svg>
      </span>
      {showWordmark && (
        <span className="text-[19px] font-bold tracking-tight text-foreground">
          Socialize
        </span>
      )}
    </div>
  );
}
