import { shouldMountExplorerContent } from "@/mobile-panels/model";
import { isNative } from "@/constants/platform";
import { usePanelStore } from "@/stores/panel-store";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import {
  FileExplorerCloseGestureContext,
  useCloseFileExplorerGesture,
} from "@/mobile-panels/gestures";
import { useIsMobilePanelActive } from "@/mobile-panels/provider";
import { MobilePanelOverlay } from "@/mobile-panels/presentation";
import { RetainedPanelActivity } from "@/components/retained-panel";
import { useTrailingRegionLayout } from "@/shell-layout/provider";
import { ResizableDockFrame } from "@/shell-layout/resizable-dock-frame";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { HorizontalSafeAreaRegion } from "@/components/safe-area-edges";
import { WindowChromeRegion } from "@/utils/desktop-window";
import { useExplorerGeometry } from "./geometry";
import type { ExplorerFrameProps } from "./frame-props";

function ExplorerFrameBase({
  children,
  surfaceColor,
  isWorkspaceActive,
  persistenceKey,
}: ExplorerFrameProps) {
  const trailing = useTrailingRegionLayout();
  const containerWidth = trailing.containerWidth;
  const overlay = trailing.placement === "overlay";
  const dockOpen = trailing.placement === "dock";
  const settledOpen = useIsMobilePanelActive("file-explorer");
  const requested = usePanelStore((state) => state.mobilePanel.target === "file-explorer");
  const [previewReady, setPreviewReady] = useState(false);
  useEffect(() => {
    if (!isNative || !overlay || previewReady) return;
    const task = requestIdleCallback(() => setPreviewReady(true));
    return () => cancelIdleCallback(task);
  }, [overlay, previewReady]);
  const active = isWorkspaceActive && (overlay ? settledOpen : dockOpen);
  const resizeEnabled = isWorkspaceActive && dockOpen;
  const { gesture, gestureRef } = useCloseFileExplorerGesture(isWorkspaceActive && overlay);
  const resize = useWorkspaceLayoutStore((state) => state.resizeExplorerSidebar);
  const resolvedWidth = trailing.width;
  // The stored width leaves out the inset the docked panel grows by.
  const storedWidth = resolvedWidth - (dockOpen ? trailing.insets.right : 0);
  const onResize = useCallback(
    (width: number) => {
      if (width === storedWidth) return;
      resize(persistenceKey, width);
    },
    [persistenceKey, resize, storedWidth],
  );
  const geometry = useExplorerGeometry({
    width: resolvedWidth,
    minWidth: trailing.minWidth,
    containerWidth,
    insets: trailing.insets,
    overlay,
    resizeEnabled,
    onResize,
  });
  return (
    <RetainedPanelActivity active={active}>
      <FileExplorerCloseGestureContext value={gestureRef}>
        <MobilePanelOverlay
          panel="file-explorer"
          closeGesture={gesture}
          presentation={overlay ? "overlay" : "dock"}
          dockVisible={dockOpen}
          panelStyle={[{ backgroundColor: surfaceColor }, geometry.panelStyle]}
        >
          <ResizableDockFrame
            width={geometry.dockWidth}
            docked={!overlay}
            dragging={geometry.dragging}
            dragWidth={geometry.dragWidth}
          >
            {/* The panel is a region like the column beside it: its panes run to its edges and
                keep their own controls inside the insets of the window edges it touches. */}
            <HorizontalSafeAreaRegion
              edges={overlay ? OVERLAY_SAFE_AREA_EDGES : DOCKED_SAFE_AREA_EDGES}
              style={styles.content}
            >
              {resizeEnabled ? geometry.resizeHandle : null}
              {/* The panel's tab row sits in the window's top-right corner, and in both top
                  corners as an overlay. */}
              <WindowChromeRegion corners={overlay ? "both" : "top-right"}>
                {shouldMountExplorerContent({
                  defer: isNative && overlay,
                  requested,
                  previewReady,
                }) && children}
              </WindowChromeRegion>
            </HorizontalSafeAreaRegion>
          </ResizableDockFrame>
        </MobilePanelOverlay>
      </FileExplorerCloseGestureContext>
    </RetainedPanelActivity>
  );
}
export const ExplorerFrame = withUnistyles(ExplorerFrameBase, (theme) => ({
  surfaceColor: theme.colors.surfaceSidebar,
}));
const styles = StyleSheet.create({
  content: { flex: 1, minHeight: 0 },
});
// Docked, the panel touches the window's right edge; as an overlay it covers the whole width.
const DOCKED_SAFE_AREA_EDGES = { left: false, right: true } as const;
const OVERLAY_SAFE_AREA_EDGES = { left: true, right: true } as const;
