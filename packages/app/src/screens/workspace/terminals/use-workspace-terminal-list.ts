import { useHostQuery } from "@/data/host-query";
import { queryClient } from "@/data/query-client";
import {
  buildTerminalsQueryKey,
  TERMINALS_QUERY_STALE_TIME,
  type ListTerminalsPayload,
} from "@/screens/workspace/terminals/state";
import { useWorkspaceDirectory } from "@/stores/session-store-hooks";

/** The workspace's terminals, from the query the workspace screen keeps current. */
export function useWorkspaceTerminalList(context: { serverId: string; workspaceId: string }) {
  const workspaceDirectory = useWorkspaceDirectory(context.serverId, context.workspaceId);
  return useHostQuery(
    {
      serverId: context.serverId,
      queryKey: buildTerminalsQueryKey(
        context.serverId,
        workspaceDirectory,
        context.workspaceId || null,
      ),
      enabled: Boolean(workspaceDirectory),
      dataShape: "value",
      staleTimeMs: TERMINALS_QUERY_STALE_TIME,
      refetchOnMount: false,
      read: async (hostClient): Promise<ListTerminalsPayload> => {
        if (!workspaceDirectory) {
          throw new Error("Workspace directory not found");
        }
        return hostClient.listTerminals(workspaceDirectory, undefined, {
          workspaceId: context.workspaceId || undefined,
        });
      },
    },
    queryClient,
  );
}
