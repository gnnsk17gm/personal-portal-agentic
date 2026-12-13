"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import {
  Bot,
  Brain,
  Fuel,
  Home,
  LayoutDashboard,
  ListChecks,
  Settings,
  StickyNote,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { setPortalModeAction } from "@/app/actions";
import { useSidebar } from "@/components/layout/SidebarProvider";
import {
  DEFAULT_PORTAL_MODE,
  getNextPortalMode,
  type PortalMode,
} from "@/lib/portalMode";
import {
  SIDEBAR_DRAWER_ID,
  isNavItemActive,
  shouldCloseOnKey,
  shouldCloseOnRouteChange,
} from "@/lib/sidebarState";
import type { NavItem } from "@/types/portal";

const ICONS: Record<string, LucideIcon> = {
  Home,
  LayoutDashboard,
  ListChecks,
  StickyNote,
  Brain,
  Bot,
  Wallet,
  Fuel,
  Settings,
};

export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: "/", iconName: "LayoutDashboard" },
  { id: "tasks", label: "Tasks & Projects", href: "/tasks", iconName: "ListChecks" },
  { id: "notes", label: "Second Brain", href: "/notes", iconName: "Brain" },
  { id: "finance", label: "家計簿", href: "/finance", iconName: "Wallet" },
  { id: "gas-forecast", label: "ガソリン予報", href: "/gas-forecast", iconName: "Fuel" },
  { id: "agent", label: "Agent Status & Logs", href: "/agent", iconName: "Bot" },
  { id: "settings", label: "Settings", href: "/settings", iconName: "Settings" },
];

const STANDARD_NAV_ITEMS: NavItem[] = [
  { id: "home", label: "Home", href: "/", iconName: "Home" },
  { id: "tasks", label: "Tasks", href: "/tasks", iconName: "ListChecks" },
  { id: "notes", label: "Notes", href: "/notes", iconName: "StickyNote" },
  { id: "finance", label: "家計簿", href: "/finance", iconName: "Wallet" },
  { id: "gas-forecast", label: "ガソリン予報", href: "/gas-forecast", iconName: "Fuel" },
  { id: "settings", label: "Settings", href: "/settings", iconName: "Settings" },
];

export default function Sidebar({ mode = DEFAULT_PORTAL_MODE }: { mode?: PortalMode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { isOpen, close, triggerRef } = useSidebar();

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousPathnameRef = useRef<string | null>(null);
  const wasOpenRef = useRef(false);

  const items = mode === "portfolio" ? NAV_ITEMS : STANDARD_NAV_ITEMS;
  const nextMode = getNextPortalMode(mode);
  const toggleLabel = mode === "portfolio" ? "基本" : "Portfolio";

  useEffect(() => {
    if (shouldCloseOnRouteChange(previousPathnameRef.current, pathname)) {
      close();
    }
    previousPathnameRef.current = pathname;
  }, [pathname, close]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (shouldCloseOnKey(event.key)) {
        close();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, close]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      closeButtonRef.current?.focus();
    } else if (!isOpen && wasOpenRef.current) {
      triggerRef.current?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, triggerRef]);

  const handleToggleMode = () => {
    startTransition(async () => {
      await setPortalModeAction(nextMode);
      router.refresh();
    });
  };

  return (
    <>
      <div
        aria-hidden="true"
        onClick={close}
        className={`fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[1px] transition-opacity duration-200 ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <aside
        id={SIDEBAR_DRAWER_ID}
        role="dialog"
        aria-modal={isOpen || undefined}
        aria-label="ナビゲーションメニュー"
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={`fixed inset-y-0 right-0 z-50 flex w-64 flex-col border-l border-slate-200 bg-white shadow-xl transition-transform duration-200 ease-out ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-6">
          <span className="text-lg font-semibold text-slate-900">
            Personal Portal
          </span>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={close}
            aria-label="メニューを閉じる"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2" aria-label="メインナビゲーション">
          {items.map((item) => {
            const Icon = ICONS[item.iconName];
            const isActive = isNavItemActive(item.href, pathname);
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={close}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {Icon ? <Icon size={18} aria-hidden="true" /> : null}
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-slate-100 px-3 py-2.5">
          <button
            type="button"
            onClick={handleToggleMode}
            disabled={pending}
            aria-label={mode === "portfolio" ? "基本モードへ切替" : "Portfolioモードへ切替"}
            className="w-full rounded-md px-2.5 py-1.5 text-left text-xs text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600 disabled:opacity-50"
          >
            {pending ? "切替中..." : toggleLabel}
          </button>
        </div>
      </aside>
    </>
  );
}
