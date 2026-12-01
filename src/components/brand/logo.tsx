import { cn } from "@/lib/utils";
import { HORIZONTAL, MARK, STACKED, WORDMARK } from "./logo-paths";

/*
 * Official Movilmar logo, traced from the brand files in docs/brand.
 * Navy pieces use --logo-ink (navy in light mode, near-white in dark mode so
 * they stay visible on the navy background); blue pieces use --primary.
 */

function Pieces({
  paths,
  x = 0,
  y = 0,
  scale = 1,
}: {
  paths: { ink: string; blue: string };
  x?: number;
  y?: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path className="fill-logo-ink" fillRule="evenodd" d={paths.ink} />
      <path className="fill-primary" fillRule="evenodd" d={paths.blue} />
    </g>
  );
}

/** The icon alone (favicon-style). Decorative: pair it with visible text or a label. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${MARK.width} ${MARK.height}`}
      aria-hidden="true"
      focusable="false"
      className={cn("size-9 shrink-0", className)}
    >
      <Pieces paths={MARK} />
    </svg>
  );
}

type LogoProps = {
  className?: string;
  /**
   * "horizontal" for headers, "stacked" reproduces the official layout and
   * "wordmark" (text only) fits narrow phone headers.
   */
  variant?: "horizontal" | "stacked" | "wordmark";
};

export function Logo({ className, variant = "horizontal" }: LogoProps) {
  if (variant === "wordmark") {
    return (
      <svg
        viewBox={`0 0 ${WORDMARK.width} ${WORDMARK.height}`}
        role="img"
        aria-label="Movilmar"
        focusable="false"
        className={cn("h-5 w-auto shrink-0", className)}
      >
        <Pieces paths={WORDMARK} />
      </svg>
    );
  }
  const layout = variant === "stacked" ? STACKED : HORIZONTAL;
  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      role="img"
      aria-label="Movilmar"
      focusable="false"
      className={cn(
        variant === "stacked" ? "h-20" : "h-8",
        "w-auto shrink-0",
        className,
      )}
    >
      <Pieces
        paths={MARK}
        x={layout.mark.x}
        y={layout.mark.y}
        scale={layout.mark.scale}
      />
      <Pieces paths={WORDMARK} x={layout.word.x} y={layout.word.y} />
    </svg>
  );
}
