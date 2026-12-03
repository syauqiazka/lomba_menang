"use client";

import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RippleWaveOverlay } from "./RippleWaveOverlay";

export interface RippleOrigin {
  x: number;
  y: number;
}

interface PendingRippleGeometry {
  x: number;
  y: number;
  maxRadius: number;
  endWaterRadius: number;
}

interface ViewTransitionHandle {
  finished: Promise<void>;
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition: () => void;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (cb: () => void | Promise<void>) => ViewTransitionHandle;
};

interface RippleTransitionContextValue {
  navigateWithRipple: (href: string, origin?: RippleOrigin | null) => void;
  isTransitioning: boolean;
}

const RIPPLE_DURATION_MS = 950;
const RIPPLE_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
const WATER_EDGE_RATIO = 0.14;

/**
 * Evaluates cubic-bezier(0.22, 1, 0.36, 1) so the rAF radial water mask
 * progresses 1:1 alongside the WAAPI shockwave ring.
 */
function easeOutLiquid(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  const p1x = 0.22;
  const p2x = 0.36;
  const cx = 3 * p1x;
  const bx = 3 * (p2x - p1x) - cx;
  const ax = 1 - cx - bx;

  let u = t;
  for (let i = 0; i < 6; i++) {
    const x = ((ax * u + bx) * u + cx) * u - t;
    if (Math.abs(x) < 1e-5) break;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(dx) < 1e-5) break;
    u = Math.min(1, Math.max(0, u - x / dx));
  }

  // Since p1y = 1 and p2y = 1, y(u) = 3u(1-u)^2 + 3u^2(1-u) + u^3 = 1 - (1-u)^3
  const inv = 1 - u;
  return 1 - inv * inv * inv;
}

const DEFAULT_CONTEXT: RippleTransitionContextValue = {
  navigateWithRipple: () => {},
  isTransitioning: false,
};

const RippleTransitionContext =
  createContext<RippleTransitionContextValue>(DEFAULT_CONTEXT);

export function useRippleTransition(): RippleTransitionContextValue {
  return useContext(RippleTransitionContext);
}

function RippleRouteObserver({
  onRouteChange,
}: {
  onRouteChange: (signature: string, isInitial: boolean) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const signature = `${pathname}?${searchParams.toString()}`;
  const isInitialMountRef = useRef(true);

  useLayoutEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      onRouteChange(signature, true);
      return;
    }
    onRouteChange(signature, false);
  }, [signature, onRouteChange]);

  return null;
}

