import type { Notifier, NotifyResult } from "./index";

/**
 * Deterministic mock/log notifier (MANDATORY mode for the repo):
 * never touches the network, always returns SIMULATED. Used when no real
 * credentials exist, and in unit tests.
 */
export function mockNotifier(): Notifier {
  return {
    channel: "MOCK",
    isConfigured() {
      return true;
    },
    async send(message: string): Promise<NotifyResult> {
      return { state: "SIMULATED", recipient: "mock://log", payload: message };
    },
  };
}
