import type { DomainEvent, EventBus, EventHandler, EventType } from './types';

export class InMemoryEventBus implements EventBus {
  private handlers = new Map<EventType, Set<EventHandler>>();
  private globalHandlers = new Set<EventHandler>();
  private eventLog: DomainEvent[] = [];
  private maxLogSize = 10000;

  async publish<T>(event: DomainEvent<T>): Promise<void> {
    this.eventLog.push(event as DomainEvent);
    if (this.eventLog.length > this.maxLogSize) {
      this.eventLog = this.eventLog.slice(-this.maxLogSize / 2);
    }

    const typeHandlers = this.handlers.get(event.type);
    const promises: Promise<void>[] = [];

    if (typeHandlers) {
      for (const handler of typeHandlers) {
        promises.push(
          handler(event as DomainEvent).catch(err => {
            console.error(`Event handler error for ${event.type}:`, err);
          })
        );
      }
    }

    for (const handler of this.globalHandlers) {
      promises.push(
        handler(event as DomainEvent).catch(err => {
          console.error(`Global event handler error:`, err);
        })
      );
    }

    await Promise.all(promises);
  }

  subscribe<T>(type: EventType, handler: EventHandler<T>): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    const handlers = this.handlers.get(type)!;
    handlers.add(handler as EventHandler);

    return () => {
      handlers.delete(handler as EventHandler);
    };
  }

  subscribeAll(handler: EventHandler): () => void {
    this.globalHandlers.add(handler);
    return () => {
      this.globalHandlers.delete(handler);
    };
  }

  getRecentEvents(limit: number = 100): DomainEvent[] {
    return this.eventLog.slice(-limit);
  }

  getEventsByType(type: EventType, limit: number = 50): DomainEvent[] {
    return this.eventLog.filter(e => e.type === type).slice(-limit);
  }

  getEventsByCorrelation(correlationId: string): DomainEvent[] {
    return this.eventLog.filter(e => e.correlationId === correlationId);
  }
}

// Singleton event bus instance
export const eventBus = new InMemoryEventBus();
