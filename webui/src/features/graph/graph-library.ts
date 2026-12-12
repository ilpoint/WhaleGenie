import { t } from '../../shared/strings/strings.js';
import type {
  GraphRecordCommand,
  GraphRecordState,
  GraphSubflowsSnapshot,
} from '../../shared/bridge/generated/types.js';
import type { GraphBridge, GraphRecordAnswer } from './graph-bridge.js';
import { CALL_ACTION, type DropPoint, type SubflowCall } from './graph-drop.js';
import type { GraphDocument } from './graph-model.js';
import { bridgeMessage } from './graph-page-text.js';

/** How often the page asks the host how a recording is going. */
const POLL_MS = 500;

/** The command that asks how a recording is going. */
const STATE: GraphRecordCommand = { kind: 'state', field: null, value: null };

/** What the library service asks the page for. */
export interface LibraryHost {
  /** Adds a node; with a place it lands exactly there, in the list that place names. */
  addNode(type: string, title: string, params: Record<string, unknown>, at: DropPoint | null): void;
  /** Merges the graph a recording captured into the list the page's add target names; how many
   * nodes were merged, or null when the container declares no such list. */
  mergeNodes(recorded: GraphDocument): number | null;
  /** Shows what the host refused; an empty message clears it. */
  notice(message: string): void;
  /** What the service holds changed: the page redraws the library. */
  changed(): void;
}

/** What the palette shows of the library: the recording panel and the Subflow dock's lists. */
export interface LibraryView {
  recordOpen: boolean;
  recording: GraphRecordState | null;
  subflows: GraphSubflowsSnapshot | null;
}

/**
 * What the action library does that needs the host: recording what the person does on screen and
 * listing the workflows a call node may name. The page owns the document, so this service never
 * writes one: it hands the recorded nodes to the page, which merges them as one undo step.
 */
export class GraphLibrary {
  private open = false;

  private recording: GraphRecordState | null = null;

  private subflows: GraphSubflowsSnapshot | null = null;

  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly graphs: GraphBridge, private readonly host: LibraryHost) {}

  get view(): LibraryView {
    return { recordOpen: this.open, recording: this.recording, subflows: this.subflows };
  }

  /** The page is going away: nothing may ask the host after this. */
  dispose(): void {
    this.stopPolling();
  }

  /** The toolbar's command opens and closes the recording panel. */
  toggleRecordingPanel(): void {
    this.open = !this.open;
    if (this.open && this.recording === null) {
      // The host owns the options, and a recording may already be running: ask once before showing.
      void this.send(STATE);
    }

    this.host.changed();
  }

  /** One command from the panel: start, stop, or one option. */
  async send(command: GraphRecordCommand): Promise<void> {
    try {
      this.adopt(await this.graphs.record(command));
    } catch (error) {
      // A refused option leaves the recording going; any other refusal ends what the page knows of it.
      if (command.kind !== 'option') {
        this.stopPolling();
      }

      this.host.notice(bridgeMessage(error, t('Editor.RecordFailed')));
      this.host.changed();
    }
  }

  /** Reads the project's other workflows and the public Subflows again. */
  async loadSubflows(): Promise<void> {
    try {
      this.subflows = await this.graphs.subflows();
    } catch {
      // Without an answer the dock shows nothing rather than guessing.
      this.subflows = null;
    }

    this.host.changed();
  }

  /**
   * A Subflow card was clicked or dropped: a call node names the workflow. A public Subflow is
   * copied into the project first, and the node names the copy the host answers with.
   */
  async addCall(call: SubflowCall, at: DropPoint | null): Promise<void> {
    try {
      if (!('id' in call)) {
        this.host.addNode(CALL_ACTION, call.name, { macro: call.name }, at);
        return;
      }

      const imported = await this.graphs.subflow({
        kind: 'import',
        id: call.id,
        version: call.version,
        source: call.source,
      });
      this.subflows = imported.subflows;
      this.host.changed();
      this.host.addNode(CALL_ACTION, imported.name, { macro: imported.name }, at);
    } catch (error) {
      this.host.notice(bridgeMessage(error, t('Library.UseFailed')));
    }
  }

  /** Takes an answer to a recording command: a state to show, or the result of a finished recording. */
  private adopt(answer: GraphRecordAnswer): void {
    if ('graph' in answer) {
      this.stopPolling();
      this.recording = { recording: false, captured: answer.captured, options: this.recording?.options ?? null };
      this.merge(answer.steps, answer.graph);
    } else {
      this.recording = answer;
      if (answer.recording) {
        this.schedule();
      } else {
        this.stopPolling();
      }
    }

    this.host.changed();
  }

  /** The host wrote nothing into the document: the recorded graph joins the open one as one step. */
  private merge(steps: number, recorded: GraphDocument): void {
    if (steps === 0 || recorded.nodes.length === 0) {
      this.host.notice(t('Editor.RecordEmpty'));
      return;
    }

    if (this.host.mergeNodes(recorded) === null) {
      this.host.notice(t('Editor.RecordFailed'));
      return;
    }

    this.host.notice('');
  }

  private schedule(): void {
    if (this.timer !== null) {
      return;
    }

    this.timer = setTimeout(() => {
      this.timer = null;
      void this.poll();
    }, POLL_MS);
  }

  /** One look at how the recording is going; a refusal ends the polling and says so. */
  private async poll(): Promise<void> {
    try {
      this.adopt(await this.graphs.record(STATE));
    } catch (error) {
      this.host.notice(bridgeMessage(error, t('Editor.RecordFailed')));
      this.host.changed();
    }
  }

  private stopPolling(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
