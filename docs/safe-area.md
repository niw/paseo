# Safe area

Backgrounds and read-only content run edge to edge: chat text, the terminal grid, a diff and file
text can sit under a side inset. Controls stay inside the safe-area insets on all four sides:
buttons, inputs, pickers, list rows you tap, and the keys of the terminal key bar. Rules, like
borders and separators, are part of the background and reach the edge too.

Don't assume an inset's edge. On iPhone Duo the camera and status bar sit in an 84pt strip on the
left or right, with a top inset of 0, in both the folded portrait (compact) and unfolded landscape
(wide) postures. Only the unfolded portrait posture has a top status bar. The bottom inset stays
34pt in landscape.

The window layout probe also reports where the system places a vertical bar, a fold division and a
bottom bar (`packages/app/src/window-layout/`). A fold division sets the sidebar's width, and the
bottom bar's clearance replaces the bottom inset.

## Vertical bar

On iPhone Duo the system moves the navigation bar and the toolbar into a vertical bar in the side
inset: on the outer display, on the inner display in landscape, and on the outer edge of each app
in Split View, so the bar can be on the left. Follow Apple's
[Designing for iPhone Duo](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo).
The app draws its own bars, so it places the controls itself through `WindowLayoutActions`:

- `placement="top"` takes the navigation bar's controls, led by the sidebar toggle, Back or Close.
  `placement="bottom"` takes the toolbar's. The bar keeps the space between the two groups.
- The overflow menu (the ellipsis) ends its group. Give other menus a different symbol.
- Controls that act on a pane away from the bar's edge stay above that pane. Display preferences
  stay beside the list they filter. A wide layout keeps the sidebar toggle at the top left, beside
  the sidebar it shows and hides.
- The side inset on the bar's edge holds the whole bar (`resolveSafeAreaInsets`), even where the
  system's inset leaves it out, like beside a bar with no camera under it. Rows padded by the
  insets never run under the bar's buttons.
- Only the screen that shows is `active`, so the bar never holds two screens' controls. The bar
  renders at the window root, outside the screen's providers: provide a context again around the
  controls that read it.
- Nothing floats over a list beside the bar. Icon controls leave the header for the bar. Buttons
  with text or a split menu, like Open in editor, stay in the header: the system keeps text
  buttons in a horizontal bar.

| Screen (narrow)       | Bar top                                           | Bar bottom                                   |
| --------------------- | ------------------------------------------------- | -------------------------------------------- |
| Any compact header    | Sidebar toggle or Back, then the header's actions | None                                         |
| Workspace             | Toggle, host refusal, tab count, explorer, menu   | None                                         |
| Sidebar (full screen) | Close                                             | Search, New workspace, Hosts, Settings, More |

| Screen (wide)  | Bar top                           | Bar bottom                                                         |
| -------------- | --------------------------------- | ------------------------------------------------------------------ |
| Any header     | Back                              | None                                                               |
| Workspace      | Host refusal, explorer, menu      | None                                                               |
| Docked sidebar | None: its toggle stays at its top | Search, New workspace, Hosts, Settings, the footer's other actions |

The bar turns its side inset into a column of controls, so text no longer runs under it:
`useVerticalBarInsets()` gives the inset on the bar's edge, and the chat, a terminal grid and a
diff lay out their text short of it. Their scroll views, backgrounds and rules still reach the
edge, so a drag under the bar still scrolls.

## Insets flow down and are consumed once

`useSafeAreaInsets()` returns the insets still left for the view that reads it: those of the window
edges its region touches, minus what an ancestor already padded. Two things narrow it:

- A region narrows it to the window edges it touches. `HorizontalSafeAreaRegion`
  (`packages/app/src/components/safe-area-edges.tsx`) passes 0 for an edge the region does not
  touch.
- A surface that pads its content by the side insets consumes them: `PaddedSideInsetsView` and
  `ConsumeSideInsets` pass 0 on, so nothing pads them twice.

