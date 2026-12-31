"use client";

import React from "react";
import { Clock } from "lucide-react";
import { useNow } from "@/lib/hooks/use-now";
import {
  formatRemainingEditTime,
  getRemainingEditMs,
} from "@/lib/domain/edit-window";

export function EditCountdownBadge({ createdAt }: { createdAt: string }) {
  const nowMs = useNow(1000);
  const label = formatRemainingEditTime(
    getRemainingEditMs(createdAt, new Date(nowMs))
  );
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary tabular-nums">
      <Clock className="size-3" />
      {label}
    </span>
  );
}
