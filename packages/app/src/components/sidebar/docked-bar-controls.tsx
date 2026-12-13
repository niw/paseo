import Ellipsis from "lucide-react-native/icons/ellipsis";
import Settings from "lucide-react-native/icons/settings";
import { useCallback, useMemo } from "react";
import { withUnistyles } from "react-native-unistyles";
import { PhoneHostsButton } from "@/components/sidebar/phone/internal/hosts-button";
import {
  SidebarFooterOverflowMenu,
  type SidebarFooterOverflowEntry,
  type SidebarFooterOverflowMenuProps,
} from "@/components/sidebar/sidebar-footer-overflow-menu";
import type { SidebarFooterAction } from "@/components/sidebar-footer-layout";
import { useOpenNewWorkspace } from "@/components/sidebar/sidebar-nav-rows";
import { useIconButtonChromeGlyphSize } from "@/components/ui/icon-button-chrome";
import { foregroundIconColorMapping } from "@/components/ui/icon-color";
import { ToolbarButton } from "@/components/ui/pane-content-toolbar";
import { builtinSidebarNavIcon } from "@/sidebar-nav";
import { useKeyboardShortcutsStore } from "@/stores/keyboard-shortcuts-store";
import { OpenSidebarUsageProvider, useOpenSidebarUsage } from "@/usage";
import { WindowLayoutActions } from "@/window-layout";

const ThemedPlus = withUnistyles(builtinSidebarNavIcon("new-workspace"));
const ThemedSearch = withUnistyles(builtinSidebarNavIcon("search"));
const ThemedSettings = withUnistyles(Settings);

// Hosts and Settings keep buttons of their own in the bar.
const OWN_BUTTONS: ReadonlySet<SidebarFooterAction> = new Set(["hosts", "settings"]);

/**
 * A wide sidebar's toolbar in a vertical bar while the sidebar shows: Search, New workspace, Hosts,
 * Settings, and the footer's other actions behind the bar's overflow menu, at the bar's bottom.
 * Its toggle stays at the sidebar's top, beside the list it shows and hides. Render it inside
 * `UsageSidebarRoot`: the bar renders at the window's root, so the Usage opener is passed on.
 */
export function DockedSidebarBarControls({
  active,
  footerEntries,
  onBeforeNavigate,
  ...menu
}: Omit<SidebarFooterOverflowMenuProps, "entries" | "labels" | "onBeforePluginNavigate"> & {
  labels: SidebarFooterOverflowMenuProps["labels"] & { newWorkspace: string; search: string };
  active: boolean;
  /** Every footer action and plugin icon, inline or not, in row order. */
  footerEntries: readonly SidebarFooterOverflowEntry[];
  onBeforeNavigate?: () => void;
}) {
  const openUsage = useOpenSidebarUsage();
  const openNewWorkspace = useOpenNewWorkspace(onBeforeNavigate);
  const setCommandCenterOpen = useKeyboardShortcutsStore((state) => state.setCommandCenterOpen);
  const openSearch = useCallback(() => setCommandCenterOpen(true), [setCommandCenterOpen]);
  const glyphSize = useIconButtonChromeGlyphSize("floating", true);
  const overflow = useMemo(
    () =>
      footerEntries.filter((entry) => entry.kind !== "action" || !OWN_BUTTONS.has(entry.action)),
    [footerEntries],
  );
  return (
    <WindowLayoutActions placement="bottom" active={active} testID="sidebar-vertical-toolbar">
      <OpenSidebarUsageProvider value={openUsage}>
        <ToolbarButton
          size="floating"
          compact
          label={menu.labels.search}
          onPress={openSearch}
          testID="sidebar-search"
        >
          <ThemedSearch size={glyphSize} uniProps={foregroundIconColorMapping} />
        </ToolbarButton>
        <ToolbarButton
          size="floating"
          compact
          label={menu.labels.newWorkspace}
          onPress={openNewWorkspace}
          testID="sidebar-bar-new-workspace"
        >
          <ThemedPlus size={glyphSize} uniProps={foregroundIconColorMapping} />
        </ToolbarButton>
        <PhoneHostsButton
          onAddHost={menu.onAddHost}
          onManageHosts={menu.onManageHosts}
          onOpenHostSettings={menu.onOpenHostSettings}
        />
        <ToolbarButton
          size="floating"
          compact
          label={menu.labels.settings}
          onPress={menu.onSettings}
          testID="sidebar-settings"
        >
          <ThemedSettings size={glyphSize} uniProps={foregroundIconColorMapping} />
        </ToolbarButton>
        {overflow.length > 0 ? (
          <SidebarFooterOverflowMenu
            {...menu}
            entries={overflow}
            onBeforePluginNavigate={onBeforeNavigate}
            triggerIcon={Ellipsis}
          />
        ) : null}
      </OpenSidebarUsageProvider>
    </WindowLayoutActions>
  );
}
