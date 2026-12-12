// Adapted from shadcn/ui Avatar using Radix primitives and KEFE tokens.
import * as React from "react";
import * as Primitive from "@radix-ui/react-avatar";
const h = React.createElement;
export function Avatar({ className = "", ...props }) { return h(Primitive.Root, { "data-slot": "avatar", className: `shad-avatar ${className}`.trim(), ...props }); }
export function AvatarImage({ className = "", ...props }) { return h(Primitive.Image, { "data-slot": "avatar-image", className: `shad-avatar-image ${className}`.trim(), ...props }); }
export function AvatarFallback({ className = "", ...props }) { return h(Primitive.Fallback, { "data-slot": "avatar-fallback", className: `shad-avatar-fallback ${className}`.trim(), ...props }); }
