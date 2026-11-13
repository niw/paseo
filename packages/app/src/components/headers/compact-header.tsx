import { useCallback, useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { router } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { TitlebarDragSurface } from "@/components/desktop/titlebar-drag-surface";
import { HeaderToggleButton } from "@/components/headers/header-toggle-button";
import { SidebarMenuToggle } from "@/components/headers/sidebar-menu-toggle";
import {
  IconButtonChromeProvider,
  iconButtonChromeGlyphSize,
  mutedIconColorMapping,
} from "@/components/ui/icon-button-chrome";
import {
  HEADER_INNER_HEIGHT,
  HEADER_INNER_HEIGHT_MOBILE,
  HEADER_TOP_PADDING_MOBILE,
} from "@/constants/layout";
import {
  WindowChromeSafeArea,
  useTopChromeInsets,
  useWindowChromeCornerInsets,
} from "@/utils/desktop-window";
import type { ShortcutKey } from "@/utils/format-shortcut";

const ThemedArrowLeft = withUnistyles(ArrowLeft);

const NO_SHORTCUT: ShortcutKey[] = [];

interface CompactHeaderProps {
  /**
   * The leading island: the sidebar menu, a back button, or nothing when the sidebar menu sits in
   * a vertical bar of actions instead.
   */
  navigation: "menu" | "back" | "none";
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
}

/**
 * The phone header: the navigation button and the screen's actions sit in islands, with the title
 * left-aligned between them. Neither the header nor its islands draw a background, so it reads the
 * same in flow and floating over content (see `FloatingHeaderLayout`, whose fade gives the icons
 * contrast). Its height matches the old flat header, so anything
 * offset by the header height still lines up.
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
}: CompactHeaderProps) {
  const insets = useSafeAreaInsets();
  // Beside an occluded corner the row shares the top inset instead of sitting below it, and its
  // ends clear the window's top corners.
  const topChrome = useTopChromeInsets(
    inDesktopTitlebar
      ? HEADER_INNER_HEIGHT
      : HEADER_INNER_HEIGHT_MOBILE + HEADER_TOP_PADDING_MOBILE,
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
          <View style={rootStyle}>
            <View
              style={[
                inDesktopTitlebar ? styles.titlebarRow : styles.row,
                inDesktopTitlebar && styles.desktopTitlebarDividerSpace,
              ]}
            >
              {navigation === "none" ? null : (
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
              {actions ? <View style={styles.island}>{actions}</View> : null}
            </View>
          </View>
        </WindowChromeSafeArea>
      </TitlebarDragSurface>
    </IconButtonChromeProvider>
  );
}

function CompactHeaderTitle({
  loading,
  title,
  titleTestID,
  subtitle,
}: Pick<CompactHeaderProps, "title" | "titleTestID" | "subtitle"> & { loading: boolean }) {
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

function BackButton({ onBack }: { onBack?: () => void }) {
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
      <ThemedArrowLeft
        size={iconButtonChromeGlyphSize("large")}
        strokeWidth={1.5}
        uniProps={mutedIconColorMapping}
      />
    </HeaderToggleButton>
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
    height: HEADER_INNER_HEIGHT_MOBILE,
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
