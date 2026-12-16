import { useBootstrap } from "@/hooks/use-api";
import { connectionView, eventStreamView } from "@shared/semantics";

/**
 * Canonical connection view used by the header, sidebar, dashboard and
 * diagnostics. It is derived from the same ConnectionStatus snapshot, so all
 * screens agree on tone, label and reconnection state.
 */
export function useConnection() {
  const { data } = useBootstrap();
  const connection = data?.connection ?? null;
  const paused = data?.monitoringPaused ?? false;
  return {
    data,
    connection,
    paused,
    view: connectionView(connection, paused),
    eventStream: eventStreamView(connection?.eventStream),
  };
}
