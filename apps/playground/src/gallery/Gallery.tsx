import { Toaster } from "@oc-mui/ui/components";

import { LayersFixture } from "./fixtures/layers";
import { MenuEntriesFixture } from "./fixtures/menu-entries";
import { PrecedenceFixture } from "./fixtures/precedence";
import { RolesFixture } from "./fixtures/roles";
import { SidebarStatesFixture } from "./fixtures/sidebar-states";
import { BadgeSection, ButtonSection } from "./sections/actions";
import { DataTableSection } from "./sections/composite";
import {
  AccordionSection,
  AvatarSection,
  CardSection,
  CollapsibleSection,
  ScrollAreaSection,
  SeparatorSection,
  SkeletonSection,
  TableSection,
} from "./sections/data-display";
import {
  CalendarSection,
  CheckboxSection,
  DatePickerSection,
  DateTimePickerSection,
  InputSection,
  LabelSection,
  SelectSection,
  SwitchSection,
  TextareaSection,
} from "./sections/forms";
import { BreadcrumbSection, SidebarSection, TabsSection } from "./sections/navigation";
import {
  AlertDialogSection,
  CommandSection,
  DialogSection,
  DrawerSection,
  DropdownMenuSection,
  HoverCardSection,
  PopoverSection,
  SheetSection,
  SonnerSection,
  TooltipSection,
} from "./sections/overlays";
import { useGallerySettings } from "./settings";
import { useTheme } from "./themes";
import { Toolbar } from "./Toolbar";

import type { ReactNode } from "react";

interface Entry {
  id: string;
  render: (open: boolean) => ReactNode;
  /** Has an opened state that `?open=<id>` shows. */
  overlay?: boolean;
  /** Only read by the check of the cascade; no picture, no dump of values. */
  probe?: boolean;
}

/**
 * One entry per file in `packages/ui/src/components/ui/`, keyed by the file
 * name, followed by the composite components. Add the section here when a
 * base component is added there: the capture script fails when a file has no
 * section.
 */
const SECTIONS: Entry[] = [
  { id: "button", render: () => <ButtonSection /> },
  { id: "badge", render: () => <BadgeSection /> },
  { id: "input", render: () => <InputSection /> },
  { id: "textarea", render: () => <TextareaSection /> },
  { id: "label", render: () => <LabelSection /> },
  { id: "checkbox", render: () => <CheckboxSection /> },
  { id: "switch", render: () => <SwitchSection /> },
  { id: "select", render: (open) => <SelectSection open={open} />, overlay: true },
  { id: "calendar", render: () => <CalendarSection /> },
  { id: "card", render: () => <CardSection /> },
  { id: "table", render: () => <TableSection /> },
  { id: "tabs", render: () => <TabsSection /> },
  { id: "breadcrumb", render: () => <BreadcrumbSection /> },
  { id: "accordion", render: () => <AccordionSection /> },
  { id: "collapsible", render: () => <CollapsibleSection /> },
  { id: "avatar", render: () => <AvatarSection /> },
  { id: "skeleton", render: () => <SkeletonSection /> },
  { id: "separator", render: () => <SeparatorSection /> },
  { id: "scroll-area", render: () => <ScrollAreaSection /> },
  { id: "dialog", render: (open) => <DialogSection open={open} />, overlay: true },
  { id: "alert-dialog", render: (open) => <AlertDialogSection open={open} />, overlay: true },
  { id: "sheet", render: (open) => <SheetSection open={open} />, overlay: true },
  { id: "drawer", render: (open) => <DrawerSection open={open} />, overlay: true },
  { id: "dropdown-menu", render: (open) => <DropdownMenuSection open={open} />, overlay: true },
  { id: "popover", render: (open) => <PopoverSection open={open} />, overlay: true },
  { id: "hover-card", render: (open) => <HoverCardSection open={open} />, overlay: true },
  { id: "tooltip", render: (open) => <TooltipSection open={open} />, overlay: true },
  { id: "command", render: () => <CommandSection /> },
  { id: "sonner", render: (open) => <SonnerSection open={open} />, overlay: true },
  { id: "sidebar", render: () => <SidebarSection /> },
  { id: "data-table", render: () => <DataTableSection /> },
  { id: "date-picker", render: () => <DatePickerSection /> },
  {
    id: "datetime-picker",
    render: (open) => <DateTimePickerSection open={open} />,
    overlay: true,
  },
];

/**
 * Measuring fixtures: the hard states of a component and the cascade. A
 * fixture is rendered only when asked for by `?only=<id>`, never on the full
 * page (some need the viewport for themselves, one keeps a menu open).
 */
const FIXTURES: Entry[] = [
  {
    id: "sidebar-states",
    render: (open) => <SidebarStatesFixture open={open} />,
    // Only below the mobile breakpoint, where the navigation is a sheet.
    overlay: true,
  },
  { id: "menu-entries", render: () => <MenuEntriesFixture /> },
  { id: "precedence", render: () => <PrecedenceFixture /> },
  { id: "layers", render: () => <LayersFixture />, probe: true },
  { id: "roles", render: () => <RolesFixture />, probe: true },
];

const ids = (entries: Entry[]) => entries.map((entry) => entry.id).join(" ");
const OVERLAYS = [...SECTIONS, ...FIXTURES].filter((entry) => entry.overlay);
const PROBES = FIXTURES.filter((entry) => entry.probe);

export function Gallery() {
  const [settings, update] = useGallerySettings();
  useTheme(settings.theme);

  const shown = settings.only
    ? [...SECTIONS, ...FIXTURES].filter((entry) => entry.id === settings.only)
    : SECTIONS;

  return (
    <div
      className="bg-background text-foreground min-h-svh"
      // What the gallery offers, for the scripts in `apps/playground/scripts/`.
      data-gallery=""
      data-gallery-sections={ids(SECTIONS)}
      data-gallery-fixtures={ids(FIXTURES)}
      data-gallery-overlays={ids(OVERLAYS)}
      data-gallery-probes={ids(PROBES)}
    >
      {settings.chrome ? <Toolbar settings={settings} update={update} /> : null}
      <div className="mx-auto flex max-w-7xl gap-8 px-6">
        {settings.chrome && !settings.only ? (
          <nav className="sticky top-16 hidden h-[calc(100svh-4rem)] w-40 shrink-0 overflow-y-auto py-8 text-sm lg:block">
            <ul className="flex flex-col gap-1">
              {SECTIONS.map((entry) => (
                <li key={entry.id}>
                  <a className="text-muted-foreground hover:text-foreground" href={`#${entry.id}`}>
                    {entry.id}
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground mt-6 mb-1 font-mono text-xs uppercase">Fixtures</p>
            <ul className="flex flex-col gap-1">
              {FIXTURES.map((entry) => (
                <li key={entry.id}>
                  <a
                    className="text-muted-foreground hover:text-foreground"
                    href={`?only=${entry.id}`}
                  >
                    {entry.id}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <div className="min-w-0 flex-1 pb-24">
          {shown.length === 0 ? (
            <p className="py-8 text-sm">
              No section or fixture is called “{settings.only}”.{" "}
              <a className="underline" href="?">
                Show the gallery
              </a>
            </p>
          ) : null}
          {shown.map((entry) => (
            <div key={entry.id}>{entry.render(settings.open === entry.id)}</div>
          ))}
        </div>
      </div>
      <Toaster />
    </div>
  );
}
