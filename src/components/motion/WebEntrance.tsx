"use client";

import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
} from "framer-motion";
import { BrandLogo } from "@/components/motion/BrandLogo";

interface WebEntranceProps {
  onComplete?: () => void;
  oncePerSession?: boolean;
}

const SESSION_FLAG_KEY = "hasSeenIntro";
const CURTAIN_EASE: [number, number, number, number] = [0.76, 0, 0.24, 1];
const COUNTER_EASE: [number, number, number, number] = [0.22, 0.85, 0.36, 1];

export function WebEntrance({
  onComplete,
  oncePerSession = true,
}: WebEntranceProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const [counter, setCounter] = useState(0);

  const progressMv = useMotionValue(0);
  const dotTrackX = useTransform(progressMv, [0, 1], ["-100%", "0%"]);

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isDesktopViewport = window.matchMedia("(min-width: 1024px)").matches;
    if (!isDesktopViewport) {
      const mobileSkipRaf = window.requestAnimationFrame(() => {
        setIsVisible(false);
        onCompleteRef.current?.();
      });
      return () => window.cancelAnimationFrame(mobileSkipRaf);
    }

    let alreadySeen = false;
    if (oncePerSession) {
      try {
        alreadySeen = window.sessionStorage.getItem(SESSION_FLAG_KEY) === "1";
      } catch {
        alreadySeen = false;
      }
    }

    if (alreadySeen) {
      const skipRaf = window.requestAnimationFrame(() => {
        setIsVisible(false);
        onCompleteRef.current?.();
      });
      return () => window.cancelAnimationFrame(skipRaf);
    }

    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const restoreScroll = () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rmRaf = window.requestAnimationFrame(() => {
      if (prefersReduced) setIsReducedMotion(true);
    });

    const markSeen = () => {
      if (!oncePerSession) return;
      try {
        window.sessionStorage.setItem(SESSION_FLAG_KEY, "1");
      } catch {
        // Ignore storage restrictions in private browsing
      }
    };

    let lastDigit = -1;
    let pauseTimer: number | null = null;
    progressMv.set(0);

    const controls = animate(progressMv, 1, {
      duration: prefersReduced ? 0.3 : 2.25,
      ease: prefersReduced ? "linear" : COUNTER_EASE,
      onUpdate: (latest) => {
        const rounded = Math.min(100, Math.round(latest * 100));
        if (rounded !== lastDigit) {
          lastDigit = rounded;
          setCounter(rounded);
        }
      },
      onComplete: () => {
        setCounter(100);
        markSeen();
        if (prefersReduced) {
          setIsVisible(false);
          return;
        }
        pauseTimer = window.setTimeout(() => {
          setIsVisible(false);
        }, 250);
      },
    });

    return () => {
      window.cancelAnimationFrame(rmRaf);
      if (pauseTimer !== null) window.clearTimeout(pauseTimer);
      controls.stop();
      restoreScroll();
    };
  }, [oncePerSession, progressMv]);

  const formattedCounter = counter >= 100 ? "100" : String(counter).padStart(2, "0");
  const statusLabel =
    counter >= 95
      ? "Siap ditampilkan"
      : counter >= 45
        ? "Memuat data kebencanaan…"
        : "Menyiapkan halaman…";

  return (
    <AnimatePresence
      onExitComplete={() => {
        if (typeof document !== "undefined") {
          document.documentElement.style.overflow = "";
          document.body.style.overflow = "";
        }
        onCompleteRef.current?.();
      }}
    >
      {isVisible && (
        <motion.div
          key="resqmap-web-entrance"
          role="status"
          aria-live="polite"
          aria-label="Memuat ResQMap"
          className="fixed inset-0 z-[100] bg-[#122C38] text-[#F4F4F0] hidden lg:flex flex-col justify-between px-6 py-7 sm:px-10 sm:py-9 select-none overflow-hidden"
          initial={{ y: "0%", opacity: 1 }}
          exit={
            isReducedMotion
              ? { opacity: 0, transition: { duration: 0.3, ease: "easeOut" } }
              : {
                  y: "-100%",
                  transition: { duration: 0.72, ease: CURTAIN_EASE },
                }
          }
        >
          {/* Top-Left Editorial Wordmark */}
          <motion.header
            initial={isReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              isReducedMotion
                ? undefined
                : { opacity: 0, transition: { duration: 0.35, ease: CURTAIN_EASE } }
            }
            transition={{ duration: 0.55, delay: 0.1, ease: CURTAIN_EASE }}
            className="flex items-center justify-between gap-4"
          >
            <div className="flex items-baseline gap-2.5">
              <span className="font-display font-semibold tracking-tight text-lg sm:text-xl text-[#F4F4F0]">
                ResQ<span className="text-[#F2B129]">.</span>Map
              </span>
              <span className="hidden sm:inline font-mono text-xs uppercase tracking-[0.22em] text-[#F4F4F0]/55">
                Disaster Transparency
              </span>
            </div>
          </motion.header>

          {/* Centerpiece: Choreographed Multi-Layer Emblem Reveal */}
          <motion.div
            className="flex-1 flex items-center justify-center py-6"
            exit={
              isReducedMotion
                ? undefined
                : {
                    scale: 0.96,
                    opacity: 0,
                    transition: { duration: 0.45, ease: CURTAIN_EASE },
                  }
            }
          >
            <BrandLogo
              reducedMotion={isReducedMotion}
              className="w-40 h-40 sm:w-52 sm:h-52 md:w-56 md:h-56"
            />
          </motion.div>

          {/* Bottom Anchor: Oversized Counter & Hairline Progress Track */}
          <motion.footer
            className="space-y-4 sm:space-y-5"
            exit={
              isReducedMotion
                ? undefined
                : {
                    scale: 0.96,
                    opacity: 0,
                    transition: { duration: 0.4, ease: CURTAIN_EASE },
                  }
            }
          >
            <div className="flex items-end justify-between gap-4">
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#F4F4F0]/55 pb-2">
                {statusLabel}
              </span>
              <div
                className="font-display font-light tabular-nums tracking-[-0.04em] leading-[0.88] text-7xl sm:text-8xl md:text-[7.5rem] lg:text-[9rem] text-[#F4F4F0]"
                aria-hidden="true"
              >
                {formattedCounter}
              </div>
            </div>

            {/* Razor-Thin Track with GPU-Composited Progress Fill & Synced Amber Waypoint Dot */}
            <div className="relative h-4 flex items-center">
              <motion.div
                initial={isReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.65, ease: CURTAIN_EASE }}
                className="w-full h-[1px] bg-[#F4F4F0]/15 origin-left"
              />

              {/* GPU-Composited Highlight Sweep Matching Progress */}
              <motion.div
                className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-[#F4F4F0]/50 origin-left"
                style={{ scaleX: progressMv }}
              />

              {/* Right Endpoint Marker */}
              <span
                aria-hidden="true"
                className="absolute right-0 top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-[#F2B129]/85"
              />

              {/* Glowing Amber Progress Dot Synced to Progress Track via translateX */}
              <div className="absolute inset-0 overflow-x-visible pointer-events-none">
                <motion.div className="relative w-full h-full" style={{ x: dotTrackX }}>
                  <span
                    aria-hidden="true"
                    className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 h-2.5 w-2.5 rounded-full bg-[#F2B129] shadow-[0_0_12px_rgba(242,177,41,0.9)]"
                  />
                </motion.div>
              </div>
            </div>
          </motion.footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
