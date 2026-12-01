"use client";

import { Fragment, ReactNode } from "react";
import Link from "next/link";
import { isSafePublicHttpUrl } from "@/lib/security";

interface SafeMarkdownProps {
  content: string;
}

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={key}
          className="rounded bg-secondary-background px-1.5 py-0.5 font-mono text-[12px] text-primary"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("[")) {
      const match = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (match) {
        const [, label, rawUrl] = match;
        const url = rawUrl.trim();
        if (url.startsWith("/") && !url.startsWith("//")) {
          return (
            <Link
              key={key}
              href={url}
              className="underline text-primary font-medium hover:opacity-80"
            >
              {label}
            </Link>
          );
        }
        if (isSafePublicHttpUrl(url)) {
          return (
            <a
              key={key}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-primary font-medium hover:opacity-80"
            >
              {label}
            </a>
          );
        }
      }
    }

    return <Fragment key={key}>{part}</Fragment>;
  });
}

export function SafeMarkdown({ content }: SafeMarkdownProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      if (level === 1) {
        blocks.push(
          <h3 key={`h-${i}`} className="font-display text-base font-bold text-primary pt-1">
            {renderInline(headingText, `h-${i}`)}
          </h3>
        );
      } else if (level === 2) {
        blocks.push(
          <h4 key={`h-${i}`} className="font-display text-sm font-bold text-primary pt-1">
            {renderInline(headingText, `h-${i}`)}
          </h4>
        );
      } else {
        blocks.push(
          <h5 key={`h-${i}`} className="font-semibold text-sm text-primary pt-0.5">
            {renderInline(headingText, `h-${i}`)}
          </h5>
        );
      }
      i += 1;
      continue;
    }

    if (/^(?:[-*•])\s+/.test(trimmed)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^(?:[-*•])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^(?:[-*•])\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${startIdx}`} className="list-disc pl-5 space-y-1">
          {items.map((item, idx) => (
            <li key={`li-${startIdx}-${idx}`}>{renderInline(item, `ul-${startIdx}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${startIdx}`} className="list-decimal pl-5 space-y-1">
          {items.map((item, idx) => (
            <li key={`oli-${startIdx}-${idx}`}>{renderInline(item, `ol-${startIdx}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [];
    const startIdx = i;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,3}\s+/.test(lines[i].trim()) &&
      !/^(?:[-*•])\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p key={`p-${startIdx}`} className="leading-relaxed">
        {paraLines.map((pl, idx) => (
          <Fragment key={`pl-${startIdx}-${idx}`}>
            {idx > 0 && <br />}
            {renderInline(pl, `p-${startIdx}-${idx}`)}
          </Fragment>
        ))}
      </p>
    );
  }

  return <div className="space-y-2.5 text-sm leading-relaxed">{blocks}</div>;
}
