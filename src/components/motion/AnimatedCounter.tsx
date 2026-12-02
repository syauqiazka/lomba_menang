"use client";

import { useEffect, useMemo, useRef } from "react";
import gsap from "gsap";

interface AnimatedCounterProps {
  value: number | string;
  className?: string;
  duration?: number;
  prefix?: string;
  suffix?: string;
}

interface ParsedMetric {
  target: number;
  decimals: number;
  thousandSep: string;
  decimalSep: string;
  leadPrefix: string;
  trailSuffix: string;
  finalDisplay: string;
}

function parseMetricValue(
  value: number | string,
  prefix = "",
  suffix = "",
): ParsedMetric | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const isInt = Number.isInteger(value);
    const finalDisplay = `${prefix}${value.toLocaleString("id-ID")}${suffix}`;
    return {
      target: value,
      decimals: isInt ? 0 : Math.min(2, (value.toString().split(".")[1] || "").length),
      thousandSep: ".",
      decimalSep: ",",
      leadPrefix: prefix,
      trailSuffix: suffix,
      finalDisplay,
    };
  }

  const trimmed = value.trim();
  const match = trimmed.match(/^([^\d-]*)(-?[\d.,]+)(.*)$/);
  if (!match) return null;

  const [, rawPrefix, rawNum, rawSuffix] = match;
  const hasCommaThousands = /\d,\d{3}(?:,\d{3})*(?:\.\d+)?$/.test(rawNum);
  const hasDotThousands = /\d\.\d{3}(?:\.\d{3})*(?:,\d+)?$/.test(rawNum);

  let normalized = rawNum;
  let thousandSep = ".";
  let decimalSep = ",";

  if (hasCommaThousands) {
    normalized = rawNum.replace(/,/g, "");
    thousandSep = ",";
    decimalSep = ".";
  } else if (hasDotThousands) {
    normalized = rawNum.replace(/\./g, "").replace(",", ".");
    thousandSep = ".";
    decimalSep = ",";
  } else if (rawNum.includes(",") && !rawNum.includes(".")) {
    normalized = rawNum.replace(",", ".");
    thousandSep = ".";
    decimalSep = ",";
  } else {
    thousandSep = rawNum.includes(",") ? "," : ".";
    decimalSep = rawNum.includes(".") ? "." : ",";
  }

  const target = Number(normalized);
  if (!Number.isFinite(target)) return null;

  const decPart = normalized.includes(".") ? normalized.split(".")[1] : "";
  const decimals = decPart.length;
  const hasGrouping = hasCommaThousands || hasDotThousands || Math.abs(target) >= 1000;

  return {
    target,
    decimals,
    thousandSep: hasGrouping ? thousandSep : "",
    decimalSep,
    leadPrefix: `${prefix}${rawPrefix}`,
    trailSuffix: `${rawSuffix}${suffix}`,
    finalDisplay: `${prefix}${trimmed}${suffix}`,
  };
}

function formatNumericMetric(val: number, parsed: ParsedMetric): string {
  const fixed = parsed.decimals > 0 ? val.toFixed(parsed.decimals) : Math.round(val).toString();
  const [intPart, decPart] = fixed.split(".");
  const groupedInt = parsed.thousandSep
    ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, parsed.thousandSep)
    : intPart;
  const numberBody = decPart ? `${groupedInt}${parsed.decimalSep}${decPart}` : groupedInt;
  return `${parsed.leadPrefix}${numberBody}${parsed.trailSuffix}`;
}

export function AnimatedCounter({
  value,
  className = "",
  duration = 1.15,
  prefix = "",
  suffix = "",
}: AnimatedCounterProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const hasAnimatedRef = useRef(false);
  const prevValueRef = useRef<number | null>(null);

  const parsed = useMemo(
    () => parseMetricValue(value, prefix, suffix),
    [value, prefix, suffix],
  );
  const initialText = parsed ? parsed.finalDisplay : `${prefix}${String(value)}${suffix}`;

  useEffect(() => {
    const el = spanRef.current;
    if (!el || !parsed) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      el.textContent = parsed.finalDisplay;
      prevValueRef.current = parsed.target;
      return;
    }

    let tween: gsap.core.Tween | null = null;

    const runCountAnimation = (fromVal: number) => {
      const counterState = { current: fromVal };
      el.textContent = formatNumericMetric(fromVal, parsed);
      tween?.kill();
      tween = gsap.to(counterState, {
        current: parsed.target,
        duration,
        ease: "power2.out",
        onUpdate: () => {
          el.textContent = formatNumericMetric(counterState.current, parsed);
        },
        onComplete: () => {
          el.textContent = parsed.finalDisplay;
          prevValueRef.current = parsed.target;
        },
      });
    };

    if (hasAnimatedRef.current) {
      const startVal = prevValueRef.current ?? 0;
      if (startVal !== parsed.target) {
        runCountAnimation(startVal);
      } else {
        el.textContent = parsed.finalDisplay;
      }
      return () => {
        tween?.kill();
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !hasAnimatedRef.current) {
            hasAnimatedRef.current = true;
            runCountAnimation(0);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      tween?.kill();
    };
  }, [parsed, duration]);

  return (
    <span ref={spanRef} className={className}>
      {initialText}
    </span>
  );
}
