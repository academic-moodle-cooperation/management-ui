import { useEffect, type ReactNode } from "react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@oc-mui/ui/components";

import { FilmIcon, GearIcon, HomeIcon, PlusIcon } from "../icons";
import { marks } from "../marks";
import { Section } from "../Section";

/**
 * Not a component: the fixture for the side navigation. It shows what the
 * gallery's own sidebar tile cannot (that one is `collapsible="none"`):
 * collapsed to the icon rail, the floating and the inset variant, entries that
 * a wrapper replaces through `asChild` (a collapsible trigger, a link), sub
 * entries, group title and action, and entries whose caller asks for a look
 * of its own.
 *
 * Below the mobile breakpoint the side navigation is a sheet. `?open=
 * sidebar-states` opens the sheet of the first frame, so a capture run with a
 * narrow viewport gets it without clicking.
 */

/** A frame that keeps a `position: fixed` sidebar inside its own box. */
function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-muted-foreground text-xs">{label}</span>
      <div className="relative h-[760px] w-[420px] overflow-hidden rounded-lg border [transform:translateZ(0)]">
        {children}
      </div>
    </div>
  );
}

function OpenMobileSheet({ open }: { open: boolean }) {
  const { isMobile, setOpenMobile } = useSidebar();
  useEffect(() => {
    if (open && isMobile) setOpenMobile(true);
  }, [open, isMobile, setOpenMobile]);
  return null;
}

