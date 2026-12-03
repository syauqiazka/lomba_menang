"use client";

import type { RefObject } from "react";

interface RippleWaveOverlayProps {
  fallbackWaveId: number;
  isFallbackActive: boolean;
  turbulenceRef: RefObject<SVGFETurbulenceElement | null>;
  displacementRef: RefObject<SVGFEDisplacementMapElement | null>;
}

export function RippleWaveOverlay({
  fallbackWaveId,
  isFallbackActive,
  turbulenceRef,
  displacementRef,
}: RippleWaveOverlayProps) {
  return (
    <>
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="fixed pointer-events-none overflow-hidden"
      >
        <defs>
          <filter
            id="water-transition-bend"
            x="-5%"
            y="-5%"
            width="110%"
            height="110%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              ref={turbulenceRef}
              type="fractalNoise"
              baseFrequency="0.012 0.016"
              numOctaves="2"
              seed="7"
              result="waterNoise"
            />
            <feDisplacementMap
              ref={displacementRef}
              in="SourceGraphic"
              in2="waterNoise"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <filter
            id="liquid-ripple-refract"
            x="-10%"
            y="-10%"
            width="120%"
            height="120%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.016 0.022"
              numOctaves="2"
              seed="7"
              result="rippleNoise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="rippleNoise"
              scale="16"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Concentric liquid shockwave disc captured into ::view-transition-new(ripple-wave) */}
      <div aria-hidden="true" className="ripple-wave-disc" />

      {/* Fallback expanding shockwave ring for browsers without document.startViewTransition */}
      {isFallbackActive ? (
        <div
          key={fallbackWaveId}
          aria-hidden="true"
          className="ripple-fallback-ring fixed pointer-events-none z-[35]"
        />
      ) : null}
    </>
  );
}
