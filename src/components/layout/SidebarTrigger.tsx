"use client";

import { Menu } from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarProvider";
import { SIDEBAR_DRAWER_ID } from "@/lib/sidebarState";

export default function SidebarTrigger() {
  const { isOpen, toggle, triggerRef } = useSidebar();

  return (
    <button
      ref={triggerRef}
      type="button"
      onClick={toggle}
      aria-label={isOpen ? "メニューを閉じる" : "メニューを開く"}
      aria-expanded={isOpen}
      aria-controls={SIDEBAR_DRAWER_ID}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
    >
      <Menu size={18} aria-hidden="true" />
    </button>
  );
}
