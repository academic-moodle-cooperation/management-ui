import { useState } from "react";

import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@oc-mui/ui/components";

import { GearIcon, PlusIcon, TrashIcon } from "../icons";
import { marks } from "../marks";
import { Section } from "../Section";

/**
 * Not a component: the fixture for the dropdown menu. One menu with every kind
 * of entry, open, with its sub menu open, plus entries whose caller asks for a
 * look of its own. The gallery's own menu tile shows the common entries only.
 *
 * The menu is always open here (`modal={false}`, so the page behind stays
 * usable and a capture script can reach every entry).
 */
export function MenuEntriesFixture() {
  const [thumbnails, setThumbnails] = useState(true);
  const [density, setDensity] = useState("comfortable");

  return (
    <Section id="menu-entries" title="Dropdown menu, every kind of entry (fixture)">
      <div className="min-h-[820px]">
        <DropdownMenu defaultOpen modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" {...marks("trigger")}>
              Menu
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64" {...marks("menu")}>
            <DropdownMenuGroup>
              <DropdownMenuLabel {...marks("label")}>Event</DropdownMenuLabel>
              <DropdownMenuItem {...marks("item")}>
                <PlusIcon />
                Edit
                <DropdownMenuShortcut {...marks("shortcut")}>⌘E</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem inset {...marks("item|inset")}>
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem disabled {...marks("item|disabled")}>
                Republish
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href="#menu-entries" {...marks("item|link")}>
                  A link through asChild
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start" {...marks("item|button")}>
                  A button through asChild
                </Button>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator {...marks("separator")} />
            <DropdownMenuLabel inset {...marks("label|inset")}>
              View
            </DropdownMenuLabel>
            <DropdownMenuCheckboxItem
              checked={thumbnails}
              onCheckedChange={setThumbnails}
              {...marks("checkbox|checked")}
            >
              Show thumbnails
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={false} {...marks("checkbox")}>
              Show archived
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked disabled {...marks("checkbox|disabled")}>
              Show drafts
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup value={density} onValueChange={setDensity}>
              <DropdownMenuRadioItem value="comfortable" {...marks("radio|checked")}>
                Comfortable
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dense" {...marks("radio")}>
                Dense
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuSub open>
              <DropdownMenuSubTrigger {...marks("subtrigger")}>
                <GearIcon />
                More
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent {...marks("submenu")}>
                <DropdownMenuItem {...marks("subitem")}>Export</DropdownMenuItem>
                <DropdownMenuItem {...marks("subitem|second")}>Import</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger inset {...marks("subtrigger|inset")}>
                Closed sub menu
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem>Never shown</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" {...marks("item|danger")}>
              <TrashIcon />
              Delete
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="bg-[rgb(1,2,3)]"
              {...marks("caller/item-fill", "caller", { "background-color": "rgb(1, 2, 3)" })}
            >
              Caller: fill
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-[rgb(2,3,4)]"
              {...marks("caller/item-text", "caller", { color: "rgb(2, 3, 4)" })}
            >
              Caller: text colour
            </DropdownMenuItem>
            <DropdownMenuItem
              className="h-[41px] rounded-[9px] px-[21px] font-bold"
              {...marks("caller/item-measures", "caller", {
                height: "41px",
                "border-top-left-radius": "9px",
                "padding-left": "21px",
                "font-weight": "700",
              })}
            >
              Caller: measures
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              className="text-[rgb(3,4,5)]"
              {...marks("caller/item-text|danger", "caller", { color: "rgb(3, 4, 5)" })}
            >
              Caller: text colour, destructive
            </DropdownMenuItem>
            <DropdownMenuLabel
              className="text-[rgb(4,5,6)]"
              {...marks("caller/label-text", "caller", { color: "rgb(4, 5, 6)" })}
            >
              Caller: label colour
            </DropdownMenuLabel>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </Section>
  );
}
