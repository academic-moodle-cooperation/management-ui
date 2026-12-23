import {
  CalendarDate,
  createCalendar,
  getLocalTimeZone,
  getWeeksInMonth,
  parseDateTime,
  fromDate,
  toCalendarDateTime,
  isToday as _isToday,
  toCalendarDate,
} from "@internationalized/date";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, X } from "lucide-react";
import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type AriaDatePickerProps,
  type AriaTimeFieldProps,
  type CalendarProps,
  type DateValue,
  type TimeValue,
  useButton,
  useCalendar,
  useCalendarCell,
  useCalendarGrid,
  useDateField,
  useDatePicker,
  useDateSegment,
  useLocale,
  useTimeField,
} from "react-aria";
import {
  type CalendarState,
  type DateFieldState,
  type DatePickerState,
  type DatePickerStateOptions,
  useCalendarState,
  useDateFieldState,
  useDatePickerState,
  useTimeFieldState,
} from "react-stately";

import { cn } from "../lib";

import { Button, Popover, PopoverContent, PopoverTrigger } from "./ui";

import type { DateSegment as IDateSegment } from "@react-stately/datepicker";

// Several buttons below pass a class that now beats the button's look in
// every state, where the button's own state classes used to show through
// (docs/contribute/component-look.md). The state classes written out next to
// them (`hover:…`, `dark:…`, `has-[>svg]:…`) give that look back unchanged.
const OUTLINE_SHOWING_THROUGH =
  "hover:bg-accent has-[>svg]:px-3 dark:bg-input/30 dark:hover:bg-input/50";

function Calendar(props: CalendarProps<DateValue>) {
  const prevButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const nextButtonRef = React.useRef<HTMLButtonElement | null>(null);

  const { locale } = useLocale();
  const state = useCalendarState({
    ...props,
    locale,
    createCalendar,
  });
  const {
    calendarProps,
    prevButtonProps: _prevButtonProps,
    nextButtonProps: _nextButtonProps,
    title,
  } = useCalendar(props, state);
  const { buttonProps: prevButtonProps } = useButton(_prevButtonProps, prevButtonRef);
  const { buttonProps: nextButtonProps } = useButton(_nextButtonProps, nextButtonRef);

  return (
    <div {...calendarProps} className="space-y-4">
      <div className="relative flex items-center justify-center pt-1">
        <Button
          {...prevButtonProps}
          ref={prevButtonRef}
          variant="outline"
          className={cn(
            "absolute left-1 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
            OUTLINE_SHOWING_THROUGH,
          )}
        >
          <ChevronLeftIcon className="w-4 h-4" />
        </Button>
        <div className="text-sm font-medium">{title}</div>
        <Button
          {...nextButtonProps}
          ref={nextButtonRef}
          variant="outline"
          className={cn(
            "absolute right-1 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100",
            OUTLINE_SHOWING_THROUGH,
          )}
        >
          <ChevronRightIcon className="w-4 h-4" />
        </Button>
      </div>
      <CalendarGrid state={state} />
    </div>
  );
}

interface CalendarGridProps {
  state: CalendarState;
}

