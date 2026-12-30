import React from "react";

/**
 * Hidden SVG optical lens filter for iOS 26-style Liquid Glass surfaces.
 * Smoothly blurs and gently refracts background luminance so photos melt
 * into silky glass without harsh unblurred edges behind tab icons/labels.
 */
export function LiquidGlassFilterSVG() {
  return (
    <svg
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter
          id="liquid-glass-refraction"
          x="-15%"
          y="-15%"
          width="130%"
          height="130%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="frosted" />
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.01 0.015"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="4" result="softNoise" />
          <feDisplacementMap
            in="frosted"
            in2="softNoise"
            scale="14"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
