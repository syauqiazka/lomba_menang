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

const DEFAULT_CONTEXT: RippleTransitionContextValue = {
  navigateWithRipple: () => {},
  isTransitioning: false,
};

const RippleTransitionContext = createContext<RippleTransitionContextValue>(DEFAULT_CONTEXT);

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
  const pendingHashRef = useRef(false);
  const safetyTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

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

  const handleRouteCommit = useCallback(
    (nextSig: string, isInitial: boolean) => {
      latestSignatureRef.current = nextSig;
      if (isInitial) return;

      const resolve = pendingResolveRef.current;
      if (!resolve) return;

      clearSafetyTimer();
      pendingResolveRef.current = null;

      if (!pendingHashRef.current) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      }
      pendingHashRef.current = false;

      window.requestAnimationFrame(() => {
        resolve();
      });
    },
    [clearSafetyTimer]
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
        `${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`;

      if (nextSig === currentSig) return;

      const x =
        origin && Number.isFinite(origin.x) ? origin.x : window.innerWidth / 2;
      const y =
        origin && Number.isFinite(origin.y) ? origin.y : window.innerHeight / 2;

      const maxX = Math.max(x, window.innerWidth - x);
      const maxY = Math.max(y, window.innerHeight - y);
      const maxRadius = Math.ceil(Math.hypot(maxX, maxY));

      const rootStyle = document.documentElement.style;
      rootStyle.setProperty("--ripple-x", `${x}px`);
      rootStyle.setProperty("--ripple-y", `${y}px`);
      rootStyle.setProperty("--ripple-radius", `${maxRadius}px`);

      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const targetUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;

      isTransitioningRef.current = true;
      setIsTransitioning(true);
      pendingHashRef.current = Boolean(parsed.hash);

      const doc = document as DocumentWithViewTransition;

      if (typeof doc.startViewTransition === "function") {
        document.documentElement.dataset.rippleMode = prefersReduced
          ? "reduced"
          : "liquid";

        try {
          const vt = doc.startViewTransition(
            () =>
              new Promise<void>((resolve) => {
                pendingResolveRef.current = resolve;
                clearSafetyTimer();
                safetyTimerRef.current = window.setTimeout(() => {
                  const staleResolve = pendingResolveRef.current;
                  pendingResolveRef.current = null;
                  safetyTimerRef.current = null;
                  staleResolve?.();
                }, 2800);

                router.push(targetUrl, { scroll: false });
              })
          );

          vt.finished
            .catch(() => undefined)
            .finally(() => {
              clearSafetyTimer();
              pendingResolveRef.current = null;
              pendingHashRef.current = false;
              delete document.documentElement.dataset.rippleMode;
              isTransitioningRef.current = false;
              setIsTransitioning(false);
            });
          return;
        } catch {
          clearSafetyTimer();
          pendingResolveRef.current = null;
          pendingHashRef.current = false;
          delete document.documentElement.dataset.rippleMode;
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
          isTransitioningRef.current = false;
          setIsTransitioning(false);
        }, 980);
      } else {
        router.push(targetUrl, { scroll: true });
        isTransitioningRef.current = false;
        setIsTransitioning(false);
      }
    },
    [clearFallbackTimer, clearSafetyTimer, router]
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
        `${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`;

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
      rootStyle.setProperty("--ripple-x", "50vw");
      rootStyle.setProperty("--ripple-y", "50vh");
      rootStyle.setProperty("--ripple-radius", "150vmax");
    };

    document.addEventListener("click", handleDocumentClick);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleDocumentClick);
      window.removeEventListener("popstate", handlePopState);
      clearSafetyTimer();
      clearFallbackTimer();
    };
  }, [clearFallbackTimer, clearSafetyTimer, navigateWithRipple]);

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
      />
    </RippleTransitionContext.Provider>
  );
}
