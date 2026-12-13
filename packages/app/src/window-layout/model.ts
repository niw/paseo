export interface WindowLayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowCornerRadii {
  topLeft: number;
  topRight: number;
  bottomLeft: number;
  bottomRight: number;
}

export interface WindowLayout {
  bounds: WindowLayoutRect;
  verticalBarEdge: "none" | "leading" | "trailing";
  verticalBar: WindowLayoutRect | null;
  /**
   * Points from the window's bottom edge to where a bottom bar rests, or null where
   * the system has no bottom bar guide. Zero is a measured value.
   */
  bottomClearance?: number | null;
  /** Where a top bar rests, or null until the system resolves its top bar guide. */
  topBar?: WindowLayoutRect | null;
  /** Active system occlusions (status region, camera, Live Activities), margins included. */
  occlusions?: WindowLayoutRect[];
  /** The status bar's frame, or null where no status bar shows. */
  statusBar?: WindowLayoutRect | null;
  /** The radius of each window corner, which can differ per corner. Null before iOS 26. */
  cornerRadii?: WindowCornerRadii | null;
  divisions: WindowLayoutRect[];
}

/**
 * The window's measured bottom clearance replaces the rectangular safe-area bottom, and the side
 * inset on a vertical bar's edge grows to hold the bar. The app draws the bar's controls itself,
 * so the system's inset can leave the bar out, like beside a bar without a camera under it.
 */
export function resolveSafeAreaInsets<
  Insets extends { bottom: number; left: number; right: number },
>(systemInsets: Insets, layout: WindowLayout | null): Insets {
  const clearance = layout?.bottomClearance;
  let insets = systemInsets;
  if (typeof clearance === "number" && clearance !== insets.bottom) {
    insets = { ...insets, bottom: clearance };
  }
  const bar = layout?.verticalBar;
  const edge = resolveVerticalBarEdge(layout);
  if (layout && bar && edge === "left") {
    const barEnd = Math.ceil(bar.x + bar.width - layout.bounds.x);
    if (barEnd > insets.left) insets = { ...insets, left: barEnd };
  } else if (layout && bar && edge === "right") {
    const barStart = Math.ceil(layout.bounds.x + layout.bounds.width - bar.x);
    if (barStart > insets.right) insets = { ...insets, right: barStart };
  }
  return insets;
}

export interface DesktopDivisionLayout {
  sidebarWidth: number;
  gap: number;
  contentWidth: number;
}

export function resolveWorkspaceActionPlacement(
  layout: WindowLayout | null,
): "header" | "vertical-bar" {
  return layout && layout.verticalBarEdge !== "none" && layout.verticalBar
    ? "vertical-bar"
    : "header";
}

/** The window edge whose side inset holds the vertical bar, or null without one. */
export function resolveVerticalBarEdge(layout: WindowLayout | null): "left" | "right" | null {
  const bar = layout?.verticalBar;
  if (!layout || layout.verticalBarEdge === "none" || !bar) return null;
  // The bar stays with the hardware in either layout direction, so its frame names the edge.
  return bar.x + bar.width / 2 < layout.bounds.x + layout.bounds.width / 2 ? "left" : "right";
}

/** In a vertical bar the overflow menu ends the controls, as the system's overflow does. */
export function resolveWorkspaceBarActions(
  headerVariant: "compact" | "full",
  inBar = false,
): readonly ("tab-count" | "overflow" | "explorer")[] {
  const actions: ("overflow" | "explorer")[] = inBar
    ? ["explorer", "overflow"]
    : ["overflow", "explorer"];
  return headerVariant === "compact" ? ["tab-count", ...actions] : actions;
}

/** One book-like partition owns allocation; horizontal folds retain the normal flow. */
export function resolveDesktopDivisionLayout(input: {
  geometry: WindowLayout | null;
  windowWidth: number;
  windowHeight: number;
  leftInset: number;
  rightInset: number;
}): DesktopDivisionLayout | null {
  const { geometry, windowWidth, windowHeight, leftInset, rightInset } = input;
  if (
    !geometry ||
    Math.abs(geometry.bounds.width - windowWidth) > 0.5 ||
    Math.abs(geometry.bounds.height - windowHeight) > 0.5
  )
    return null;
  const divisions = geometry.divisions.filter(
    (frame) =>
      frame.width > 0 &&
      frame.height > frame.width &&
      frame.y < windowHeight &&
      frame.y + frame.height > 0,
  );
  if (divisions.length !== 1) return null;
  const division = divisions[0];
  const sidebarWidth = division.x - leftInset;
  const contentWidth = windowWidth - rightInset - division.x - division.width;
  if (sidebarWidth <= 0 || contentWidth <= 0) return null;
  return { sidebarWidth, gap: division.width, contentWidth };
}
