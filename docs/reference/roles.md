# Roles and shared measures

<!-- Generated from packages/ui/src/styles/roles.json by `pnpm check:styles --write`. Do not edit by hand. -->

> **Reference.** The names a theme may set for the base components of `@oc-mui/ui` whose look is a stylesheet ([ADR-004](./decisions/004-component-look-as-role-stylesheet.md)). The list grows with every component that moves. It is **not stable yet**: names can still change until the major version of `@oc-mui/ui` that completes the move. How the pieces fit together is in [Styling & theming](../extend/styling.md#roles); how to add a name is in [The look of a component](../contribute/component-look.md).

A **role** is a colour named after what it means. A **shared measure** is a size the design states once and several components read. A theme sets them on the root element and again inside `.dark`, next to the design tokens. A name that is not set costs nothing: the component shows the default in the third column.

## Roles

43 names.

### The primary action

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--action-primary-bg` | Fill of the primary action. | `--primary` | button |
| `--action-primary-color` | Text and icon colour of the primary action. | `--primary-foreground` | button |
| `--action-primary-bg-hover` | Fill of the primary action under the pointer. | the fill at 90% | button |
| `--action-primary-bg-pressed` | Fill of the primary action while pressed. | the hover role; without one, no change | button |

### The neutral action

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--action-neutral-bg` | Fill of the neutral action. | `--secondary` | button |
| `--action-neutral-color` | Text and icon colour of the neutral action. | `--secondary-foreground` | button |
| `--action-neutral-bg-hover` | Fill of the neutral action under the pointer. | the fill at 80% | button |
| `--action-neutral-bg-pressed` | Fill of the neutral action while pressed. | the hover role; without one, no change | button |

### The dangerous action

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--action-danger-bg` | Fill of the dangerous action. | `--destructive` (dark: at 60%) | button |
| `--action-danger-color` | Text and icon colour of the dangerous action. | white | button |
| `--action-danger-bg-hover` | Fill of the dangerous action under the pointer. | the fill at 90% (dark: the fill) | button |
| `--action-danger-bg-pressed` | Fill of the dangerous action while pressed. | the hover role; without one, no change | button |

### The secondary action

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--action-secondary-bg` | Fill of the secondary action, the one with a line around it. | `--background` (dark: `--input` at 30%) | button |
| `--action-secondary-color` | Text and icon colour of the secondary action. | the inherited text colour | button |
| `--action-secondary-border-color` | Line of the secondary action. | `--border` (dark: `--input`) | button |
| `--action-secondary-bg-hover` | Fill of the secondary action under the pointer. | `--accent` (dark: `--input` at 50%) | button |
| `--action-secondary-color-hover` | Text colour of the secondary action under the pointer and while pressed. | `--accent-foreground` | button |
| `--action-secondary-border-color-hover` | Line of the secondary action under the pointer and while pressed. | the resting line | button |
| `--action-secondary-border-color-focus` | Line of the secondary action with keyboard focus. | `--ring` | button |
| `--action-secondary-bg-pressed` | Fill of the secondary action while pressed. | the hover role; without one, no change | button |

### The tertiary action

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--action-tertiary-color` | Text and icon colour of the tertiary action, the one without a box at rest. | the inherited text colour | button |
| `--action-tertiary-bg-hover` | Fill of the tertiary action under the pointer. | `--accent` (dark: at 50%) | button |
| `--action-tertiary-color-hover` | Text colour of the tertiary action under the pointer and while pressed. | `--accent-foreground` | button |
| `--action-tertiary-bg-pressed` | Fill of the tertiary action while pressed. | the hover role; without one, no change | button |

### Fields

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--field-bg` | Fill of a field the user types into or picks a value in, and of an unchecked box. | transparent (dark: `--input` at 30%) | input, textarea, checkbox |
| `--field-border-color` | Line of a field, and of an unchecked box. | `--input` | input, textarea, checkbox |
| `--field-border-color-hover` | Line of a field under the pointer. | the resting line | input, textarea, checkbox |
| `--field-border-color-focus` | Line of a field that has the focus. | `--ring` | input, textarea, checkbox |

### Selected

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--selected-bg` | Fill of a part that shows the state "selected": a checked box. | `--primary` | checkbox |
| `--selected-color` | Colour of what stands on the selected fill: the check mark. | `--primary-foreground` | checkbox |
| `--selected-bg-hover` | Selected fill under the pointer and while pressed. | no change | checkbox |

### Text

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--text-link` | Colour of text that is a link. | `--primary` | button |
| `--text-link-hover` | Colour of a link under the pointer and while pressed. | no change | button |
| `--text-disabled` | Colour of disabled text that stands on no fill of its own. | no change (the fade only) | button, input, textarea |
| `--text-placeholder` | Colour of the placeholder in an empty field. | `--muted-foreground` | input, textarea |

### Disabled

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--disabled-bg` | Fill of a disabled filled control. | no change (the fade only) | button, checkbox |
| `--disabled-color` | Text colour on a disabled filled control. | no change (the fade only) | button, checkbox |
| `--disabled-border-color` | Line of a disabled control. | no change (the fade only) | button, input, textarea, checkbox |

### Invalid

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--invalid-border-color` | Line of a control whose value is invalid. | `--destructive` | button, input, textarea, checkbox |

### Focus

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--focus-line-color` | Colour of the focus line. | `--ring` | button, input, textarea, checkbox |
| `--focus-line-offset-color` | Colour of the distance between a control and its focus line. | transparent | button, input, textarea, checkbox |
| `--focus-ring-color` | Colour of the focus halo. | `--ring` at 50% | button, input, textarea, checkbox |
| `--focus-ring-color-invalid` | Colour of the focus halo of an invalid control, and of the dangerous action. | `--destructive` at 20% (dark: at 40%) | button, input, textarea, checkbox |

## Shared measures

11 names.

### Controls

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--control-height` | Height of a control in its default size. | 2.25rem | button, input |
| `--control-height-sm` | Height of a small control. | 2rem | button |
| `--control-height-lg` | Height of a large control. | 2.5rem | button |
| `--control-radius` | Corner radius of a control. | `--radius` minus 2px | button, input, textarea |
| `--control-font-size` | Font size of a control's text. A text field reads it from the `md` breakpoint up; below, it keeps 1rem. | 0.875rem | button, input, textarea |
| `--control-line-height` | Line height of a control's label. A text field reads it from the `md` breakpoint up. | 1.25rem at a font size of 0.875rem | button, input, textarea |
| `--control-border-width` | Width of the line around a control. | 1px | button, input, textarea |
| `--control-opacity-disabled` | Opacity of a disabled control. | 0.5 | button, input, textarea, label, checkbox |

### Focus

| Name | What it is | Default | Read by |
|---|---|---|---|
| `--focus-ring-width` | Width of the focus halo. | 3px | button, input, textarea, checkbox |
| `--focus-line-width` | Width of the focus line. With 0px there is no line, only the halo. | 0px | button, input, textarea, checkbox |
| `--focus-line-offset` | Distance between a control and its focus line. | 0px | button, input, textarea, checkbox |
