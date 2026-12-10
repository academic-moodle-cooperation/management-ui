import { Button, type ButtonSize, type ButtonVariant } from "@oc-mui/ui/components";

import { PlusIcon } from "../icons";
import { marks } from "../marks";
import { Row, Section } from "../Section";

/**
 * Not a component: the cases the check of the role contract measures on.
 * `packages/ui/src/styles/roles.json` names, for every role and shared
 * measure, the cases where its value must show (`"case": "button-outline"`,
 * `"form": "disabled"`); `scripts/check-roles.mjs` sets each name alone on the
 * root element and reads these elements. A case is `<component>-<variant>`,
 * and `<component>-<variant>@<size>` for a size other than the default.
 *
 * Every component whose look is a stylesheet is rendered here plain, disabled
 * and invalid, with nothing passed to it. A probe: it is left out of the
 * captures and the dump of computed values.
 */

type Form = "plain" | "disabled" | "invalid";
const FORMS: Form[] = ["plain", "disabled", "invalid"];

const state = (form: Form) => ({
  ...(form === "disabled" ? { disabled: true } : {}),
  ...(form === "invalid" ? { "aria-invalid": true } : {}),
});

const BUTTON_VARIANTS: ButtonVariant[] = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
];
const BUTTON_SIZES: ButtonSize[] = ["sm", "lg", "icon"];

export function RolesFixture() {
  return (
    <Section id="roles" title="Roles (probe)">
      {FORMS.map((form) => (
        <Row key={form} label={`Button, ${form}`}>
          {BUTTON_VARIANTS.map((variant) => (
            <Button
              key={variant}
              variant={variant}
              {...state(form)}
              {...marks(`button-${variant}|${form}`)}
            >
              {variant}
            </Button>
          ))}
          {BUTTON_SIZES.map((size) => (
            <Button
              key={size}
              size={size}
              aria-label={size}
              {...state(form)}
              {...marks(`button-default@${size}|${form}`)}
            >
              {size === "icon" ? <PlusIcon /> : size}
            </Button>
          ))}
        </Row>
      ))}
    </Section>
  );
}
