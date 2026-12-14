import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import type { GraphTriggerKindSnapshot } from '../../shared/bridge/generated/types.js';

/**
 * The bar's control for a new trigger entry: the kinds the open macro may take and the button that
 * adds one. It offers nothing while the page may not add an entry, which is the case for a loose
 * graph file and for a macro that is not the project's.
 */
@customElement('wg-trigger-add')
export class TriggerAdd extends LitElement {
  @property({ attribute: false })
  kinds: readonly GraphTriggerKindSnapshot[] = [];

  @state()
  private kind = 'Key';

  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
    }
    select,
    button {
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
    button {
      cursor: default;
    }
    select:disabled,
    button:disabled {
      color: var(--colorNeutralForeground3);
      background: var(--colorNeutralBackground1);
      cursor: not-allowed;
    }
  `;

  protected willUpdate(changed: Map<string, unknown>): void {
    // The kinds arrived or changed and the chosen one is not among them: take the first there is.
    if (changed.has('kinds') && !this.kinds.some((kind) => kind.value === this.kind)) {
      this.kind = this.kinds[0]?.value ?? 'Key';
    }
  }

  render() {
    const disabled = this.kinds.length === 0;
    return html`
      <select aria-label=${t('Editor.AddTrigger')} ?disabled=${disabled} @change=${this.onKind}>
        ${this.kinds.map((kind) => html`
          <option value=${kind.value} ?selected=${kind.value === this.kind}>${kind.label}</option>
        `)}
      </select>
      <button type="button" ?disabled=${disabled} @click=${this.add}>${t('Editor.AddTrigger')}</button>
    `;
  }

  private onKind(event: Event): void {
    this.kind = (event.target as HTMLSelectElement).value;
  }

  private add(): void {
    this.dispatchEvent(new CustomEvent<string>('trigger-add', {
      detail: this.kind,
      bubbles: true,
      composed: true,
    }));
  }
}
