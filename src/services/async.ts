/**
 * Simulated network latency for mock services, so loading states in the UI
 * behave the way they will once these functions are backed by real HTTP
 * calls. Swap the implementation here when wiring a real API client.
 */
export function simulateLatency(ms = 350): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
