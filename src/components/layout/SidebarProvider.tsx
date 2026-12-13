"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { getNextSidebarOpenState } from "@/lib/sidebarState";

interface SidebarContextValue {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const open = useCallback(() => {
    setIsOpen((prev) => getNextSidebarOpenState(prev, "open"));
  }, []);

  const close = useCallback(() => {
    setIsOpen((prev) => getNextSidebarOpenState(prev, "close"));
  }, []);

  const toggle = useCallback(() => {
    setIsOpen((prev) => getNextSidebarOpenState(prev, "toggle"));
  }, []);

  const value = useMemo(
    () => ({ isOpen, open, close, toggle, triggerRef }),
    [isOpen, open, close, toggle],
  );

  return (
    <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
  );
}

export function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
}
