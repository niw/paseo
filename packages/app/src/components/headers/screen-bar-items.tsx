import { useCallback, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { router, useIsFocused } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import { withUnistyles } from "react-native-unistyles";
import { HeaderToggleButton } from "@/components/headers/header-toggle-button";
import { BarSidebarMenuToggle } from "@/components/headers/sidebar-menu-toggle";
import {
  iconButtonChromeGlyphSize,
  mutedIconColorMapping,
} from "@/components/ui/icon-button-chrome";
import { useIsCompactFormFactor } from "@/constants/layout";
import { usePanelStore } from "@/stores/panel-store";
import type { ShortcutKey } from "@/utils/format-shortcut";
import { WindowLayoutActions } from "@/window-layout";

const ThemedArrowLeft = withUnistyles(ArrowLeft);

const NO_SHORTCUT: ShortcutKey[] = [];

export function BackButton({ onBack }: { onBack?: () => void }) {
  const { t } = useTranslation();
  const handlePress = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    router.back();
  }, [onBack]);
  return (
    <HeaderToggleButton
      onPress={handlePress}
      tooltipLabel={t("common.actions.back")}
      tooltipKeys={NO_SHORTCUT}
      tooltipSide="right"
      testID="header-back-button"
      accessibilityRole="button"
      accessibilityLabel={t("common.actions.back")}
    >
      <ThemedArrowLeft size={iconButtonChromeGlyphSize("large")} uniProps={mutedIconColorMapping} />
    </HeaderToggleButton>
  );
}

interface ScreenBarItemsProps {
  /** What leads the bar: the sidebar toggle, or a back button. */
  navigation: "menu" | "back";
  /** Back button action. Defaults to navigating back. */
  onBack?: () => void;
  /** Controls that follow the navigation button. */
  actions?: ReactNode;
  /**
   * Whether the screen is the focused one. Defaults to the focus of the route that renders the
   * header.
   */
  routeFocused?: boolean;
}

/**
 * A header's controls in a vertical bar, at the bar's top: the navigation button, then the
 * header's actions. They show while the header's screen is focused and, in a compact layout,
 * while the content panel shows. Only a compact screen's toggle moves into the bar: a wide layout
 * keeps it at the top left, beside the sidebar it opens and closes.
 */
export function ScreenBarItems({ routeFocused, ...props }: ScreenBarItemsProps) {
  if (routeFocused === undefined) {
    return <FocusedRouteBarItems {...props} />;
  }
  return <ActiveScreenBarItems {...props} routeFocused={routeFocused} />;
}

function FocusedRouteBarItems(props: Omit<ScreenBarItemsProps, "routeFocused">) {
  return <ActiveScreenBarItems {...props} routeFocused={useIsFocused()} />;
}

// The panel subscription stays here, so opening the sidebar re-renders only the bar's items.
function ActiveScreenBarItems({
  navigation,
  onBack,
  actions,
  routeFocused,
}: Omit<ScreenBarItemsProps, "routeFocused"> & { routeFocused: boolean }) {
  const isCompact = useIsCompactFormFactor();
  const contentShows = usePanelStore((state) => !isCompact || state.mobilePanel.target === "agent");
  let leading: ReactNode = null;
  if (navigation === "back") {
    leading = <BackButton onBack={onBack} />;
  } else if (isCompact) {
    leading = <BarSidebarMenuToggle />;
  }
  if (!leading && !actions) return null;
  return (
    <WindowLayoutActions active={routeFocused && contentShows} testID="screen-vertical-actions">
      {leading}
      {actions}
    </WindowLayoutActions>
  );
}
