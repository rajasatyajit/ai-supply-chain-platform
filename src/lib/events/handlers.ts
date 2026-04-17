import { eventBus } from './bus';
import type { EventType, EventHandler } from './types';

type HandlerRegistration = {
  type: EventType;
  handler: EventHandler;
  unsubscribe: () => void;
};

class EventHandlerRegistry {
  private registrations: HandlerRegistration[] = [];
  private initialized = false;

  register(type: EventType, handler: EventHandler): void {
    const unsubscribe = eventBus.subscribe(type, handler);
    this.registrations.push({ type, handler, unsubscribe });
  }

  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;

    // Cross-swarm event wiring
    this.register('disruption.detected', async (event) => {
      console.log(`[EventHandler] Disruption detected: ${JSON.stringify(event.payload).slice(0, 200)}`);
    });

    this.register('disruption.resolved', async (event) => {
      console.log(`[EventHandler] Disruption resolved: ${event.id}`);
    });

    this.register('data.collected', async (event) => {
      console.log(`[EventHandler] Data collected from source: ${event.source}`);
    });

    this.register('route.invalidated', async (event) => {
      console.log(`[EventHandler] Route invalidated: ${JSON.stringify(event.payload).slice(0, 200)}`);
    });

    this.register('swarm.complete', async (event) => {
      console.log(`[EventHandler] Swarm completed: ${event.source}, quality: ${(event.payload as { qualityScore?: number })?.qualityScore}`);
    });
  }

  teardown(): void {
    for (const reg of this.registrations) {
      reg.unsubscribe();
    }
    this.registrations = [];
    this.initialized = false;
  }
}

export const handlerRegistry = new EventHandlerRegistry();
