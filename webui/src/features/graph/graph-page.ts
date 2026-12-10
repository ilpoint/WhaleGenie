import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { bridgeErrorCode } from '../../shared/errors.js';
import { strings, t } from '../../shared/strings/strings.js';
import { GraphBridge } from './graph-bridge.js';
import { GraphSession } from './graph-session.js';
import { ActionNames } from './graph-actions.js';
import { addNode } from './graph-commands.js';
import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import { validateGraph, type GraphProblem } from './graph-validation.js';
import type { GraphDocument, GraphPathStep } from './graph-model.js';
import type { GraphTriggerKindSnapshot, GraphTriggersSnapshot } from '../../shared/bridge/generated/types.js';
import './graph-workbench-element.js';
import './trigger-add.js';
import { isEditable } from './graph-editable.js';
import './graph-problems-panel.js';

/**
 * The editor tab for a standalone graph file. Opening, saving and the snapshot all go through the
 * thin graph bridge; the canvas and document edits live in `wg-graph-workbench`.
 */
@customElement('wg-graph-page')
export class WgGraphPage extends LitElement {
  private readonly graphs = new GraphBridge((method, params) => bridge.value.call(method, params));

  private readonly session = new GraphSession(this.graphs,
    (method, params) => bridge.value.call(method, params));

  @state()
  private document: GraphDocument = emptyGraph();

  @state()
  private path = 'graph.json';

  @state()
  private problem = '';

  @state()
  private search = '';

  @state()
  private graphKey = 0;

  @state()
  private problems: GraphProblem[] = [];

  @state()
  private names = new ActionNames();

  @state()
  private canUndo = false;

  @state()
  private canRedo = false;

