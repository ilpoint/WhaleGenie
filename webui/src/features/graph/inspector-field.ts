import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import type { EditorValuePartSnapshot, GraphSettingCommand } from '../../shared/bridge/generated/types.js';
import { inspectorBase } from './inspector-css.js';

/**
 * One line of a settings form: its label, the field and the lines read with it. Leaving the field
 * or pressing Enter sends `field-commit` with what it now holds, and only when that differs from
 * the value the host last answered. A refusal puts the answered value back, never what was typed.
 */
@customElement('wg-setting-text')
export class WgSettingText extends LitElement {
  static styles = [
    inspectorBase,
    css`
      :host {
        display: block;
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .label {
        color: var(--colorNeutralForeground2);
        font-size: var(--fontSizeBase200);
      }
      input {
        width: 100%;
        min-width: 96px;
      }
    `,
  ];

  @property()
  label = '';

  @property()
  hint = '';

  /** What the host said is wrong with the value, or empty. */
  @property()
  problem = '';

  @property()
  placeholder = '';

  /** The value the host last answered. */
  @property()
  value = '';

  /** A number field keeps what it sends between `min` and `max`. */
  @property({ type: Boolean })
  numeric = false;

  @property({ type: Number })
  min = 0;

  @property({ type: Number })
  max = 0;

  @property({ type: Number })
  step = 1;

  @property({ type: Boolean })
  disabled = false;

  /** Whether the field draws its label; a table cell is too narrow and names it for the reader. */
  @property({ type: Boolean })
  bare = false;

  /** How many commands the host refused; each one puts the answered value back. */
  @property({ type: Number })
  resets = 0;

  /** What was sent and not yet answered, so Enter and the change that follows it send once. */
  private sent: string | null = null;

  render() {
    return html`
      <label class="field">
        ${this.bare ? nothing : html`<span class="label">${this.label}</span>`}
        <input type=${this.numeric ? 'number' : 'text'} aria-label=${this.label} .value=${this.value}
          placeholder=${this.placeholder} min=${this.min} max=${this.max} step=${this.step}
          ?disabled=${this.disabled} @change=${this.onChange} @keydown=${this.onKey} />
      </label>
      ${this.hint.length > 0 ? html`<p class="hint">${this.hint}</p>` : nothing}
      ${this.problem.length > 0 ? html`<p class="problem">${this.problem}</p>` : nothing}
    `;
  }

  protected updated(changed: PropertyValues): void {
    if (changed.has('value') || changed.has('resets')) {
      this.sent = null;
      const input = this.renderRoot.querySelector('input');
      if (input) {
        input.value = this.value;
      }
    }
  }

  private readonly onChange = (event: Event): void => {
    this.commit(event.target as HTMLInputElement);
  };

  /** Enter sends what the field holds without taking the focus away from it. */
  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter') {
      return;
    }

    event.preventDefault();
    this.commit(event.target as HTMLInputElement);
  };

  private commit(input: HTMLInputElement): void {
    const next = this.numeric ? bounded(input.value, this.min, this.max) : input.value;
    if (next === null || next === this.value) {
      // Nothing to say: the field shows what the host answered.
      input.value = this.value;
      return;
    }
    if (next === this.sent) {
      // Already on its way; what the host answers decides what the field shows.
      return;
    }

    this.sent = next;
    this.dispatchEvent(new CustomEvent<string>('field-commit', { detail: next, bubbles: true, composed: true }));
  }
}

/** The number a field holds as text, kept inside its range; null when it holds no number. */
function bounded(raw: string, min: number, max: number): string | null {
  const parsed = raw.trim().length === 0 ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) ? String(Math.min(max, Math.max(min, parsed))) : null;
}

/** What a plain control now holds, or null when the host was already told the same. */
export function changedValue(control: HTMLInputElement | HTMLSelectElement): string | null {
  const next = control instanceof HTMLInputElement && control.type === 'checkbox'
    ? String(control.checked)
    : control.value;
  return next === control.dataset['answered'] ? null : next;
}

/** Puts the plain controls of a form back to what the host last answered, after a refusal. */
export function resetControls(root: ParentNode): void {
  for (const control of root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-answered]')) {
    const answered = control.dataset['answered'] ?? '';
    if (control instanceof HTMLInputElement && control.type === 'checkbox') {
      control.checked = answered === 'true';
    } else {
      control.value = answered;
    }
  }
}

/** The kinds a parameter, a result or a record field may take, as the host names them. */
export const DECLARATION_TYPES: readonly string[] = ['Text', 'Number', 'Flag', 'Date', 'List', 'Record', 'Image'];

/** The word for a kind in the current language; a kind the table has no word for shows as it is. */
export function typeLabel(type: string): string {
  const key = `MacroInterface.Type.${type}`;
  const word = t(key);
  return word === key ? type : word;
}

/** One command with everything the page has nothing to say about left at its empty value. */
function build(kind: string, patch: Partial<GraphSettingCommand>): GraphSettingCommand {
  return {
    kind,
    field: null,
    value: null,
    flag: null,
    number: null,
    family: null,
    action: null,
    index: -1,
    fieldIndex: -1,
    offset: 0,
    parts: null,
    ...patch,
  };
}

/** A text the workflow's own settings take: its name, description, group or toggle key. */
export const textSetting = (field: string, value: string): GraphSettingCommand => build('field', { field, value });

/** A switch: whether the workflow follows the program's input limit. */
export const flagSetting = (field: string, flag: boolean): GraphSettingCommand => build('field', { field, flag });

/** A number: the workflow's own input limit or its playback speed. */
export const numberSetting = (field: string, number: number): GraphSettingCommand => build('field', { field, number });

/** One change to the parameters or the results the workflow declares. */
export const declaration = (
  family: 'parameter' | 'result',
  action: string,
  patch: Partial<GraphSettingCommand> = {},
): GraphSettingCommand => build('declaration', { family, action, ...patch });

/** A default written as plain text is one text part. */
export const plainParts = (text: string): EditorValuePartSnapshot[] => [{ kind: 'text', text, name: '' }];
