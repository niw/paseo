import type { ReactNode } from "react";
import { ViewportProvider } from "@/shell-layout/viewport-provider";

export { useWindowInsets, useWindowLayout } from "./context";
export { useHasVerticalBar, WindowLayoutActions, WindowLayoutActionsHost } from "./actions";
export type { WindowBarPlacement } from "./actions";
export { WindowLayoutSurface, WindowLayoutDivisionGap, useVerticalBarInsets } from "./surface";
export { WindowSafeArea, useWindowSafeAreaInsets } from "./window-safe-area";
export {
  resolveDesktopDivisionLayout,
  resolveWorkspaceActionPlacement,
  resolveWorkspaceBarActions,
} from "./model";
export type { DesktopDivisionLayout, WindowLayout, WindowLayoutRect } from "./model";

export function WindowLayoutProvider({ children }: { children: ReactNode }) {
  return <ViewportProvider>{children}</ViewportProvider>;
}
