"use client";

export function RippleWaveOverlay({
  fallbackWaveId,
  isFallbackActive,
}: {
  fallbackWaveId: number;
  isFallbackActive: boolean;
}) {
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

      {/* Concentric liquid blur/distortion shockwave disc captured at z-[10000] */}
      <div
        aria-hidden="true"
        className="ripple-wave-disc fixed pointer-events-none z-[10000]"
      />

      {/* Fallback expanding shockwave ring for browsers without document.startViewTransition */}
      {isFallbackActive ? (
        <div
          key={fallbackWaveId}
          aria-hidden="true"
          className="ripple-fallback-ring fixed pointer-events-none z-[10000]"
        />
      ) : null}
    </>
  );
}
