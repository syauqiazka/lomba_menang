import { HTMLAttributes } from "react";
import { DataSourceIndicator } from "./DataSourceIndicator";
import { AnimatedCounter } from "@/components/motion/AnimatedCounter";

interface StatisticData {
  key: string;
  label: string;
  value: string;
  unit?: string;
  asOfDate: string | Date;
  source: {
    id: string;
    title: string;
    publisher?: string;
    category: "OFFICIAL" | "MEDIA" | "RESEARCH" | "EDITORIAL";
    publicationDate?: string | Date;
    accessDate?: string | Date;
    url?: string;
  };
}

interface StatisticDisplayProps extends HTMLAttributes<HTMLDivElement> {
  data: StatisticData;
  variant?: "default" | "compact" | "featured";
}

function formatDate(date: string | Date): string {
  const d = new Date(date);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function formatStatValue(value: string): string {
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n.toLocaleString("id-ID");
  }
  return value;
}

export function StatisticDisplay({ data, variant = "default", className = "", ...props }: StatisticDisplayProps) {
  const { label, value, unit, asOfDate, source } = data;
  const formattedValue = formatStatValue(value);

  if (variant === "compact") {
    return (
      <div className={`flex items-baseline gap-2 ${className}`} {...props}>
        <span className="font-display font-bold tabular-nums tracking-tight text-2xl text-primary">
          {formattedValue}
        </span>
        {unit && <span className="text-secondary-text text-sm">{unit}</span>}
        <span className="text-secondary-text text-sm font-medium">{label}</span>
        <DataSourceIndicator source={source} compact />
      </div>
    );
  }

  if (variant === "featured") {
    return (
      <article
        className={`card p-6 md:p-8 text-left flex flex-col justify-between h-full border-t-2 border-t-[#1c4c5c] hover:border-primary/25 transition-colors ${className}`}
        {...props}
      >
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-secondary-text mb-3">
            Data per {formatDate(asOfDate)}
          </p>
          <div className="mb-3 flex items-baseline gap-2 flex-wrap">
            <span className="font-display font-bold tabular-nums tracking-tight text-4xl md:text-5xl text-primary">
              <AnimatedCounter value={formattedValue} />
            </span>
            {unit && <span className="text-secondary-text text-sm font-medium">{unit}</span>}
          </div>
          <h3 className="font-display font-semibold text-lg text-primary mb-2">{label}</h3>
        </div>
        <div className="pt-4 mt-4 border-t border-border-inner">
          <DataSourceIndicator source={source} />
        </div>
      </article>
    );
  }

  return (
    <div className={`grid gap-4 md:grid-cols-3 ${className}`} {...props}>
      <div className="font-medium text-secondary-text">{label}</div>
      <div className="font-display font-bold tabular-nums tracking-tight text-2xl md:text-3xl text-primary">
        {formattedValue}
        {unit && <span className="font-body font-normal text-lg text-secondary-text ml-1">{unit}</span>}
      </div>
      <div className="md:col-span-3">
        <div className="flex flex-wrap items-center gap-4 text-sm text-secondary-text">
          <time dateTime={new Date(asOfDate).toISOString()}>Data per: {formatDate(asOfDate)}</time>
          <DataSourceIndicator source={source} compact />
        </div>
      </div>
    </div>
  );
}
