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

const PASTEL_STYLES = [
  "bg-gradient-to-br from-[#e0f2fe] via-[#eef6ff] to-[#ffffff] border-[#bae6fd]",
  "bg-gradient-to-br from-[#d1fae5] via-[#ecfdf5] to-[#ffffff] border-[#a7f3d0]",
  "bg-gradient-to-br from-[#fef3c7] via-[#fffbeb] to-[#ffffff] border-[#fde68a]",
];

export function ProcessSteps({
  eyebrow,
  heading,
  steps,
  variant = "timeline",
}: ProcessStepsProps) {
  if (variant === "cards") {
    return (
      <section className="space-y-6" aria-label={heading}>
        <div className="text-center max-w-2xl mx-auto space-y-1.5">
          {eyebrow && (
            <p className="font-mono text-xs uppercase tracking-widest text-accent">
              {eyebrow}
            </p>
          )}
          <h2 className="font-display font-semibold text-2xl sm:text-3xl text-primary">
            {heading}
          </h2>
        </div>

        <ScrollReveal className="grid gap-5 md:grid-cols-3" staggerSelector=".process-step-item">
          {steps.map((step, idx) => (
            <article
              key={step.number}
              className={`process-step-item rounded-3xl border p-6 sm:p-7 space-y-3 shadow-[0_2px_10px_rgba(15,53,72,0.05)] ${
                PASTEL_STYLES[idx % PASTEL_STYLES.length]
              }`}
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f3548] to-[#16697a] font-mono text-xs font-bold text-white shadow-xs">
                {step.number}
              </span>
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
    >
      <div className="text-center max-w-2xl mx-auto mb-8 space-y-1">
        {eyebrow && (
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            {eyebrow}
          </p>
        )}
        <h2 className="font-display font-semibold text-2xl sm:text-3xl text-primary">{heading}</h2>
      </div>

      <ScrollReveal className="relative grid gap-6 md:grid-cols-4" staggerSelector=".process-step-item">
        <div
          className="hidden md:block absolute top-5 left-[10%] right-[10%] border-t border-dashed border-[#b6cedb]"
          aria-hidden="true"
        />
        {steps.map((step) => (
          <div key={step.number} className="process-step-item relative z-10 space-y-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f3548] to-[#16697a] text-white font-mono text-xs font-bold shadow-xs">
              {step.number}
            </span>
            <h3 className="font-display font-semibold text-base text-primary">{step.title}</h3>
            <p className="text-xs sm:text-sm text-secondary-text leading-relaxed">
              {step.description}
            </p>
          </div>
        ))}
      </ScrollReveal>
    </section>
  );
}
