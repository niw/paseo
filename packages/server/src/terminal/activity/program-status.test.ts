import { describe, expect, it } from "vitest";
import type { GhosttyProgramStatus } from "../ghostty-vt/index.js";
import {
  ProgramStatusRecords,
  toProgramStatusReport,
  type ProgramStatusReport,
} from "./program-status.js";

function status(fields: Partial<GhosttyProgramStatus>): GhosttyProgramStatus {
  return {
    state: "idle",
    kind: null,
    progress: -1,
    id: "",
    app: "",
    title: "",
    message: "",
    ...fields,
  };
}

// Reads `key=value` pairs the way libghostty-vt decodes a valid OSC 7501 body.
function report(body: string): ProgramStatusReport {
  const fields = new Map(body.split(":").map((pair) => pair.split("=") as [string, string]));
  return toProgramStatusReport(
    status({
      state: fields.get("state") as GhosttyProgramStatus["state"],
      id: fields.get("id") ?? "",
      progress: Number(fields.get("progress") ?? -1),
      app: fields.get("app") ?? "",
    }),
  );
}

function applyAll(records: ProgramStatusRecords, bodies: string[]): void {
  for (const body of bodies) {
    records.apply(report(body));
  }
}

describe("toProgramStatusReport", () => {
  it("keeps only the fields a report carries", () => {
    expect(
      toProgramStatusReport(
        status({ state: "blocked", kind: "permission", app: "claude-code", message: "approve" }),
      ),
    ).toEqual({
      type: "set",
      record: { id: "", state: "blocked", kind: "permission", app: "claude-code", msg: "approve" },
    });
    expect(
      toProgramStatusReport(status({ state: "working", progress: 40, title: "Build" })),
    ).toEqual({ type: "set", record: { id: "", state: "working", progress: 40, title: "Build" } });
  });

  it("clears every record when a clear names no id", () => {
    expect(toProgramStatusReport(status({ state: "clear" }))).toEqual({ type: "clear", id: null });
    expect(toProgramStatusReport(status({ state: "clear", id: "deploy/us" }))).toEqual({
      type: "clear",
      id: "deploy/us",
    });
  });
});

describe("ProgramStatusRecords", () => {
  it("replaces a record completely on each report", () => {
    const records = new ProgramStatusRecords();

    applyAll(records, ["state=working:progress=10:app=cargo", "state=working"]);

    expect(records.list()).toEqual([{ id: "", state: "working" }]);
  });

  it("clears a record together with its descendants", () => {
    const records = new ProgramStatusRecords();

    applyAll(records, [
      "state=working:id=deploy",
      "state=working:id=deploy/us",
      "state=blocked:id=deploy/eu",
      "state=working:id=deployment",
      "state=clear:id=deploy",
    ]);

    expect(records.list().map((record) => record.id)).toEqual(["deployment"]);
  });

  it("drops working and blocked records at a new prompt", () => {
    const records = new ProgramStatusRecords();

    applyAll(records, [
      "state=working:id=a",
      "state=blocked:id=b",
      "state=done:id=c",
      "state=error:id=d",
      "state=idle:id=e",
    ]);
    records.dropTransient();

    expect(records.list().map((record) => record.id)).toEqual(["c", "d", "e"]);
  });

  it("evicts the least recently updated record past 256 records", () => {
    const records = new ProgramStatusRecords();

    for (let index = 0; index < 256; index += 1) {
      applyAll(records, [`state=working:id=task${index}`]);
    }
    applyAll(records, ["state=done:id=task0", "state=working:id=task256"]);

    const ids = records.list().map((record) => record.id);
    expect(ids).toHaveLength(256);
    expect(ids).not.toContain("task1");
    expect(ids).toContain("task0");
  });

  it.each([
    [[], null],
    [["state=idle"], "idle"],
    [["state=idle", "state=done:id=a"], "finished"],
    [["state=error:id=a"], "finished"],
    [["state=done", "state=working:id=a"], "working"],
    [["state=working", "state=blocked:id=a"], "needs_input"],
  ])("derives activity from %j", (bodies, activity) => {
    const records = new ProgramStatusRecords();

    applyAll(records, bodies);

    expect(records.deriveActivity()).toBe(activity);
  });
});
