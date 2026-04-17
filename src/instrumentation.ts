export async function register() {
  // Only start the scheduler in the Node.js runtime (not edge)
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startDiscoveryScheduler } = await import('@/lib/discovery/scheduler');
    // Delay startup so the server is fully ready before discovery begins
    setTimeout(() => {
      startDiscoveryScheduler();
    }, 15_000);
  }
}
