import type { ReactNode } from "react";
import { Portal, PortalHost } from "@gorhom/portal";
import { StyleSheet, View } from "react-native";
import { WINDOW_OVERLAY_HOST_DATASET } from "@/components/desktop/titlebar-drag-region";
import { RetainedPanelActivity } from "@/components/retained-panel";
import { IconButtonChromeProvider } from "@/components/ui/icon-button-chrome";
import { useWindowLayout } from "./context";
import { resolveWorkspaceActionPlacement } from "./model";

/**
 * Where a control sits in a vertical bar. The system puts a navigation bar's items at the bar's
 * top, led by Back or Close, and a toolbar's at its bottom, with space between the two.
 */
export type WindowBarPlacement = "top" | "bottom";

const HOSTS: Record<WindowBarPlacement, string> = {
  top: "window-bar-top",
  bottom: "window-bar-bottom",
};

export function useHasVerticalBar(): boolean {
  return resolveWorkspaceActionPlacement(useWindowLayout()) === "vertical-bar";
}

/** The native bar guide is in window coordinates, so the bar lives at the window root. */
export function WindowLayoutActionsHost() {
  const layout = useWindowLayout();
  const bar =
    resolveWorkspaceActionPlacement(layout) === "vertical-bar" ? layout?.verticalBar : null;
  if (!bar) return null;
  return (
    <View
      testID="window-vertical-bar"
      dataSet={WINDOW_OVERLAY_HOST_DATASET}
      style={[styles.bar, { left: bar.x, top: bar.y, width: bar.width, height: bar.height }]}
      pointerEvents="box-none"
    >
      <IconButtonChromeProvider value="header-island">
        <View style={styles.group} pointerEvents="box-none">
          <PortalHost name={HOSTS.top} />
        </View>
        <View style={styles.spacer} pointerEvents="none" />
        <View style={styles.group} pointerEvents="box-none">
          <PortalHost name={HOSTS.bottom} />
        </View>
      </IconButtonChromeProvider>
    </View>
  );
}

/**
 * Puts a screen's controls in the vertical bar while `active`. Only the screen that shows decides
 * to be active, so the bar never carries two screens' controls in one place. The controls render
 * at the window root, outside the screen's providers: a control that reads a context needs its
 * screen to provide it again around `children`.
 */
export function WindowLayoutActions({
  placement = "top",
  active,
  children,
  testID = "workspace-vertical-actions",
}: {
  placement?: WindowBarPlacement;
  active: boolean;
  children: ReactNode;
  testID?: string;
}) {
  if (!useHasVerticalBar()) return null;
  return (
    <Portal hostName={HOSTS[placement]}>
      <View
        testID={testID}
        style={[styles.items, !active && styles.hidden]}
        pointerEvents="box-none"
      >
        <RetainedPanelActivity active={active}>{children}</RetainedPanelActivity>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  hidden: { display: "none" },
  bar: { position: "absolute", alignItems: "center" },
  group: { alignItems: "center", gap: 8 },
  items: { alignItems: "center", gap: 8 },
  spacer: { flex: 1 },
});
