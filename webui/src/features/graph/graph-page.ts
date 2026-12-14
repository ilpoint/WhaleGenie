import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { strings, t } from '../../shared/strings/strings.js';
import { go } from '../../shared/navigation/router.js';
import { GraphBridge } from './graph-bridge.js';
import { WorkflowEditorSession } from './workflow-editor-session.js';
import { ActionNames } from './graph-actions.js';
import { validateGraph, type GraphProblem } from './graph-validation.js';
import type { GraphDocument, GraphPathStep } from './graph-model.js';
import type {
  GraphRecordCommand,
  GraphSettingCommand,
  GraphSettingsSnapshot,
  GraphTriggerKindSnapshot,
  GraphTriggersSnapshot,
  GraphVariablesSnapshot,
} from '../../shared/bridge/generated/types.js';
import { graphPageCss } from './graph-page-css.js';
import { keyCommand } from './graph-shell-keys.js';
import { bridgeMessage, emptyGraph } from './graph-page-text.js';
import type { ToolbarCommand } from './graph-toolbar.js';
import { GraphLibrary, type LibraryView } from './graph-library.js';
import type { ActionDrop, SubflowCall } from './graph-drop.js';
import './graph-workbench-element.js';
import './graph-palette.js';
import './graph-toolbar.js';
import './graph-inspector.js';
import './graph-problems-panel.js';

/** What the toolbar and the shortcuts can ask the page to do. */
type PageCommand = ToolbarCommand | 'path-change' | 'trigger-add';

/** The canvas element as the page uses it: every command it may hand on is optional. */
type WorkbenchElement = Element & {
  addNode?: (kind: string, title?: string, params?: Record<string, unknown>) => void;
  addNodeAt?: (kind: string, into: readonly GraphPathStep[], at: { x: number; y: number }, title?: string, params?: Record<string, unknown>) => void;
  mergeNodes?: (recorded: GraphDocument) => number | null;
  addTrigger?: (kind: string) => void;
  revealNode?: (id: string, path?: GraphPathStep[]) => void;
  load?: (document: GraphDocument) => void;
  undo?: () => boolean;
  redo?: () => boolean;
  copy?: () => boolean;
  cut?: () => boolean;
  paste?: () => boolean;
  duplicate?: () => boolean;
  remove?: () => boolean;
};

/**
 * The workflow editor's shell: the action library on the left, the toolbar and the canvas in the
 * middle, the inspector on the right. Opening, saving and the snapshot go through the thin graph
 * bridge; the canvas and document edits live in `wg-graph-workbench`.
 */
@customElement('wg-graph-page')
export class WgGraphPage extends LitElement {
  static styles = [graphPageCss];

  private readonly graphs = new GraphBridge((method, params) => bridge.value.call(method, params));

  private readonly session = new WorkflowEditorSession(emptyGraph(), this.graphs,
    (method, params) => bridge.value.call(method, params));

  /** The recording panel and the Subflow dock: they talk to the host and tell the page when to redraw. */
  private readonly library = new GraphLibrary(this.graphs, {
    addNode: (type, title, params, at) => (at
      ? this.workbench()?.addNodeAt?.(type, at.path, at.place, title, params)
      : this.workbench()?.addNode?.(type, title, params)),
    mergeNodes: (recorded) => this.workbench()?.mergeNodes?.(recorded) ?? null,
    notice: (message) => {
      this.problem = message;
    },
    changed: () => {
      this.libraryView = this.library.view;
    },
  });

  @state()
  private document: GraphDocument = emptyGraph();

  @state()
  private path = 'graph.json';

  @state()
  private problem = '';

  @state()
  private problems: GraphProblem[] = [];

  @state()
  private names = new ActionNames();

  /** What the library shows of the recording panel and the Subflow dock. */
  @state()
  private libraryView: LibraryView = this.library.view;

  @state()
  private canUndo = false;

  @state()
  private canRedo = false;

  @state()
  private hasSelection = false;

  @state()
  private canPaste = false;

  @state()
  private inspectorVisible = true;

  @state()
  private inspectorWidth = 340;

  /** The kinds a new trigger entry may take; empty while this page may not add one. */
  @state()
  private triggerKinds: GraphTriggerKindSnapshot[] = [];

  /** What the open workflow reads and declares; null until the host has answered. */
  @state()
  private variables: GraphVariablesSnapshot | null = null;

