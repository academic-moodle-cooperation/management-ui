import {
  Button,
  Checkbox,
  Input,
  Label,
  Textarea,
  type ButtonSize,
  type ButtonVariant,
} from "@oc-mui/ui/components";

import { PlusIcon } from "../icons";
import { marks } from "../marks";
import { Row, Section } from "../Section";

/**
 * Not a component: the cases the check of the role contract measures on.
 * `packages/ui/src/styles/roles.json` names, for every role and shared
 * measure, the cases where its value must show (`"case": "button-outline"`,
 * `"form": "disabled"`); `scripts/check-roles.mjs` sets each name alone on the
 * root element and reads these elements. A case is `<component>-<variant>`,
 * and `<component>-<variant>@<size>` for a size other than the default; a
 * component without variants is its own case (`input`), and a state the
 * component is in from the start reads like a variant (`checkbox-checked`).
 *
 * Every component whose look is a stylesheet is rendered here plain, disabled
 * and invalid, with nothing passed to it. The fields are empty, so that their
 * placeholder shows. A label has no state of its own: "disabled" is a label
 * inside a disabled group. A probe: it is left out of the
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
      {FORMS.map((form) => (
        <Row key={form} label={`Fields, ${form}`}>
          <Input
            className="w-40"
            placeholder="Placeholder"
            aria-label="Input"
            {...state(form)}
            {...marks(`input|${form}`)}
          />
          <Textarea
            className="w-40"
            placeholder="Placeholder"
            aria-label="Textarea"
            {...state(form)}
            {...marks(`textarea|${form}`)}
          />
          <Checkbox aria-label="Unchecked" {...state(form)} {...marks(`checkbox|${form}`)} />
          <Checkbox
            aria-label="Checked"
            defaultChecked
            {...state(form)}
            {...marks(`checkbox-checked|${form}`)}
          />
        </Row>
      ))}
      <Row label="Label, plain">
        <Label {...marks("label|plain")}>Label</Label>
      </Row>
      <Row label="Label, disabled">
        <div className="group" data-disabled="true">
          <Label {...marks("label|disabled")}>Label</Label>
        </div>
      </Row>
    </Section>
  );
}
