import {
  Calendar,
  Checkbox,
  DatePicker,
  DateTimePicker,
  DebouncedInput,
  Input,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from "@oc-mui/ui/components";

import { shot } from "../marks";
import { Row, Section } from "../Section";

export function InputSection() {
  return (
    <Section id="input" title="Input">
      <Row label="States">
        <Input className="w-64" placeholder="Placeholder" {...shot("field", "hover", "focus")} />
        <Input className="w-64" defaultValue="With a value" />
        <Input className="w-64" defaultValue="Disabled" disabled />
        <Input className="w-64" defaultValue="Invalid" aria-invalid {...shot("invalid", "focus")} />
      </Row>
      <Row label="Types">
        <Input className="w-64" type="search" placeholder="Search…" />
        <Input className="w-64" type="number" defaultValue={42} />
        <Input className="w-64" type="file" {...shot("file", "focus")} />
      </Row>
      {/* A component of the library that renders the input and adds nothing to its look. */}
      <Row label="Composed">
        <DebouncedInput
          className="w-64"
          aria-label="Debounced"
          value="Debounced"
          onChange={() => undefined}
        />
      </Row>
    </Section>
  );
}

export function TextareaSection() {
  return (
    <Section id="textarea" title="Textarea">
      <Row>
        <Textarea className="w-80" placeholder="Placeholder" {...shot("field", "hover", "focus")} />
        <Textarea
          className="w-80"
          defaultValue="A description that runs over more than one line."
        />
        <Textarea className="w-80" defaultValue="Disabled" disabled />
        <Textarea
          className="w-80"
          defaultValue="Invalid"
          aria-invalid
          {...shot("invalid", "focus")}
        />
      </Row>
    </Section>
  );
}

export function LabelSection() {
  return (
    <Section id="label" title="Label">
      <Row label="Field">
        <div className="grid w-64 gap-2">
          <Label htmlFor="gallery-title">Title</Label>
          <Input id="gallery-title" defaultValue="Introduction to algorithms" />
        </div>
        <div className="group grid w-64 gap-2" data-disabled="true">
          <Label htmlFor="gallery-disabled">Label of a disabled group</Label>
          <Input id="gallery-disabled" disabled defaultValue="Read only" />
        </div>
        <div className="grid w-64 gap-2">
          <Input id="gallery-peer" className="peer order-2" disabled defaultValue="Read only" />
          <Label htmlFor="gallery-peer" className="order-1">
            Label after a disabled field
          </Label>
        </div>
      </Row>
    </Section>
  );
}

export function CheckboxSection() {
  return (
    <Section id="checkbox" title="Checkbox">
      <Row>
        <div className="flex items-center gap-2">
          <Checkbox id="gallery-check-off" {...shot("unchecked", "hover", "focus")} />
          <Label htmlFor="gallery-check-off">Unchecked</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="gallery-check-on" defaultChecked {...shot("checked", "hover", "focus")} />
          <Label htmlFor="gallery-check-on">Checked</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="gallery-check-disabled" disabled />
          <Label htmlFor="gallery-check-disabled">Disabled</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="gallery-check-on-disabled" defaultChecked disabled />
          <Label htmlFor="gallery-check-on-disabled">Checked, disabled</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="gallery-check-invalid" aria-invalid {...shot("invalid", "focus")} />
          <Label htmlFor="gallery-check-invalid">Invalid</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="gallery-check-on-invalid" defaultChecked aria-invalid />
          <Label htmlFor="gallery-check-on-invalid">Checked, invalid</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="gallery-check-mixed" checked="indeterminate" />
          <Label htmlFor="gallery-check-mixed">Indeterminate</Label>
        </div>
      </Row>
    </Section>
  );
}

export function SwitchSection() {
  return (
    <Section id="switch" title="Switch">
      <Row>
        <div className="flex items-center gap-2">
          <Switch id="gallery-switch-off" {...shot("off", "hover", "focus")} />
          <Label htmlFor="gallery-switch-off">Off</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="gallery-switch-on" defaultChecked {...shot("on", "focus")} />
          <Label htmlFor="gallery-switch-on">On</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="gallery-switch-disabled" disabled />
          <Label htmlFor="gallery-switch-disabled">Disabled</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="gallery-switch-on-disabled" defaultChecked disabled />
          <Label htmlFor="gallery-switch-on-disabled">On, disabled</Label>
        </div>
      </Row>
    </Section>
  );
}

function DemoSelect({
  size,
  invalid,
  capture,
  ...props
}: {
  size?: "sm" | "default";
  invalid?: boolean;
  /** Name for the focus capture of this trigger; none when omitted. */
  capture?: string;
} & React.ComponentProps<typeof Select>) {
  return (
    <Select {...props}>
      <SelectTrigger
        className="w-48"
        {...(size ? { size } : {})}
        {...(invalid ? { "aria-invalid": true } : {})}
        {...(capture ? shot(capture, "hover", "focus") : {})}
      >
        <SelectValue placeholder="Choose a status" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Status</SelectLabel>
          <SelectItem value="published">Published</SelectItem>
          <SelectItem value="processing">Processing</SelectItem>
          <SelectItem value="scheduled">Scheduled</SelectItem>
        </SelectGroup>
        <SelectSeparator />
        <SelectItem value="failed" disabled>
          Failed
        </SelectItem>
      </SelectContent>
    </Select>
  );
}

export function SelectSection({ open }: { open: boolean }) {
  return (
    <Section id="select" title="Select">
      <Row label="Sizes and states">
        {/* The opened one has a value, so the list shows a chosen entry. */}
        <DemoSelect defaultOpen={open} defaultValue="processing" />
        <DemoSelect capture="trigger" />
        <DemoSelect size="sm" defaultValue="published" capture="sm" />
        <DemoSelect disabled />
        <DemoSelect invalid capture="invalid" />
      </Row>
    </Section>
  );
}

// A fixed month keeps captures comparable from one day to the next; "today"
// comes from the gallery's fixed clock (see ../determinism.ts).
const CALENDAR_MONTH = new Date(2026, 0, 1);
const CALENDAR_SELECTED = new Date(2026, 0, 14);
const calendarDisabled = (date: Date) => date.getDate() === 20 || date.getDate() === 21;

export function CalendarSection() {
  return (
    <Section id="calendar" title="Calendar">
      <Row>
        <Calendar
          defaultMonth={CALENDAR_MONTH}
          selected={CALENDAR_SELECTED}
          disabled={calendarDisabled}
          className="rounded-md border"
        />
      </Row>
    </Section>
  );
}

const noop = () => {};

export function DatePickerSection() {
  return (
    <Section id="date-picker" title="Date picker">
      <Row label="With a date, and empty with its placeholder">
        <DatePicker date={CALENDAR_SELECTED} onDateChange={noop} />
        <DatePicker date={undefined} onDateChange={noop}>
          Pick a date
        </DatePicker>
      </Row>
    </Section>
  );
}

// 09:30 on the day the calendar section selects, in the browser's own time
// zone: the picker shows local time, so the capture does not depend on it.
const DATETIME_VALUE = new Date(2026, 0, 14, 9, 30);

/** `?open=datetime-picker` shows the first picker with its calendar and time field. */
export function DateTimePickerSection({ open }: { open: boolean }) {
  return (
    <Section id="datetime-picker" title="Date and time picker">
      <Row label="With a value, empty, disabled">
        <div className="w-72">
          <DateTimePicker
            aria-label="Start"
            granularity="minute"
            hourCycle={24}
            jsDate={DATETIME_VALUE}
            {...(open && { isOpen: true })}
          />
        </div>
        <div className="w-72">
          <DateTimePicker aria-label="End" granularity="minute" hourCycle={24} />
        </div>
        <div className="w-72">
          <DateTimePicker
            aria-label="Disabled"
            granularity="minute"
            hourCycle={24}
            jsDate={DATETIME_VALUE}
            isDisabled
          />
        </div>
      </Row>
    </Section>
  );
}
