import type { EdgeInsets } from "react-native-safe-area-context";
import {
  MIN_EXPLORER_SIDEBAR_WIDTH,
  MIN_WORKSPACE_BODY_WIDTH,
  resolveExplorerSidebarWidth,
} from "@/components/explorer-sidebar-layout";
import {
  resolveSidebarFooterLayout,
  sidebarFooterActions,
} from "@/components/sidebar-footer-layout";
import {
  controlSizingForLayout,
  resolveControlSizing,
  TOOLBAR_CONTROL_SIZES,
} from "@/components/ui/control-geometry";
import {
  BAR_HEIGHT,
  COMPACT_CONTENT_WIDTH,
  HEADER_INNER_HEIGHT_MOBILE,
  HEADER_TOP_PADDING_MOBILE,
} from "@/constants/layout";
import { MAX_SIDEBAR_WIDTH, MIN_SIDEBAR_WIDTH } from "@/stores/panel-store/state";
import { SPACING } from "@/styles/theme";
import {
  resolveDesktopDivisionLayout,
  resolveWorkspaceActionPlacement,
  type DesktopDivisionLayout,
  type WindowLayout,
} from "@/window-layout/model";
import type {
  ActiveShellOverlay,
  CenterChromeGeometry,
  RegionPlacement,
  ShellActionsPlacement,
  ShellChromeCorners,
  ShellChromeCornersLayout,
  ShellIntent,
  ShellLayout,
  ShellSidebarToggleOwner,
  ViewportSnapshot,
} from "./types";
import {
  isCompactViewportWidth,
  MIN_DESKTOP_CENTER_WIDTH,
  ZERO_SAFE_AREA_INSETS,
} from "./viewport-model";

const FOOTER_ROW_PADDING = SPACING[2];

function toWindowLayout(viewport: ViewportSnapshot): WindowLayout | null {
  if (
    viewport.divisions.length === 0 &&
    viewport.verticalBarEdge === "none" &&
    viewport.verticalBar === null &&
    viewport.occlusions.length === 0
  ) {
    return null;
  }
  return {
    bounds: { x: 0, y: 0, width: viewport.width, height: viewport.height },
    verticalBarEdge: viewport.verticalBarEdge,
    verticalBar: viewport.verticalBar,
    occlusions: [...viewport.occlusions],
    divisions: [...viewport.divisions],
  };
}

function clampLeadingWidth(requestedWidth: number, usableWidth: number): number {
  const maximumVisibleWidth = Math.max(
    MIN_SIDEBAR_WIDTH,
    Math.min(MAX_SIDEBAR_WIDTH, usableWidth - MIN_DESKTOP_CENTER_WIDTH),
  );
  return Math.max(MIN_SIDEBAR_WIDTH, Math.min(maximumVisibleWidth, requestedWidth));
}

function removeTopRightCorner(corners: ShellChromeCorners): ShellChromeCorners {
  if (corners === "both") return "top-left";
  if (corners === "top-right") return "none";
  return corners;
}

function includesCorner(corners: ShellChromeCorners, corner: "top-left" | "top-right"): boolean {
  return corners === "both" || corners === corner;
}

function resolveTopObstructionWidths(viewport: ViewportSnapshot): {
  topLeft: number;
  topRight: number;
} {
  let topLeft = 0;
  let topRight = 0;

  for (const rect of viewport.occlusions) {
    if (rect.y > 1 || rect.width <= 0 || rect.height <= 0) continue;
    if (rect.x <= 1) {
      topLeft = Math.max(topLeft, rect.width);
    } else if (rect.x + rect.width >= viewport.width - 1) {
      topRight = Math.max(topRight, rect.width);
    }
  }

  return { topLeft, topRight };
}

function resolveSizing({
  compact,
  touchPrimaryPointer,
}: {
  compact: boolean;
  touchPrimaryPointer: boolean | undefined;
}) {
  if (touchPrimaryPointer === undefined) {
    return controlSizingForLayout(compact);
  }
  return resolveControlSizing({ compactLayout: compact, touchPrimaryPointer });
}

