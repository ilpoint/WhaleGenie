import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import type {
  GraphVariableSnapshot,
  GraphVariablesSnapshot,
} from '../../shared/bridge/generated/types.js';
import { inspectorBase } from './inspector-css.js';

/**
 * The variable center: the variables the open workflow's nodes read, then the ones the workflow
 * declares itself. It lists and nothing more — no dialog opens from here and nothing is edited.
 */
@customElement('wg-inspector-variables')
export class WgInspectorVariables extends LitElement {
  static styles = [
    inspectorBase,
    css`
      :host {
        display: block;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        padding: var(--spacingVerticalXS) 0;
        border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      }
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: var(--spacingHorizontalXS);
      }
      .name {
        font-weight: 600;
      }
      .raw,
      .type {
        color: var(--colorNeutralForeground3);
        font-size: var(--fontSizeBase200);
      }
      .uses {
        margin: 0;
        color: var(--colorNeutralForeground2);
        font-size: var(--fontSizeBase200);
      }
      .footer {
        margin-top: var(--spacingVerticalS);
      }
    `,
  ];

  /** What the host answered for the open workflow; nothing is drawn until it has. */
  @property({ attribute: false })
  snapshot: GraphVariablesSnapshot | null = null;

  render() {
    const snapshot = this.snapshot;
    if (!snapshot) {
      return nothing;
    }

    return html`
      <p class="hint">${t('Editor.VariableCenterUsedHint')}</p>
      <h3>${t('Variable.Tab.Current')}</h3>
      ${snapshot.used.length > 0
        ? this.list(snapshot.used)
        : html`<p class="empty">${t('Editor.VariablesNoneUsed')}</p>`}
      <h3>${t('Editor.VariablesDeclared')}</h3>
      ${this.list(snapshot.declared)}
      <p class="hint footer">${t('Editor.VariablesReadable').replace('{0}', String(snapshot.readable))}</p>
    `;
  }

  private list(variables: readonly GraphVariableSnapshot[]) {
    if (variables.length === 0) {
      return nothing;
    }

    return html`<ul>${variables.map((variable) => this.row(variable))}</ul>`;
  }

  private row(variable: GraphVariableSnapshot) {
    const readers = variable.uses.map((use) => use.label).join(t('Common.ListSeparator'));
    return html`
      <li class="variable" data-variable=${variable.name}>
        <div class="head">
          <span class="name">${variable.display}</span>
          ${variable.display === variable.name ? nothing : html`<span class="raw">${variable.name}</span>`}
          <span class="type">${variable.type}</span>
          ${this.origin(variable.origin)}
          ${variable.persistent ? html`<span class="badge">${t('VarWall.Persistent')}</span>` : nothing}
        </div>
        ${readers.length > 0 ? html`<p class="uses">${t('VarWall.UsedBy')} ${readers}</p>` : nothing}
        ${variable.description.length > 0 ? html`<p class="hint">${variable.description}</p>` : nothing}
      </li>
    `;
  }

  /** What the workflow itself declared: a parameter it takes or a result it hands back. */
  private origin(origin: string) {
    const kind = origin.toLowerCase();
    if (kind === 'parameter') {
      return html`<span class="badge">${t('VarWall.Parameter')}</span>`;
    }
    if (kind === 'result') {
      return html`<span class="badge">${t('VarWall.Result')}</span>`;
    }
    return nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-inspector-variables': WgInspectorVariables;
  }
}
