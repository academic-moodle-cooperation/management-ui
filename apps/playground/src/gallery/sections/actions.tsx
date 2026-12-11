import {
  Badge,
  Button,
  buttonVariants,
  type BadgeVariant,
  type ButtonSize,
  type ButtonVariant,
} from "@oc-mui/ui/components";

import { ChevronDownIcon, PlusIcon, TrashIcon } from "../icons";
import { shot } from "../marks";
import { Row, Section } from "../Section";

const BUTTON_VARIANTS: ButtonVariant[] = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
];
const TEXT_SIZES: ButtonSize[] = ["sm", "default", "lg"];
const BADGE_VARIANTS: BadgeVariant[] = ["default", "secondary", "outline", "destructive"];

export function ButtonSection() {
  return (
    <Section id="button" title="Button">
      <Row label="Variants">
        {BUTTON_VARIANTS.map((variant) => (
          <Button key={variant} variant={variant} {...shot(variant, "hover", "focus", "press")}>
            {variant}
          </Button>
        ))}
      </Row>
      <Row label="Sizes">
        {TEXT_SIZES.map((size) => (
          <Button key={size} size={size}>
            Size {size}
          </Button>
        ))}
        {TEXT_SIZES.map((size) => (
          <Button key={size} size={size} variant="outline">
            Size {size}
          </Button>
        ))}
      </Row>
      <Row label="With icon">
        <Button>
          <PlusIcon />
          New event
        </Button>
        <Button variant="outline" size="sm">
          Actions
          <ChevronDownIcon />
        </Button>
        <Button variant="destructive">
          <TrashIcon />
          Delete
        </Button>
        <Button size="icon" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button size="icon" variant="outline" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button size="icon" variant="ghost" aria-label="Delete">
          <TrashIcon />
        </Button>
      </Row>
      <Row label="States">
        {BUTTON_VARIANTS.map((variant) => (
          <Button key={variant} variant={variant} disabled>
            Disabled
          </Button>
        ))}
        <Button aria-invalid {...shot("invalid", "focus")}>
          Invalid
        </Button>
        <Button variant="outline" aria-invalid {...shot("invalid-outline", "focus")}>
          Invalid
        </Button>
      </Row>
      <Row label="As another element">
        <Button asChild variant="link">
          <a href="#button">A link through asChild</a>
        </Button>
        <Button asChild variant="outline">
          <a href="#button">An outline link through asChild</a>
        </Button>
        {/* The look without the component: `buttonVariants()` on a bare element. */}
        <a href="#button" className={buttonVariants({ variant: "outline" })}>
          buttonVariants() on a bare link
        </a>
        <a href="#button" className={buttonVariants({ variant: "default", size: "sm" })}>
          buttonVariants() default, sm
        </a>
        {/* A button inside an element with the button look: nothing of the
            outer look may reach the inner button. */}
        <span className={buttonVariants({ variant: "default", size: "lg" })}>
          Around
          <Button variant="outline" size="sm" {...shot("nested", "hover", "focus")}>
            Inner
          </Button>
        </span>
      </Row>
    </Section>
  );
}

export function BadgeSection() {
  return (
    <Section id="badge" title="Badge">
      <Row label="Variants">
        {BADGE_VARIANTS.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </Row>
      <Row label="With icon, as link">
        <Badge>
          <PlusIcon />
          Published
        </Badge>
        <Badge variant="secondary">12</Badge>
        {BADGE_VARIANTS.map((variant) => (
          <Badge key={variant} asChild variant={variant}>
            <a href="#badge" {...shot(`link-${variant}`, "hover", "focus")}>
              Link badge
            </a>
          </Badge>
        ))}
      </Row>
    </Section>
  );
}
