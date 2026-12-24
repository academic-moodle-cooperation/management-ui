import * as React from "react";

import { cn } from "../../lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      // Structure and mechanics only. The look (measures, colours, the file
      // button, every state) is ordinary CSS on the mark `cn-input`, in
      // `styles/parts/input.css`, in the cascade layer `ui.parts`: below every
      // plugin stylesheet and every utility class, so a class of the caller wins.
      className={cn(
        "flex w-full min-w-0 disabled:pointer-events-none disabled:cursor-not-allowed",
        "cn-input",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
