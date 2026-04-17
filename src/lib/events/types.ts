export type EventType =
  | 'disruption.detected'
  | 'disruption.updated'
  | 'disruption.resolved'
  | 'route.computed'
  | 'route.invalidated'
  | 'data.collected'
  | 'data.validated'
  | 'data.source.scored'
  | 'risk.forecast.created'
  | 'risk.forecast.updated'
  | 'graph.node.created'
  | 'graph.node.updated'
  | 'graph.node.removed'
  | 'graph.edge.created'
  | 'graph.edge.updated'
  | 'graph.edge.removed'
  | 'swarm.started'
  | 'swarm.iteration.complete'
  | 'swarm.complete'
  | 'swarm.failed'
  | 'discovery.started'
  | 'discovery.completed'
  | 'discovery.failed'
  | 'alert.created'
  | 'alert.acknowledged';

export interface DomainEvent<T = unknown> {
  id: string;
  type: EventType;
  timestamp: Date;
  source: string;
  payload: T;
  correlationId: string;
  metadata?: Record<string, unknown>;
}

export type EventHandler<T = unknown> = (event: DomainEvent<T>) => Promise<void>;

export interface EventBus {
  publish<T>(event: DomainEvent<T>): Promise<void>;
  subscribe<T>(type: EventType, handler: EventHandler<T>): () => void;
  subscribeAll(handler: EventHandler): () => void;
}
