import { Check } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A real form checkbox (works without JavaScript and posts with the form),
 * drawn to match the design system instead of the OS default.
 */
function Checkbox({
  className,
  wrapperClassName,
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & {
  wrapperClassName?: string;
}) {
  return (
    <span
      className={cn("relative inline-flex size-5 shrink-0", wrapperClassName)}
    >
      <input
        type="checkbox"
        data-slot="checkbox"
        className={cn(
          "peer border-input bg-background size-5 cursor-pointer appearance-none rounded-[5px] border transition-[color,box-shadow] outline-none",
          "checked:border-primary checked:bg-primary",
          "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
      <Check
        aria-hidden="true"
        strokeWidth={3}
        className="text-primary-foreground pointer-events-none invisible absolute inset-0 m-auto size-3.5 peer-checked:visible"
      />
    </span>
  );
}

export { Checkbox };
