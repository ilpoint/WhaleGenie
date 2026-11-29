import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { keyboardChord, keyName, modifierName } from '../../shared/input/capture.js';
import { project } from '../../shared/project/store.js';
import { strings, t } from '../../shared/strings/strings.js';
import { StoreController } from '../../shared/lit/store-controller.js';
import '../../shared/input/hotkey-keys.js';
import type { ProjectKeyReplacementState, ProjectState } from '../../shared/bridge/protocol.js';

type CaptureField = 'source' | 'target';

/**
 * 项目级按键替换：规则随宏包走，不进入本机设置。每行只做一件事——捕获一枚原键和一个目标键
 * （目标可以是单键或组合键），然后由运行时的物理键钩子执行。
 */
@customElement('wg-replacements')
export class WgReplacements extends LitElement {
  @state()
  private state: ProjectState | null = null;

  @state()
  private capture: { index: number; field: CaptureField } | null = null;

  @state()
  private pendingModifier: string | null = null;

  @state()
  private error = '';

  static styles = css`
    :host {
      display: block;
      box-sizing: border-box;
      max-width: 900px;
      padding: var(--spacingVerticalL) var(--spacingHorizontalXXL);
      color: var(--colorNeutralForeground1);
    }

    .head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--spacingHorizontalL);
      margin-bottom: var(--spacingVerticalL);
    }

    h1 {
      margin: 0 0 var(--spacingVerticalXS);
      font-size: var(--fontSizeBase500);
      font-weight: var(--fontWeightSemibold);
    }

    .note,
    .hint,
    .empty {
      color: var(--colorNeutralForeground2);
      line-height: 1.5;
    }

    .note {
      margin: 0;
    }

    .hint {
      margin: 0 0 var(--spacingVerticalM);
      font-size: var(--fontSizeBase200);
    }

    .error {
      margin: 0 0 var(--spacingVerticalM);
      color: var(--colorPaletteRedForeground1);
    }

    .list {
      display: grid;
      gap: var(--spacingVerticalXS);
    }

    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 18px minmax(0, 1fr) auto 24px;
      align-items: center;
      gap: var(--spacingHorizontalXS);
      min-width: 0;
      padding: var(--spacingVerticalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground1);
    }

    .key {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      min-width: 0;
      min-height: 32px;
      overflow: hidden;
      padding: 0 var(--spacingHorizontalS);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusSmall);
      background: var(--colorNeutralBackground2);
      color: var(--colorNeutralForeground1);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .key:hover {
      background: var(--colorNeutralBackground2Hover);
    }

    .key:focus-visible {
      outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2);
      outline-offset: -1px;
    }

    .key.active {
      border-color: var(--colorBrandStroke1);
      background: var(--colorBrandBackground2);
      color: var(--colorBrandForeground1);
    }

    .key wg-hotkey-keys {
      min-width: 0;
      overflow: hidden;
    }

    .arrow {
      color: var(--colorNeutralForeground3);
      text-align: center;
    }

    .remove {
      width: 24px;
      height: 24px;
      padding: 0;
      border: none;
      border-radius: var(--borderRadiusSmall);
      background: transparent;
      color: var(--colorNeutralForeground3);
      font: inherit;
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
    }

    .remove:hover {
      background: var(--colorPaletteRedBackground1);
      color: var(--colorPaletteRedForeground1);
    }

    .empty {
      padding: var(--spacingVerticalL) 0;
      text-align: center;
    }
  `;

  protected readonly stringsController = new StoreController(this, strings);

  protected readonly projectController = new StoreController(this, project, (state) => {
    this.state = state;
  });

  render() {
    if (this.state === null) {
      return nothing;
    }

    return html`
      <section class="page">
        <header class="head">
          <div>
            <h1>${t('Replacements.Heading')}</h1>
            <p class="note">${t('Replacements.Note')}</p>
          </div>
          <fluent-button appearance="accent" @click=${this.add}>
            ${t('Replacements.Add')}
          </fluent-button>
        </header>
        <p class="hint">${t('Replacements.HoldNote')}</p>
        ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
        <div class="list">
          ${this.state.keyReplacements.length === 0
            ? html`<p class="empty">${t('Replacements.Empty')}</p>`
            : this.state.keyReplacements.map((row, index) => this.renderRow(row, index))}
        </div>
      </section>
    `;
  }

