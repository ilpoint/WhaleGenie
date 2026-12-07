import { parseGraph, serializeGraph, type GraphDocument } from './graph-model.js';

/**
 * The thin bridge the graph page speaks: files, runs and MCP confirmation only. The names are the
 * ones the design reserves; the host decides what they do, so nothing here knows how a document is
 * stored or a run is scheduled.
 */
export const GraphBridgeMethods = {
  Open: 'project.open',
  Save: 'project.save',
  RunStart: 'run.start',
  RunStop: 'run.stop',
  RunState: 'run.state',
  Snapshot: 'graph.snapshot',
  Apply: 'graph.apply',
  ApplyPreview: 'mcp.applyPreview',
  ApplyResult: 'mcp.applyResult',
} as const;

export type GraphBridgeMethod = typeof GraphBridgeMethods[keyof typeof GraphBridgeMethods];

/** The one thing the page needs from the host: a named call and its answer. */
export type GraphBridgeCall = (method: GraphBridgeMethod, params?: unknown) => Promise<unknown>;

/** A macro as the host hands it over: its identity, the revision it was read at and its graph. */
export interface GraphSnapshot {
  documentId: string;
  revision: number;
  graph: GraphDocument;
}

export type ApplyStatus = 'applied' | 'cancelled' | 'conflict';

export interface ApplyOutcome {
  status: ApplyStatus;
  revision: number;
}

/**
 * The graph's page-side client. It parses a returned graph through the same model the canvas uses,
 * so a malformed document is rejected here rather than drawn half-way.
 */
export class GraphBridge {
  constructor(private readonly call: GraphBridgeCall) {}

  async open(name: string): Promise<GraphSnapshot> {
    const answer = await this.call(GraphBridgeMethods.Open, { name });
    return readSnapshot(answer);
  }

  /** Files the current graph and returns the revision the host stored it at. */
  async save(document: GraphDocument, documentId: string): Promise<number> {
    const answer = await this.call(GraphBridgeMethods.Save, {
      documentId,
      graph: serializeGraph(document),
    }) as { revision: number };
    return answer.revision;
  }

  async startRun(documentId: string): Promise<void> {
    await this.call(GraphBridgeMethods.RunStart, { documentId });
  }

  async stopRun(): Promise<void> {
    await this.call(GraphBridgeMethods.RunStop);
  }

  /** The current document with its revision, which MCP reads even while edits are unsaved. */
  async snapshot(): Promise<GraphSnapshot> {
    return readSnapshot(await this.call(GraphBridgeMethods.Snapshot));
  }

  /** Applies a draft against the revision it was read from; a stale draft is a conflict. */
  async apply(document: GraphDocument, baseRevision: number): Promise<ApplyOutcome> {
    const answer = await this.call(GraphBridgeMethods.Apply, {
      baseRevision,
      graph: serializeGraph(document),
    }) as { status: ApplyStatus; revision: number };
    return { status: answer.status, revision: answer.revision };
  }
}

function readSnapshot(value: unknown): GraphSnapshot {
  const answer = value as { documentId: string; revision: number; graph: unknown };
  return {
    documentId: answer.documentId,
    revision: answer.revision,
    graph: parseGraph(answer.graph),
  };
}

/**
 * A draft applies only against the revision it was read from. A cancel changes nothing; a newer
 * document is a conflict the user resolves, never a silent overwrite.
 */
export function applyOutcome(
  currentRevision: number,
  baselineRevision: number,
  accepted: boolean,
): ApplyOutcome {
  if (!accepted) {
    return { status: 'cancelled', revision: currentRevision };
  }

  if (currentRevision !== baselineRevision) {
    return { status: 'conflict', revision: currentRevision };
  }

  return { status: 'applied', revision: currentRevision };
}
