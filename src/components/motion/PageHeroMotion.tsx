import type { ReactNode } from "react";

interface PageHeroMotionProps {
  children: ReactNode;
  className?: string;
}

export function PageHeroMotion({ children, className = "" }: PageHeroMotionProps) {
  return <div className={className}>{children}</div>;
}
