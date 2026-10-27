import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/contexts/toast-context";
import { useSessionStore } from "@/stores/session-store";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import type { WorkspaceRef } from "@/workspace/ref";

/** Opens a terminal of the workspace in a tab, or focuses the tab that shows it. */
export function useOpenWorkspaceTerminalTab(workspace: WorkspaceRef): (terminalId: string) => void {
  const openTab = useWorkspaceLayoutStore((state) => state.openTab);
  return useCallback(
    (terminalId: string) => {
      openTab({
        workspaceKey: workspace.key,
        target: { kind: "terminal", terminalId },
        intent: "reveal",
      });
    },
    [openTab, workspace],
  );
}

/** Opens the terminal an agent runs in, which the daemon starts unless it runs. */
export function useOpenAgentTerminal(workspace: WorkspaceRef): (agentId: string) => void {
  const { t } = useTranslation();
  const toast = useToast();
  const client = useSessionStore((state) => state.sessions[workspace.serverId]?.client ?? null);
  const openTerminalTab = useOpenWorkspaceTerminalTab(workspace);
  return useCallback(
    (agentId: string) => {
      if (!client) {
        toast.error(t("workspace.terminal.hostDisconnected"));
        return;
      }
      client.startAgentTerminal(agentId).then(openTerminalTab, (error: unknown) => {
        toast.error(error instanceof Error ? error.message : String(error));
      });
    },
    [client, openTerminalTab, t, toast],
  );
}
