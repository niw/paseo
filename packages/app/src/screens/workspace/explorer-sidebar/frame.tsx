import { useCallback, useMemo, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import {
  FileExplorerCloseGestureContext,
  useCloseFileExplorerGesture,
} from "@/mobile-panels/gestures";
import { useIsMobilePanelActive } from "@/mobile-panels/provider";
import { MobilePanelOverlay } from "@/mobile-panels/presentation";
import { RetainedPanelActivity } from "@/components/retained-panel";
import { resolveExplorerSidebarWidth } from "@/components/explorer-sidebar-layout";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import {
  HorizontalSafeAreaRegion,
  TopRowExtraInsetsProvider,
  useTopChromeInsets,
} from "@/components/safe-area-edges";
import { HEADER_TOP_PADDING_MOBILE, WORKSPACE_SECONDARY_HEADER_HEIGHT } from "@/constants/layout";
import { useExplorerGeometry } from "./geometry";
import type { ExplorerFrameProps } from "./frame-props";

function ExplorerFrameBase({
  children,
  surfaceColor,
  presentation,
  isOpen,
  isWorkspaceActive,
  persistenceKey,
  minWidth,
}: ExplorerFrameProps) {
  const [containerWidth, setContainerWidth] = useState(0);
  const measureContainer = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    if (width > 0 && height > 0) setContainerWidth(width);
  }, []);
  const overlay = presentation === "overlay";
  const settledOpen = useIsMobilePanelActive("file-explorer");
  const active = isWorkspaceActive && (overlay ? settledOpen : isOpen);
  const resizeEnabled = isWorkspaceActive && !overlay && isOpen;
  const { gesture, gestureRef } = useCloseFileExplorerGesture(isWorkspaceActive && overlay);
  const storedWidth = useWorkspaceLayoutStore(
    (state) => state.explorerSidebarWidthByWorkspace[persistenceKey],
  );
  const resize = useWorkspaceLayoutStore((state) => state.resizeExplorerSidebar);
  const resolvedWidth = resolveExplorerSidebarWidth({
    requestedWidth: storedWidth,
    containerWidth,
    minWidth,
  });
  const onResize = useCallback(
    (width: number) => {
      if (width === resolvedWidth) return;
      resize(persistenceKey, width);
    },
    [persistenceKey, resize, resolvedWidth],
  );
  const geometry = useExplorerGeometry({
    width: resolvedWidth,
    minWidth,
    containerWidth,
    overlay,
    resizeEnabled,
    onResize,
  });
  // Only the tab row at the panel's top sits beside an occluded corner of a shared top band.
  const topChrome = useTopChromeInsets(
    WORKSPACE_SECONDARY_HEADER_HEIGHT.md + (overlay ? HEADER_TOP_PADDING_MOBILE : 0),
  );
  const topRowExtraInsets = useMemo(
    () => ({ left: topChrome.paddingLeft, right: topChrome.paddingRight }),
    [topChrome.paddingLeft, topChrome.paddingRight],
  );
  return (
    <RetainedPanelActivity active={active}>
      <FileExplorerCloseGestureContext value={gestureRef}>
        <MobilePanelOverlay
          panel="file-explorer"
          closeGesture={gesture}
          presentation={presentation}
          dockVisible={isOpen}
          frameStyle={geometry.frameStyle}
          panelStyle={[{ backgroundColor: surfaceColor }, geometry.panelStyle]}
        >
          {/* The panel is a region like the column beside it: its panes run to its edges and
              keep their own controls inside the insets of the window edges it touches. */}
          <HorizontalSafeAreaRegion
            edges={overlay ? OVERLAY_SAFE_AREA_EDGES : DOCKED_SAFE_AREA_EDGES}
            style={styles.content}
          >
            {resizeEnabled ? geometry.resizeHandle : null}
            <TopRowExtraInsetsProvider value={topRowExtraInsets}>
              {children}
            </TopRowExtraInsetsProvider>
          </HorizontalSafeAreaRegion>
        </MobilePanelOverlay>
      </FileExplorerCloseGestureContext>
      <View pointerEvents="none" style={styles.measurement} onLayout={measureContainer} />
    </RetainedPanelActivity>
  );
}
export const ExplorerFrame = withUnistyles(ExplorerFrameBase, (theme) => ({
  surfaceColor: theme.colors.surfaceSidebar,
}));
const styles = StyleSheet.create({
  content: { flex: 1, minHeight: 0 },
  // Measure the workspace row even when the dock is closed. The gesture host stays in its slot.
  measurement: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
});
// Docked, the panel touches the window's right edge; as an overlay it covers the whole width.
const DOCKED_SAFE_AREA_EDGES = { left: false, right: true } as const;
const OVERLAY_SAFE_AREA_EDGES = { left: true, right: true } as const;