| Region                  | Declared in                                           | Edges                                   |
| ----------------------- | ----------------------------------------------------- | --------------------------------------- |
| App sidebar             | `app/_layout.tsx`                                     | left, or both as an overlay             |
| App content             | `app/_layout.tsx`                                     | right, plus left when no sidebar shows  |
| Workspace column        | `screens/workspace/workspace-center-column.tsx`       | left, plus right when no explorer docks |
| Explorer panel          | `screens/workspace/explorer-sidebar/frame.tsx`        | right, or both as an overlay            |
| Changes tree rail       | `components/tree-rail.tsx`                            | the diff left, the rail right           |
| Settings sidebar/detail | `screens/settings-screen.tsx`                         | left / right                            |
| Sheet content           | `components/ui/isolated-bottom-sheet-modal/index.tsx` | none: the sheet pads both itself        |

The bottom inset is consumed the same way: `SheetBottomInset` passes none on (see
[floating-panels.md](floating-panels.md#gotcha-8--read-safe-area-insets-where-the-overlay-draws)).

The app row pads no inset: the shell layout solver (`packages/app/src/shell-layout/solver.ts`)
gives each region the insets of the window edges it touches, and a docked sidebar or explorer grows
by its edge's inset so its rows keep their width. Widths that decide what fits, such as the header
variant or whether the sidebar docks, still leave the side insets out. A fold division is measured
from the window's edges, since the regions beside it span the insets.

## Panes handle their own insets

A pane renders in the workspace column, the explorer or a sheet, and it lays out the same in each.
The hosts never pad a pane; each is a region, and a sheet hosts a pane in `SheetFullBleedRegion`.

A pane kind declares `ownsSideInsets` in `packages/app/src/panels/panel-manifest.ts`. When it is
true the pane runs its content under the side insets and keeps its controls inside them. When it is
false the pane host pads the
pane by the insets and consumes them (`HostPaddedPanel` in `workspace-pane-content.tsx`), so a pane
that knows nothing about insets still keeps its controls clear. Only plugin panels, whose UI cannot
know the insets, and the desktop-only browser leave them to the host. Declare a new kind false until
it handles them.

A pane that owns its insets runs its toolbars, rules and read-only content to the edges and keeps
its controls inside: a toolbar through `PaneContentToolbar`, a scroll view of controls through its
content container (`useHorizontalSafeAreaPadding`), and a block of controls in `RegionPaddedView`,
like the pull request pane's body below its toolbar.

## Surfaces that pad their own rows

The sidebars and sheets keep their own rows inside the side insets with one padding,
`PaddedSideInsetsView` or `PaddedSideInsetsProvider`, and publish it, so rules and backgrounds inside
can still reach the surface's edges (`packages/app/src/components/padded-side-insets.tsx`). Inside
such a surface:

- A panel or row with its own background or border takes `useFullBleedStyle()`, or is a
  `SheetFullBleedView` in a sheet: it reaches the surface's edges and pads its content back in. A
  row with its own horizontal padding adds the padded insets to it instead.
- A bare rule, like `MenuSeparator` or `SidebarSeparator`, takes `useEdgeBleedStyle()`.
- A vertical scroller reaches the edges and keeps its content inside the insets, so the rules in it
  are not clipped: the shared `ScrollView` and `FlatList` do it in a sheet, and `SheetScrollView`
  replaces a direct `BottomSheetScrollView`. Other scrollers take `useScrollBleedStyles()`.
- Content that is back at the edges, like a workspace pane in a sheet (`SheetFullBleedRegion`),
  clears the padded insets with `ClearPaddedSideInsets` so nothing extends twice.

Read these where the surface renders its content, not where it is declared: a sheet's content
renders at the sheet host.

## Top rows

### The top inset can be shared

The safe-area insets only say how far each edge is covered, not by what. On iPhone Duo unfolded in
portrait the top inset is 82pt, but only a 144pt wide camera and status block at the top-right
corner covers it. `UIView.reservedRegions(kind: .occlusion)` (iOS 27.1) reports those blocks, and
the window layout probe (`packages/app/modules/paseo-window-layout`) passes them to JS with the
status bar frame. `TopBandProvider` reads them through `useWindowLayout()`.

`resolveTopBand` (`packages/app/src/components/top-band.ts`) decides whether the band is shareable:
only when no status bar spans it, which is how an iPhone with a notch or Dynamic Island stays as it
was. A shareable band is a list of obstacles, each covering one top corner.

### Top rows avoid the obstacles in their corners

The rows at the top of a region form a stack, and the stack replaces `insets.top`
(`resolveTopStackPadding`). It only clears the obstacles in the top corners it sits in: those its
region owns (`WindowChromeRegion`) on window edges the region touches (`HorizontalSafeAreaRegion`).

- A stack in no obstacle's corner starts at the window's top, like the left sidebar beside a block
  at the top-right corner.
- A stack as tall as the obstacle or taller starts at the window's top, and each row moves its ends
  in past the obstacle beside it. The workspace header and its tab row both sit beside iPhone Duo's
  block.
- A shorter stack rests on the obstacle's bottom, beside it, so a single row leaves no gap below
  the block.

`TopChromeStack` (`packages/app/src/utils/desktop-window.tsx`) measures its rows. A row in it reads
`useTopChromeRow()` for where it sits and how far its ends move in; `WindowChromeSafeArea` already
does. `ScreenHeader` is a stack, and a stack inside another adds nothing, so the workspace column
wraps its header and tab row in one stack. A single top row outside a stack takes
`useTopChromeInsets(rowHeight)` for its top padding and `useWindowChromeCornerInsets()` for its ends.

### The top corners belong to the window chrome

A top row keeps its end controls clear of what covers the window's top corners. On desktop that is
the window controls; on native it is the band's obstacles and the display's rounded corners, which
reach a row where the top inset is 0, as on iPhone Duo with its camera strip on the side.
`resolveTopRowClearance` moves the row's ends in by the obstacle's width beside the row, or by the
depth of the corner's arc at the controls' height; the row keeps its height and position. The
window layout probe fills the window and reads each corner's radius from its container-concentric
corner configuration (`effectiveRadius(corner:)`, iOS 26). The radii differ per corner: iPhone Duo
folded has 8pt corners on the hinge side and 59pt on the other.

A body below the top rows declares `WindowChromeRegion corners="none"`: the workspace panes below
the header or the explorer's tab rail. Inside a stack, a row's position decides what it clears, so
a header's second row, which owns no corner for the desktop window controls, still clears an
obstacle beside it. A row nested in another top row, like the explorer's tab row in its rail,
declares `corners="none"` so it doesn't move its ends in twice.

## Rules

- Pad a full-bleed row inside its background or border. `ScreenHeader` adds the insets to the row's
  inline padding so its bottom border still reaches the edge. `PaneContentToolbar` adds them to its
  `paddingLeft` and `paddingRight` props and overwrites horizontal padding in its `style`.
- The composer dock's content runs under the side insets; the controls in it inset themselves, like
  the compact New workspace pickers and the draft tab's setup fields.
- The chat's messages run under the side insets while its rows fill the width: the agent's text
  and the user message bubble alike. Once the rows reach `contentMaxWidth` they center where the
  composer centers, between the insets, as far as the free space allows (`resolveStreamColumn` in
  `packages/app/src/agent-stream/column.ts`). Controls stay inside the insets: the user message's
  buttons, and every row other than a message, like a tool call, a permission prompt or the turn
  footer (`useStreamColumnInsets()`, `useStreamControlsRowPadding()`).
- A header row that cannot fit its right group beside the sidebar toggle and title moves the right
  group to a second row (`ScreenHeader`), so no button covers another. The sidebar toggles stay on
  the first row: pass the right one as `trailing`.
- Pad a scroll view of controls through its content container, or give it margins when its style
  already sets horizontal padding. `paddingLeft` replaces `paddingHorizontal`; it doesn't add to it.
- A tree row adds `useTreeRowInsets()` to its padding, so the list and the row highlights reach the
  region's edges and the row's content stays inside (`packages/app/src/components/tree-primitives.tsx`).
- Inset an absolutely positioned control with offsets on its layer. Absolute children ignore their
  parent's padding: see the terminal's find bar and copy action in `terminal-pane.tsx`.
- Size against the window with `useWindowSafeAreaInsets()`. A region's narrowed insets give the
  wrong usable width.
- Anchored popovers clamp to the window's side insets, not the anchor's region: see `menu-overlay.tsx`
  and the combobox collision padding.
