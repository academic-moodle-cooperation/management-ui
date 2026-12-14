---
"@oc-mui/ui": patch
---

`DateTimePicker`: the clear button now empties the whole picker (trigger field, selected day and the popover's time field) instead of only the trigger field. The popover's time field shows seconds when the picker has `granularity="second"`, and it takes the accessible name of the picker (`aria-label` or `aria-labelledby`) instead of having none. `jsDate` is documented as a starting value: a later change of the prop is ignored, use `value` and `onChange` to drive the picker from outside.
