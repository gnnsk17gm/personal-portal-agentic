import { describe, expect, it } from "vitest";
import {
  getNextSidebarOpenState,
  isNavItemActive,
  shouldCloseOnKey,
  shouldCloseOnRouteChange,
} from "@/lib/sidebarState";

describe("sidebarState", () => {
  describe("getNextSidebarOpenState", () => {
    it("open アクションで常に true を返す", () => {
      expect(getNextSidebarOpenState(false, "open")).toBe(true);
      expect(getNextSidebarOpenState(true, "open")).toBe(true);
    });

    it("close アクションで常に false を返す", () => {
      expect(getNextSidebarOpenState(true, "close")).toBe(false);
      expect(getNextSidebarOpenState(false, "close")).toBe(false);
    });

    it("toggle アクションで状態を反転する", () => {
      expect(getNextSidebarOpenState(false, "toggle")).toBe(true);
      expect(getNextSidebarOpenState(true, "toggle")).toBe(false);
    });
  });

  describe("shouldCloseOnKey", () => {
    it("Escape キーのときのみ true を返す", () => {
      expect(shouldCloseOnKey("Escape")).toBe(true);
      expect(shouldCloseOnKey("Enter")).toBe(false);
      expect(shouldCloseOnKey("Tab")).toBe(false);
      expect(shouldCloseOnKey("a")).toBe(false);
    });
  });

  describe("shouldCloseOnRouteChange", () => {
    it("初回レンダリング（previousPathname が null）では false を返す", () => {
      expect(shouldCloseOnRouteChange(null, "/")).toBe(false);
      expect(shouldCloseOnRouteChange(null, "/finance")).toBe(false);
    });

    it("パスが変化したとき true を返す", () => {
      expect(shouldCloseOnRouteChange("/", "/finance")).toBe(true);
      expect(shouldCloseOnRouteChange("/tasks", "/tasks/123")).toBe(true);
    });

    it("同一パスのままなら false を返す", () => {
      expect(shouldCloseOnRouteChange("/finance", "/finance")).toBe(false);
    });
  });

  describe("isNavItemActive", () => {
    it("ルートパス / は完全一致のみアクティブにする", () => {
      expect(isNavItemActive("/", "/")).toBe(true);
      expect(isNavItemActive("/", "/tasks")).toBe(false);
    });

    it("サブパスは完全一致または配下パスをアクティブにする", () => {
      expect(isNavItemActive("/tasks", "/tasks")).toBe(true);
      expect(isNavItemActive("/tasks", "/tasks/123")).toBe(true);
      expect(isNavItemActive("/gas", "/gas-forecast")).toBe(false);
      expect(isNavItemActive("/gas-forecast", "/gas-forecast")).toBe(true);
    });
  });
});
