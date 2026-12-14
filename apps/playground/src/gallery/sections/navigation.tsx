import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarSeparator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@oc-mui/ui/components";

import { FilmIcon, GearIcon, HomeIcon } from "../icons";
import { shot } from "../marks";
import { Row, Section } from "../Section";

export function TabsSection() {
  return (
    <Section id="tabs" title="Tabs">
      <Tabs defaultValue="metadata" className="w-96">
        <TabsList>
          <TabsTrigger value="metadata" {...shot("active", "focus")}>
            Metadata
          </TabsTrigger>
          <TabsTrigger value="access" {...shot("inactive", "hover", "focus")}>
            Access
          </TabsTrigger>
          <TabsTrigger value="assets">Assets</TabsTrigger>
          <TabsTrigger value="disabled" disabled>
            Disabled
          </TabsTrigger>
        </TabsList>
        <TabsContent value="metadata" className="text-sm">
          Content of the active tab.
        </TabsContent>
        <TabsContent value="access" className="text-sm">
          Access policy.
        </TabsContent>
        <TabsContent value="assets" className="text-sm">
          Assets.
        </TabsContent>
      </Tabs>
    </Section>
  );
}

export function BreadcrumbSection() {
  return (
    <Section id="breadcrumb" title="Breadcrumb">
      <Row>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#breadcrumb" {...shot("link", "hover")}>
                Home
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbEllipsis />
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#breadcrumb">Series</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Algorithms</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </Row>
    </Section>
  );
}

/**
 * The side navigation as a tile. Its hard states (collapsed to the icon rail,
 * floating, inset, the mobile sheet) need a viewport of their own and live in
 * the fixture `sidebar-states`.
 */
export function SidebarSection() {
  return (
    <Section id="sidebar" title="Sidebar">
      {/* `collapsible="none"` renders the sidebar in flow instead of fixed to
          the viewport, which is what a gallery tile needs. */}
      <SidebarProvider className="h-96 min-h-0 w-64 overflow-hidden rounded-lg border">
        <Sidebar collapsible="none">
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton size="lg">
                  <HomeIcon />
                  <span className="font-medium">Management</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Content</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton isActive>
                      <FilmIcon />
                      <span>Events</span>
                    </SidebarMenuButton>
                    <SidebarMenuBadge>24</SidebarMenuBadge>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton {...shot("entry", "hover", "focus")}>
                      <FilmIcon />
                      <span>Series</span>
                    </SidebarMenuButton>
                    <SidebarMenuSub>
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton href="#sidebar" isActive>
                          <span>Mine</span>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton href="#sidebar" {...shot("sub-entry", "hover")}>
                          <span>Shared with me</span>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    </SidebarMenuSub>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            <SidebarSeparator />
          </SidebarContent>
          <SidebarFooter>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <GearIcon />
                  <span>Settings</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
      </SidebarProvider>
    </Section>
  );
}
