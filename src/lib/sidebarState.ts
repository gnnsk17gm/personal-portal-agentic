export const SIDEBAR_DRAWER_ID = "portal-sidebar-drawer";

export type SidebarAction = "open" | "close" | "toggle";

export function getNextSidebarOpenState(
  isOpen: boolean,
  action: SidebarAction,
): boolean {
  switch (action) {
    case "open":
      return true;
    case "close":
      return false;
    case "toggle":
      return !isOpen;
  }
}

export function shouldCloseOnKey(key: string): boolean {
  return key === "Escape";
}

export function shouldCloseOnRouteChange(
  previousPathname: string | null,
  currentPathname: string,
): boolean {
  return previousPathname !== null && previousPathname !== currentPathname;
}

export function isNavItemActive(href: string, pathname: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
