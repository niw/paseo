import { z } from "zod";
import type { AgentBackgroundWorkInput } from "../../../background-work/index.js";

// The Stop hook input lists the session's in-flight background work and its crons, so a hook
// can tell a session that is done from one that background work will wake.
const BackgroundTaskSchema = z.object({
  id: z.string().min(1),
  type: z.string(),
  description: z.string().optional(),
  command: z.string().optional(),
});
const SessionCronSchema = z.object({ recurring: z.boolean() });

type BackgroundTask = z.infer<typeof BackgroundTaskSchema>;

export interface ClaudeTerminalBackground {
  tasks: BackgroundTask[];
  /** One-shot wakeups, such as ScheduleWakeup, start a turn by themselves. */
  oneShotWakeups: number;
}

/** Subagents and workflows already live in the subagents track. */
const SUBAGENT_TASK_TYPES = new Set(["subagent", "workflow"]);

/** Reads the Stop hook input. Returns null when Claude Code is too old to list its tasks. */
export function readStopBackground(
  input: Record<string, unknown>,
): ClaudeTerminalBackground | null {
  if (!Array.isArray(input.background_tasks)) {
    return null;
  }
  const crons = Array.isArray(input.session_crons) ? input.session_crons : [];
  return {
    tasks: input.background_tasks.flatMap((task) => {
      const parsed = BackgroundTaskSchema.safeParse(task);
      return parsed.success ? [parsed.data] : [];
    }),
    oneShotWakeups: crons.filter(
      (cron) => SessionCronSchema.safeParse(cron).data?.recurring === false,
    ).length,
  };
}

export function hasPendingWakeup(background: ClaudeTerminalBackground): boolean {
  return background.tasks.length > 0 || background.oneShotWakeups > 0;
}

export function toBackgroundWorkInputs(
  background: ClaudeTerminalBackground,
): AgentBackgroundWorkInput[] {
  return background.tasks
    .filter((task) => !SUBAGENT_TASK_TYPES.has(task.type))
    .map((task) => {
      const item: AgentBackgroundWorkInput = {
        id: task.id,
        kind: task.type === "shell" || task.type === "monitor" ? task.type : "other",
        description: task.description?.trim() || null,
      };
      const command = task.command?.trim();
      if (command) item.command = command;
      return item;
    });
}
