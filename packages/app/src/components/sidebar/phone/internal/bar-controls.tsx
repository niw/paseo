import Settings from "lucide-react-native/icons/settings";
import X from "lucide-react-native/icons/x";
import { memo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { usePathname } from "expo-router";
import { withUnistyles } from "react-native-unistyles";
import { useOpenNewWorkspace } from "@/components/sidebar/sidebar-nav-rows";
import {
  iconButtonChromeHitSlop,
  useIconButtonChromeGlyphSize,
  useIconButtonChromeStyle,
} from "@/components/ui/icon-button-chrome";
import { foregroundIconColorMapping } from "@/components/ui/icon-color";
import { ToolbarButton } from "@/components/ui/pane-content-toolbar";
import {
  builtinSidebarNavIcon,
  builtinSidebarNavLabelKey,
  type PluginSidebarNavItem,
  type SidebarPlace,
} from "@/sidebar-nav";
import { returnFromSettings } from "@/navigation/settings-navigation";
import { isSettingsPathname } from "@/navigation/settings-presentation/sidebar-workspace";
import { useKeyboardShortcutsStore } from "@/stores/keyboard-shortcuts-store";
import { usePanelStore } from "@/stores/panel-store";
import { OpenSidebarUsageProvider, useOpenSidebarUsage } from "@/usage";
import { WindowLayoutActions } from "@/window-layout";
import { PhoneHostsButton } from "./hosts-button";
import { PhoneMoreSheet, type PhoneMoreActions } from "./more-sheet";

const ThemedPlus = withUnistyles(builtinSidebarNavIcon("new-workspace"));
const ThemedSearch = withUnistyles(builtinSidebarNavIcon("search"));
const ThemedSettings = withUnistyles(Settings);
const ThemedX = withUnistyles(X);

/**
 * The compact sidebar's controls in a vertical bar while the sidebar shows. Close leads the bar's
 * top, as Close leads a navigation bar. Search, New workspace, Hosts, Settings and More, the
 * sidebar's toolbar, stack at the bar's bottom, More last as the overflow menu.
 */
export const PhoneBarControls = memo(function PhoneBarControls({
  more,
  actions,
}: {
  /** The More sheet's place. */
  more: SidebarPlace<PluginSidebarNavItem<"footer">>;
  actions: PhoneMoreActions;
}) {
  const { t } = useTranslation();
  const active = usePanelStore((state) => state.mobilePanel.target === "agent-list");
  const openNewWorkspace = useOpenNewWorkspace(actions.closeSidebar);
  const pathname = usePathname();
  const closeSidebar = actions.closeSidebar;
  // Back from Settings opens the sidebar over Settings, so closing it leaves Settings too, as
  // Close returns to where the sidebar was opened from.
  const handleClose = useCallback(() => {
    if (isSettingsPathname(pathname)) returnFromSettings({ kind: "root" });
    closeSidebar();
  }, [closeSidebar, pathname]);
  const setCommandCenterOpen = useKeyboardShortcutsStore((state) => state.setCommandCenterOpen);
  const openSearch = useCallback(() => setCommandCenterOpen(true), [setCommandCenterOpen]);
  // The bar renders at the window's root, outside UsageSidebarRoot.
  const openUsage = useOpenSidebarUsage();
  return (
    <>
      <WindowLayoutActions active={active} testID="sidebar-vertical-actions">
        <BarButton
          label={t("sidebar.actions.closeSidebar")}
          onPress={handleClose}
          testID="sidebar-close"
          Icon={ThemedX}
        />
      </WindowLayoutActions>
      <WindowLayoutActions placement="bottom" active={active} testID="sidebar-vertical-toolbar">
        <OpenSidebarUsageProvider value={openUsage}>
          <BarButton
            label={t(builtinSidebarNavLabelKey("search"))}
            onPress={openSearch}
            testID="sidebar-search"
            Icon={ThemedSearch}
          />
          <BarButton
            label={t(builtinSidebarNavLabelKey("new-workspace"))}
            onPress={openNewWorkspace}
            testID="sidebar-bar-new-workspace"
            Icon={ThemedPlus}
          />
          <PhoneHostsButton
            onAddHost={actions.onAddHost}
            onManageHosts={actions.onManageHosts}
            onOpenHostSettings={actions.onOpenHostSettings}
          />
          <BarButton
            label={t("sidebar.actions.settings")}
            onPress={actions.onSettings}
            testID="sidebar-settings"
            Icon={ThemedSettings}
          />
          <BarMoreSheet more={more} actions={actions} />
        </OpenSidebarUsageProvider>
      </WindowLayoutActions>
    </>
  );
});

function BarButton({
  label,
  onPress,
  testID,
  Icon,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  Icon: typeof ThemedSettings;
}) {
  const glyphSize = useIconButtonChromeGlyphSize("floating", true);
  return (
    <ToolbarButton size="floating" compact label={label} onPress={onPress} testID={testID}>
      <Icon size={glyphSize} uniProps={foregroundIconColorMapping} />
    </ToolbarButton>
  );
}

// The bar's chrome scope restyles the trigger, so it reads the style inside the bar.
function BarMoreSheet({
  more,
  actions,
}: {
  more: SidebarPlace<PluginSidebarNavItem<"footer">>;
  actions: PhoneMoreActions;
}) {
  const triggerStyle = useIconButtonChromeStyle({ size: "floating", compact: true });
  const glyphSize = useIconButtonChromeGlyphSize("floating", true);
  return (
    <PhoneMoreSheet
      place={more}
      actions={actions}
      triggerStyle={triggerStyle}
      triggerHitSlop={iconButtonChromeHitSlop("floating")}
      glyphSize={glyphSize}
    />
  );
}