  /** The kinds a new trigger entry may take; empty while this page may not add one. */
  @state()
  private triggerKinds: GraphTriggerKindSnapshot[] = [];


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
    super.disconnectedCallback();
  }

  static styles = css`
    :host {
      display: grid;
      grid-template-rows: 40px auto minmax(0, 1fr);
      height: 100%;
      min-height: 0;
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground1);
      font-family: var(--fontFamilyBase);
    }
    .graph-bar {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      padding: 0 var(--spacingHorizontalM);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      background: color-mix(in srgb, var(--colorNeutralBackground2) 92%, transparent);
    }
    input,
    button,
    label {
      display: inline-flex;
      align-items: center;
      height: 28px;
      padding: 0 var(--spacingHorizontalM);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground3);
      color: var(--colorNeutralForeground1);
      font: inherit;
    }
    input {
      min-width: 180px;
    }
    label {
      gap: var(--spacingHorizontalS);
    }
    button {
      cursor: default;
    }
    button:disabled {
      color: var(--colorNeutralForeground3);
      background: var(--colorNeutralBackground1);
      cursor: not-allowed;
    }
    .problem {
      flex: 1;
      color: var(--colorStatusDangerForeground1);
      font-size: var(--fontSizeBase200);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .graph-body {
      display: grid;
      grid-template-columns: 220px minmax(0, 1fr);
      min-height: 0;
      overflow: hidden;
    }
    .palette {
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalXS);
      min-height: 0;
      padding: var(--spacingVerticalS);
      overflow: auto;
      border-right: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }
    .palette-title {
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
      padding: 0 var(--spacingHorizontalXS);
    }
    .palette .search {
      width: 100%;
      min-width: 0;
      height: 26px;
      position: sticky;
      top: 0;
    }
    .action {
      justify-content: flex-start;
      flex: 0 0 26px;
      width: 100%;
      height: 26px;
      padding: 0 var(--spacingHorizontalS);
      font-size: var(--fontSizeBase200);
      text-align: left;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .canvas {
      min-height: 0;
      overflow: hidden;
    }
  `;

  protected firstUpdated(): void {
    void this.loadSnapshot();
    void this.loadActions();
  }

  render() {
    return html`
      <div class="graph-bar">
        <label>
          ${t('Common.Open')}
          <input type="text" .value=${this.path} @change=${this.onPath} />
        </label>
        <button type="button" @click=${this.onOpen}>${t('Common.Open')}</button>
        <button type="button" ?disabled=${this.blocked} @click=${this.onSave}>${t('Common.Save')}</button>
        <button type="button" @click=${this.onOpenMacro}>${t('Graph.OpenMacro')}</button>
        <button type="button" ?disabled=${this.blocked} @click=${this.onSaveMacro}>${t('Graph.SaveMacro')}</button>
        <button type="button" ?disabled=${!this.canUndo} @click=${this.onUndo}>${t('Graph.Undo')}</button>
        <button type="button" ?disabled=${!this.canRedo} @click=${this.onRedo}>${t('Graph.Redo')}</button>
        <wg-trigger-add .kinds=${this.triggerKinds} @trigger-add=${this.onAddTrigger}></wg-trigger-add>
        <span class="node-count" data-count=${this.document.nodes.length}></span>
        <span class="problem">${this.problem}</span>
      </div>
      <wg-graph-problems .problems=${this.problems} @problem-focus=${this.onProblemFocus}></wg-graph-problems>
      <div class="graph-body">
        <aside class="palette">
          <div class="palette-title">${t('Graph.Actions')}</div>
          <input class="search" type="search" placeholder=${t('Graph.SearchActions')}
            .value=${this.search} @input=${this.onSearch} />
          ${this.actions.map((key) => html`
            <button type="button" class="action" title=${key} @click=${() => this.addAction(key)}>${this.names.nameOf(key)}</button>
          `)}
        </aside>
        <div class="canvas">
          ${keyed(this.graphKey, html`
            <wg-graph-workbench .initial=${this.document} .names=${this.names}
              .macro=${this.session.macroName} @graph-change=${this.onChanged}
              @history-change=${this.onHistory} @graph-notice=${this.onNotice}
              @triggers-change=${this.onTriggersChange}></wg-graph-workbench>
          `)}
        </div>
      </div>
    `;
  }

  private onPath(event: Event): void {
    this.path = (event.target as HTMLInputElement).value;
  }

  private onSearch(event: Event): void {
    this.search = (event.target as HTMLInputElement).value;
  }

  private get actions(): string[] {
    return Object.entries(ACTION_SEMANTICS)
      .filter(([key, action]) => !action.hidden && this.names.matches(key, this.search))
      .map(([key]) => key)
      .sort();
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

  private addAction(type: string): void {
    const workbench = this.renderRoot.querySelector('wg-graph-workbench') as
      (Element & { addNode?: (kind: string, title?: string) => void }) | null;
    if (workbench?.addNode) {
      // A node the author has not named shows the action's name; the file keeps no title for it.
      workbench.addNode(type);
      return;
    }

    let index = this.document.nodes.length + 1;
    while (this.document.nodes.some((node) => node.id === `n${index}`)) {
      index++;
    }

    this.adopt(addNode(this.document, {
      id: `n${index}`,
      type,
      title: '',
      x: 240 + (this.document.nodes.length % 4) * 220,
      y: 80 + Math.floor(this.document.nodes.length / 4) * 120,
      params: {},
      meta: {},
      lists: {},
    }));
    this.graphKey++;
  }

  private onChanged(event: CustomEvent<GraphDocument>): void {
    const detail = event.detail as GraphDocument | null | undefined;
    // The canvas component's own bubbling graph-change has no detail; only the workbench's
    // document event may replace the page document.
    if (detail && Array.isArray(detail.nodes)) {
      this.adopt(detail);
      this.session.push(detail);
    }
  }

  /** A problem the list points at: bring that node into view and open its parameters. */
  /** What the workbench could not do — the value window refusing a field, most of the time. */
  private onNotice(event: CustomEvent<unknown>): void {
    this.problem = event.detail === null ? '' : bridgeMessage(event.detail, t('Graph.ValueFailed'));
  }

  private onProblemFocus(event: CustomEvent<{ nodeId: string; edgeId: string; path?: GraphPathStep[] }>): void {
    const nodeId = event.detail.nodeId;
    if (nodeId.length === 0) {
      return;
    }

    const workbench = this.renderRoot.querySelector('wg-graph-workbench') as
      (Element & { revealNode?: (id: string, path?: GraphPathStep[]) => void }) | null;
    workbench?.revealNode?.(nodeId, event.detail.path ?? []);
  }

  private onHistory(event: CustomEvent<{ canUndo: boolean; canRedo: boolean }>): void {
    this.canUndo = event.detail.canUndo;
    this.canRedo = event.detail.canRedo;
  }

  private onUndo(): void {
    this.workbench()?.undo?.();
  }

  private onRedo(): void {
    this.workbench()?.redo?.();
  }

  /** The workbench could add an entry to this macro: the bar offers the kinds it may take. */
  private onTriggersChange(event: CustomEvent<GraphTriggersSnapshot>): void {
    this.triggerKinds = event.detail.editable ? event.detail.kinds : [];
  }

  private onAddTrigger(event: CustomEvent<string>): void {
    this.workbench()?.addTrigger?.(event.detail);
  }

  private workbench(): (Element & {
    undo?: () => boolean;
    redo?: () => boolean;
    addTrigger?: (kind: string) => void;
  }) | null {
    return this.renderRoot.querySelector('wg-graph-workbench');
  }

  /**
   * Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo and redo the document. The canvas library answers the same
   * keys with its own history, so the event is marked handled before it reaches the document; a text
   * field keeps its own undo and is left alone.
   */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || isEditable(event)) {
      return;
    }

    const key = event.key.toLowerCase();
    const redo = (key === 'z' && event.shiftKey) || key === 'y';
    if (!redo && key !== 'z') {
      return;
    }

    event.preventDefault();
    if (redo) {
      this.onRedo();
    } else {
      this.onUndo();
    }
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
      if (this.document.nodes.length === 0 && this.document.edges.length === 0
        && this.document.entry.length === 0) {
        this.adopt(snapshot.graph);
        this.graphKey++;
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
      this.adopt(snapshot.graph);
      this.graphKey++;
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
      this.adopt(snapshot.graph);
      this.graphKey++;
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
      this.problem = '';
      // A macro that had nowhere to go now has a name; the workbench compares it with the run's.
      this.requestUpdate();
    } catch (error) {
      this.problem = bridgeMessage(error, t('Graph.SaveFailed'));
    }
  }
}

/**
 * A refusal the host worded in its own strings is the honest answer: "the macro has nowhere to
 * go" says more than "saving failed". Only a bridge refusal carries a code and words of its own;
 * anything else — a transport failure, a thrown `Error` — falls back to the page's own key, so the
 * page never shows raw noise it cannot translate.
 */
function bridgeMessage(error: unknown, fallback: string): string {
  if (bridgeErrorCode(error) === null) {
    return fallback;
  }

  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message.length > 0 ? message : fallback;
}

export { bridgeMessage };

function emptyGraph(): GraphDocument {
  return {
    entry: '',
    nodes: [],
    edges: [],
    groups: [],
    viewport: { tx: 0, ty: 0, zoom: 1 },
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-page': WgGraphPage;
  }
}