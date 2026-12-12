import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../../shared/strings/strings.js';
import { StoreController } from '../../../shared/lit/store-controller.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import { ACTION_SEMANTICS } from '../action-semantics.generated.js';
import { hasDefaultPin, takesAReturn } from '../graph-pins.js';
import { popup as editor } from './popup-store.js';
import type { EditorActionRow, PopupFeed } from './popup-types.js';

/** One parameter of this page that could take a return value, and what the draft says about it. */
interface SourceLine {
  name: string;
  label: string;
  /** Whether an input pin is on: the action gives it, the node turned it on, or a link feeds it. */
  pinned: boolean;
  /** A pin the draft does not decide: the action gives it, or a link holds it. */
  fixed: boolean;
  options: PopupFeed[];
  /** The index of the chosen option, or empty for a value typed here. */
  value: string;
}

/**
 * Where the values of this node come from. Every parameter of the page some result of the
 * catalogue could feed is listed with its input pin and, when the pin is on, the choice between
 * typing a value here and taking a named result of a node that runs before this one.
 */
@customElement('wg-action-sources')
export class WgActionSources extends LitElement {
  @property({ attribute: false })
  public rows: readonly EditorActionRow[] = [];

  static styles = [editorBase, css`
    :host { display: grid; }
    .source-line { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 2fr); gap: var(--spacingHorizontalS); align-items: center; }
    .source-line .name { color: var(--colorNeutralForeground1); font-size: var(--fontSizeBase200); }
    .source-line .pin { display: flex; align-items: center; gap: var(--spacingHorizontalXS); color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); }
    .source-line select { min-width: 0; }
  `];

  /** The draft's links, pins and choices live in the popup's state; this redraws when they change. */
  protected readonly editorController = new StoreController<void>(this, editor);

  render(): TemplateResult | typeof nothing {
    const lines = this.lines();
    if (lines.length === 0) {
      return nothing;
    }

    return html`
      <section class="sections surface-card">
        <h3>${t('Graph.Popup.SourceTitle')}</h3>
        <p class="note">${t('Graph.Popup.SourceHint')}</p>
        ${lines.map((line) => html`
          <div class="source-line" data-parameter=${line.name}>
            <span class="name">${line.label}</span>
            <label class="pin">
              <input type="checkbox" .checked=${line.pinned} ?disabled=${line.fixed}
                @change=${(event: Event) => editor.action.setPin(line.name,
                  (event.target as HTMLInputElement).checked)} />
              <span>${t('Graph.Popup.Pin')}</span>
            </label>
            <select aria-label=${line.label} ?disabled=${!line.pinned}
              @change=${(event: Event) => this.choose(line, (event.target as HTMLSelectElement).value)}>
              <option value="" ?selected=${line.value === ''}>${t('Graph.Popup.SourceManual')}</option>
              ${line.options.map((option, index) => html`
                <option value=${String(index)} ?selected=${String(index) === line.value}>${this.words(option)}</option>
              `)}
            </select>
          </div>`)}
      </section>
    `;
  }

  private lines(): SourceLine[] {
    const state = editor.get();
    const action = ACTION_SEMANTICS[state.actionForm?.actionKey ?? ''];
    if (!action) {
      return [];
    }

    const labels = new Map(this.rows.flatMap((row) => row.cells.map((cell) => [cell.name, cell.label] as const)));
    const lines: SourceLine[] = [];
    for (const parameter of action.parameters) {
      const label = labels.get(parameter.name);
      if (!label || !takesAReturn(parameter)) {
        continue;
      }

      const feed = state.feeds.find((item) => item.param === parameter.name);
      const options = [...(state.sources[parameter.name] ?? [])];
      // A link the document has that the choices do not offer is still the value's source.
      if (feed && !options.some((option) =>
        option.from.node === feed.from.node && option.from.port === feed.from.port)) {
        options.push(feed);
      }

      const byDefault = hasDefaultPin(parameter);
      lines.push({
        name: parameter.name,
        label,
        pinned: byDefault || state.pins.includes(parameter.name) || feed !== undefined,
        fixed: byDefault || feed !== undefined,
        options,
        value: feed ? String(options.indexOf(feed)) : '',
      });
    }

    return lines;
  }

  private choose(line: SourceLine, value: string): void {
    editor.action.setSource(line.name, value === '' ? null : line.options[Number(value)] ?? null);
  }

  private words(feed: PopupFeed): string {
    return t('Graph.Popup.FedFrom')
      .replace('{0}', feed.source)
      .replace('{1}', feed.from.port.replace(/^result:/, ''));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-action-sources': WgActionSources;
  }
}
