// Adapted from shadcn/ui's New York Dialog, Sheet and Tabs (MIT).
// Armillary supplies the styles and inline hosts. The native top layer
// contains nested citation popovers and the full-screen reading dialog.
import React from "react";
import { Dialog as DialogPrimitive, Tabs as TabsPrimitive } from "radix-ui";
export function Dialog(props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}
export function Sheet(props) {
  return <DialogPrimitive.Root data-slot="sheet" {...props} />;
}
const keepFocus = (event) => event.preventDefault();
export function DialogContent(props) {
  return (
    <DialogPrimitive.Content
      data-slot="dialog-content"
      aria-describedby={undefined}
      onOpenAutoFocus={keepFocus}
      onCloseAutoFocus={keepFocus}
      {...props}
    />
  );
}
export function SheetContent(props) {
  return (
    <DialogPrimitive.Content
      data-slot="sheet-content"
      data-side="right"
      aria-describedby={undefined}
      onOpenAutoFocus={keepFocus}
      onCloseAutoFocus={keepFocus}
      {...props}
    />
  );
}
export function Tabs(props) {
  return <TabsPrimitive.Root data-slot="tabs" {...props} />;
}
export function TabsList(props) {
  return <TabsPrimitive.List data-slot="tabs-list" {...props} />;
}
export function TabsTrigger(props) {
  return <TabsPrimitive.Trigger data-slot="tabs-trigger" {...props} />;
}
export function TabsContent(props) {
  return <TabsPrimitive.Content data-slot="tabs-content" {...props} />;
}