function CalendarGrid({ state, ...props }: CalendarGridProps) {
  const { locale } = useLocale();
  const { gridProps, headerProps, weekDays } = useCalendarGrid(props, state);

  // Get the number of weeks in the month so we can render the proper number of rows.
  const weeksInMonth = getWeeksInMonth(state.visibleRange.start, locale);

  return (
    <table {...gridProps} className={cn(gridProps.className, "w-full border-collapse space-y-1")}>
      <thead {...headerProps}>
        <tr className="flex">
          {weekDays.map(
            (
              day:
                | string
                | number
                | boolean
                | React.ReactElement<unknown, string | React.JSXElementConstructor<unknown>>
                | Iterable<React.ReactNode>
                | React.ReactPortal
                | Iterable<React.ReactNode>
                | null
                | undefined,
              index: React.Key | null | undefined,
            ) => (
              <th
                className="w-9 rounded-md text-[0.8rem] font-normal text-muted-foreground"
                key={index}
              >
                {day}
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody>
        {[...new Array(weeksInMonth).keys()].map((weekIndex) => (
          <tr className="flex w-full mt-2" key={weekIndex}>
            {state
              .getDatesInWeek(weekIndex)
              .map((date, i) =>
                date ? <CalendarCell key={i} state={state} date={date} /> : <td key={i} />,
              )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface CalendarCellProps {
  state: CalendarState;
  date: CalendarDate;
}

function CalendarCell({ state, date }: CalendarCellProps) {
  const ref = React.useRef<HTMLButtonElement | null>(null);
  const { cellProps, buttonProps, isSelected, isOutsideVisibleRange, isDisabled, formattedDate } =
    useCalendarCell({ date }, state, ref);

  const isToday = useMemo(() => {
    const timezone = getLocalTimeZone();
    return _isToday(date, timezone);
  }, [date]);

  return (
    <td
      {...cellProps}
      className={cn(
        cellProps.className,
        "relative p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md",
      )}
    >
      <Button
        {...buttonProps}
        type="button"
        variant="ghost"
        ref={ref}
        className={cn(
          buttonProps.className,
          "h-9 w-9",
          isToday && "bg-accent text-accent-foreground dark:hover:bg-accent/50",
          isSelected &&
            "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground dark:hover:bg-accent/50",
          isOutsideVisibleRange && "text-muted-foreground opacity-50 hover:text-accent-foreground",
          isDisabled && "text-muted-foreground opacity-50 hover:text-accent-foreground",
        )}
      >
        {formattedDate}
      </Button>
    </td>
  );
}

interface DateSegmentProps {
  segment: IDateSegment;
  state: DateFieldState;
}

function DateSegment({ segment, state }: DateSegmentProps) {
  const ref = useRef(null);

  const {
    segmentProps: { ...segmentProps },
  } = useDateSegment(segment, state, ref);

  return (
    <div
      {...segmentProps}
      ref={ref}
      className={cn(
        "focus:rounded-[2px] focus:bg-accent focus:text-accent-foreground focus:outline-none",
        segment.type !== "literal" && "px-[1px]",
        segment.isPlaceholder && "text-muted-foreground",
      )}
    >
      {segment.text}
    </div>
  );
}

function DateField(props: AriaDatePickerProps<DateValue>) {
  const ref = useRef<HTMLDivElement | null>(null);

  const { locale } = useLocale();
  const state = useDateFieldState({
    ...props,
    locale,
    createCalendar,
  });
  const { fieldProps } = useDateField(props, state, ref);

  return (
    <div
      {...fieldProps}
      ref={ref}
      className={cn(
        "inline-flex h-10 flex-1 items-center rounded-l-md border-input bg-transparent px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        props.isDisabled && "cursor-not-allowed opacity-50",
      )}
    >
      {state.segments.map((segment, i) => (
        <DateSegment key={i} segment={segment} state={state} />
      ))}
      {state.isInvalid && <span aria-hidden="true">🚫</span>}
    </div>
  );
}

function TimeField(props: AriaTimeFieldProps<TimeValue> & { className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);

  const { locale } = useLocale();
  const state = useTimeFieldState({
    ...props,
    locale,
  });
  const {
    fieldProps: { ...fieldProps },
  } = useTimeField(props, state, ref);

  return (
    <div
      {...fieldProps}
      ref={ref}
      className={cn(
        "inline-flex h-10 w-full flex-1 rounded-md border border-input bg-transparent px-3 py-2 text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        props.isDisabled && "cursor-not-allowed opacity-50",
        props.className as string,
      )}
    >
      {state.segments.map((segment, i) => (
        <DateSegment key={i} segment={segment} state={state} />
      ))}
    </div>
  );
}

interface TimeFieldProps extends AriaTimeFieldProps<TimeValue> {
  className?: string;
}

const TimePicker = React.forwardRef<HTMLDivElement, TimeFieldProps>((props, ref) => {
  return (
    <div ref={ref}>
      <TimeField {...props} />
    </div>
  );
});

TimePicker.displayName = "TimePicker";

export type DateTimePickerRef = {
  divRef: HTMLDivElement | null;
  buttonRef: HTMLButtonElement | null;
  contentRef: HTMLDivElement | null;
  jsDate: Date | null;
  state: DatePickerState;
};

const DateTimePicker = React.forwardRef<
  DateTimePickerRef,
  DatePickerStateOptions<DateValue> & {
    /**
     * The starting value of the picker, read once when it mounts; a later
     * change of this prop is ignored. To drive the value from outside, use
     * `value` and `onChange`.
     */
    jsDate?: Date | null;
    /**
     * Called with every complete value the user picks or types, and with
     * `null` when the clear button empties the picker.
     */
    onJsDateChange?: (date: Date | null) => void;
    showClearButton?: boolean;
  }
>(({ jsDate, onJsDateChange, showClearButton = true, ...props }, ref) => {
  const divRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [jsDatetime, setJsDatetime] = useState(jsDate || null);

  // `jsDate` is the starting value of the whole picker, not only of the
  // trigger field: without it the calendar and the time field in the popover
  // open empty. A picker without a time granularity stays date-only.
  const [initialValue] = useState<DateValue | undefined>(() => {
    if (!jsDate || props.value !== undefined || props.defaultValue !== undefined) {
      return undefined;
    }
    const parsed = fromDate(jsDate, getLocalTimeZone());
    return props.granularity && props.granularity !== "day"
      ? toCalendarDateTime(parsed)
      : toCalendarDate(parsed);
  });
  // The value the effect below last saw: the starting value is not a change.
  const reportedValue = useRef(initialValue?.toString());

  const state = useDatePickerState({
    ...props,
    ...(initialValue !== undefined && { defaultValue: initialValue }),
  });

  useImperativeHandle(ref, () => ({
    divRef: divRef.current,
    buttonRef: buttonRef.current,
    contentRef: contentRef.current,
    jsDate: jsDatetime,
    state,
  }));
  const {
    groupProps,
    fieldProps,
    buttonProps: _buttonProps,
    dialogProps,
    calendarProps,
  } = useDatePicker(props, state, divRef);
  const { buttonProps } = useButton(_buttonProps, buttonRef);

  const currentValue = useCallback(() => {
    if (!jsDatetime) {
      return null;
    }

    const parsed = fromDate(jsDatetime, getLocalTimeZone());

    if (state.hasTime) {
      return toCalendarDateTime(parsed);
    }

    return toCalendarDate(parsed);
  }, [jsDatetime, state.hasTime]);

  useEffect(() => {
    /**
     * If user types datetime, it will be a null value until we get the correct datetime.
     * This is controlled by react-aria.
     **/
    if (state.value && state.value.toString() !== reportedValue.current) {
      reportedValue.current = state.value.toString();
      const date = parseDateTime(state.value.toString()).toDate(getLocalTimeZone());
      setJsDatetime(date);
      onJsDateChange?.(date);
    }
  }, [state.value, onJsDateChange]);

  // The clear button empties the whole picker: the trigger field, the selected
  // day and the time field, and reports that as `null`. Picking the same value
  // again is a change again.
  const clear = () => {
    reportedValue.current = undefined;
    state.setValue(null);
    setJsDatetime(null);
    onJsDateChange?.(null);
  };

  // The time field has no visible label; it takes the name of the picker.
  const ariaProps = props as { "aria-label"?: string; "aria-labelledby"?: string };
  return (
    <div
      {...groupProps}
      ref={divRef}
      className={cn(
        groupProps.className,
        "flex items-center rounded-md border ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
      )}
    >
      <Popover
        {...(props.isOpen !== undefined && { open: props.isOpen })}
        {...(props.onOpenChange !== undefined && { onOpenChange: props.onOpenChange })}
      >
        <PopoverTrigger asChild>
          <Button
            {...buttonProps}
            variant="ghost"
            className="border-r"
            disabled={props.isDisabled}
            onClick={() => {
              state.setOpen(true);
            }}
          >
            {/* Drawn at 16px, as it always was: the button's icon size used to beat the 20px written here. */}
            <CalendarIcon className="size-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent ref={contentRef} className="w-full">
          <div {...dialogProps} className="space-y-3">
            <Calendar {...calendarProps} />
            {state.hasTime && (
              <TimeField
                value={state.timeValue}
                // Seconds only when the picker has them, as in the trigger field.
                {...(state.granularity !== "day" && { granularity: state.granularity })}
                {...(ariaProps["aria-label"] !== undefined && {
                  "aria-label": ariaProps["aria-label"],
                })}
                {...(ariaProps["aria-labelledby"] !== undefined && {
                  "aria-labelledby": ariaProps["aria-labelledby"],
                })}
                // The same hour cycle as the trigger field: the caller's, else the locale's.
                {...(props.hourCycle !== undefined && { hourCycle: props.hourCycle })}
                onChange={(value) => state.setTimeValue(value as TimeValue)}
              />
            )}
          </div>
        </PopoverContent>
      </Popover>
      <DateField {...fieldProps} value={currentValue()} />
      <div className={cn("-ml-2 mr-2 h-5 w-5", !showClearButton && "hidden")}>
        <X
          className={cn("h-5 w-5 cursor-pointer text-primary/30", !jsDatetime && "hidden")}
          onClick={clear}
        />
      </div>
    </div>
  );
});

DateTimePicker.displayName = "DateTimePicker";

export { DateTimePicker, TimePicker };
