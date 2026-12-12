// KEFE shadcn Sidebar primitives. The editor shell keeps its canonical native DOM
// so existing controls remain the source of truth; these wrappers compose new
// sidebar surfaces with the same data-slot contract.
import * as React from "react";
const h = React.createElement;
function part(slot, className, props) {
  return h("div", { "data-slot": slot, className, ...props });
}
export function Sidebar({ className = "", ...props }) { return h("aside", { "data-slot": "sidebar", className: `shad-sidebar ${className}`.trim(), ...props }); }
export function SidebarHeader({ className = "", ...props }) { return part("sidebar-header", `shad-sidebar-header ${className}`.trim(), props); }
export function SidebarContent({ className = "", ...props }) { return part("sidebar-content", `shad-sidebar-content ${className}`.trim(), props); }
export function SidebarFooter({ className = "", ...props }) { return part("sidebar-footer", `shad-sidebar-footer ${className}`.trim(), props); }
export function SidebarGroup({ className = "", ...props }) { return part("sidebar-group", `shad-sidebar-group ${className}`.trim(), props); }
export function SidebarGroupLabel({ className = "", ...props }) { return h("div", { "data-slot": "sidebar-group-label", className: `shad-sidebar-group-label ${className}`.trim(), ...props }); }
export function SidebarMenu({ className = "", ...props }) { return h("ul", { "data-slot": "sidebar-menu", className: `shad-sidebar-menu ${className}`.trim(), ...props }); }
export function SidebarMenuItem({ className = "", ...props }) { return h("li", { "data-slot": "sidebar-menu-item", className: `shad-sidebar-menu-item ${className}`.trim(), ...props }); }
export function SidebarMenuButton({ className = "", ...props }) { return h("button", { type: "button", "data-slot": "sidebar-menu-button", className: `shad-sidebar-menu-button ${className}`.trim(), ...props }); }
