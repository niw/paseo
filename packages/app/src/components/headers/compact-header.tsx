import { useMemo, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { TitlebarDragSurface } from "@/components/desktop/titlebar-drag-surface";
import { BackButton, ScreenBarItems } from "@/components/headers/screen-bar-items";
import { SidebarMenuToggle } from "@/components/headers/sidebar-menu-toggle";
import { IconButtonChromeProvider } from "@/components/ui/icon-button-chrome";
import {
  HEADER_INNER_HEIGHT,
  compactHeaderInnerHeight,
  HEADER_TOP_PADDING_MOBILE,
} from "@/constants/layout";
import { useViewportSnapshot } from "@/shell-layout/viewport-context";
import {
  WindowChromeSafeArea,
  useTopChromeInsets,
  useWindowChromeCornerInsets,
} from "@/utils/desktop-window";
import { useHasVerticalBar } from "@/window-layout";

interface CompactHeaderProps {
  /** The leading island: the sidebar menu, or a back button. */
  navigation: "menu" | "back";
  inDesktopTitlebar?: boolean;
  /** Back button action. Defaults to navigating back. */
  onBack?: () => void;
  title?: string;
  titleTestID?: string;
  /** A line under the title. */
  subtitle?: ReactNode;
  /** Show a placeholder instead of the title while it loads. */
  loading?: boolean;
  /** Icon actions inherit the island chrome through the shared button primitives. */
  actions?: ReactNode;
  /**
   * Whether the header's screen is the focused one, for its controls in a vertical bar. Defaults
   * to the focus of the route that renders the header.
   */
  routeFocused?: boolean;
  testID?: string;
}

/**
 * The phone header: the navigation button and the screen's actions sit in islands, with the title
 * left-aligned between them. Neither the header nor its islands draw a background, so it reads the
 * same in flow and floating over content (see `FloatingHeaderLayout`, whose fade gives the icons
 * contrast). The mobile row height comes from the window font scale, the same value the shell
 * layout reserves for it.
 */
export function CompactHeader({
  navigation,
  inDesktopTitlebar = false,
  onBack,
  title,
  titleTestID,
  subtitle,
  loading = false,
  actions,
  routeFocused,
  testID,
}: CompactHeaderProps) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useViewportSnapshot();
  // Beside a vertical bar the navigation button leads the bar, and the actions follow it.
  const inBar = useHasVerticalBar();
  // Beside an occluded corner the row shares the top inset instead of sitting below it, and its
  // ends clear the window's top corners.
  const topChrome = useTopChromeInsets(
    inDesktopTitlebar
      ? HEADER_INNER_HEIGHT
      : compactHeaderInnerHeight(fontScale) + HEADER_TOP_PADDING_MOBILE,
  );
  const cornerInsets = useWindowChromeCornerInsets();
  const rootStyle = useMemo(
    () => [
      styles.root,
      {
        paddingTop: topChrome.paddingTop + (inDesktopTitlebar ? 0 : HEADER_TOP_PADDING_MOBILE),
        marginLeft: insets.left + cornerInsets.left,
        marginRight: insets.right + cornerInsets.right,
      },
    ],
    [
      cornerInsets.left,
      cornerInsets.right,
      inDesktopTitlebar,
      insets.left,
      insets.right,
      topChrome.paddingTop,
    ],
  );

  return (
    <IconButtonChromeProvider value="header-island">
      <TitlebarDragSurface style={styles.chromeContainer}>
        <WindowChromeSafeArea placement="inline">
          <View style={rootStyle} testID={testID}>
            <View
              style={[
                inDesktopTitlebar
                  ? styles.titlebarRow
                  : [styles.row, { height: compactHeaderInnerHeight(fontScale) }],
                inDesktopTitlebar && styles.desktopTitlebarDividerSpace,
              ]}
            >
              {inBar ? null : (
                <View style={styles.island}>
                  {navigation === "menu" ? <SidebarMenuToggle /> : <BackButton onBack={onBack} />}
                </View>
              )}
              <View style={styles.titleGroup}>
                <CompactHeaderTitle
                  loading={loading}
                  title={title}
                  titleTestID={titleTestID}
                  subtitle={subtitle}
                />
              </View>
              {actions && !inBar ? <View style={styles.actionsIsland}>{actions}</View> : null}
            </View>
          </View>
        </WindowChromeSafeArea>
      </TitlebarDragSurface>
      {inBar ? (
        <ScreenBarItems
          navigation={navigation}
          onBack={onBack}
          actions={actions}
          routeFocused={routeFocused}
        />
      ) : null}
    </IconButtonChromeProvider>
  );
}

function CompactHeaderTitle({
  loading,
  title,
  titleTestID,
  subtitle,
}: Pick<CompactHeaderProps, "title" | "titleTestID" | "subtitle"> & {
  loading: boolean;
}) {
  if (loading) {
    return <View style={styles.titleSkeleton} />;
  }
  return (
    <>
      {title ? (
        <Text
          style={subtitle ? styles.title : styles.singleLineTitle}
          numberOfLines={1}
          testID={titleTestID}
        >
          {title}
        </Text>
      ) : null}
      {subtitle}
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  chromeContainer: {
    position: "relative",
  },
  root: {
    paddingHorizontal: theme.spacing[3],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  titlebarRow: {
    height: HEADER_INNER_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  desktopTitlebarDividerSpace: {
    borderBottomWidth: theme.borderWidth[1],
    borderBottomColor: "transparent",
  },
  titleGroup: {
    flex: 1,
    minWidth: 0,
    // Both title lines receive the remaining width; text alignment does not size the slot.
    alignItems: "stretch",
  },
  island: {
    flexDirection: "row",
    alignItems: "center",
  },
  actionsIsland: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    minWidth: 0,
  },
  title: {
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foreground,
    textAlign: "left",
  },
  // A title without a subtitle has the header to itself, so it reads one step larger.
  singleLineTitle: {
    fontSize: theme.fontSize.lg,
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foreground,
    textAlign: "left",
  },
  titleSkeleton: {
    width: 140,
    maxWidth: "100%",
    height: 22,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surface3,
    opacity: 0.25,
  },
}));
