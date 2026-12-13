import { describe, expect, it } from "vitest";
import { resolveSafeAreaInsets, resolveVerticalBarEdge, type WindowLayout } from "./model";

const systemInsets = { top: 59, right: 0, bottom: 34, left: 0 };

function layout(bottomClearance: number | null | undefined): WindowLayout {
  return {
    bounds: { x: 0, y: 0, width: 402, height: 874 },
    verticalBarEdge: "none",
    verticalBar: null,
    bottomClearance,
    divisions: [],
  };
}

describe("resolveSafeAreaInsets", () => {
  it("replaces only the bottom with the measured bar clearance", () => {
    expect(resolveSafeAreaInsets(systemInsets, layout(24))).toEqual({
      ...systemInsets,
      bottom: 24,
    });
  });

  it("keeps a measured zero instead of falling back to the system inset", () => {
    expect(resolveSafeAreaInsets(systemInsets, layout(0)).bottom).toBe(0);
  });

  it.each([null, undefined])("leaves system insets alone without a clearance (%s)", (value) => {
    expect(resolveSafeAreaInsets(systemInsets, layout(value))).toBe(systemInsets);
  });

  it("grows the side inset on a vertical bar's edge to hold the bar", () => {
    const sideInsets = { top: 0, right: 0, bottom: 21, left: 0 };
    const bar = { ...layout(null), verticalBarEdge: "leading" as const };
    expect(
      resolveSafeAreaInsets(sideInsets, {
        ...bar,
        verticalBar: { x: 20, y: 120, width: 44, height: 600 },
      }).left,
    ).toBe(64);
    expect(
      resolveSafeAreaInsets(sideInsets, {
        ...bar,
        verticalBarEdge: "trailing",
        verticalBar: { x: 338, y: 120, width: 44, height: 600 },
      }).right,
    ).toBe(64);
  });

  it("keeps a side inset that already holds the bar", () => {
    const stripInsets = { top: 0, right: 84, bottom: 21, left: 0 };
    expect(
      resolveSafeAreaInsets(stripInsets, {
        ...layout(null),
        verticalBarEdge: "trailing",
        verticalBar: { x: 338, y: 120, width: 44, height: 600 },
      }),
    ).toBe(stripInsets);
  });

  it("leaves system insets alone before the native layout arrives", () => {
    expect(resolveSafeAreaInsets(systemInsets, null)).toBe(systemInsets);
  });
});

describe("resolveVerticalBarEdge", () => {
  const folded: WindowLayout = {
    bounds: { x: 0, y: 0, width: 466, height: 678 },
    verticalBarEdge: "trailing",
    verticalBar: { x: 412, y: 160, width: 44, height: 440 },
    divisions: [],
  };

  it("puts a trailing bar's actions in the right inset", () => {
    expect(resolveVerticalBarEdge(folded)).toBe("right");
  });

  it("puts a leading bar's actions in the left inset", () => {
    const leading: WindowLayout = {
      ...folded,
      verticalBarEdge: "leading",
      verticalBar: { x: 10, y: 160, width: 44, height: 440 },
    };
    expect(resolveVerticalBarEdge(leading)).toBe("left");
  });

  it("has no bar edge without a bar guide", () => {
    expect(resolveVerticalBarEdge({ ...folded, verticalBarEdge: "none" })).toBeNull();
    expect(resolveVerticalBarEdge({ ...folded, verticalBar: null })).toBeNull();
    expect(resolveVerticalBarEdge(null)).toBeNull();
  });
});
