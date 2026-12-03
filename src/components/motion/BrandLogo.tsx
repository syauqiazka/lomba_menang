"use client";

import { motion } from "framer-motion";

interface BrandLogoProps {
  className?: string;
  reducedMotion?: boolean;
}

const EXPO_EASE: [number, number, number, number] = [0.76, 0, 0.24, 1];

export function BrandLogo({
  className = "w-44 h-44 sm:w-52 sm:h-52",
  reducedMotion = false,
}: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Logo ResQMap"
    >
      <defs>
        <radialGradient id="resqmap-core-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F2B129" stopOpacity="0.45" />
          <stop offset="65%" stopColor="#F2B129" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#F2B129" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Layer 1: Symmetrical geometric folded-map wings & pointer shield */}
      <g id="logo-wings">
        {/* Top inner shoulder triangles */}
        <motion.polygon
          points="90,64 106,72 90,88"
          fill="#F4F4F0"
          initial={reducedMotion ? false : { opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.65,
            delay: reducedMotion ? 0 : 0.95,
            ease: EXPO_EASE,
          }}
        />
        <motion.polygon
          points="150,64 150,88 134,72"
          fill="#F4F4F0"
          initial={reducedMotion ? false : { opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.65,
            delay: reducedMotion ? 0 : 0.95,
            ease: EXPO_EASE,
          }}
        />

        {/* Middle inner map fold panels */}
        <motion.polygon
          points="90,108 117,134 117,164 90,152"
          fill="#F4F4F0"
          initial={reducedMotion ? false : { opacity: 0, x: 14, scale: 0.92 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.7,
            delay: reducedMotion ? 0 : 1.05,
            ease: EXPO_EASE,
          }}
        />
        <motion.polygon
          points="150,108 150,152 123,164 123,134"
          fill="#F4F4F0"
          initial={reducedMotion ? false : { opacity: 0, x: -14, scale: 0.92 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.7,
            delay: reducedMotion ? 0 : 1.05,
            ease: EXPO_EASE,
          }}
        />

        {/* Outer symmetrical map wing panels */}
        <motion.polygon
          points="54,80 84,64 84,152 54,166"
          fill="#F4F4F0"
          initial={reducedMotion ? false : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.75,
            delay: reducedMotion ? 0 : 1.18,
            ease: EXPO_EASE,
          }}
        />
        <motion.polygon
          points="156,64 186,80 186,166 156,152"
          fill="#F4F4F0"
          initial={reducedMotion ? false : { opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.75,
            delay: reducedMotion ? 0 : 1.18,
            ease: EXPO_EASE,
          }}
        />

        {/* Bottom split map-pin pointer tip */}
        <motion.polygon
          points="90,158 117,170 117,206"
          fill="#F4F4F0"
          initial={reducedMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.65,
            delay: reducedMotion ? 0 : 1.28,
            ease: EXPO_EASE,
          }}
        />
        <motion.polygon
          points="150,158 123,206 123,170"
          fill="#F4F4F0"
          initial={reducedMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.65,
            delay: reducedMotion ? 0 : 1.28,
            ease: EXPO_EASE,
          }}
        />
      </g>

      {/* Layer 2: 4-pointed compass star rotating and drawing around core */}
      <motion.g
        id="logo-compass"
        style={{ originX: "120px", originY: "96px" }}
        initial={reducedMotion ? false : { rotate: -45, scale: 0.85, opacity: 0 }}
        animate={{ rotate: 0, scale: 1, opacity: 1 }}
        transition={{
          duration: reducedMotion ? 0.2 : 1.05,
          delay: reducedMotion ? 0 : 0.5,
          ease: EXPO_EASE,
        }}
      >
        {/* Canvas-matched backing cutout separating compass cleanly from wings */}
        <polygon
          points="120,44 134,82 172,96 134,110 120,148 106,110 68,96 106,82"
          fill="#122C38"
        />

        {/* Animated precision compass star outline */}
        <motion.path
          d="M 120 52 L 131 85 L 164 96 L 131 107 L 120 140 L 109 107 L 76 96 L 109 85 Z"
          stroke="#F4F4F0"
          strokeWidth="3.5"
          strokeLinejoin="miter"
          fill="none"
          initial={reducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.95,
            delay: reducedMotion ? 0 : 0.55,
            ease: EXPO_EASE,
          }}
        />

        {/* Faceted off-white compass blades matching emblem geometry */}
        <motion.g
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            duration: reducedMotion ? 0.15 : 0.45,
            delay: reducedMotion ? 0 : 1.05,
            ease: EXPO_EASE,
          }}
        >
          <polygon points="120,52 131,85 120,96" fill="#F4F4F0" />
          <polygon points="164,96 131,107 120,96" fill="#F4F4F0" />
          <polygon points="120,140 109,107 120,96" fill="#F4F4F0" />
          <polygon points="76,96 109,85 120,96" fill="#F4F4F0" />
        </motion.g>
      </motion.g>

      {/* Layer 3: Central amber-gold waypoint core */}
      <motion.g
        id="logo-core"
        style={{ originX: "120px", originY: "96px" }}
        initial={reducedMotion ? false : { scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{
          duration: reducedMotion ? 0.15 : 0.55,
          delay: reducedMotion ? 0 : 0.35,
          ease: EXPO_EASE,
        }}
      >
        <motion.circle
          cx="120"
          cy="96"
          r="26"
          fill="url(#resqmap-core-glow)"
          animate={
            reducedMotion
              ? undefined
              : { scale: [0.85, 1.2, 1], opacity: [0, 0.9, 0.55] }
          }
          transition={{
            duration: 1.4,
            delay: 0.4,
            ease: "easeOut",
          }}
        />
        <circle cx="120" cy="96" r="18" fill="#122C38" />
        <circle cx="120" cy="96" r="11.5" fill="#F2B129" />
      </motion.g>
    </svg>
  );
}
