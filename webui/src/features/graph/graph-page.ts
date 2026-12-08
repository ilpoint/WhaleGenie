import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { t } from '../../shared/strings/strings.js';
import { parseGraph, serializeGraph, type GraphDocument } from './graph-model.js';
import './graph-workbench.js';

/**
 * The editor tab for a standalone graph file. The page owns only the file choice and download;
 * the canvas and document edits live in `wg-graph-workbench`.
 */
@customElement('wg-graph-page')
export class WgGraphPage extends LitElement {
  @state()
  private document: GraphDocument = emptyGraph();

  @state()
  private fileName = 'graph.json';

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
    .bar {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      padding: 0 var(--spacingHorizontalM);
      border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      background: var(--colorNeutralBackground2);
    }
    input[type='file'] {
      display: none;
    }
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
      cursor: default;
    }
    .name {
      flex: 1;
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .canvas {
      min-height: 0;
    }
  `;

  render() {
    return html`
      <div class="bar">
        <label>
          ${t('Common.Open')}
          <input type="file" accept=".json,application/json" @change=${this.onOpen} />
        </label>
        <button type="button" @click=${this.onSave}>${t('Common.Save')}</button>
        <span class="name">${this.fileName}</span>
      </div>
      <div class="canvas">
        ${keyed(this.document, html`
          <wg-graph-workbench .initial=${this.document} @graph-change=${this.onChanged}></wg-graph-workbench>
        `)}
      </div>
    `;
  }

  private onChanged(event: CustomEvent<GraphDocument>): void {
    this.document = event.detail;
  }

  private async onOpen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    this.document = parseGraph(JSON.parse(await file.text()) as unknown);
    this.fileName = file.name;
    input.value = '';
  }

  private onSave(): void {
    const blob = new Blob([JSON.stringify(serializeGraph(this.document), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = this.fileName;
    link.click();
    URL.revokeObjectURL(url);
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
