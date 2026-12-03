'use client';

interface StepProgressProps {
  steps: string[];
  currentStep: number;
  className?: string;
}

export function StepProgress({ steps, currentStep, className = '' }: StepProgressProps) {
  return (
    <nav aria-label="Progres langkah" className={`w-full ${className}`}>
      <ol className="flex items-start justify-between gap-2">
        {steps.map((label, idx) => {
          const stepNumber = idx + 1;
          const isCompleted = stepNumber < currentStep;
          const isCurrent = stepNumber === currentStep;

          return (
            <li key={label} className="relative flex-1 flex flex-col items-center text-center min-w-0">
              {idx > 0 ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-3.5 right-1/2 w-full h-[2px] -z-0 transition-colors ${
                    stepNumber <= currentStep ? 'bg-primary' : 'bg-border'
                  }`}
                />
              ) : null}

              <span
                aria-current={isCurrent ? 'step' : undefined}
                className={`relative z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border text-xs font-mono font-semibold transition-colors ${
                  isCurrent
                    ? 'border-primary bg-primary text-white shadow-xs'
                    : isCompleted
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-white text-secondary-text'
                }`}
              >
                {isCompleted ? (
                  <svg
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  >
                    <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                  </svg>
                ) : (
                  stepNumber
                )}
              </span>

              <span
                className={`mt-1.5 text-[11px] leading-tight line-clamp-2 ${
                  isCurrent
                    ? 'font-semibold text-primary'
                    : isCompleted
                      ? 'font-medium text-primary-text'
                      : 'text-secondary-text'
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
