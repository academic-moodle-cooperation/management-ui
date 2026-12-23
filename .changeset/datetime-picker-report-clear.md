---
"@oc-mui/ui": major
---

`DateTimePicker`: the clear button now reports to the caller. `onJsDateChange` is called with `null` when the clear button empties the picker, and its type is `(date: Date | null) => void`. **Breaking:** a handler typed `(date: Date) => void` no longer type-checks under `strictFunctionTypes`, and a handler that uses the date without a check receives `null` on a clear. Widen the parameter to `Date | null` and handle the empty case.
