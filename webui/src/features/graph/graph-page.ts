import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { t } from '../../shared/strings/strings.js';
import { GraphBridge } from './graph-bridge.js';
import type { GraphDocument } from './graph-model.js';
import './graph-workbench.js';

/**
 * The editor tab for a standalone graph file. Opening, saving and the snapshot all go through the
 * thin graph bridge; the canvas and document edits live in `wg-graph-workbench`.
 */
@customElement('wg-graph-page')
export class WgGraphPage extends LitElement {
  private readonly graphs = new GraphBridge((method, params) => bridge.value.call(method, params));

  @state()
  private document: GraphDocument = emptyGraph();

  @state()
  private path = 'graph.json';

  @state()
  private problem = '';

  static styles = css`
    :host {
      display: grid;
      grid-template-rows: 40px minmax(0, 1fr);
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
    .problem {
      flex: 1;
      color: var(--colorStatusDangerForeground1);
      font-size: var(--fontSizeBase200);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .canvas {
      min-height: 0;
    }
  `;

  protected firstUpdated(): void {
    void this.loadSnapshot();
  }

  render() {
    return html`
      <div class="graph-bar">
        <label>
          ${t('Common.Open')}
          <input type="text" .value=${this.path} @change=${this.onPath} />
        </label>
        <button type="button" @click=${this.onOpen}>${t('Common.Open')}</button>
        <button type="button" @click=${this.onSave}>${t('Common.Save')}</button>
        <button type="button" @click=${this.onOpenMacro}>${t('Graph.OpenMacro')}</button>
        <button type="button" @click=${this.onSaveMacro}>${t('Graph.SaveMacro')}</button>
        <span class="problem">${this.problem}</span>
      </div>
      <div class="canvas">
        ${keyed(this.document, html`
          <wg-graph-workbench .initial=${this.document} @graph-change=${this.onChanged}></wg-graph-workbench>
        `)}
      </div>
    `;
  }

  private onPath(event: Event): void {
    this.path = (event.target as HTMLInputElement).value;
  }

  private onChanged(event: CustomEvent<GraphDocument>): void {
    this.document = event.detail;
  }

  private async loadSnapshot(): Promise<void> {
    try {
      const snapshot = await this.graphs.snapshot();
      this.document = snapshot.graph;
      this.problem = '';
    } catch {
      // The host may not have a graph yet; an empty canvas is the honest first frame.
    }
  }

  private async onOpen(): Promise<void> {
    try {
      const snapshot = await this.graphs.open(this.path);
      this.document = snapshot.graph;
      this.problem = '';
    } catch {
      this.problem = t('Graph.OpenFailed');
    }
  }

  private async onSave(): Promise<void> {
    try {
      await this.graphs.save(this.document, this.path);
      this.problem = '';
    } catch {
      this.problem = t('Graph.SaveFailed');
    }
  }

  private async onOpenMacro(): Promise<void> {
    try {
      const snapshot = await this.graphs.openMacro(this.path);
      this.document = snapshot.graph;
      this.problem = '';
    } catch {
      this.problem = t('Graph.OpenFailed');
    }
  }

  private async onSaveMacro(): Promise<void> {
    try {
      await this.graphs.saveMacro(this.document, this.path);
      this.problem = '';
    } catch {
      this.problem = t('Graph.SaveFailed');
    }
  }
}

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