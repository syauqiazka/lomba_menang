'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';

interface UseOverlayScrollLockOptions {
  isOpen: boolean;
  scrollContainerRef: RefObject<HTMLElement | null>;
  backdropRef: RefObject<HTMLElement | null>;
  onClose?: () => void;
  /** Lock & intercept only at or below this viewport width (px). Omit to apply on all viewports. */
  maxWidthPx?: number;
}

/**
 * Locks background document scrolling while an overlay/bottom-sheet is active and
 * forwards wheel or touch-drag gestures on the uncovered backdrop into the overlay's
 * scrollable body so the underlying page never scrolls out from under the user.
 */
export function useOverlayScrollLock({
  isOpen,
  scrollContainerRef,
  backdropRef,
  onClose,
  maxWidthPx,
}: UseOverlayScrollLockOptions): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (typeof window === 'undefined' || maxWidthPx === undefined) {
        return () => {};
      }
      const mq = window.matchMedia(`(max-width: ${maxWidthPx}px)`);
      mq.addEventListener('change', onStoreChange);
      return () => mq.removeEventListener('change', onStoreChange);
    },
    [maxWidthPx]
  );

  const getSnapshot = useCallback(() => {
    if (typeof window === 'undefined') return false;
    if (maxWidthPx === undefined) return true;
    return window.matchMedia(`(max-width: ${maxWidthPx}px)`).matches;
  }, [maxWidthPx]);

  const matchesBreakpoint = useSyncExternalStore(subscribe, getSnapshot, () => false);
  const onCloseRef = useRef(onClose);
  const didDragRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const active = isOpen && matchesBreakpoint;

  // Freeze document scrolling while active
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [active]);

  // Intercept wheel/touch-drag on the uncovered backdrop & route scroll into the overlay
  useEffect(() => {
    if (!active) return;
    const backdrop = backdropRef.current;
    if (!backdrop) return;

    let touchStartY = 0;
    let lastTouchY = 0;

    const forwardScroll = (deltaY: number) => {
      const container = scrollContainerRef.current;
      if (container && deltaY !== 0) {
        container.scrollTop += deltaY;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      forwardScroll(e.deltaY);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      didDragRef.current = false;
      touchStartY = e.touches[0].clientY;
      lastTouchY = touchStartY;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const currentY = e.touches[0].clientY;
      if (Math.abs(currentY - touchStartY) > 6) {
        didDragRef.current = true;
      }
      const deltaY = lastTouchY - currentY;
      lastTouchY = currentY;
      e.preventDefault();
      e.stopPropagation();
      forwardScroll(deltaY);
    };

    const handleClick = () => {
      if (didDragRef.current) {
        didDragRef.current = false;
        return;
      }
      onCloseRef.current?.();
    };

    backdrop.addEventListener('wheel', handleWheel, { passive: false });
    backdrop.addEventListener('touchstart', handleTouchStart, { passive: true });
    backdrop.addEventListener('touchmove', handleTouchMove, { passive: false });
    backdrop.addEventListener('click', handleClick);

    return () => {
      backdrop.removeEventListener('wheel', handleWheel);
      backdrop.removeEventListener('touchstart', handleTouchStart);
      backdrop.removeEventListener('touchmove', handleTouchMove);
      backdrop.removeEventListener('click', handleClick);
    };
  }, [active, backdropRef, scrollContainerRef]);

  return active;
}
