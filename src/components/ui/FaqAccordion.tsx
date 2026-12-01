"use client";

import { useState } from "react";

export interface FaqItem {
  question: string;
  answer: string;
}

interface FaqAccordionProps {
  eyebrow?: string;
  heading: string;
  subtitle?: string;
  items: FaqItem[];
}

export function FaqAccordion({ eyebrow, heading, subtitle, items }: FaqAccordionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      className="rounded-3xl border border-[#cfdde6] bg-[#eaf2f7] p-6 sm:p-10 space-y-6"
      aria-label={heading}
    >
      <div className="text-center max-w-2xl mx-auto space-y-2">
        {eyebrow && (
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            {eyebrow}
          </p>
        )}
        <h2 className="font-display font-semibold text-2xl sm:text-3xl text-primary">{heading}</h2>
        {subtitle && <p className="text-sm text-secondary-text">{subtitle}</p>}
      </div>

      <div className="max-w-3xl mx-auto space-y-3">
        {items.map((item, idx) => {
          const isOpen = openIndex === idx;
          const panelId = `faq-panel-${idx}`;
          const btnId = `faq-btn-${idx}`;

          return (
            <div
              key={item.question}
              className="rounded-2xl border border-border bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,53,72,0.04)]"
            >
              <button
                id={btnId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-background/70 transition-colors cursor-pointer"
              >
                <span className="font-display font-semibold text-sm sm:text-base text-primary">
                  {item.question}
                </span>
                <span
                  aria-hidden="true"
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-xs transition-transform flex-shrink-0 ${
                    isOpen ? "rotate-180 bg-[#0f3548] text-white border-[#0f3548]" : "bg-white text-primary border-border"
                  }`}
                >
                  ▾
                </span>
              </button>
              {isOpen && (
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={btnId}
                  className="px-5 pb-5 pt-1 text-xs sm:text-sm text-secondary-text leading-relaxed border-t border-border-inner"
                >
                  {item.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