  /** The open workflow's own settings; null until the host has answered. */
  @state()
  private settings: GraphSettingsSnapshot | null = null;

  /** How many setting commands the host refused; a change puts the inspector's fields back. */
  @state()
  private settingResets = 0;

  private variablesPending: ReturnType<typeof setTimeout> | null = null;

  /** Setting commands reach the host one at a time, in the order the inspector sent them. */
  private settingQueue: Promise<void> = Promise.resolve();

  private stopStrings: (() => void) | null = null;

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKeyDown, true);
    // The names come from the host in the current language, so a language switch asks again.
    this.stopStrings = strings.subscribe(() => {
      void this.loadActions();
    });
  }

  disconnectedCallback(): void {
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.stopStrings?.();
    this.stopStrings = null;
    this.library.dispose();
    super.disconnectedCallback();
  }

  protected firstUpdated(): void {
    void this.loadSnapshot();
    void this.loadActions();
    void this.library.loadSubflows();
  }

  render() {
    return html`
      <wg-graph-toolbar .path=${this.path} .canUndo=${this.canUndo} .canRedo=${this.canRedo}
        .blocked=${this.blocked} .hasSelection=${this.hasSelection} .canPaste=${this.canPaste}
        .inspectorVisible=${this.inspectorVisible} .problem=${this.problem}
        .triggerKinds=${this.triggerKinds} @toolbar-command=${this.onToolbar}></wg-graph-toolbar>
      <wg-graph-problems .problems=${this.problems} @problem-focus=${this.onProblemFocus}></wg-graph-problems>
      <div class="workspace">
        <div class="palette-column palette">
          <wg-graph-palette .names=${this.names} .subflows=${this.libraryView.subflows}
            .recordOpen=${this.libraryView.recordOpen} .recording=${this.libraryView.recording}
            @action-add=${this.onAddAction} @call-add=${this.onAddCall}
            @record-toggle=${this.onRecordToggle} @record-command=${this.onRecordCommand}>
          </wg-graph-palette>
        </div>
        <div class="center">
          <div class="canvas">
            <wg-graph-workbench .initial=${this.document} .session=${this.session} .names=${this.names}
              .macro=${this.session.macroName} @graph-change=${this.onChanged}
              @history-change=${this.onHistory} @graph-notice=${this.onNotice}
              @node-selected=${this.onSelected} @triggers-change=${this.onTriggersChange}
              @action-drop=${this.onActionDrop}>
            </wg-graph-workbench>
          </div>
        </div>
        ${this.inspectorVisible
          ? html`
            <wg-graph-inspector class="inspector" style=${`width: ${this.inspectorWidth}px`}
              .width=${this.inspectorWidth} .variables=${this.variables} .settings=${this.settings}
              .resets=${this.settingResets}
              @inspector-resize=${this.onInspectorResize} @setting-command=${this.onSetting}>
            </wg-graph-inspector>`
          : nothing}
      </div>
    `;
  }

  /** The names the palette and the node titles show; the host owns them in the current language. */
  private async loadActions(): Promise<void> {
    try {
      const catalogue = await this.graphs.actions();
      this.names = new ActionNames(catalogue.actions);
    } catch {
      // Without the host's words the palette shows the action keys, which is what it showed before.
    }
  }

  private onAddAction(event: CustomEvent<string>): void {
    this.workbench()?.addNode?.(event.detail);
  }

  /** A Subflow card was clicked: a call node names the workflow, and a public Subflow is copied in first. */
  private onAddCall(event: CustomEvent<SubflowCall>): void {
    void this.library.addCall(event.detail, null);
  }

  /** A card was dropped on the canvas: the node lands in the list and at the place the canvas resolved. */
  private onActionDrop(event: CustomEvent<ActionDrop>): void {
    const { type, call, path, place } = event.detail;
    if (call) {
      void this.library.addCall(call, { path, place });
      return;
    }

    this.workbench()?.addNodeAt?.(type, path, place);
  }

  private readonly onRecordToggle = (): void => this.library.toggleRecordingPanel();

  private readonly onRecordCommand = (event: CustomEvent<GraphRecordCommand>): void => void this.library.send(event.detail);

  private onChanged(event: CustomEvent<GraphDocument>): void {
    const detail = event.detail as GraphDocument | null | undefined;
    // The canvas component's own bubbling graph-change has no detail; only the workbench's
    // document event may replace the page document.
    if (detail && Array.isArray(detail.nodes)) {
      this.adopt(detail);
      this.session.pushHost(detail);
      this.queueVariables();
    }
  }

  /** What the workbench could not do — the value window refusing a field, most of the time. */
  private onNotice(event: CustomEvent<unknown>): void {
    this.problem = event.detail === null ? '' : bridgeMessage(event.detail, t('Graph.ValueFailed'));
  }

  /** A problem the list points at: bring that node into view and open its parameters. */
  private onProblemFocus(event: CustomEvent<{ nodeId: string; edgeId: string; path?: GraphPathStep[] }>): void {
    if (event.detail.nodeId.length > 0) {
      this.workbench()?.revealNode?.(event.detail.nodeId, event.detail.path ?? []);
    }
  }

  private onHistory(event: CustomEvent<{ canUndo: boolean; canRedo: boolean; canPaste: boolean }>): void {
    this.canUndo = event.detail.canUndo;
    this.canRedo = event.detail.canRedo;
    this.canPaste = event.detail.canPaste;
  }

  private onSelected(event: CustomEvent<string | null>): void {
    this.hasSelection = typeof event.detail === 'string' && event.detail.length > 0;
  }

  private onInspectorResize(event: CustomEvent<number>): void {
    this.inspectorWidth = event.detail;
  }

  /** The workbench could add an entry to this macro: the toolbar offers the kinds it may take. */
  private onTriggersChange(event: CustomEvent<GraphTriggersSnapshot>): void {
    this.triggerKinds = event.detail.editable ? event.detail.kinds : [];
  }

  /** One setting command from the inspector; they reach the host one at a time, in order. */
  private readonly onSetting = (event: CustomEvent<GraphSettingCommand>): void => {
    const command = event.detail;
    this.settingQueue = this.settingQueue.then(() => this.sendSetting(command));
  };

  private async sendSetting(command: GraphSettingCommand): Promise<void> {
    try {
      const answered = await this.graphs.setting(command);
      this.settings = answered;
      // The host holds the change with the graph until the workflow is saved: the page is unsaved too.
      this.session.markEdited();
      this.followName(answered.macro);
      this.problem = '';
    } catch (error) {
      // The host's words say why; the inspector puts its field back to the value last answered.
      this.problem = bridgeMessage(error, t('Graph.ValueFailed'));
      this.settingResets++;
    }
  }

  /** A rename: the open workflow is called by its new name wherever the page shows it. */
  private followName(macro: string): void {
    const before = this.session.macroName;
    if (macro === before) {
      return;
    }

    this.session.rename(macro);
    // What the project lists as its other workflows changes with the name.
    void this.library.loadSubflows();
    // The toolbar's field names what the next open reads; it follows unless the person typed something else.
    if (this.path === before || this.path.length === 0) {
      this.path = macro;
    }
    // The workbench is given the macro's name and reads its trigger entries again when it changes.
    this.requestUpdate();
  }

  /** A document was adopted: the inspector reads both of its snapshots again. */
  private loadInspector(): void {
    void this.loadVariables();
    void this.loadSettings();
  }

  private async loadVariables(): Promise<void> {
    try {
      this.variables = await this.graphs.variables();
    } catch {
      // Without an answer the inspector lists nothing rather than guessing.
      this.variables = null;
    }
  }

  private async loadSettings(): Promise<void> {
    try {
      this.settings = await this.graphs.settings();
    } catch {
      this.settings = null;
    }
  }

  /** The graph changed: what its nodes read follows a moment later, as the session's push does. */
  private queueVariables(): void {
    if (this.variablesPending !== null) {
      clearTimeout(this.variablesPending);
    }

    this.variablesPending = setTimeout(() => {
      this.variablesPending = null;
      void this.loadVariables();
    }, 400);
  }

  private readonly onToolbar = (event: CustomEvent<{ command: PageCommand; value: string }>): void => {
    this.run(event.detail.command, event.detail.value);
  };

  /** One command from the toolbar or a shortcut. The page owns what each of them means. */
  private run(command: PageCommand, value: string): void {
    const workbench = this.workbench();
    const handlers: Record<PageCommand, (value: string) => void> = {
      'path-change': (path) => {
        this.path = path;
      },
      open: () => void this.onOpen(),
      // Ctrl + S saves what the page is editing: the macro when it is one, the file otherwise.
      save: () => void (this.session.macroName.length > 0 ? this.onSaveMacro() : this.onSave()),
      'open-macro': () => void this.onOpenMacro(),
      'save-macro': () => void this.onSaveMacro(),
      undo: () => workbench?.undo?.(),
      redo: () => workbench?.redo?.(),
      copy: () => workbench?.copy?.(),
      cut: () => workbench?.cut?.(),
      paste: () => workbench?.paste?.(),
      duplicate: () => workbench?.duplicate?.(),
      delete: () => workbench?.remove?.(),
      run: () => void go('run'),
      record: () => this.library.toggleRecordingPanel(),
      'toggle-inspector': () => {
        this.inspectorVisible = !this.inspectorVisible;
      },
      'trigger-add': (kind) => workbench?.addTrigger?.(kind),
    };
    handlers[command](value);
  }

  private workbench(): WorkbenchElement | null {
    return this.renderRoot.querySelector('wg-graph-workbench');
  }

  /**
   * Ctrl + Z / Ctrl + Shift + Z / Ctrl + Y undo and redo the document, Ctrl + S saves it, and the
   * clipboard keys work on the selected node. The canvas library answers some of the same keys
   * with its own history, so the event is marked handled before it reaches the document; a text
   * field keeps its own and is left alone.
   */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const command = keyCommand(event);
    if (command === null) {
      return;
    }

    event.preventDefault();
    this.run(command, '');
  };

  /** Whether saving is refused: the validator found something, and the host would refuse it too. */
  private get blocked(): boolean {
    return this.problems.length > 0;
  }

  private adopt(document: GraphDocument): void {
    this.document = document;
    this.problems = validateGraph(document);
  }

  private async loadSnapshot(): Promise<void> {
    try {
      const snapshot = await this.graphs.snapshot();
      this.session.adopt(snapshot);
      this.loadInspector();
      if (this.document.nodes.length === 0 && this.document.edges.length === 0
        && this.document.entry.length === 0) {
        this.adopt(snapshot.graph);
        this.workbench()?.load?.(snapshot.graph);
        void this.library.loadSubflows();
      }
      this.problem = '';
    } catch {
      // The host may not have a graph yet; an empty canvas is the honest first frame.
    }
  }

  private async onOpen(): Promise<void> {
    if (this.session.dirty) {
      this.problem = t('Graph.UnsavedSwitchBlocked');
      return;
    }

    try {
      const snapshot = await this.graphs.open(this.path);
      this.session.adopt(snapshot);
      this.loadInspector();
      this.adopt(snapshot.graph);
      this.workbench()?.load?.(snapshot.graph);
      void this.library.loadSubflows();
      this.problem = '';
    } catch (error) {
      this.problem = bridgeMessage(error, t('Graph.OpenFailed'));
    }
  }

  private async onSave(): Promise<void> {
    if (this.blocked) {
      this.problem = t('Graph.SaveBlocked');
      return;
    }

    try {
      await this.graphs.save(this.document, this.path);
      this.session.markSaved();
      void this.loadSettings();
      this.problem = '';
    } catch (error) {
      this.problem = bridgeMessage(error, t('Graph.SaveFailed'));
    }
  }

  private async onOpenMacro(): Promise<void> {
    if (this.session.dirty) {
      this.problem = t('Graph.UnsavedSwitchBlocked');
      return;
    }

    try {
      const snapshot = await this.graphs.openMacro(this.path);
      this.session.adopt(snapshot);
      this.loadInspector();
      this.adopt(snapshot.graph);
      this.workbench()?.load?.(snapshot.graph);
      void this.library.loadSubflows();
      this.problem = '';
    } catch (error) {
      this.problem = bridgeMessage(error, t('Graph.OpenFailed'));
    }
  }

  private async onSaveMacro(): Promise<void> {
    if (this.blocked) {
      this.problem = t('Graph.SaveBlocked');
      return;
    }

    try {
      await this.session.saveMacro(this.document);
      void this.loadSettings();
      this.problem = '';
      // A macro that had nowhere to go now has a name; the workbench compares it with the run's.
      this.requestUpdate();
    } catch (error) {
      this.problem = bridgeMessage(error, t('Graph.SaveFailed'));
    }
  }
}

export { bridgeMessage };

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-page': WgGraphPage;
  }
}
