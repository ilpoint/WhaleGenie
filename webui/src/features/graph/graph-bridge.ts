import { parseGraph, serializeGraph, type GraphDocument } from './graph-model.js';
import type {
  ActionCatalogue,
  GraphRecordCommand,
  GraphRecordState,
  GraphSettingCommand,
  GraphSettingsSnapshot,
  GraphSubflowCommand,
  GraphSubflowImport,
  GraphSubflowsSnapshot,
  GraphVariablesSnapshot,
} from '../../shared/bridge/generated/types.js';

/**
 * The thin bridge the graph page speaks: files, runs and MCP confirmation only. The names are the
 * ones the design reserves; the host decides what they do, so nothing here knows how a document is
 * stored or a run is scheduled.
 */
export const GraphBridgeMethods = {
  Open: 'graph.open',
  Save: 'graph.save',
  OpenMacro: 'graph.openMacro',
  SaveMacro: 'graph.saveMacro',
  Actions: 'graph.actions',
  Current: 'graph.current',
  RunStart: 'run.load',
  RunStop: 'run.unload',
  RunState: 'run.state',
  Snapshot: 'graph.snapshot',
  Apply: 'graph.apply',
  Variables: 'graph.variables',
  Settings: 'graph.settings',
  Setting: 'graph.setting',
  Record: 'graph.record',
  Subflows: 'graph.subflows',
  Subflow: 'graph.subflow',
} as const;

export type GraphBridgeMethod = typeof GraphBridgeMethods[keyof typeof GraphBridgeMethods];

/** The one thing the page needs from the host: a named call and its answer. */
export type GraphBridgeCall = (method: GraphBridgeMethod, params?: unknown) => Promise<unknown>;

/** A macro as the host hands it over: its identity, the revision it was read at and its graph. */
export interface GraphSnapshot {
  documentId: string;
  revision: number;
  graph: GraphDocument;
  /** The macro this document edits, or empty for a loose graph file. */
  macro: string;
  /** The package the macro came from, or empty while it has none. */
  packagePath: string;
}

/** Where a saved macro ended up: the revision, the macro's name and the package path. */
export interface MacroSaveOutcome {
  revision: number;
  macro: string;
  path: string;
}

export type ApplyStatus = 'applied' | 'cancelled' | 'conflict';

/** What a finished recording answers with: the steps it caught and the nodes they make. */
export interface GraphRecordStop {
  captured: number;
  steps: number;
  graph: GraphDocument;
}

/** The answer to a recording command: how the recording stands, or what it caught when it stopped. */
export type GraphRecordAnswer = GraphRecordState | GraphRecordStop;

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

  async open(path: string): Promise<GraphSnapshot> {
    const answer = await this.call(GraphBridgeMethods.Open, { path, name: path });
    return readSnapshot(answer);
  }

  /** Files the current graph and returns the revision the host stored it at. */
  async save(document: GraphDocument, documentId: string): Promise<number> {
    const answer = await this.call(GraphBridgeMethods.Save, {
      path: documentId,
      documentId,
      graph: serializeGraph(document),
    }) as { revision: number };
    return answer.revision;
  }

  /** Opens a macro body by project name or by `.wgmacro` package path. */
  async openMacro(locator: string): Promise<GraphSnapshot> {
    const answer = await this.call(GraphBridgeMethods.OpenMacro,
      locator.endsWith('.wgmacro') ? { path: locator } : { name: locator });
    return readSnapshot(answer);
  }

  /** Writes the current graph back to the macro body the page was opened on. */
  async saveMacro(document: GraphDocument, locator: string): Promise<MacroSaveOutcome> {
    const target = locator.endsWith('.wgmacro') ? { path: locator } : { name: locator };
    const answer = await this.call(GraphBridgeMethods.SaveMacro, {
      ...target,
      graph: serializeGraph(document),
    }) as Partial<MacroSaveOutcome>;
    return { revision: answer.revision ?? 0, macro: answer.macro ?? '', path: answer.path ?? '' };
  }

  /** The actions a new macro may use, with the name and group the current language gives them. */
  async actions(): Promise<ActionCatalogue> {
    return await this.call(GraphBridgeMethods.Actions) as ActionCatalogue;
  }

  /** Tells the host what the page is showing, so it knows there is unsaved work to ask about. */
  async current(document: GraphDocument): Promise<void> {
    await this.call(GraphBridgeMethods.Current, { graph: serializeGraph(document) });
  }

  async startRun(documentId: string): Promise<void> {
    await this.call(GraphBridgeMethods.RunStart, { name: documentId });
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

  /** The variables the open workflow's nodes read and the ones the workflow declares itself. */
  async variables(): Promise<GraphVariablesSnapshot> {
    return await this.call(GraphBridgeMethods.Variables) as GraphVariablesSnapshot;
  }

  /** The open workflow's own settings and interface, as the host holds them. */
  async settings(): Promise<GraphSettingsSnapshot> {
    return await this.call(GraphBridgeMethods.Settings) as GraphSettingsSnapshot;
  }

  /** One setting change; the host answers with the settings as they stand after it. */
  async setting(command: GraphSettingCommand): Promise<GraphSettingsSnapshot> {
    return await this.call(GraphBridgeMethods.Setting, command) as GraphSettingsSnapshot;
  }

  /**
   * One recording command: start, stop, the state the page polls, or one option. A stop answers
   * with the nodes the recording made, which the page merges into the open document itself.
   */
  async record(command: GraphRecordCommand): Promise<GraphRecordAnswer> {
    const answer = await this.call(GraphBridgeMethods.Record, command) as
      GraphRecordState | { captured: number; steps: number; graph: unknown };
    return answer !== null && typeof answer === 'object' && 'graph' in answer
      ? { captured: answer.captured, steps: answer.steps, graph: parseGraph(answer.graph) }
      : answer as GraphRecordState;
  }

  /** The project's other workflows and the public Subflows a call node may name. */
  async subflows(): Promise<GraphSubflowsSnapshot> {
    return await this.call(GraphBridgeMethods.Subflows) as GraphSubflowsSnapshot;
  }

  /** Copies a public Subflow into the project; the answered name is what a call node names. */
  async subflow(command: GraphSubflowCommand): Promise<GraphSubflowImport> {
    return await this.call(GraphBridgeMethods.Subflow, command) as GraphSubflowImport;
  }
}

function readSnapshot(value: unknown): GraphSnapshot {
  const answer = value as {
    documentId: string;
    revision: number;
    graph: unknown;
    macro?: string;
    packagePath?: string;
  };
  return {
    documentId: answer.documentId,
    revision: answer.revision,
    graph: parseGraph(answer.graph),
    macro: answer.macro ?? '',
    packagePath: answer.packagePath ?? '',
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
