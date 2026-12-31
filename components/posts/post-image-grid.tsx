"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { getOptimizedMediaUrl } from "@/lib/media-url";
import type { PostImageItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PostImageGridProps {
  images: PostImageItem[];
  className?: string;
  priority?: boolean;
}

export function PostImageGrid({
  images,
  className,
  priority = false,
}: PostImageGridProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const sorted = [...images].sort((a, b) => a.order - b.order).slice(0, 4);
  const count = sorted.length;

  useEffect(() => {
    if (activeIndex === null || count <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        setActiveIndex((prev) => (prev === null ? null : (prev - 1 + count) % count));
      } else if (e.key === "ArrowRight") {
        setActiveIndex((prev) => (prev === null ? null : (prev + 1) % count));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, count]);

  if (!count) return null;

  const handlePrev = () => {
    if (activeIndex === null) return;
    setActiveIndex((activeIndex - 1 + count) % count);
  };

  const handleNext = () => {
    if (activeIndex === null) return;
    setActiveIndex((activeIndex + 1) % count);
  };

  return (
    <>
      <div
        className={cn(
          "mt-3 overflow-hidden rounded-2xl",
          count === 1 && "grid grid-cols-1",
          count === 2 && "grid grid-cols-2 gap-2",
          count === 3 && "grid grid-cols-2 gap-2",
          count === 4 && "grid grid-cols-2 gap-2",
          className
        )}
      >
        {sorted.map((img, idx) => {
          const isThreeHero = count === 3 && idx === 0;
          return (
            <button
              key={img.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`View photo ${idx + 1} of ${count}${img.alt ? `: ${img.alt}` : ""}`}
              className={cn(
                "group relative overflow-hidden rounded-xl bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                count === 1 && "aspect-[4/3] max-h-[460px] w-full",
                count === 2 && "aspect-[4/3] w-full",
                isThreeHero && "row-span-2 aspect-auto h-full min-h-[260px]",
                count === 3 && !isThreeHero && "aspect-[4/3] w-full",
                count === 4 && "aspect-[4/3] w-full"
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  getOptimizedMediaUrl(
                    img.url,
                    count === 1 ? 800 : 480,
                    count === 1 ? 78 : 76
                  ) ?? img.url
                }
                alt={img.alt || `Post photo ${idx + 1}`}
                className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                loading={priority ? "eager" : "lazy"}
                decoding="async"
                fetchPriority={priority && idx === 0 ? "high" : "auto"}
              />
            </button>
          );
        })}
      </div>

      {/* Lightbox */}
      <Dialog
        open={activeIndex !== null}
        onOpenChange={(open) => {
          if (!open) setActiveIndex(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-4xl border-none bg-black/95 p-0 text-white shadow-2xl sm:max-w-4xl"
        >
          <DialogTitle className="sr-only">Image preview</DialogTitle>
          {activeIndex !== null && sorted[activeIndex] && (
            <div className="relative flex items-center justify-center p-4 sm:p-6">
              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                aria-label="Close image preview"
                className="absolute top-3 right-3 z-20 inline-flex size-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition-colors hover:bg-white/25"
              >
                <X className="size-5" />
              </button>

              {count > 1 && (
                <span className="absolute top-4 left-4 z-20 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tabular-nums backdrop-blur-sm">
                  {activeIndex + 1} / {count}
                </span>
              )}

              {count > 1 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous image"
                  className="absolute left-3 z-20 inline-flex size-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                >
                  <ChevronLeft className="size-5" />
                </button>
              )}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  getOptimizedMediaUrl(sorted[activeIndex].url, 1200, 82) ??
                  sorted[activeIndex].url
                }
                alt={sorted[activeIndex].alt || "Full size image"}
                className="max-h-[82vh] max-w-full rounded-xl object-contain"
              />

              {count > 1 && (
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next image"
                  className="absolute right-3 z-20 inline-flex size-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                >
                  <ChevronRight className="size-5" />
                </button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
