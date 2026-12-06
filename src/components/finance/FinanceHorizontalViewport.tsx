"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type TransitionEvent,
} from "react";
import { ArrowLeft } from "lucide-react";
import {
  buildFinanceViewHref,
  resolveFinanceViewFromPath,
  type FinanceView,
} from "@/lib/financeViewRoute";

interface FinanceViewNavigationContextValue {
  activeView: FinanceView;
  navigateTo: (view: FinanceView) => void;
}

const FinanceViewNavigationContext =
  createContext<FinanceViewNavigationContextValue | null>(null);

export function useFinanceViewNavigation(): FinanceViewNavigationContextValue | null {
  return useContext(FinanceViewNavigationContext);
}

interface FinanceHorizontalViewportProps {
  initialView: FinanceView;
  month: string;
  selectedCategory: string | null;
  trackerPane: ReactNode;
  analyticsPane: ReactNode;
}

const TRANSITION_FALLBACK_MS = 560;

export default function FinanceHorizontalViewport({
  initialView,
  month,
  selectedCategory,
  trackerPane,
  analyticsPane,
}: FinanceHorizontalViewportProps) {
  const [activeView, setActiveView] = useState<FinanceView>(initialView);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const activeViewRef = useRef<FinanceView>(initialView);
  const fallbackTimerRef = useRef<number | null>(null);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const scrollToTop = useCallback(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth";

    const mainContainer = viewportRef.current?.closest("main");
    if (mainContainer) {
      mainContainer.scrollTo({ top: 0, behavior });
    }
    window.scrollTo({ top: 0, behavior });
  }, []);

  const finishTransition = useCallback(() => {
    clearFallbackTimer();
    setIsTransitioning(false);
    scrollToTop();
  }, [clearFallbackTimer, scrollToTop]);

  const startSlideTo = useCallback(
    (nextView: FinanceView) => {
      if (nextView === activeViewRef.current) return;

      activeViewRef.current = nextView;
      clearFallbackTimer();

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (prefersReducedMotion) {
        setActiveView(nextView);
        setIsTransitioning(false);
        scrollToTop();
        return;
      }

      setIsTransitioning(true);
      setActiveView(nextView);
      fallbackTimerRef.current = window.setTimeout(() => {
        finishTransition();
      }, TRANSITION_FALLBACK_MS);
    },
    [clearFallbackTimer, finishTransition, scrollToTop],
  );

  const navigateTo = useCallback(
    (nextView: FinanceView) => {
      if (nextView === activeViewRef.current) return;

      const nextHref = buildFinanceViewHref(nextView, month, selectedCategory);
      window.history.pushState({ financeView: nextView }, "", nextHref);
      startSlideTo(nextView);
    },
    [month, selectedCategory, startSlideTo],
  );

  // ブラウザの「戻る」「進む」に連動して横スライド切り替え
  useEffect(() => {
    const handlePopState = () => {
      const nextView = resolveFinanceViewFromPath(window.location.pathname);
      if (nextView !== activeViewRef.current) {
        startSlideTo(nextView);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      clearFallbackTimer();
    };
  }, [startSlideTo, clearFallbackTimer]);

  const handleTrackTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.target !== trackRef.current || event.propertyName !== "transform") {
      return;
    }
    if (isTransitioning) {
      finishTransition();
    }
  };

  const isTrackerActive = activeView === "tracker";
  const isAnalyticsActive = activeView === "analytics";

  return (
    <FinanceViewNavigationContext.Provider value={{ activeView, navigateTo }}>
      <div ref={viewportRef} className="w-full overflow-x-hidden">
        <div
          ref={trackRef}
          onTransitionEnd={handleTrackTransitionEnd}
          className={`flex w-[200%] items-start transition-transform duration-800 ease-in-out motion-reduce:duration-0 ${isAnalyticsActive ? "-translate-x-1/2" : "translate-x-0"
            }`}
        >
          {/* 左ペイン: 家計簿ビュー */}
          <div
            aria-hidden={!isTrackerActive}
            inert={!isTrackerActive}
            className={`w-1/2 shrink-0 ${!isTrackerActive && !isTransitioning ? "h-0 overflow-hidden" : ""
              }`}
          >
            {trackerPane}
          </div>

          {/* 右ペイン: グラフ分析ビュー */}
          <div
            aria-hidden={!isAnalyticsActive}
            inert={!isAnalyticsActive}
            className={`w-1/2 shrink-0 ${!isAnalyticsActive && !isTransitioning ? "h-0 overflow-hidden" : ""
              }`}
          >
            {analyticsPane}
          </div>
        </div>
      </div>
    </FinanceViewNavigationContext.Provider>
  );
}

/**
 * グラフ分析ビュー（右ペイン）から家計簿ビュー（左ペイン）へ横スライドで戻るボタン。
 */
export function FinanceBackToTrackerButton() {
  const navigation = useFinanceViewNavigation();

  return (
    <button
      type="button"
      onClick={() => navigation?.navigateTo("tracker")}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
    >
      <ArrowLeft size={14} aria-hidden="true" />
      家計簿へ戻る
    </button>
  );
}