function Entries({
  prefix,
  callers = false,
  rail = false,
}: {
  prefix: string;
  callers?: boolean;
  /** Collapsed to the icon rail: an entry's size is fixed there, by design. */
  rail?: boolean;
}) {
  return (
    <SidebarMenu {...marks(`${prefix}menu`)}>
      <SidebarMenuItem>
        <SidebarMenuButton {...marks(`${prefix}entry`)} tooltip="Events">
          <FilmIcon />
          <span>Events</span>
        </SidebarMenuButton>
        <SidebarMenuBadge {...marks(`${prefix}badge`)}>24</SidebarMenuBadge>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton {...marks(`${prefix}entry|active`)} isActive>
          <FilmIcon />
          <span>Series</span>
        </SidebarMenuButton>
        <SidebarMenuAction {...marks(`${prefix}action`)} showOnHover>
          <PlusIcon />
        </SidebarMenuAction>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton {...marks(`${prefix}entry|disabled`)} disabled>
          <GearIcon />
          <span>Disabled</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton asChild>
          <a {...marks(`${prefix}entry|link`)} href="#sidebar-states">
            <HomeIcon />
            <span>A link through asChild</span>
          </a>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton {...marks(`${prefix}entry|outline`)} variant="outline">
          <HomeIcon />
          <span>Outline</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton {...marks(`${prefix}entry|sm`)} size="sm">
          <HomeIcon />
          <span>Small</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton {...marks(`${prefix}entry|lg`)} size="lg">
          <HomeIcon />
          <span>Large</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <Collapsible asChild defaultOpen className="group/collapsible">
        <SidebarMenuItem>
          <CollapsibleTrigger asChild>
            <SidebarMenuButton {...marks(`${prefix}entry|trigger`)} isActive>
              <GearIcon />
              <span>A collapsible trigger</span>
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenuSub {...marks(`${prefix}sub`)}>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton {...marks(`${prefix}subentry`)} href="#sidebar-states">
                  <FilmIcon />
                  <span>Sub entry</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton
                  {...marks(`${prefix}subentry|active`)}
                  href="#sidebar-states"
                  isActive
                >
                  <span>Active sub entry</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton asChild size="sm">
                  <a {...marks(`${prefix}subentry|link`)} href="#sidebar-states">
                    <span>Small sub entry, a link through asChild</span>
                  </a>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
              {callers ? (
                <SidebarMenuSubItem>
                  <SidebarMenuSubButton
                    {...marks(`${prefix}caller/subentry-text`, "caller", {
                      color: "rgb(3, 4, 5)",
                    })}
                    href="#sidebar-states"
                    className="text-[rgb(3,4,5)]"
                  >
                    <span>Caller: text colour</span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ) : null}
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>
      {callers ? (
        <>
          <SidebarMenuItem>
            <SidebarMenuButton
              {...marks(`${prefix}caller/entry-fill`, "caller", {
                "background-color": "rgb(1, 2, 3)",
              })}
              className="bg-[rgb(1,2,3)]"
            >
              <span>Caller: fill</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              {...marks(`${prefix}caller/entry-fill|active`, "caller", {
                "background-color": "rgb(1, 2, 3)",
              })}
              className="bg-[rgb(1,2,3)]"
              isActive
            >
              <span>Caller: fill, active</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              {...marks(`${prefix}caller/entry-text`, "caller", { color: "rgb(2, 3, 4)" })}
              className="text-[rgb(2,3,4)]"
            >
              <span>Caller: text colour</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {rail ? null : (
            <SidebarMenuItem>
              <SidebarMenuButton
                {...marks(`${prefix}caller/entry-measures`, "caller", {
                  height: "41px",
                  "border-top-left-radius": "9px",
                  "padding-left": "21px",
                  "font-weight": "700",
                })}
                className="h-[41px] rounded-[9px] px-[21px] font-bold"
              >
                <span>Caller: measures</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            <SidebarMenuButton
              {...marks(`${prefix}caller/entry-own-hover`, "caller", {
                "background-color@hover": "rgb(5, 6, 7)",
              })}
              className="hover:bg-[rgb(5,6,7)]"
            >
              <span>Caller: fill under the pointer</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </>
      ) : null}
    </SidebarMenu>
  );
}

function Navigation({
  prefix,
  callers = false,
  rail = false,
}: {
  prefix: string;
  callers?: boolean;
  rail?: boolean;
}) {
  return (
    <>
      <SidebarHeader {...marks(`${prefix}header`)}>
        <SidebarInput {...marks(`${prefix}input`)} placeholder="Search" />
      </SidebarHeader>
      <SidebarContent {...marks(`${prefix}content`)}>
        <SidebarGroup {...marks(`${prefix}group`)}>
          <SidebarGroupLabel {...marks(`${prefix}label`)}>Content</SidebarGroupLabel>
          <SidebarGroupAction {...marks(`${prefix}group-action`)} aria-label="Add">
            <PlusIcon />
          </SidebarGroupAction>
          <SidebarGroupContent {...marks(`${prefix}group-content`)}>
            <Entries prefix={prefix} callers={callers} rail={rail} />
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarSeparator />
        {callers ? (
          <SidebarGroup>
            <SidebarGroupLabel
              {...marks(`${prefix}caller/label-text`, "caller", { color: "rgb(4, 5, 6)" })}
              className="text-[rgb(4,5,6)]"
            >
              Caller: text colour
            </SidebarGroupLabel>
          </SidebarGroup>
        ) : null}
      </SidebarContent>
      <SidebarFooter {...marks(`${prefix}footer`)}>
        <SidebarMenuSkeleton showIcon />
      </SidebarFooter>
    </>
  );
}

export function SidebarStatesFixture({ open }: { open: boolean }) {
  return (
    <Section id="sidebar-states" title="Side navigation, every state (fixture)">
      <div className="flex flex-wrap gap-8">
        <Frame label="Expanded, collapsible to the icon rail; with caller cases">
          <SidebarProvider className="h-full min-h-0">
            <OpenMobileSheet open={open} />
            <Sidebar collapsible="icon" {...marks("container")}>
              <Navigation prefix="" callers />
              <SidebarRail {...marks("rail")} />
            </Sidebar>
            <SidebarInset {...marks("inset")}>
              <SidebarTrigger {...marks("trigger")} />
            </SidebarInset>
          </SidebarProvider>
        </Frame>
        <Frame label="Collapsed to the icon rail">
          <SidebarProvider className="h-full min-h-0" defaultOpen={false}>
            <Sidebar collapsible="icon" {...marks("rail/container")}>
              <Navigation prefix="rail/" callers rail />
              <SidebarRail {...marks("rail/rail")} />
            </Sidebar>
            <SidebarInset>
              <SidebarTrigger {...marks("rail/trigger")} />
            </SidebarInset>
          </SidebarProvider>
        </Frame>
        <Frame label="Floating">
          <SidebarProvider className="h-full min-h-0">
            <Sidebar variant="floating" {...marks("floating/container")}>
              <Navigation prefix="floating/" />
            </Sidebar>
            <SidebarInset />
          </SidebarProvider>
        </Frame>
        <Frame label="Inset, on the right">
          <SidebarProvider className="h-full min-h-0">
            <SidebarInset {...marks("inset/inset")} />
            <Sidebar variant="inset" side="right" {...marks("inset/container")}>
              <Navigation prefix="inset/" />
            </Sidebar>
          </SidebarProvider>
        </Frame>
      </div>
    </Section>
  );
}
