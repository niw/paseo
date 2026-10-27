// OSC 7501 Program Status Protocol. libghostty-vt parses and validates reports and answers the
// feature detection query.
// https://www.superlogical.com/rex/docs/build/program-status
import type { GhosttyProgramStatus } from "../ghostty-vt/index.js";

const MAX_RECORDS = 256;

export type ProgramStatusState = Exclude<GhosttyProgramStatus["state"], "clear">;
export type ProgramStatusBlockedKind = NonNullable<GhosttyProgramStatus["kind"]>;

export interface ProgramStatusRecord {
  id: string;
  state: ProgramStatusState;
  kind?: ProgramStatusBlockedKind;
  progress?: number;
  app?: string;
  title?: string;
  msg?: string;
}

export type ProgramStatusReport =
  | { type: "set"; record: ProgramStatusRecord }
  | { type: "clear"; id: string | null };

export type ProgramStatusActivity = "working" | "needs_input" | "finished" | "idle" | null;

/** Turns a report libghostty-vt accepted into a change to the records. */
export function toProgramStatusReport(status: GhosttyProgramStatus): ProgramStatusReport {
  if (status.state === "clear") {
    return { type: "clear", id: status.id || null };
  }
  const record: ProgramStatusRecord = { id: status.id, state: status.state };
  if (status.kind) record.kind = status.kind;
  if (status.progress >= 0) record.progress = status.progress;
  if (status.app) record.app = status.app;
  if (status.title) record.title = status.title;
  if (status.message) record.msg = status.message;
  return { type: "set", record };
}

function isSameOrDescendant(id: string, ancestorId: string): boolean {
  return id === ancestorId || id.startsWith(`${ancestorId}/`);
}

/**
 * The records one terminal holds. Map insertion order tracks the least recently
 * updated record for eviction.
 */
export class ProgramStatusRecords {
  private readonly records = new Map<string, ProgramStatusRecord>();

  apply(report: ProgramStatusReport): void {
    if (report.type === "clear") {
      if (report.id === null) {
        this.records.clear();
        return;
      }
      for (const id of Array.from(this.records.keys())) {
        if (isSameOrDescendant(id, report.id)) {
          this.records.delete(id);
        }
      }
      return;
    }

    this.records.delete(report.record.id);
    this.records.set(report.record.id, report.record);
    if (this.records.size > MAX_RECORDS) {
      const leastRecentlyUpdatedId = this.records.keys().next().value;
      if (leastRecentlyUpdatedId !== undefined) {
        this.records.delete(leastRecentlyUpdatedId);
      }
    }
  }

  /** Drops working and blocked records, which do not outlive a new shell prompt. */
  dropTransient(): void {
    for (const [id, record] of Array.from(this.records)) {
      if (record.state === "working" || record.state === "blocked") {
        this.records.delete(id);
      }
    }
  }

  clear(): void {
    this.records.clear();
  }

  list(): ProgramStatusRecord[] {
    return Array.from(this.records.values());
  }

  deriveActivity(): ProgramStatusActivity {
    const states = new Set(Array.from(this.records.values(), (record) => record.state));
    if (states.has("blocked")) return "needs_input";
    if (states.has("working")) return "working";
    if (states.has("done") || states.has("error")) return "finished";
    if (states.has("idle")) return "idle";
    return null;
  }
}
