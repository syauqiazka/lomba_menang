import { HTMLAttributes } from "react";
import Image from "next/image";
import { LinkButton } from "./Button";

interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  action?: {
    label: string;
    href: string;
    variant?: "primary" | "secondary";
  };
  illustration?: React.ReactNode;
}

export function EmptyState({ title, description, action, illustration, className = "", ...props }: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center text-center py-12 md:py-16 ${className}`} {...props}>
      {illustration ? (
        <div className="mb-6 text-secondary-background rounded-full p-4 w-16 h-16 flex items-center justify-center">
          {illustration}
        </div>
      ) : (
        <div className="mb-6 relative w-28 h-20 rounded-2xl overflow-hidden border border-border shadow-xs bg-secondary-background">
          <Image
            src="/images/verification-desk-audit.jpg"
            alt=""
            fill
            sizes="112px"
            className="object-cover"
          />
        </div>
      )}
      <h3 className="font-display font-semibold text-xl text-primary mb-2">{title}</h3>
      {description && <p className="text-secondary-text text-base max-w-md mb-6">{description}</p>}
      {action && (
        <LinkButton variant={action.variant || "primary"} href={action.href}>{action.label}</LinkButton>
      )}
    </div>
  );
}