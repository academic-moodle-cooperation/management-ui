import * as LabelPrimitive from "@radix-ui/react-label";
import * as React from "react";

import { cn } from "../../lib/utils";

function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      // Structure and mechanics only; the look, the fade next to a disabled
      // control included, is `styles/parts/label.css` on the mark `cn-label`.
      className={cn(
        "flex items-center select-none group-data-[disabled=true]:pointer-events-none peer-disabled:cursor-not-allowed",
        "cn-label",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