function resolveEffectiveTrailingMinWidth(minWidth: number): number {
  if (Number.isFinite(minWidth) && minWidth > 0) {
    return Math.max(MIN_EXPLORER_SIDEBAR_WIDTH, minWidth);
  }
  return MIN_EXPLORER_SIDEBAR_WIDTH;
}

function resolveLeadingPlacement(input: {
  chromeEnabled: boolean;
  canDockSidebars: boolean;
  focusMode: boolean;
  leadingDocked: boolean;
}): RegionPlacement {
  if (!input.chromeEnabled) return "hidden";
  if (!input.canDockSidebars) return "overlay";
  if (input.focusMode) return "hidden";
  return input.leadingDocked ? "dock" : "overlay";
}

function resolveTrailingPlacement(input: {
  chromeEnabled: boolean;
  canDockSidebars: boolean;
  trailingDocked: boolean;
}): RegionPlacement {
  if (!input.chromeEnabled) return "hidden";
  if (input.trailingDocked) return "dock";
  return input.canDockSidebars ? "hidden" : "overlay";
}

function resolveTrailingWidth(input: {
  placement: RegionPlacement;
  canDockSidebars: boolean;
  viewportWidth: number;
  workspaceRowWidth: number;
  requestedWidth: number;
  minWidth: number;
}): number {
  if (input.placement === "dock") {
    return resolveExplorerSidebarWidth({
      requestedWidth: input.requestedWidth,
      containerWidth: input.workspaceRowWidth,
      minWidth: input.minWidth,
    });
  }
  return input.canDockSidebars ? 0 : input.viewportWidth;
}

function resolveEffectiveOverlay(input: {
  activeOverlay: ActiveShellOverlay;
  leadingPlacement: RegionPlacement;
  trailingPlacement: RegionPlacement;
}): ActiveShellOverlay {
  if (input.activeOverlay === "leading" && input.leadingPlacement === "overlay") {
    return "leading";
  }
  if (input.activeOverlay === "trailing" && input.trailingPlacement === "overlay") {
    return "trailing";
  }
  return "none";
}

/**
 * The app row draws edge to edge, so each region takes the side insets of the window edges it
 * touches: a docked sidebar its own edge, an overlay the whole window.
 */
function resolveRegionInsets(
  placement: RegionPlacement,
  dockedEdge: "left" | "right",
  viewport: ViewportSnapshot,
): Readonly<EdgeInsets> {
  if (placement === "hidden") return ZERO_SAFE_AREA_INSETS;
  const { safeArea } = viewport;
  if (placement === "overlay") return safeArea;
  return {
    top: safeArea.top,
    right: dockedEdge === "right" ? safeArea.right : 0,
    bottom: safeArea.bottom,
    left: dockedEdge === "left" ? safeArea.left : 0,
  };
}

function resolveChromeCorners(input: {
  canDockSidebars: boolean;
  chromeEnabled: boolean;
  focusMode: boolean;
  leadingDocked: boolean;
  trailingDocked: boolean;
  hasTopLeftWindowControls: boolean;
}): ShellChromeCornersLayout {
  const leadingOwnsTopLeft = input.leadingDocked && input.hasTopLeftWindowControls;
  // A docked sidebar's top row sits in the window's top-left corner, so it clears the display's
  // corner there. Without left window controls the content keeps the corner too, for the sidebar
  // toggle in its header; it does not touch the left edge, so it clears no display corner there.
  // A compact sidebar covers the whole window, so its top row sits in both corners.
  let leading: ShellChromeCorners = "none";
  if (input.leadingDocked) {
    leading = "top-left";
  } else if (!input.canDockSidebars) {
    leading = "both";
  }
  let contentShellCorners: ShellChromeCorners = "both";
  if (input.canDockSidebars && leadingOwnsTopLeft) {
    contentShellCorners = "top-right";
  }
  const trailing: ShellChromeCorners =
    input.trailingDocked && includesCorner(contentShellCorners, "top-right") ? "top-right" : "none";
  const center: ShellChromeCorners = input.trailingDocked
    ? removeTopRightCorner(contentShellCorners)
    : contentShellCorners;

  let sidebarToggleOwner: ShellSidebarToggleOwner = "none";
  if (input.chromeEnabled) {
    if (!input.canDockSidebars) {
      sidebarToggleOwner = "content";
    } else if (!input.focusMode) {
      sidebarToggleOwner = input.hasTopLeftWindowControls ? "window" : "content";
    }
  }

  return { leading, center, trailing, sidebarToggleOwner };
}

