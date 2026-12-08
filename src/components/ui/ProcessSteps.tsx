import { ScrollReveal } from "@/components/motion/ScrollReveal";

export interface ProcessStepItem {
  number: string;
  title: string;
  description: string;
}

interface ProcessStepsProps {
  eyebrow?: string;
  heading: string;
  steps: ProcessStepItem[];
  variant?: "timeline" | "cards";
}

const STEP_SURFACE_STYLES = [
  "bg-[#f2f6f9] border-[#d7e2e8]",
  "bg-[#f2f7f4] border-[#d3e5da]",
  "bg-[#faf6ec] border-[#e7dcbf]",
];

export function ProcessSteps({
  eyebrow: _eyebrow,
  heading,
  steps,
  variant = "timeline",
}: ProcessStepsProps) {
  if (variant === "cards") {
    return (
      <section className="space-y-6" aria-label={heading} data-has-eyebrow={_eyebrow ? "1" : undefined}>
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="font-display font-semibold text-2xl sm:text-3xl text-primary">
            {heading}
          </h2>
        </div>

        <ScrollReveal className="grid gap-5 md:grid-cols-3" staggerSelector=".process-step-item">
          {steps.map((step, idx) => (
            <article
              key={step.number}
              className={`process-step-item rounded-3xl border p-6 sm:p-7 space-y-3 shadow-[0_2px_10px_rgba(15,53,72,0.05)] ${
                STEP_SURFACE_STYLES[idx % STEP_SURFACE_STYLES.length]
              }`}
            >
              <p className="font-mono text-xs font-semibold text-[#0f3548]">Tahap {step.number}</p>
              <h3 className="font-display font-semibold text-lg text-primary">{step.title}</h3>
              <p className="text-sm text-secondary-text leading-relaxed">{step.description}</p>
            </article>
          ))}
        </ScrollReveal>
      </section>
    );
  }

  return (
    <section
      className="rounded-3xl border border-border bg-white p-6 sm:p-8 shadow-[0_1px_4px_rgba(15,53,72,0.05)]"
      aria-label={heading}
      data-has-eyebrow={_eyebrow ? "1" : undefined}
    >
      <div className="text-center max-w-2xl mx-auto mb-8">
        <h2 className="font-display font-semibold text-2xl sm:text-3xl text-primary">{heading}</h2>
      </div>

      <ScrollReveal className="relative grid gap-6 md:grid-cols-4" staggerSelector=".process-step-item">
        <div
          className="hidden md:block absolute top-3 left-[8%] right-[8%] border-t border-dashed border-[#b6cedb]"
          aria-hidden="true"
        />
        {steps.map((step) => (
          <div key={step.number} className="process-step-item relative z-10 space-y-2.5">
            <span
              className="inline-flex items-center justify-center rounded-lg bg-[#0f3548] px-2.5 py-1 font-mono text-xs font-semibold text-white ring-4 ring-white"
              aria-hidden="true"
            >
              {step.number}
            </span>
            <h3 className="font-display font-semibold text-base text-primary">
              {step.title}
            </h3>
            <p className="text-xs sm:text-sm text-secondary-text leading-relaxed">
              {step.description}
            </p>
          </div>
        ))}
      </ScrollReveal>
    </section>
  );
}
