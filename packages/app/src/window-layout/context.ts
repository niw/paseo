import { createContext, useContext } from "react";
import { Dimensions } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";
import {
  FreezeBoundaryActiveContext,
  FrozenViewportContext,
  ViewportContext,
} from "@/shell-layout/viewport-context";
import type { WindowLayout } from "./model";

export const WindowLayoutContext = createContext<WindowLayout | null>(null);
const EmptyWindowLayoutContext = createContext<WindowLayout | null>(null);

/**
 * The insets of the whole window, published by `ViewportProvider` before any surface (a
 * sheet tab, for one) narrows the insets its content reads.
 */
export const WindowInsetsContext = createContext<EdgeInsets | null>(null);

export function useWindowInsets(): EdgeInsets | null {
  return useContext(WindowInsetsContext);
}

export function useWindowLayout(): WindowLayout | null {
  const insideFreezeBoundary = useContext(FreezeBoundaryActiveContext);
  const viewport = useContext(insideFreezeBoundary ? FrozenViewportContext : ViewportContext);
  const layout = useContext(insideFreezeBoundary ? EmptyWindowLayoutContext : WindowLayoutContext);
  if (insideFreezeBoundary) {
    return viewport?.windowLayout ?? null;
  }
  if (!layout) return null;
  if (viewport !== null) {
    // ViewportProvider publishes bounds and viewport dimensions from the same atomic
    // geometry event, so there is no separate-clock mismatch window (#8886).
    return layout;
  }
  const { width, height } = Dimensions.get("window");
  return Math.abs(layout.bounds.width - width) <= 0.5 &&
    Math.abs(layout.bounds.height - height) <= 0.5
    ? layout
    : null;
}
