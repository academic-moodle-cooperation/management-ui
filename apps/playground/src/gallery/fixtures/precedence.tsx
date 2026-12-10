import { useEffect, type ReactNode } from "react";

import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  Input,
  Label,
  Select,
  SelectTrigger,
  SelectValue,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  type ButtonVariant,
} from "@oc-mui/ui/components";

import { marks, type Want } from "../marks";
import { Section } from "../Section";

/**
 * Not a component: the fixture for the cascade. It answers one question about
 * any change to how the base components get their look: when somebody passes a
 * class to a component, does that class win, in every state?
 *
 * Every contender uses values nothing else uses, so the computed value names
 * the winner:
 *
 *   caller   a class of the host build (`bg-[rgb(1,2,3)]`), written out below
 *   plugin   a class that exists only in a plugin stylesheet, loaded into the
 *            cascade layer `plugins` exactly the way the remote plugin loader
 *            does it
 *
 * Each case names what its contender wants in `data-want`;
 * `scripts/check-caller-wins.mjs` puts every element into every state and
 * reports who won. Each component is rendered plain, disabled and invalid,
 * where it has those states.
 */

type Form = "plain" | "disabled" | "invalid";

/* ------------------------------------------------------------------ */
/* The contenders                                                      */
/* ------------------------------------------------------------------ */

// Literal class strings: the host's Tailwind build has to see them.
const CALLER_CASES: { id: string; className: string; want: Want }[] = [
  { id: "fill", className: "bg-[rgb(1,2,3)]", want: { "background-color": "rgb(1, 2, 3)" } },
  { id: "text", className: "text-[rgb(2,3,4)]", want: { color: "rgb(2, 3, 4)" } },
  { id: "line", className: "border-[rgb(3,4,5)]", want: { "border-top-color": "rgb(3, 4, 5)" } },
  {
    id: "measures",
    className: "h-[41px] rounded-[9px] px-[21px] font-bold",
    want: {
      height: "41px",
      "border-top-left-radius": "9px",
      "padding-left": "21px",
      "font-weight": "700",
    },
  },
  {
    id: "own-hover",
    className: "hover:bg-[rgb(5,6,7)]",
    want: { "background-color@hover": "rgb(5, 6, 7)" },
  },
];

// Class names a remote plugin's own Tailwind build would emit. Assembled at
// runtime on purpose: the host's Tailwind scan must not see them, otherwise
// the host would generate the same rules in its `utilities` layer and the
// case would prove nothing about the `plugins` layer.
const arbitrary = (utility: string, value: string) => `${utility}-[${value}]`;
const escaped = (className: string) => className.replace(/[[\](),.]/g, "\\$&");

const PLUGIN = {
  fill: arbitrary("bg", "rgb(101,102,103)"),
  text: arbitrary("text", "rgb(104,105,106)"),
  height: arbitrary("h", "51px"),
  padding: arbitrary("px", "37px"),
  radius: arbitrary("rounded", "3px"),
};

const PLUGIN_RULES: [className: string, declaration: string][] = [
  [PLUGIN.fill, "background-color: rgb(101, 102, 103)"],
  [PLUGIN.text, "color: rgb(104, 105, 106)"],
  [PLUGIN.height, "height: 51px"],
  [PLUGIN.padding, "padding-inline: 37px"],
  [PLUGIN.radius, "border-radius: 3px"],
];

const PLUGIN_CASES: { id: string; className: string; want: Want }[] = [
  {
    id: "plugin-fill",
    className: PLUGIN.fill,
    want: { "background-color": "rgb(101, 102, 103)" },
  },
  { id: "plugin-text", className: PLUGIN.text, want: { color: "rgb(104, 105, 106)" } },
  {
    id: "plugin-measures",
    className: `${PLUGIN.height} ${PLUGIN.padding} ${PLUGIN.radius}`,
    want: { height: "51px", "padding-left": "37px", "border-top-left-radius": "3px" },
  },
];

/** Loads the fixture's plugin sheet exactly the way the remote plugin loader does. */
function usePluginStylesheet() {
  useEffect(() => {
    const css = PLUGIN_RULES.map(
      ([className, declaration]) => `.${escaped(className)} { ${declaration} }`,
    ).join("\n");
    const url = URL.createObjectURL(new Blob([css], { type: "text/css" }));
    const style = document.createElement("style");
    style.dataset["precedenceFixture"] = "";
    style.textContent = `@import url(${JSON.stringify(url)}) layer(plugins);`;
    document.head.appendChild(style);
    return () => {
      style.remove();
      URL.revokeObjectURL(url);
    };
  }, []);
}

/* ------------------------------------------------------------------ */
/* The components under test                                           */
/* ------------------------------------------------------------------ */

interface PartProps {
  className?: string;
  form: Form;
  /** The `data-*` attributes of the case; they have to land on the styled element. */
  attrs: ReturnType<typeof marks>;
}

interface Part {
  id: string;
  forms: Form[];
  render: (props: PartProps) => ReactNode;
}

const state = (form: Form) => ({
  ...(form === "disabled" ? { disabled: true } : {}),
  ...(form === "invalid" ? { "aria-invalid": true } : {}),
});