function resolveCenterChrome(input: {
  viewport: ViewportSnapshot;
  intent: ShellIntent;
  canDockSidebars: boolean;
  centerWidth: number;
  centerInsets: Readonly<EdgeInsets>;
  actionsPlacement: ShellActionsPlacement;
  obstructions: { topLeft: number; topRight: number };
}): CenterChromeGeometry {
  // The column spans the side insets it takes, but its content stays inside them.
  const contentWidth = input.centerWidth - input.centerInsets.left - input.centerInsets.right;
  const headerVariant =
    !input.canDockSidebars || contentWidth < COMPACT_CONTENT_WIDTH ? "compact" : "full";
  const showsTabRail = headerVariant === "full";
  const floatingHeader = !input.canDockSidebars && input.intent.floatingHeaderEligible;

  const wideSizing = resolveSizing({
    compact: false,
    touchPrimaryPointer: input.intent.touchPrimaryPointer,
  });
  const wideHeaderInnerHeight = BAR_HEIGHT[wideSizing];
  const usesCompactTitlebarHeight =
    input.canDockSidebars && input.intent.hasTopLeftWindowControls && !input.intent.focusMode;

  let headerHeight = input.centerInsets.top + wideHeaderInnerHeight;
  if (headerVariant === "compact" && !usesCompactTitlebarHeight) {
    headerHeight = input.centerInsets.top + HEADER_TOP_PADDING_MOBILE + HEADER_INNER_HEIGHT_MOBILE;
  }

  const centerTabRailObstruction =
    input.intent.focusMode && input.canDockSidebars
      ? input.obstructions.topLeft + input.obstructions.topRight
      : 0;

  return {
    width: input.centerWidth,
    headerVariant,
    headerHeight,
    showsTabRail,
    tabRailWidth: Math.max(0, input.centerWidth - centerTabRailObstruction),
    floatingHeader,
    actionsPlacement: input.actionsPlacement,
  };
}

function resolveLeadingVisibility(placement: RegionPlacement): {
  visible: boolean;
  interactive: boolean;
} {
  // An overlay host stays mounted and visible so MobilePanelOverlay can drive
  // opening/closing swipe gestures from its animated Reanimated position.
  if (placement === "dock" || placement === "overlay") {
    return { visible: true, interactive: true };
  }
  return { visible: false, interactive: false };
}

function resolveTrailingVisible(
  placement: RegionPlacement,
  effectiveOverlay: ActiveShellOverlay,
): boolean {
  if (placement === "dock") return true;
  if (placement === "overlay") return effectiveOverlay === "trailing";
  return false;
}

function resolveLeadingDockState(input: {
  canDockSidebars: boolean;
  usableWidth: number;
  division: DesktopDivisionLayout | null;
  trailingDocked: boolean;
  effectiveTrailingMinWidth: number;
  intent: ShellIntent;
}): { candidateLeadingWidth: number; leadingDocked: boolean } {
  const requiredCenterAndTrailing = input.trailingDocked
    ? Math.max(
        input.intent.centerMinWidth,
        MIN_WORKSPACE_BODY_WIDTH + input.effectiveTrailingMinWidth,
      )
    : input.intent.centerMinWidth;

  const candidateLeadingWidth = input.division
    ? input.division.sidebarWidth
    : clampLeadingWidth(input.intent.leadingPreferredWidth, input.usableWidth);

  const leadingFits =
    input.division !== null ||
    input.usableWidth - candidateLeadingWidth >= requiredCenterAndTrailing;

  const leadingMounted = input.intent.leadingMounted ?? true;
  const leadingDocked =
    input.canDockSidebars &&
    input.intent.chromeEnabled &&
    !input.intent.focusMode &&
    leadingMounted &&
    (input.division !== null || (input.intent.leadingWantedDocked && leadingFits));

  return { candidateLeadingWidth, leadingDocked };
}

