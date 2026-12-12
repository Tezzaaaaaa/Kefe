// Adapted from shadcn/ui DropdownMenu with Radix accessibility and portal behavior.
import * as React from "react";
import * as Primitive from "@radix-ui/react-dropdown-menu";
const h = React.createElement;
export const DropdownMenu = Primitive.Root;
export const DropdownMenuTrigger = Primitive.Trigger;
export function DropdownMenuContent({ className = "", sideOffset = 6, ...props }) {
  return h(Primitive.Portal, null, h(Primitive.Content, { "data-slot": "dropdown-menu-content", sideOffset, className: `shad-dropdown-menu-content ${className}`.trim(), ...props }));
}
export function DropdownMenuItem({ className = "", ...props }) { return h(Primitive.Item, { "data-slot": "dropdown-menu-item", className: `shad-dropdown-menu-item ${className}`.trim(), ...props }); }
export function DropdownMenuLabel({ className = "", ...props }) { return h(Primitive.Label, { "data-slot": "dropdown-menu-label", className: `shad-dropdown-menu-label ${className}`.trim(), ...props }); }
export function DropdownMenuSeparator({ className = "", ...props }) { return h(Primitive.Separator, { "data-slot": "dropdown-menu-separator", className: `shad-dropdown-menu-separator ${className}`.trim(), ...props }); }
