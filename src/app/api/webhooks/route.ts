import { eventBus } from '@/lib/events/bus';
import { v4 as uuidv4 } from 'uuid';
import type { EventType } from '@/lib/events/types';

const VALID_EVENT_TYPES: EventType[] = [
  'disruption.detected',
  'disruption.updated',
  'disruption.resolved',
  'data.collected',
  'data.validated',
  'graph.node.updated',
  'graph.edge.updated',
];

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json();

    const { type, source, payload, correlationId } = body as {
      type?: string;
      source?: string;
      payload?: unknown;
      correlationId?: string;
    };

    if (!type || !source || !payload) {
      return Response.json(
        { error: 'Missing required fields: type, source, payload' },
        { status: 400 }
      );
    }

    if (!VALID_EVENT_TYPES.includes(type as EventType)) {
      return Response.json(
        { error: `Invalid event type: ${type}`, validTypes: VALID_EVENT_TYPES },
        { status: 400 }
      );
    }

    const event = {
      id: uuidv4(),
      type: type as EventType,
      timestamp: new Date(),
      source,
      payload,
      correlationId: correlationId ?? uuidv4(),
    };

    await eventBus.publish(event);

    return Response.json({ accepted: true, eventId: event.id, correlationId: event.correlationId });
  } catch {
    return Response.json({ error: 'Invalid request body' }, { status: 400 });
  }
}

export async function GET(): Promise<Response> {
  const events = eventBus.getRecentEvents(50);
  return Response.json({
    events: events.map(e => ({
      id: e.id,
      type: e.type,
      source: e.source,
      timestamp: e.timestamp.toISOString(),
    })),
    count: events.length,
  });
}
