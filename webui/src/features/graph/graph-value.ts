import { bridge } from '../../shared/bridge/bridge.js';
import type { EditorValueSnapshot } from '../../shared/bridge/protocol.js';

/** The host's answer when the value window closes: whether it wrote, and what the file would keep. */
export interface GraphValueOutcome {
  closed: boolean;
  applied: boolean;
  snapshot: EditorValueSnapshot;
  value?: unknown;
}

/** The node parameter a window was opened on, as the page shows it right now. */
export interface GraphValueTarget {
  nodeId: string;
  type: string;
  name: string;
  value: unknown;
}

/** What a desktop pick answers: whether it was taken, and the value the file would keep. */
export interface GraphPickOutcome {
  chosen: boolean;
  value?: unknown;
}

/** Puts the desktop picker for one parameter up; the node's other fields say which page it picks on. */
export function pickGraphValue(type: string, parameter: string, value: unknown,
  params: Record<string, unknown>): Promise<GraphPickOutcome> {
  return bridge.value.call<GraphPickOutcome>('graph.pick', { type, parameter, value, params });
}

/**
 * The one value window a graph page may have open. The host owns the picker and answers with a
 * picture; the page owns the graph, so a confirmed value comes back as the JSON the file keeps and
 * is written through the page's own edit path — undo, validation and the unsaved guard all apply.
 */
export class GraphValueController {
  private picture: EditorValueSnapshot | null = null;
  private target: GraphValueTarget | null = null;

  constructor(
    private readonly apply: (nodeId: string, name: string, value: unknown) => void,
    private readonly changed: () => void,
  ) {}

  get snapshot(): EditorValueSnapshot | null {
    return this.picture;
  }

  get isOpen(): boolean {
    return this.target !== null;
  }

  /** Opens the window on one parameter; a refusal from the host reaches the caller. */
  async open(target: GraphValueTarget): Promise<void> {
    this.picture = await bridge.value.call<EditorValueSnapshot>('graph.value', {
      kind: 'open',
      type: target.type,
      parameter: target.name,
      value: target.value,
    });
    this.target = target;
    this.changed();
  }

  /** One key from the window, handed to the host as it came. */
  async command(action: string, params: Record<string, unknown>): Promise<void> {
    if (this.target === null) {
      return;
    }

    this.picture = await bridge.value.call<EditorValueSnapshot>('graph.value', {
      kind: 'command',
      action,
      ...params,
    });
    this.changed();
  }

  /** Writes what the host built into the page's document, unless the picker stayed open. */
  async confirm(): Promise<void> {
    const target = this.target;
    if (target === null) {
      return;
    }

    const outcome = await bridge.value.call<GraphValueOutcome>('graph.value', { kind: 'confirm' });
    this.picture = outcome.closed ? null : outcome.snapshot;
    this.target = outcome.closed ? null : target;
    if (outcome.applied) {
      this.apply(target.nodeId, target.name, outcome.value);
    }

    this.changed();
  }

  /** Leaves the parameter as it was. */
  async cancel(): Promise<void> {
    if (this.target === null) {
      return;
    }

    await bridge.value.call<GraphValueOutcome>('graph.value', { kind: 'cancel' });
    this.close();
  }

  /** Forgets the window without asking the host: the page it belonged to is going away. */
  close(): void {
    this.picture = null;
    this.target = null;
    this.changed();
  }
}
