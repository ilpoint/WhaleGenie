import type {
  GraphTriggerCommand,
  GraphTriggerSnapshot,
  GraphTriggersSnapshot,
} from '../../shared/bridge/generated/types.js';

/** The two bridge calls the trigger entries of the open macro go through. */
export type GraphTriggerCall = (
  method: 'graph.triggers' | 'graph.trigger',
  params?: unknown,
) => Promise<unknown>;

/**
 * The page's client for the trigger entries of the macro it has open. The entries belong to the
 * project rather than to the macro body, so nothing here touches the graph document.
 */
export class GraphTriggers {
  constructor(private readonly call: GraphTriggerCall) {}

  /** The entries of the open macro, the kinds a new entry may take and whether this page may change them. */
  async read(): Promise<GraphTriggersSnapshot> {
    return await this.call('graph.triggers') as GraphTriggersSnapshot;
  }

  /** Applies one edit and answers with the entries as they stand after it. */
  async send(command: GraphTriggerCommand): Promise<GraphTriggersSnapshot> {
    return await this.call('graph.trigger', command) as GraphTriggersSnapshot;
  }
}

/** How wide a trigger node is drawn, how far in front of the start it stands and how tall one row is. */
const TRIGGER_WIDTH = 180;
const TRIGGER_GAP = 60;
const TRIGGER_PITCH = 64;

/** The id the canvas gives the node that stands for one trigger entry. */
export function triggerNodeId(triggerId: string): string {
  return `trigger:${triggerId}`;
}

/** Whether a flow node id is one of the drawn trigger entries rather than a node of the file. */
export function isTriggerNodeId(id: string): boolean {
  return id.startsWith('trigger:');
}

/**
 * Where the trigger nodes stand: a column in front of the node the graph starts at, one row per
 * entry. A graph with no start yet puts the column where its first action will land.
 */
export function triggerPosition(index: number, start: { x: number; y: number } | undefined): { x: number; y: number } {
  return {
    x: start ? start.x - TRIGGER_WIDTH - TRIGGER_GAP : 0,
    y: (start ? start.y : 80) + index * TRIGGER_PITCH,
  };
}

/** The entry a drawn trigger node stands for, or nothing when the id is not one. */
export function triggerOfNodeId(id: string, entries: readonly GraphTriggerSnapshot[]): GraphTriggerSnapshot | null {
  return isTriggerNodeId(id) ? entries.find((entry) => triggerNodeId(entry.id) === id) ?? null : null;
}
