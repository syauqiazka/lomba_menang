"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";
import {
  useRippleTransition,
  type RippleOrigin,
} from "./RippleTransitionProvider";

export type RippleLinkProps = ComponentProps<typeof Link>;

export function RippleLink({
  href,
  onClick,
  target,
  download,
  ...props
}: RippleLinkProps) {
  const { navigateWithRipple } = useRippleTransition();

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);

    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (download !== undefined || (target && target !== "_self")) return;
    if (typeof href !== "string" || typeof window === "undefined") return;

    if (
      href.startsWith("#") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:")
    ) {
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(href, window.location.origin);
    } catch {
      return;
    }

    if (parsed.origin !== window.location.origin) return;

    const nextSig = `${parsed.pathname}?${parsed.searchParams.toString()}`;
    const currentSig = `${window.location.pathname}?${new URLSearchParams(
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

  return (
    <Link
      href={href}
      target={target}
      download={download}
      onClick={handleClick}
      {...props}
    />
  );
}
