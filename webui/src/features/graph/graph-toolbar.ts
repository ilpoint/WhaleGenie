import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { icon, type IconName } from '../../shared/icons.js';
import { t } from '../../shared/strings/strings.js';
import type { GraphTriggerKindSnapshot } from '../../shared/bridge/generated/types.js';
import { editorBase } from './graph-shell-css.js';
import './trigger-add.js';

/** What a toolbar control asks the page to do; the page owns every one of these. */
export type ToolbarCommand =
  | 'open'
  | 'save'
  | 'open-macro'
  | 'save-macro'
  | 'undo'
  | 'redo'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'duplicate'
  | 'delete'
  | 'run'
  | 'record'
  | 'toggle-inspector';

/**
 * The commands above the canvas. They are the ones a workflow needs — history, the clipboard, the
 * document, running it — and not the ones a step list needed (grouping, lifting, moving up and
 * down). Every control only says what was asked for; the page does the work.
 */
@customElement('wg-graph-toolbar')
export class WgGraphToolbar extends LitElement {
  static styles = [
    editorBase,
    css`
      :host {
        display: block;
        flex: none;
      }
      .toolbar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 2px;
        min-height: 44px;
        padding: var(--spacingVerticalS) var(--spacingHorizontalM);
        border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
        background: var(--colorNeutralBackground1);
      }
      .path {
        display: inline-flex;
        align-items: center;
        gap: var(--spacingHorizontalXS);
        color: var(--colorNeutralForeground2);
        font-size: var(--fontSizeBase200);
      }
      .path input {
        width: 180px;
        min-height: 28px;
      }
      .command {
        min-height: 28px;
        padding: 0 var(--spacingHorizontalS);
        border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
        border-radius: var(--borderRadiusMedium);
        background: var(--colorNeutralBackground3);
        cursor: default;
      }
      .command:hover:not(:disabled) {
        background: var(--colorNeutralBackground1Hover);
      }
      .command:disabled {
        color: var(--colorNeutralForeground3);
        background: var(--colorNeutralBackground1);
        cursor: not-allowed;
      }
      .sep {
        width: 1px;
        height: 18px;
        margin: 0 var(--spacingHorizontalXS);
        background: var(--colorNeutralStroke2);
      }
      .grow {
        flex: 1;
      }
      .problem {
        max-width: 40%;
        overflow: hidden;
        color: var(--colorStatusDangerForeground1);
        font-size: var(--fontSizeBase200);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `,
  ];

  /** The name or path the open commands read: a project workflow, a package or a graph file. */
  @property()
  path = '';

  @property({ type: Boolean })
  canUndo = false;

  @property({ type: Boolean })
  canRedo = false;

  @property({ type: Boolean })
  blocked = false;

  @property({ type: Boolean })
  hasSelection = false;

  @property({ type: Boolean })
  canPaste = false;

  @property({ type: Boolean })
  inspectorVisible = true;

  @property()
  problem = '';

  @property({ attribute: false })
  triggerKinds: readonly GraphTriggerKindSnapshot[] = [];

  render() {
    const inspectorLabel = this.inspectorVisible ? t('Editor.HideInspector') : t('Editor.ShowInspector');
    return html`
      <div class="toolbar" role="toolbar" aria-label=${t('Shell.Editor')}>
        <label class="path">
          ${t('Common.Open')}
          <input type="text" .value=${this.path} @change=${this.onPath} />
        </label>
        ${this.command('open', t('Common.Open'))}
        ${this.command('save', t('Common.Save'), this.blocked)}
        ${this.command('open-macro', t('Graph.OpenMacro'))}
        ${this.command('save-macro', t('Graph.SaveMacro'), this.blocked)}
        <span class="sep"></span>
        ${this.icon('undo', t('Palette.Undo'), !this.canUndo, 'undo')}
        ${this.icon('redo', t('Palette.Redo'), !this.canRedo, 'redo')}
        <span class="sep"></span>
        ${this.icon('copy', t('Palette.Copy'), !this.hasSelection, 'copy')}
        ${this.icon('cut', t('Palette.Cut'), !this.hasSelection, 'cut')}
        ${this.icon('paste', t('Palette.Paste'), !this.canPaste, 'paste')}
        ${this.icon('plus', t('Graph.DuplicateNode'), !this.hasSelection, 'duplicate')}
        ${this.icon('delete', t('Palette.Delete'), !this.hasSelection, 'delete')}
        <span class="sep"></span>
        ${this.command('run', t('Shell.Run'))}
        ${this.command('record', t('Editor.RecordActions'))}
        <wg-trigger-add .kinds=${this.triggerKinds} @trigger-add=${this.onTrigger}></wg-trigger-add>
        <span class="grow"></span>
        <span class="problem">${this.problem}</span>
        <button class="ghost" type="button" title=${inspectorLabel} aria-label=${inspectorLabel}
          @click=${() => this.fire('toggle-inspector')}>
          ${icon(this.inspectorVisible ? 'panel-right-close' : 'panel-right-open')}
        </button>
      </div>
    `;
  }

  private command(command: ToolbarCommand, label: string, disabled = false) {
    return html`
      <button type="button" class="command" data-command=${command} ?disabled=${disabled}
        @click=${() => this.fire(command)}>${label}</button>
    `;
  }

  private icon(name: IconName, label: string, disabled: boolean, command: ToolbarCommand) {
    return html`
      <button class="ghost" type="button" title=${label} aria-label=${label}
        ?disabled=${disabled} @click=${() => this.fire(command)}>${icon(name)}</button>
    `;
  }

  private onPath(event: Event): void {
    this.fire('path-change', (event.target as HTMLInputElement).value);
  }

  private onTrigger(event: CustomEvent<string>): void {
    this.fire('trigger-add', event.detail);
  }

  private fire(command: ToolbarCommand | 'path-change' | 'trigger-add', value = ''): void {
    this.dispatchEvent(new CustomEvent('toolbar-command', {
      detail: { command, value },
      bubbles: true,
      composed: true,
    }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-toolbar': WgGraphToolbar;
  }
}
