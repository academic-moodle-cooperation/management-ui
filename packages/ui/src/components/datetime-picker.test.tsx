import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DateTimePicker } from "./datetime-picker";

// 09:30 local time: the picker shows local time, so the test does not depend
// on the time zone it runs in.
const VALUE = new Date(2026, 0, 14, 9, 30);

/** The text a date or time field shows, read from its editable segments. */
function segmentText(field: HTMLElement): string {
  return within(field)
    .getAllByRole("spinbutton")
    .map((segment) => segment.textContent)
    .join(" ");
}

/** The time field inside the opened popover. */
function popoverTimeField(): HTMLElement {
  const groups = within(screen.getByRole("dialog")).getAllByRole("group");
  const field = groups.find((group) => within(group).queryAllByRole("spinbutton").length > 0);
  if (!field) throw new Error("no time field in the popover");
  return field;
}

describe("DateTimePicker", () => {
  it("shows the day of jsDate as selected in the opened calendar", () => {
    render(<DateTimePicker aria-label="Start" granularity="minute" jsDate={VALUE} isOpen />);

    const selected = within(screen.getByRole("dialog"))
      .getAllByRole("gridcell")
      .filter((cell) => cell.getAttribute("aria-selected") === "true");

    expect(selected).toHaveLength(1);
    expect(selected[0]?.textContent).toBe("14");
  });

  it("shows the time of jsDate in the popover's time field", () => {
    render(
      <DateTimePicker
        aria-label="Start"
        granularity="minute"
        hourCycle={24}
        jsDate={VALUE}
        isOpen
      />,
    );

    expect(segmentText(popoverTimeField())).toBe("09 30");
  });

  it("uses the hour cycle of the trigger field in the popover's time field", () => {
    render(
      <DateTimePicker
        aria-label="Start"
        granularity="minute"
        hourCycle={24}
        jsDate={VALUE}
        isOpen
      />,
    );

    // A 12-hour field has a third segment for AM/PM.
    expect(within(popoverTimeField()).getAllByRole("spinbutton")).toHaveLength(2);
  });

  it("follows the locale's hour cycle in both fields when none is given", () => {
    render(<DateTimePicker aria-label="Start" granularity="minute" jsDate={VALUE} isOpen />);

    // jsdom runs as en-US: 12-hour in the trigger field and in the popover.
    expect(segmentText(popoverTimeField())).toBe("9 30 AM");
    // The popover's time field carries the picker's name too: take the trigger field.
    const trigger = screen
      .getAllByRole("group", { name: "Start" })
      .find((group) => !screen.getByRole("dialog").contains(group));
    if (!trigger) throw new Error("no trigger field");
    expect(segmentText(trigger)).toBe("1 14 2026 9 30 AM");
  });

  it("keeps a date-only picker date-only when it starts from jsDate", () => {
    render(<DateTimePicker aria-label="Start" jsDate={VALUE} isOpen />);

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryAllByRole("spinbutton")).toHaveLength(0);
    expect(
      dialog
        .getAllByRole("gridcell")
        .filter((cell) => cell.getAttribute("aria-selected") === "true"),
    ).toHaveLength(1);
  });

  it("does not report the starting value as a change", () => {
    const onJsDateChange = vi.fn();
    render(
      <DateTimePicker
        aria-label="Start"
        granularity="minute"
        jsDate={VALUE}
        onJsDateChange={onJsDateChange}
      />,
    );

    expect(onJsDateChange).not.toHaveBeenCalled();
  });

  it("reports a day picked in the calendar, with the time of jsDate kept", () => {
    const onJsDateChange = vi.fn();
    render(
      <DateTimePicker
        aria-label="Start"
        granularity="minute"
        jsDate={VALUE}
        onJsDateChange={onJsDateChange}
        isOpen
      />,
    );

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /January 20/ }));

    expect(onJsDateChange).toHaveBeenCalledTimes(1);
    expect(onJsDateChange).toHaveBeenCalledWith(new Date(2026, 0, 20, 9, 30));
  });

  it("shows seconds in the popover's time field when the picker has them", () => {
    render(
      <DateTimePicker
        aria-label="Start"
        granularity="second"
        hourCycle={24}
        jsDate={new Date(2026, 0, 14, 9, 30, 15)}
        isOpen
      />,
    );

    expect(segmentText(popoverTimeField())).toBe("09 30 15");
  });

  it("names the popover's time field after the picker", () => {
    render(<DateTimePicker aria-label="Start" granularity="minute" jsDate={VALUE} isOpen />);

    expect(popoverTimeField().getAttribute("aria-label")).toBe("Start");
  });

  it("empties trigger field, calendar and time field on clear", () => {
    const { container } = render(
      <DateTimePicker
        aria-label="Start"
        granularity="minute"
        hourCycle={24}
        jsDate={VALUE}
        isOpen
      />,
    );

    const clearIcon = container.querySelector("svg.lucide-x");
    if (!clearIcon) throw new Error("no clear button");
    fireEvent.click(clearIcon);

    const dialog = within(screen.getByRole("dialog"));
    expect(
      dialog
        .getAllByRole("gridcell")
        .filter((cell) => cell.getAttribute("aria-selected") === "true"),
    ).toHaveLength(0);
    expect(segmentText(popoverTimeField())).toBe("–– ––");
    expect(container.querySelector("svg.lucide-x")?.classList.contains("hidden")).toBe(true);
  });

  it("reports a clear to the caller as null, once", () => {
    const onJsDateChange = vi.fn();
    const { container } = render(
      <DateTimePicker
        aria-label="Start"
        granularity="minute"
        jsDate={VALUE}
        onJsDateChange={onJsDateChange}
      />,
    );

    const clearIcon = container.querySelector("svg.lucide-x");
    if (!clearIcon) throw new Error("no clear button");
    fireEvent.click(clearIcon);

    expect(onJsDateChange).toHaveBeenCalledTimes(1);
    expect(onJsDateChange).toHaveBeenCalledWith(null);
  });

  it("reports the same day again when it is picked after a clear", () => {
    const onJsDateChange = vi.fn();
    const { container } = render(
      <DateTimePicker
        aria-label="Start"
        jsDate={VALUE}
        onJsDateChange={onJsDateChange}
        isOpen
      />,
    );

    const clearIcon = container.querySelector("svg.lucide-x");
    if (!clearIcon) throw new Error("no clear button");
    fireEvent.click(clearIcon);
    expect(onJsDateChange).toHaveBeenCalledTimes(1);
    expect(onJsDateChange).toHaveBeenLastCalledWith(null);

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /January 14/ }));

    expect(onJsDateChange).toHaveBeenCalledTimes(2);
    expect(onJsDateChange).toHaveBeenLastCalledWith(new Date(2026, 0, 14));
  });

  it("leaves calendar and time field empty without a value", () => {
    render(<DateTimePicker aria-label="Start" granularity="minute" hourCycle={24} isOpen />);

    const dialog = within(screen.getByRole("dialog"));
    expect(
      dialog
        .getAllByRole("gridcell")
        .filter((cell) => cell.getAttribute("aria-selected") === "true"),
    ).toHaveLength(0);
    expect(segmentText(popoverTimeField())).toBe("–– ––");
  });
});