const ALL: Form[] = ["plain", "disabled", "invalid"];
const BUTTON_VARIANTS: ButtonVariant[] = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
];

const PARTS: Part[] = [
  ...BUTTON_VARIANTS.map((variant): Part => ({
    id: `button-${variant}`,
    forms: ALL,
    render: ({ className, form, attrs }) => (
      <Button variant={variant} className={className} {...state(form)} {...attrs}>
        {variant}
      </Button>
    ),
  })),
  {
    id: "input",
    forms: ALL,
    render: ({ className, form, attrs }) => (
      <Input
        className={`w-40 ${className ?? ""}`}
        defaultValue="Field"
        {...state(form)}
        {...attrs}
      />
    ),
  },
  {
    id: "textarea",
    forms: ALL,
    render: ({ className, form, attrs }) => (
      <Textarea
        className={`w-40 ${className ?? ""}`}
        defaultValue="Area"
        {...state(form)}
        {...attrs}
      />
    ),
  },
  {
    id: "checkbox",
    forms: ALL,
    render: ({ className, form, attrs }) => (
      <Checkbox className={className} aria-label="Box" {...state(form)} {...attrs} />
    ),
  },
  {
    id: "checkbox-checked",
    forms: ALL,
    render: ({ className, form, attrs }) => (
      <Checkbox className={className} aria-label="Box" defaultChecked {...state(form)} {...attrs} />
    ),
  },
  {
    id: "switch",
    forms: ["plain", "disabled"],
    render: ({ className, form, attrs }) => (
      <Switch className={className} aria-label="Switch" {...state(form)} {...attrs} />
    ),
  },
  {
    id: "switch-on",
    forms: ["plain", "disabled"],
    render: ({ className, form, attrs }) => (
      <Switch
        className={className}
        aria-label="Switch"
        defaultChecked
        {...state(form)}
        {...attrs}
      />
    ),
  },
  {
    id: "select-trigger",
    forms: ALL,
    render: ({ className, form, attrs }) => (
      <Select {...(form === "disabled" ? { disabled: true } : {})}>
        <SelectTrigger
          className={`w-40 ${className ?? ""}`}
          {...(form === "invalid" ? { "aria-invalid": true } : {})}
          {...attrs}
        >
          <SelectValue placeholder="Select" />
        </SelectTrigger>
      </Select>
    ),
  },
  {
    id: "tabs-trigger",
    forms: ["plain", "disabled"],
    render: ({ className, form, attrs }) => (
      <Tabs defaultValue="other">
        <TabsList>
          <TabsTrigger value="this" className={className} {...state(form)} {...attrs}>
            Tab
          </TabsTrigger>
        </TabsList>
      </Tabs>
    ),
  },
  {
    id: "tabs-trigger-active",
    forms: ["plain"],
    render: ({ className, attrs }) => (
      <Tabs defaultValue="this">
        <TabsList>
          <TabsTrigger value="this" className={className} {...attrs}>
            Tab
          </TabsTrigger>
        </TabsList>
      </Tabs>
    ),
  },
  {
    id: "badge",
    forms: ["plain", "invalid"],
    render: ({ className, form, attrs }) => (
      <Badge
        className={className}
        {...(form === "invalid" ? { "aria-invalid": true } : {})}
        {...attrs}
      >
        Badge
      </Badge>
    ),
  },
  {
    id: "badge-link",
    forms: ["plain"],
    render: ({ className, attrs }) => (
      <Badge asChild variant="outline" className={className}>
        <a href="#precedence" {...attrs}>
          Link badge
        </a>
      </Badge>
    ),
  },
  {
    id: "label",
    forms: ["plain"],
    render: ({ className, attrs }) => (
      <Label className={className} {...attrs}>
        Label
      </Label>
    ),
  },
  {
    id: "card",
    forms: ["plain"],
    render: ({ className, attrs }) => (
      <Card className={`w-40 ${className ?? ""}`} {...attrs}>
        <CardContent>Card</CardContent>
      </Card>
    ),
  },
];

export function PrecedenceFixture() {
  usePluginStylesheet();

  return (
    <Section id="precedence" title="Precedence (fixture)">
      {PARTS.map((part) =>
        part.forms.map((form) => {
          const name = `${part.id}|${form}`;
          return (
            <div key={name} className="flex flex-col gap-2">
              <p className="text-muted-foreground font-mono text-xs">{name}</p>
              <div className="flex flex-wrap items-center gap-3">
                {part.render({ form, attrs: marks(`${name}/none`) })}
                {CALLER_CASES.map((contender) => (
                  <div key={contender.id}>
                    {part.render({
                      form,
                      className: contender.className,
                      attrs: marks(`${name}/${contender.id}`, "caller", contender.want),
                    })}
                  </div>
                ))}
                {PLUGIN_CASES.map((contender) => (
                  <div key={contender.id}>
                    {part.render({
                      form,
                      className: contender.className,
                      attrs: marks(`${name}/${contender.id}`, "plugin", contender.want),
                    })}
                  </div>
                ))}
              </div>
            </div>
          );
        }),
      )}
    </Section>
  );
}
