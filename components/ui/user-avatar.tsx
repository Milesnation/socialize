"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { getInitials } from "@/lib/format";
import { getOptimizedMediaUrl } from "@/lib/media-url";

interface UserAvatarProps {
  src?: string | null;
  name: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  ring?: boolean;
  priority?: boolean;
}

const SIZE_MAP = {
  xs: "size-7 text-[10px]",
  sm: "size-9 text-xs",
  md: "size-10 text-xs",
  lg: "size-12 text-sm",
  xl: "size-20 sm:size-24 text-xl",
};

export function UserAvatar({
  src,
  name,
  size = "md",
  className,
  ring = false,
  priority = false,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const optimizedSrc = getOptimizedMediaUrl(
    src,
    size === "xl" ? 256 : 96,
    size === "xl" ? 80 : 75
  );
  const showImage = Boolean(optimizedSrc) && failedSrc !== optimizedSrc;

  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-sky-100 to-blue-100 dark:from-zinc-800 dark:to-zinc-950 font-semibold text-primary flex items-center justify-center select-none",
        SIZE_MAP[size],
        ring && "ring-2 ring-primary/80 ring-offset-2 ring-offset-card",
        className
      )}
    >
      {showImage && optimizedSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={optimizedSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(optimizedSrc)}
          className="size-full object-cover"
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
}