  private renderRow(row: ProjectKeyReplacementState, index: number) {
    return html`
      <div class="row">
        <button type="button" class="key ${this.active(index, 'source') ? 'active' : ''}"
          data-replacement-source=${index}
          title=${t('Replacements.Source')}
          aria-label=${t('Replacements.Source')}
          @click=${() => void this.begin(index, 'source')}
          @keydown=${(event: KeyboardEvent) => this.sourceKey(event, index)}>
          ${this.value(row.source, index, 'source')}
        </button>
        <span class="arrow">→</span>
        <button type="button" class="key ${this.active(index, 'target') ? 'active' : ''}"
          data-replacement-target=${index}
          title=${t('Replacements.Target')}
          aria-label=${t('Replacements.Target')}
          @click=${() => void this.begin(index, 'target')}
          @keydown=${(event: KeyboardEvent) => this.targetKey(event, index)}
          @keyup=${(event: KeyboardEvent) => this.targetKeyUp(event, index)}>
          ${this.value(row.target, index, 'target')}
        </button>
        <fluent-switch aria-label=${t('Replacements.Target')} ?checked=${row.enabled}
          @change=${(event: Event) =>
            void this.send('project.replacement.enabled',
              { index, enabled: checked(event) })}></fluent-switch>
        <button type="button" class="remove" title=${t('Replacements.Remove')}
          aria-label=${t('Replacements.Remove')}
          @click=${() => void this.send('project.replacement.remove', { index })}>×</button>
      </div>
    `;
  }

  private value(value: string, index: number, field: CaptureField) {
    if (this.active(index, field)) {
      return t('Replacements.Press');
    }

    return value.length > 0
      ? html`<wg-hotkey-keys .display=${value} .size=${'compact'}></wg-hotkey-keys>`
      : t('Replacements.Press');
  }

  private active(index: number, field: CaptureField): boolean {
    return this.capture?.index === index && this.capture.field === field;
  }

  private async begin(index: number, field: CaptureField): Promise<void> {
    this.capture = { index, field };
    this.pendingModifier = null;
    this.error = '';
    this.requestUpdate();
    await this.updateComplete;
    const selector = field === 'source'
      ? `[data-replacement-source="${index}"]`
      : `[data-replacement-target="${index}"]`;
    this.renderRoot.querySelector<HTMLElement>(selector)?.focus();
  }

  private sourceKey(event: KeyboardEvent, index: number): void {
    if (!this.active(index, 'source')) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
      return;
    }

    const binding = keyName(event);
    if (!binding) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.commit(index, 'source', binding);
  }

  private targetKey(event: KeyboardEvent, index: number): void {
    if (!this.active(index, 'target')) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
      return;
    }

    const modifier = modifierName(event);
    if (modifier) {
      this.pendingModifier = modifier;
      event.preventDefault();
      return;
    }

    this.pendingModifier = null;
    const binding = keyboardChord(event);
    if (!binding) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void this.commit(index, 'target', binding);
  }

  private targetKeyUp(event: KeyboardEvent, index: number): void {
    if (!this.active(index, 'target') || this.pendingModifier === null
      || modifierName(event) !== this.pendingModifier) {
      return;
    }

    const binding = this.pendingModifier;
    this.pendingModifier = null;
    void this.commit(index, 'target', binding);
  }

  private cancel(): void {
    this.capture = null;
    this.pendingModifier = null;
  }

  private async commit(index: number, field: CaptureField, binding: string): Promise<void> {
    this.cancel();
    await this.send('project.replacement.update', { index, [field]: binding });
  }

  private async add(): Promise<void> {
    const next = await this.send('project.replacement.add');
    if (next) {
      await this.begin(next.keyReplacements.length - 1, 'source');
    }
  }

  private async send(method: 'project.replacement.add' | 'project.replacement.remove'
    | 'project.replacement.update' | 'project.replacement.enabled',
    params: Record<string, unknown> = {}): Promise<ProjectState | null> {
    try {
      const next = await bridge.value.call<ProjectState>(method, params);
      project.load(next);
      this.state = next;
      this.error = '';
      return next;
    } catch (error) {
      this.error = String(error);
      return null;
    }
  }
}

function checked(event: Event): boolean {
  return (event.target as HTMLElement & { checked?: unknown }).checked === true;
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-replacements': WgReplacements;
  }
}