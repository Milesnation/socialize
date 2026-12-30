"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { getInitials } from "@/lib/format";

interface UserAvatarProps {
  src?: string | null;
  name: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  ring?: boolean;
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
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-sky-100 to-blue-100 dark:from-zinc-800 dark:to-zinc-950 font-semibold text-primary flex items-center justify-center select-none",
        SIZE_MAP[size],
        ring && "ring-2 ring-primary/80 ring-offset-2 ring-offset-card",
        className
      )}
    >
      {showImage && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="size-full object-cover"
          loading="lazy"
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
}
