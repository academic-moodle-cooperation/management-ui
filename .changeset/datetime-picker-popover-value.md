---
"@oc-mui/ui": patch
---

`DateTimePicker`: a picker started with `jsDate` now opens with that day selected in the calendar and that time in the popover's time field; both were empty while the trigger field showed the value. The popover's time field also follows the `hourCycle` prop like the trigger field does, instead of always using the locale's hour cycle. The starting value is not reported through `onJsDateChange`.
