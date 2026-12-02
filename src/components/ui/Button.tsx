import Link from "next/link";
import { ButtonHTMLAttributes, AnchorHTMLAttributes, forwardRef } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", loading, disabled, children, className = "", asChild = false, ...props }, ref) => {
    const baseStyles =
      "inline-flex items-center justify-center whitespace-nowrap font-medium font-body rounded-full transition-[background-color,color,border-color,transform] duration-150 ease-out-expo active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed";

    const variantStyles = {
      primary: "bg-primary text-surface-elevated hover:bg-accent shadow-xs",
      secondary: "bg-surface-elevated text-primary border border-border hover:bg-secondary-background hover:border-accent/40",
    };

    const sizeStyles = {
      sm: "min-h-[44px] sm:min-h-[38px] px-4 py-1.5 text-sm",
      md: "min-h-[44px] px-5 py-2.5 text-sm md:text-base",
      lg: "min-h-[48px] px-7 py-3 text-base",
    };

    const Comp = asChild ? "span" : "button";

    return (
      <Comp
        ref={ref}
        className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
        disabled={disabled || loading}
        {...props}
      >
        {loading && (
          <svg
            className="mr-2 h-4 w-4 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </Comp>
    );
  }
);

Button.displayName = "Button";

export const LinkButton = forwardRef<
  HTMLAnchorElement,
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
    href: string;
    variant?: "primary" | "secondary" | "inverted";
    size?: "sm" | "md" | "lg";
  }
>(({ variant = "primary", size = "md", href, className = "", children, ...props }, ref) => {
  const baseStyles =
    "inline-flex items-center justify-center whitespace-nowrap font-medium font-body rounded-full transition-[background-color,color,border-color,transform] duration-150 ease-out-expo active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

  const variantStyles = {
    primary: "bg-primary text-surface-elevated hover:bg-accent shadow-xs",
    secondary: "bg-surface-elevated text-primary border border-border hover:bg-secondary-background hover:border-accent/40",
    inverted: "bg-highlight text-surface-dark font-semibold border border-highlight hover:brightness-105",
  };

  const sizeStyles = {
    sm: "min-h-[44px] sm:min-h-[38px] px-4 py-1.5 text-sm",
    md: "min-h-[44px] px-5 py-2.5 text-sm md:text-base",
    lg: "min-h-[48px] px-7 py-3 text-base",
  };

  const classes = `${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;

  if (href.startsWith("/") && !props.target && !props.download) {
    return (
      <Link ref={ref} href={href} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  return (
    <a ref={ref} href={href} className={classes} {...props}>
      {children}
    </a>
  );
});

LinkButton.displayName = "LinkButton";