function resolveLeadingFooter(input: {
  leadingWidth: number;
  leadingInsets: Readonly<EdgeInsets>;
  canDockSidebars: boolean;
  hasDivision: boolean;
  touchPrimaryPointer: boolean | undefined;
  usageItemShown: boolean;
}) {
  const leadingBorderWidth = input.canDockSidebars && !input.hasDivision ? 1 : 0;
  const footerRowWidth = Math.max(
    0,
    input.leadingWidth - input.leadingInsets.left - input.leadingInsets.right - leadingBorderWidth,
  );
  const footerControlSize =
    TOOLBAR_CONTROL_SIZES[
      resolveSizing({
        compact: !input.canDockSidebars,
        touchPrimaryPointer: input.touchPrimaryPointer,
      })
    ];
  const footerLayout = resolveSidebarFooterLayout({
    rowWidth: footerRowWidth,
    controlSize: footerControlSize,
    rowPadding: FOOTER_ROW_PADDING,
    actions: sidebarFooterActions({ usageItemShown: input.usageItemShown }),
  });
  return {
    footerRowWidth,
    footerInlineActions: footerLayout.inline,
    footerOverflowActions: footerLayout.overflow,
  };
}

/**
 * Pure synchronous top-down shell constraint solver.
 * Produces exact region placements, widths, partitioned insets, chrome variants,
 * tab-rail widths, and footer action splits in one pass before first paint.
 */
