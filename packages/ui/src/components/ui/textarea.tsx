import * as React from "react";

import { cn } from "../../lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      // Structure and mechanics only; the look is `styles/parts/textarea.css`
      // on the mark `cn-textarea` (see `input.tsx`).
      className={cn(
        "flex field-sizing-content w-full disabled:cursor-not-allowed",
        "cn-textarea",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
