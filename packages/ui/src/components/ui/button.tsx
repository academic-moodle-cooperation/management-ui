import { Slot } from "@radix-ui/react-slot";
import type { ClassProp } from "class-variance-authority/types";
import * as React from "react";

import { cn } from "../../lib/utils";

export type ButtonVariant = "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
export type ButtonSize = "default" | "sm" | "lg" | "icon";

/** The variant axes `buttonVariants` and `Button` accept. */
export type ButtonVariantProps = {
  variant?: ButtonVariant | null | undefined;
  size?: ButtonSize | null | undefined;
};

// Structure and behaviour only. The look (sizes, colours, radius, shadow,
// focus ring, every state) is ordinary CSS on the marks below, in
// `styles/parts/button.css`, in the cascade layer `ui.parts`: below every
// plugin stylesheet and every utility class, so a class of the caller wins.
const BUTTON_STRUCTURE =
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0";

/**
 * The button's classes: its structure, and the marks its stylesheet selects on
 * (`cn-button`, `cn-button-variant-<variant>`, `cn-button-size-<size>`, the
 * naming of shadcn/ui). An element that uses `buttonVariants()` directly
 * carries the button look.
 */
// Typed explicitly: API Extractor compares the printed text of the signature,
// and it has to stay the one the earlier `cva` based function had.
const buttonVariants: (props?: ButtonVariantProps & ClassProp) => string = (props) =>
  cn(
    BUTTON_STRUCTURE,
    "cn-button",
    `cn-button-variant-${props?.variant ?? "default"}`,
    `cn-button-size-${props?.size ?? "default"}`,
    props?.class,
    props?.className,
  );

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  ButtonVariantProps & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp data-slot="button" className={buttonVariants({ variant, size, className })} {...props} />
  );
}

export { Button, buttonVariants };