export function solveShellLayout(viewport: ViewportSnapshot, intent: ShellIntent): ShellLayout {
  const canDockSidebars = !isCompactViewportWidth(viewport.width);
  const windowLayout = toWindowLayout(viewport);
  const actionsPlacement = resolveWorkspaceActionPlacement(windowLayout);
  // The surface pads no inset: the regions span the window and each takes the insets of the
  // edges it touches. Widths that size content still leave the side insets out.
  const usableWidth = viewport.width - viewport.safeArea.left - viewport.safeArea.right;
  const regionHeight = viewport.height;

  // 1. Hardware book-fold division (vertical hinge spanning viewport height), measured from the
  // window's edges because the regions beside it span the insets.
  const division = canDockSidebars
    ? resolveDesktopDivisionLayout({
        geometry: windowLayout,
        windowWidth: viewport.width,
        windowHeight: viewport.height,
        leftInset: 0,
        rightInset: 0,
      })
    : null;

  // 2. Trailing and leading dock eligibility
  const trailingDocked =
    canDockSidebars && intent.chromeEnabled && !intent.focusMode && intent.trailingWantedOpen;
  const effectiveTrailingMinWidth = resolveEffectiveTrailingMinWidth(intent.trailingMinWidth);
  const { candidateLeadingWidth, leadingDocked } = resolveLeadingDockState({
    canDockSidebars,
    usableWidth,
    division,
    trailingDocked,
    effectiveTrailingMinWidth,
    intent,
  });

  // 3. Exact synchronous placements and widths (top-down — zero onLayout required)
  const leadingPlacement = resolveLeadingPlacement({
    chromeEnabled: intent.chromeEnabled,
    canDockSidebars,
    focusMode: intent.focusMode,
    leadingDocked,
  });
  // A docked sidebar grows by its edge's inset so its rows keep their width.
  const leadingWidth = canDockSidebars
    ? candidateLeadingWidth + (leadingDocked && !division ? viewport.safeArea.left : 0)
    : viewport.width;

  // WindowLayoutDivisionGap reserves the hinge gap (plus the sidebar slot when hidden),
  // so a live division always constrains workspaceRowWidth to division.contentWidth.
  const workspaceRowWidth = division
    ? division.contentWidth
    : Math.max(0, viewport.width - (leadingDocked ? leadingWidth : 0));

  const trailingPlacement = resolveTrailingPlacement({
    chromeEnabled: intent.chromeEnabled,
    canDockSidebars,
    trailingDocked,
  });
  // A docked explorer grows by its edge's inset so its content keeps its width.
  const trailingWidth =
    resolveTrailingWidth({
      placement: trailingPlacement,
      canDockSidebars,
      viewportWidth: viewport.width,
      workspaceRowWidth,
      requestedWidth: intent.trailingPreferredWidth,
      minWidth: effectiveTrailingMinWidth,
    }) + (trailingPlacement === "dock" ? viewport.safeArea.right : 0);
  const centerWidth = Math.max(
    0,
    workspaceRowWidth - (trailingPlacement === "dock" ? trailingWidth : 0),
  );

  // 4. Overlay reconciliation, partitioned insets, and chrome ownership
  const effectiveOverlay = resolveEffectiveOverlay({
    activeOverlay: intent.activeOverlay,
    leadingPlacement,
    trailingPlacement,
  });
  const leadingInsets = resolveRegionInsets(leadingPlacement, "left", viewport);
  const centerInsets: Readonly<EdgeInsets> = {
    top: viewport.safeArea.top,
    right: trailingPlacement === "dock" ? 0 : viewport.safeArea.right,
    bottom: viewport.safeArea.bottom,
    left: leadingPlacement === "dock" || division !== null ? 0 : viewport.safeArea.left,
  };
  const trailingInsets = resolveRegionInsets(trailingPlacement, "right", viewport);
  const chromeCorners = resolveChromeCorners({
    canDockSidebars,
    chromeEnabled: intent.chromeEnabled,
    focusMode: intent.focusMode,
    leadingDocked,
    trailingDocked,
    hasTopLeftWindowControls: intent.hasTopLeftWindowControls,
  });

  // 5. Center chrome, trailing tab rail, and leading footer actions
  const obstructions = resolveTopObstructionWidths(viewport);
  const centerChrome = resolveCenterChrome({
    viewport,
    intent,
    canDockSidebars,
    centerWidth,
    centerInsets,
    actionsPlacement,
    obstructions,
  });
  const trailingTabRailObstruction = includesCorner(chromeCorners.trailing, "top-right")
    ? obstructions.topRight
    : 0;
  const trailingTabRailWidth = Math.max(0, trailingWidth - trailingTabRailObstruction);
  const leadingFooter = resolveLeadingFooter({
    leadingWidth,
    leadingInsets,
    canDockSidebars,
    hasDivision: division !== null,
    touchPrimaryPointer: intent.touchPrimaryPointer,
    usageItemShown: Boolean(intent.leadingUsageItemShown),
  });

  const leadingState = resolveLeadingVisibility(leadingPlacement);
  const trailingVisible = resolveTrailingVisible(trailingPlacement, effectiveOverlay);

  return {
    viewport,
    canDockSidebars,
    division,
    effectiveOverlay,
    leading: {
      placement: leadingPlacement,
      visible: leadingState.visible,
      interactive: leadingState.interactive && intent.chromeEnabled,
      width: leadingWidth,
      height: leadingPlacement === "dock" ? regionHeight : viewport.height,
      insets: leadingInsets,
      resizable: leadingPlacement === "dock" && division === null,
      ...leadingFooter,
    },
    center: {
      placement: "dock",
      visible: true,
      interactive: true,
      width: centerWidth,
      height: regionHeight,
      insets: centerInsets,
      chrome: centerChrome,
    },
    trailing: {
      placement: trailingPlacement,
      visible: trailingVisible,
      interactive: trailingVisible,
      width: trailingWidth,
      height: trailingPlacement === "dock" ? regionHeight : viewport.height,
      insets: trailingInsets,
      resizable: trailingPlacement === "dock",
      minWidth: effectiveTrailingMinWidth,
      containerWidth: workspaceRowWidth,
      tabRailWidth: trailingTabRailWidth,
    },
    chromeCorners,
  };
}
