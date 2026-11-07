import { useCallback, useMemo, useState } from "react";
import { useTopChromeInsets } from "@/utils/desktop-window";
import { Gesture } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { HEADER_INNER_HEIGHT, HEADER_TOP_PADDING_MOBILE } from "@/constants/layout";
import { SidebarResizeHandle } from "@/components/sidebar-resize-handle";
import {
  SIDEBAR_RESIZE_ACTIVATION_OFFSET,
  SIDEBAR_RESIZE_FAIL_OFFSET,
} from "@/components/sidebar-resize-handle-layout";
import { resolveExplorerSidebarWidth } from "@/components/explorer-sidebar-layout";
import type { ExplorerGeometryInput, ExplorerGeometry } from "./geometry-types";

interface ResizeSession {
  baseWidth: number;
  containerWidth: number;
  active: boolean;
}

/**
 * Native Explorer geometry adapter following the strict React-idle / Reanimated-drag-only boundary:
 * idle width is committed synchronously by React (`dockWidth`) with zero `useAnimatedStyle` or
 * `AnimatedPropsRegistry` width retention; `dragWidth` drives an ephemeral spacer strictly while
 * the user is actively dragging the resize handle.
 */
export function useExplorerGeometry({
  width,
  minWidth,
  containerWidth,
  insets,
  overlay,
  resizeEnabled,
  onResize,
}: ExplorerGeometryInput): ExplorerGeometry {
  const dragWidth = useSharedValue(width);
  // The panel's top row is its tab row: it shares a shareable top band and clears the corners.
  const overlayTopPadding = overlay ? HEADER_TOP_PADDING_MOBILE : 0;
  const topChrome = useTopChromeInsets(HEADER_INNER_HEIGHT + overlayTopPadding);
  // The docked panel is as wide as its stored width plus the right edge's inset.
  const dockInset = overlay ? 0 : insets.right;
  const startWidth = useSharedValue(width);
  const [resizePressed, setResizePressed] = useState(false);
  const [resizeSession, setResizeSession] = useState<ResizeSession | null>(null);
  const isDragging =
    resizeSession !== null &&
    resizeSession.active &&
    resizeSession.baseWidth === width &&
    resizeSession.containerWidth === containerWidth &&
    !overlay &&
    resizeEnabled;

  const markResizePressed = useCallback(() => {
    setResizePressed(true);
  }, []);

  const startResize = useCallback(
    ({ baseWidth, baseContainerWidth }: { baseWidth: number; baseContainerWidth: number }) => {
      setResizeSession({ baseWidth, containerWidth: baseContainerWidth, active: true });
    },
    [],
  );

  const commitResize = useCallback(
    ({ nextWidth, success }: { nextWidth: number; success: boolean }) => {
      if (success && nextWidth !== width) {
        onResize(nextWidth - dockInset);
      }
      setResizeSession(null);
    },
    [dockInset, onResize, width],
  );

  const finalizeResize = useCallback(() => {
    setResizePressed(false);
    setResizeSession(null);
  }, []);

  const resizeGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(resizeEnabled)
        .hitSlop({ left: 8, right: 8, top: 0, bottom: 0 })
        .onBegin(() => {
          scheduleOnRN(markResizePressed);
        })
        .activeOffsetX([-SIDEBAR_RESIZE_ACTIVATION_OFFSET, SIDEBAR_RESIZE_ACTIVATION_OFFSET])
        .failOffsetY([-SIDEBAR_RESIZE_FAIL_OFFSET, SIDEBAR_RESIZE_FAIL_OFFSET])
        .onStart((event) => {
          startWidth.value = width + event.translationX;
          dragWidth.value = width;
          scheduleOnRN(startResize, { baseWidth: width, baseContainerWidth: containerWidth });
        })
        .onUpdate((event) => {
          dragWidth.value =
            resolveExplorerSidebarWidth({
              requestedWidth: startWidth.value - event.translationX - dockInset,
              containerWidth,
              minWidth,
            }) + dockInset;
        })
        .onEnd((_event, success) => {
          scheduleOnRN(commitResize, { nextWidth: dragWidth.value, success });
        })
        .onFinalize(() => {
          scheduleOnRN(finalizeResize);
        }),
    [
      commitResize,
      containerWidth,
      dockInset,
      dragWidth,
      finalizeResize,
      markResizePressed,
      minWidth,
      resizeEnabled,
      startResize,
      startWidth,
      width,
    ],
  );

  return {
    dockWidth: width,
    dragging: isDragging,
    dragWidth,
    panelStyle: {
      paddingTop: topChrome.paddingTop + overlayTopPadding,
    },
    resizeHandle: (
      <SidebarResizeHandle
        edge="left"
        gesture={resizeGesture}
        pressed={resizePressed}
        testID="native-explorer-sidebar-resize-handle"
      />
    ),
  };
}