export function RippleTransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [fallbackWaveId, setFallbackWaveId] = useState(0);
  const [isFallbackActive, setIsFallbackActive] = useState(false);

  const isTransitioningRef = useRef(false);
  const latestSignatureRef = useRef<string>("");
  const pendingResolveRef = useRef<(() => void) | null>(null);
  const pendingOriginRef = useRef<PendingRippleGeometry | null>(null);
  const pendingHashRef = useRef(false);
  const safetyTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const domObserverRef = useRef<MutationObserver | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const turbulenceRef = useRef<SVGFETurbulenceElement | null>(null);
  const displacementRef = useRef<SVGFEDisplacementMapElement | null>(null);

  const clearSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const clearDomObserver = useCallback(() => {
    if (domObserverRef.current) {
      domObserverRef.current.disconnect();
      domObserverRef.current = null;
    }
  }, []);

  const stopWaterRaf = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("is-water-bending");
    }
    displacementRef.current?.setAttribute("scale", "0");
  }, []);

  const finalizeNewSnapshotCapture = useCallback(() => {
    if (!pendingResolveRef.current) return;

    if (!pendingHashRef.current) {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: "instant" as ScrollBehavior,
      });
    }
    pendingHashRef.current = false;

    if (document.documentElement.dataset.rippleMode === "liquid") {
      document.documentElement.dataset.rippleStage = "capture-new";
    }

    // Double rAF guarantees React layout & .ripple-wave-disc paint before snapshot
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const resolve = pendingResolveRef.current;
        pendingResolveRef.current = null;
        resolve?.();
      });
    });
  }, []);

  const handleRouteCommit = useCallback(
    (nextSig: string, isInitial: boolean) => {
      latestSignatureRef.current = nextSig;
      if (isInitial || !pendingResolveRef.current) return;

      clearDomObserver();

      // If Suspense fallback={null} is currently active, wait until <main> mounts
      if (document.querySelector("main")) {
        clearSafetyTimer();
        finalizeNewSnapshotCapture();
        return;
      }

      const observer = new MutationObserver(() => {
        if (!pendingResolveRef.current) {
          clearDomObserver();
          return;
        }
        if (document.querySelector("main")) {
          clearDomObserver();
          clearSafetyTimer();
          finalizeNewSnapshotCapture();
        }
      });

      domObserverRef.current = observer;
      observer.observe(document.body, { childList: true, subtree: true });
    },
    [clearDomObserver, clearSafetyTimer, finalizeNewSnapshotCapture]
  );

  // Detect device capability so mobile / low-end GPUs stay locked at 60fps
  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 767px)");
    const updateQuality = () => {
      const lowCores =
        typeof navigator.hardwareConcurrency === "number" &&
        navigator.hardwareConcurrency <= 4;
      document.documentElement.dataset.rippleQuality =
        mobileQuery.matches || lowCores ? "lite" : "high";
    };

    updateQuality();
    mobileQuery.addEventListener("change", updateQuality);

    return () => {
      mobileQuery.removeEventListener("change", updateQuality);
    };
  }, []);

  const navigateWithRipple = useCallback(
    (rawHref: string, origin?: RippleOrigin | null) => {
      if (typeof window === "undefined") return;
      if (isTransitioningRef.current) return;

      let parsed: URL;
      try {
        parsed = new URL(rawHref, window.location.origin);
      } catch {
        return;
      }

      if (parsed.origin !== window.location.origin) return;

      const nextSig = `${parsed.pathname}?${parsed.searchParams.toString()}`;
      const currentSig =
        latestSignatureRef.current ||
        `${window.location.pathname}?${new URLSearchParams(
          window.location.search
        ).toString()}`;

      if (nextSig === currentSig) return;

      const x =
        origin && Number.isFinite(origin.x) ? origin.x : window.innerWidth / 2;
      const y =
        origin && Number.isFinite(origin.y) ? origin.y : window.innerHeight / 2;

      const maxX = Math.max(x, window.innerWidth - x);
      const maxY = Math.max(y, window.innerHeight - y);
      const maxRadius = Math.ceil(Math.hypot(maxX, maxY));
      const endWaterRadius = Math.ceil(maxRadius / (1 - WATER_EDGE_RATIO) + 64);

      const dx = x - window.innerWidth / 2;
      const dy = y - window.innerHeight / 2;
      const endScale = ((endWaterRadius * 0.93) / 168).toFixed(4);

      const rootStyle = document.documentElement.style;
      rootStyle.setProperty("--water-x", `${x}px`);
      rootStyle.setProperty("--water-y", `${y}px`);
      rootStyle.setProperty("--water-r", "0px");
      rootStyle.setProperty("--water-a", "0");
      rootStyle.setProperty("--water-edge", String(WATER_EDGE_RATIO));
      rootStyle.setProperty("--water-edge-min", "56px");
      rootStyle.setProperty("--ripple-dx", `${dx}px`);
      rootStyle.setProperty("--ripple-dy", `${dy}px`);
      rootStyle.setProperty("--ripple-end-scale", endScale);

      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const targetUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;

      isTransitioningRef.current = true;
      setIsTransitioning(true);
      pendingHashRef.current = Boolean(parsed.hash);
      pendingOriginRef.current = { x, y, maxRadius, endWaterRadius };

      const doc = document as DocumentWithViewTransition;

      if (typeof doc.startViewTransition === "function") {
        stopWaterRaf();
        document.documentElement.dataset.rippleMode = prefersReduced
          ? "reduced"
          : "liquid";
        delete document.documentElement.dataset.rippleStage;

        try {
          const vt = doc.startViewTransition(
            () =>
              new Promise<void>((resolve) => {
                pendingResolveRef.current = resolve;
                clearSafetyTimer();
                safetyTimerRef.current = window.setTimeout(() => {
                  clearDomObserver();
                  const staleResolve = pendingResolveRef.current;
                  pendingResolveRef.current = null;
                  safetyTimerRef.current = null;
                  staleResolve?.();
                }, 4000);

                router.push(targetUrl, { scroll: false });
              })
          );

          vt.ready
            .then(() => {
              delete document.documentElement.dataset.rippleStage;

              const coords = pendingOriginRef.current;
              if (prefersReduced || !coords) return;

              const animDx = coords.x - window.innerWidth / 2;
              const animDy = coords.y - window.innerHeight / 2;
              const animEndScale = (
                (coords.endWaterRadius * 0.93) /
                168
              ).toFixed(4);
              const isHighQuality =
                document.documentElement.dataset.rippleQuality === "high";

              try {
                // Keep new(root) active for full 950ms while --water-r mask reveals it
                document.documentElement.animate(
                  {
                    transform: ["scale(1.008)", "scale(1)"],
                  },
                  {
                    duration: RIPPLE_DURATION_MS,
                    easing: RIPPLE_EASING,
                    pseudoElement: "::view-transition-new(root)",
                    fill: "both",
                  }
                );

                document.documentElement.animate(
                  [
                    { filter: "blur(0px)", transform: "scale(1)" },
                    {
                      filter: "blur(2px)",
                      transform: "scale(0.995)",
                      offset: 0.45,
                    },
                    {
                      filter: "blur(1.5px)",
                      transform: "scale(0.992)",
                      offset: 1,
                    },
                  ],
                  {
                    duration: RIPPLE_DURATION_MS,
                    easing: RIPPLE_EASING,
                    pseudoElement: "::view-transition-old(root)",
                    fill: "both",
                  }
                );

                document.documentElement.animate(
                  {
                    transform: [
                      `translate(${animDx}px, ${animDy}px) scale(0.01)`,
                      `translate(${animDx}px, ${animDy}px) scale(${animEndScale})`,
                    ],
                  },
                  {
                    duration: RIPPLE_DURATION_MS,
                    easing: RIPPLE_EASING,
                    pseudoElement: "::view-transition-new(ripple-wave)",
                    fill: "both",
                  }
                );

                document.documentElement.animate(
                  [
                    { opacity: 0, filter: "blur(2px)", offset: 0 },
                    { opacity: 0.78, filter: "blur(5px)", offset: 0.2 },
                    { opacity: 0.65, filter: "blur(5px)", offset: 0.48 },
                    { opacity: 0, filter: "blur(2px)", offset: 0.86 },
                    { opacity: 0, filter: "blur(0px)", offset: 1 },
                  ],
                  {
                    duration: RIPPLE_DURATION_MS,
                    easing: "linear",
                    pseudoElement: "::view-transition-new(ripple-wave)",
                    fill: "both",
                  }
                );
              } catch {
                // Ignore if pseudo-element is skipped by browser during fast interruption
              }

              if (isHighQuality) {
                document.documentElement.classList.add("is-water-bending");
              }

              const startTime = performance.now();
              const tick = (now: number) => {
                const rawT = Math.min(1, (now - startTime) / RIPPLE_DURATION_MS);
                const easedT = easeOutLiquid(rawT);
                const currentR = easedT * coords.endWaterRadius;
                const currentA =
                  rawT < 0.7 ? 0 : Math.min(1, (rawT - 0.7) / 0.24);

                rootStyle.setProperty("--water-r", `${currentR.toFixed(1)}px`);
                rootStyle.setProperty("--water-a", currentA.toFixed(3));

                if (isHighQuality) {
                  if (rawT < 0.88) {
                    const bendEnv = Math.sin((rawT / 0.88) * Math.PI);
                    displacementRef.current?.setAttribute(
                      "scale",
                      (bendEnv * 24).toFixed(1)
                    );
                    turbulenceRef.current?.setAttribute(
                      "baseFrequency",
                      `${(0.011 + rawT * 0.006).toFixed(4)} ${(0.015 + rawT * 0.007).toFixed(4)}`
                    );
                  } else {
                    document.documentElement.classList.remove("is-water-bending");
                    displacementRef.current?.setAttribute("scale", "0");
                  }
                }

                if (rawT < 1) {
                  rafIdRef.current = window.requestAnimationFrame(tick);
                } else {
                  rafIdRef.current = null;
                }
              };

              rafIdRef.current = window.requestAnimationFrame(tick);
            })
            .catch(() => undefined);

          vt.finished
            .catch(() => undefined)
            .finally(() => {
              stopWaterRaf();
              clearSafetyTimer();
              clearDomObserver();
              pendingResolveRef.current = null;
              pendingOriginRef.current = null;
              pendingHashRef.current = false;
              rootStyle.setProperty("--water-r", "0px");
              rootStyle.setProperty("--water-a", "0");
              delete document.documentElement.dataset.rippleMode;
              delete document.documentElement.dataset.rippleStage;
              isTransitioningRef.current = false;
              setIsTransitioning(false);
            });
          return;
        } catch {
          stopWaterRaf();
          clearSafetyTimer();
          clearDomObserver();
          pendingResolveRef.current = null;
          pendingOriginRef.current = null;
          pendingHashRef.current = false;
          delete document.documentElement.dataset.rippleMode;
          delete document.documentElement.dataset.rippleStage;
        }
      }

      // Fallback path when View Transitions API is unavailable
      if (!prefersReduced) {
        clearFallbackTimer();
        setFallbackWaveId((n) => n + 1);
        setIsFallbackActive(true);
        router.push(targetUrl, { scroll: true });
        fallbackTimerRef.current = window.setTimeout(() => {
          fallbackTimerRef.current = null;
          setIsFallbackActive(false);
          pendingOriginRef.current = null;
          isTransitioningRef.current = false;
          setIsTransitioning(false);
        }, 980);
      } else {
        router.push(targetUrl, { scroll: true });
        pendingOriginRef.current = null;
        isTransitioningRef.current = false;
        setIsTransitioning(false);
      }
    },
    [clearDomObserver, clearFallbackTimer, clearSafetyTimer, router, stopWaterRaf]
  );

  // Intercept any remaining internal anchor clicks and reset epicenter on popstate
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as Element | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      if (anchor.hasAttribute("download") || anchor.hasAttribute("data-no-ripple")) {
        return;
      }
      const targetAttr = anchor.getAttribute("target");
      if (targetAttr && targetAttr !== "_self") return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      let parsed: URL;
      try {
        parsed = new URL(anchor.href, window.location.origin);
      } catch {
        return;
      }

      if (parsed.origin !== window.location.origin) return;

      const nextSig = `${parsed.pathname}?${parsed.searchParams.toString()}`;
      const currentSig =
        latestSignatureRef.current ||
        `${window.location.pathname}?${new URLSearchParams(
          window.location.search
        ).toString()}`;

      if (nextSig === currentSig) return;

      e.preventDefault();
      const origin: RippleOrigin | null =
        e.detail > 0 && (e.clientX !== 0 || e.clientY !== 0)
          ? { x: e.clientX, y: e.clientY }
          : null;

      navigateWithRipple(`${parsed.pathname}${parsed.search}${parsed.hash}`, origin);
    };

    const handlePopState = () => {
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty("--water-x", "50vw");
      rootStyle.setProperty("--water-y", "50vh");
      rootStyle.setProperty("--ripple-dx", "0px");
      rootStyle.setProperty("--ripple-dy", "0px");
    };

    document.addEventListener("click", handleDocumentClick);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleDocumentClick);
      window.removeEventListener("popstate", handlePopState);
      stopWaterRaf();
      clearSafetyTimer();
      clearFallbackTimer();
      clearDomObserver();
    };
  }, [
    clearDomObserver,
    clearFallbackTimer,
    clearSafetyTimer,
    navigateWithRipple,
    stopWaterRaf,
  ]);

  const contextValue = useMemo<RippleTransitionContextValue>(
    () => ({ navigateWithRipple, isTransitioning }),
    [navigateWithRipple, isTransitioning]
  );

  return (
    <RippleTransitionContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <RippleRouteObserver onRouteChange={handleRouteCommit} />
      </Suspense>
      {children}
      <RippleWaveOverlay
        fallbackWaveId={fallbackWaveId}
        isFallbackActive={isFallbackActive}
        turbulenceRef={turbulenceRef}
        displacementRef={displacementRef}
      />
    </RippleTransitionContext.Provider>
  );
}
