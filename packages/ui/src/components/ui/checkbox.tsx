import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { CheckIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      // Structure and mechanics only. The look (size, colours, the check mark,
      // every state) is ordinary CSS on the marks `cn-checkbox` and
      // `cn-checkbox-indicator`, in `styles/parts/checkbox.css`, in the cascade
      // layer `ui.parts`: below every plugin stylesheet and every utility
      // class, so a class of the caller wins. `peer` lets a label after the box
      // react to it.
      className={cn("peer shrink-0 disabled:cursor-not-allowed", "cn-checkbox", className)}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="cn-checkbox-indicator flex items-center justify-center text-current transition-none"
      >
        <CheckIcon />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
