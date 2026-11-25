import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  /** Hide the wordmark and render only the icon (e.g. compact headers). */
  iconOnly?: boolean;
};

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={cn("size-9 shrink-0", className)}
    >
      <rect width="40" height="40" rx="11" className="fill-primary" />
      <path
        d="M10.5 26V13.5L20 22l9.5-8.5V26"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary-foreground"
      />
      <path
        d="M9 32.5c3.7-2.6 7.3-2.6 11 0s7.3 2.6 11 0"
        fill="none"
        strokeWidth="2.4"
        strokeLinecap="round"
        className="stroke-brand-tide"
      />
    </svg>
  );
}

export function Logo({ className, iconOnly = false }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {iconOnly ? (
        <span className="sr-only">Movilmar</span>
      ) : (
        <span className="font-display text-primary text-2xl leading-none font-extrabold tracking-tight">
          Movilmar
        </span>
      )}
    </span>
  );
}
