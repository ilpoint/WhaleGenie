/* eslint-disable max-lines -- the action form and its floating Inspector shell share one draft surface. */
import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { t } from '../../../shared/strings/strings.js';
import { popup as editor } from './popup-store.js';
import { StoreController } from '../../../shared/lit/store-controller.js';
import { WindowEventController } from '../../../shared/lit/window-event-controller.js';
import { PointerDrag } from '../../../shared/input/pointer-drag.js';
import type { EditorActionField, EditorActionRow, EditorCallArgument, GraphNodeFormResult } from './popup-types.js';
import { ACTION_SEMANTICS } from '../action-semantics.generated.js';
import { editorBase } from '../../../shared/styles/editor-base.js';
import { renderActionDialogHeader } from './action-dialog-header.js';
import './action-trial-look.js';
import './action-page.js';
import './action-sources.js';
import './value-field.js';
import './action-exec.js';
import './action-other.js';
import './action-returns.js';
import './action-global.js';
import './action-rows.js';
import './inspector-picker-strip.js';
import '../../../shared/hints/info-hint.js';

/** The action form is a window in the page: keep the last width for the rest of the session. */
const DEFAULT_FORM_WIDTH = 720;
const MIN_FORM_WIDTH = 600;
const MAX_FORM_WIDTH = 1100;
let rememberedFormWidth = DEFAULT_FORM_WIDTH;

/** The action form: a draft step, edited page by page, committed only on confirm. */
@customElement('wg-action-editor')
export class WgActionEditor extends LitElement {
  static styles = [editorBase, css`
    :host { position: fixed; right: 24px; bottom: 24px; z-index: 50; display: none; width: 430px; height: 560px; max-height: calc(100vh - 48px); padding: 0; background: transparent; box-sizing: border-box; }
    .dialog { position: relative; display: flex; flex-direction: column; width: min(var(--form-width, 430px), 100%); height: 100%; max-height: 100%; min-height: 0; overflow: hidden; background: var(--colorNeutralBackground1); border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusLarge); box-shadow: var(--shadow64); }
    .grip { position: absolute; z-index: 2; top: 8px; bottom: 8px; width: 6px; touch-action: none; cursor: ew-resize; }
    .grip.left { left: 0; }
    .grip.right { right: 0; }
    .grip:hover { background: var(--editor-brand-soft); }
    header { display: flex; align-items: center; gap: var(--spacingHorizontalM); flex: none; padding: var(--spacingVerticalM) var(--spacingHorizontalL); border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2); background: var(--colorNeutralBackground2); cursor: grab; touch-action: none; user-select: none; }
    header:active { cursor: grabbing; }
    header .drag-grip { display: inline-grid; place-items: center; color: var(--colorNeutralForeground3); }
    header .drag-grip svg { width: 14px; height: 14px; }
    header .action-mark { display: grid; place-items: center; width: 36px; height: 36px; flex: none; border: var(--strokeWidthThin) solid var(--editor-brand-line); border-radius: var(--borderRadiusMedium); background: var(--editor-brand-soft); color: var(--editor-brand-ink); }
    header .action-mark svg { width: 18px; height: 18px; }
    header .heading { display: grid; gap: 1px; min-width: 0; }
    header .eyebrow { color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); line-height: 1.3; }
    header .title-row { display: flex; align-items: center; gap: var(--spacingHorizontalXS); min-width: 0; }
    header h2 { margin: 0; overflow: hidden; color: var(--colorNeutralForeground1); font-size: var(--fontSizeBase500); font-weight: var(--fontWeightSemibold); line-height: 1.25; text-overflow: ellipsis; white-space: nowrap; }
    header .close { margin-left: auto; }
    .tabs { display: flex; flex: none; gap: 4px; padding: var(--spacingVerticalS) var(--spacingHorizontalL); border-bottom: var(--strokeWidthThin) solid var(--colorNeutralStroke2); background: var(--colorNeutralBackground1); }
    .tabs button { min-width: 0; height: 30px; padding: 0 var(--spacingHorizontalS); border: var(--strokeWidthThin) solid transparent; border-radius: var(--borderRadiusMedium); background: transparent; color: var(--colorNeutralForeground2); font: inherit; font-size: var(--fontSizeBase200); cursor: pointer; }
    .tabs button[aria-selected='true'] { border-color: var(--colorNeutralStroke2); background: var(--colorNeutralBackground2); color: var(--colorNeutralForeground1); font-weight: var(--fontWeightSemibold); }
    .tabs button:focus-visible { outline: var(--strokeWidthThicker) solid var(--colorStrokeFocus2); outline-offset: 1px; }
    .body { flex: 1; min-height: 0; overflow: auto; padding: var(--spacingVerticalL) var(--spacingHorizontalL); display: grid; gap: var(--spacingVerticalM); align-content: start; }
    .sections { display: grid; gap: var(--spacingVerticalS); }
    .sections h3 { display: flex; align-items: center; gap: var(--spacingHorizontalXS); margin: 0; color: var(--colorNeutralForeground1); font-size: var(--fontSizeBase300); font-weight: var(--fontWeightSemibold); }
    .banner { margin: 0; padding: var(--spacingVerticalS) var(--spacingHorizontalM); border-radius: var(--borderRadiusMedium); font-size: var(--fontSizeBase200); white-space: pre-wrap; }
    .banner.problem { color: var(--colorStatusDangerForeground1); background: var(--colorStatusDangerBackground1); border: var(--strokeWidthThin) solid var(--colorStatusDangerBorder1); }
    .block { display: grid; gap: 3px; }
    .block > span { color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); }
    .note { margin: 0; color: var(--colorNeutralForeground3); font-size: var(--fontSizeBase100); }
    .summary { padding: var(--spacingVerticalS) var(--spacingHorizontalS); border: var(--strokeWidthThin) solid var(--colorNeutralStroke2); border-radius: var(--borderRadiusMedium); background: var(--colorNeutralBackground2); color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); }
    .call { display: grid; gap: 3px; }
    .call-line { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) 80px; gap: var(--spacingHorizontalS); align-items: center; }
    .call-line .name { display: flex; align-items: center; gap: var(--spacingHorizontalXS); color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); }
    .call-line input[type='text'] { min-width: 0; }
    h3 { margin: 0 0 var(--spacingVerticalXS); color: var(--colorNeutralForeground2); font-size: var(--fontSizeBase200); font-weight: var(--fontWeightSemibold); }
    footer { flex: none; display: flex; align-items: center; gap: var(--spacingHorizontalXS); padding: var(--spacingVerticalS) var(--spacingHorizontalL); border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2); background: var(--colorNeutralBackground2); }
    footer .note { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    footer .problem { color: var(--colorStatusDangerForeground1); }
    footer .notice { color: var(--colorStatusSuccessForeground1); }
    footer fluent-button { min-width: 0; }
    .overlay { position: fixed; inset: 0; z-index: 70; display: grid; place-items: center; padding: 20px; background: var(--shell-scrim); }
    .card { width: min(880px, 100%); max-height: 88vh; display: flex; flex-direction: column; gap: var(--spacingVerticalS); padding: var(--spacingVerticalL); background: var(--colorNeutralBackground1); border: var(--strokeWidthThin) solid var(--colorNeutralStroke1); border-radius: var(--borderRadiusLarge); box-shadow: var(--shadow64); }
    .card h3 { margin: 0; font-size: var(--fontSizeBase400); }
    .card p { margin: 0; color: var(--colorNeutralForeground2); white-space: pre-line; }
    .actions { display: flex; justify-content: flex-end; gap: var(--spacingHorizontalS); }
  `];

  @state()
  private trialAsk: { title: string; question: string } | null = null;

  @state()
  private inspectorTab: 'common' | 'all' | 'run' | 'returns' | 'problem' = 'common';

  @state()
  private dialogWidth = rememberedFormWidth;

  @state()
  private dialogX = 0;

  @state()
  private dialogY = 0;

  private resizeStart: { edge: 'left' | 'right'; x: number; width: number } | null = null;

  private readonly drag = new PointerDrag((x, y) => {
    this.dialogX = x;
    this.dialogY = y;
  });

  protected readonly editorController = new StoreController<void>(this, editor);

  protected readonly keydownController = new WindowEventController(this, 'keydown', (event) => {
    this.onKeydown(event);
  });

  protected readonly pointerController = new WindowEventController(this, 'pointerdown', (event) => {
    if (editor.get().actionForm && !event.composedPath().includes(this)) {
      void this.cancel();
    }
  });

  private async run(): Promise<void> {
    const reply = await editor.action.runAction();
    if (reply?.needsConfirm && reply.question) {
      this.trialAsk = { title: reply.title ?? '', question: reply.question };
    }
  }

  private async confirmTrial(): Promise<void> {
    this.trialAsk = null;
    await editor.action.runAction(true);
  }

  /** Confirms the draft; the page hears `popup-confirm` and writes the node patch back. */
  private async confirm(): Promise<void> {
    const result = await editor.action.confirmAction();
    if (result) {
      this.dispatchEvent(new CustomEvent<GraphNodeFormResult>('popup-confirm', {
        detail: result,
        bubbles: true,
        composed: true,
      }));
    }
  }

  /** Writes the current field changes back without closing the floating editor. */
  private async autoSave(): Promise<void> {
    const result = await editor.action.saveActionDraft();
    if (result) {
      this.dispatchEvent(new CustomEvent<GraphNodeFormResult>('popup-save', {
        detail: result,
        bubbles: true,
        composed: true,
      }));
    }
  }

  /** Drops the draft; the page hears `popup-cancel`. */
  private async cancel(): Promise<void> {
    await editor.action.cancelAction();
    this.dispatchEvent(new CustomEvent('popup-cancel', { bubbles: true, composed: true }));
  }

  private renderTrialAsk(): TemplateResult {
    return html`
      <div class="overlay">
        <div class="card" role="alertdialog" aria-modal="true">
          <h3>${this.trialAsk?.title}</h3>
          <p>${this.trialAsk?.question}</p>
          <div class="actions">
            <fluent-button appearance="subtle"
              @click=${() => { this.trialAsk = null; }}>${t('Common.Cancel')}</fluent-button>
            <fluent-button appearance="accent"
              @click=${() => void this.confirmTrial()}>${t('Common.Ok')}</fluent-button>
          </div>
        </div>
      </div>
    `;
  }

  private renderTrialResult(): TemplateResult | typeof nothing {
    const trial = editor.get().trial;
    if (!trial) {
      return nothing;
    }

    return html`
      <div class="overlay">
        <div class="card" role="dialog" aria-modal="true">
          <h3>${trial.success ? t('Add.RanStep').replace('{0}', editor.get().actionForm?.name ?? '')
            : t('Run.Failed')}</h3>
          ${trial.image ? html`<wg-trial-look .trial=${trial}></wg-trial-look>` : nothing}
          <p>${trial.detail}</p>
          <div class="actions">
            <fluent-button appearance="accent"
              @click=${() => editor.action.closeTrial()}>${t('Common.Close')}</fluent-button>
          </div>
        </div>
      </div>
    `;
  }

  private onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && editor.get().actionForm) {
      event.preventDefault();
      void this.cancel();
    }
  };

  private onGripPointerDown(event: PointerEvent, edge: 'left' | 'right'): void {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.resizeStart = { edge, x: event.clientX, width: this.dialogWidth };
  }

  private onGripPointerMove = (event: PointerEvent): void => {
    const start = this.resizeStart;
    if (start === null) {
      return;
    }

    const delta = event.clientX - start.x;
    this.applyDialogWidth(start.edge === 'right'
      ? start.width + delta
      : start.width - delta);
  };

  private onGripPointerUp = (event: PointerEvent): void => {
    if (this.resizeStart === null) {
      return;
    }

    const grip = event.currentTarget as HTMLElement;
    if (grip.hasPointerCapture(event.pointerId)) {
      grip.releasePointerCapture(event.pointerId);
    }

    this.resizeStart = null;
  };

  private applyDialogWidth(width: number): void {
    const available = window.innerWidth - 32;
    this.dialogWidth = Math.round(Math.max(MIN_FORM_WIDTH,
      Math.min(MAX_FORM_WIDTH, available, width)));
    rememberedFormWidth = this.dialogWidth;
  }

  render() {
    const state = editor.get();
    const form = state.actionForm;
    this.style.display = form ? 'grid' : 'none';
    if (!form) {
      return nothing;
    }

    return html`
      <div class="dialog" role="dialog" aria-modal="true" aria-label=${form.name}
        style=${'--form-width:' + this.dialogWidth + 'px;left:' + this.dialogX
          + 'px;top:' + this.dialogY + 'px'}
        @change=${() => void this.autoSave()}>
        ${renderActionDialogHeader(form, this.drag, this.dialogX, this.dialogY)}
        <div class="tabs" role="tablist">
          ${this.tabButton('common', t('Add.Inspector.Common'))}
          ${this.tabButton('all', t('Add.Inspector.All'))}
          ${this.tabButton('run', t('Add.Inspector.Run'))}
          ${this.tabButton('returns', t('Add.Page.Returns'))}
          ${this.tabButton('problem', t('Add.Inspector.Problems'))}
        </div>
        <div class="body">
          ${state.actionError
            ? html`<p class="banner problem" role="alert">${state.actionError}</p>`
            : nothing}
          ${this.renderInspectorPage(form)}
        </div>
        <footer>
          <span class="note notice">${t('Add.Inspector.Saved')}</span>
          <span class=${form.validationMessage
            ? 'note problem'
            : form.notice ? (form.noticeIsWarning ? 'note problem' : 'note notice') : 'note'}
            title=${form.validationMessage || form.notice}>
            ${form.validationMessage || form.notice || ''}
          </span>
          ${form.canRun
            ? html`<fluent-button appearance="subtle"
                @click=${() => void this.run()}>${form.runLabel || t('Add.RunStep')}</fluent-button>`
            : nothing}
          <fluent-button appearance="subtle"
            @click=${() => void this.confirm()}>${t('Common.Close')}</fluent-button>
        </footer>
        <div class="grip left" aria-hidden="true"
          @pointerdown=${(event: PointerEvent) => this.onGripPointerDown(event, 'left')}
          @pointermove=${this.onGripPointerMove}
          @pointerup=${this.onGripPointerUp}
          @pointercancel=${this.onGripPointerUp}
          @dblclick=${() => this.applyDialogWidth(DEFAULT_FORM_WIDTH)}></div>
        <div class="grip right" aria-hidden="true"
          @pointerdown=${(event: PointerEvent) => this.onGripPointerDown(event, 'right')}
          @pointermove=${this.onGripPointerMove}
          @pointerup=${this.onGripPointerUp}
          @pointercancel=${this.onGripPointerUp}
          @dblclick=${() => this.applyDialogWidth(DEFAULT_FORM_WIDTH)}></div>
      </div>
      ${this.trialAsk ? this.renderTrialAsk() : nothing}
      ${this.renderTrialResult()}
    `;
  }

  private tabButton(tab: 'common' | 'all' | 'run' | 'returns' | 'problem', label: string) {
    return html`
      <button type="button" role="tab"
        aria-selected=${this.inspectorTab === tab ? 'true' : 'false'}
        title=${label}
        @click=${() => { this.inspectorTab = tab; }}>${label}</button>
    `;
  }

  /** The five fixed Inspector pages: common, every parameter, run, returns, problems. */
  private renderInspectorPage(form: NonNullable<ReturnType<typeof editor.get>['actionForm']>) {
    if (this.inspectorTab === 'run') {
      return html`
        <wg-action-exec .form=${form}></wg-action-exec>
        <wg-action-other .form=${form}></wg-action-other>
      `;
    }

    if (this.inspectorTab === 'returns') {
      return html`<wg-action-returns .rows=${form.returns}></wg-action-returns>`;
    }

    if (this.inspectorTab === 'problem') {
      const message = form.validationMessage || form.notice;
      return html`
        ${message
          ? html`<p class=${form.validationIsProblem || form.noticeIsWarning ? 'banner problem' : 'note'}>${message}</p>`
          : html`<p class="note">${t('Add.Inspector.NoProblems')}</p>`}
      `;
    }

    const rows = this.inspectorTab === 'common' ? this.commonRows(form) : [...form.rows, ...form.advancedRows];
    return html`
      <wg-inspector-picker-strip .form=${form} .locked=${this.locked()}></wg-inspector-picker-strip>
      ${this.renderImages(form)}
      <wg-action-sources .rows=${rows}></wg-action-sources>
      <wg-action-page .rows=${this.withoutImages(rows)} .locked=${this.locked()} .compact=${true}></wg-action-page>
      ${this.renderNote(form)}
      ${this.inspectorTab === 'all' ? this.renderAllTail(form) : nothing}
      ${this.inspectorTab === 'common' ? this.renderCommonReturn(form) : nothing}
    `;
  }

  /** The pictures the action searches for, with their real thumbnails and pick buttons. */
  private renderImages(form: NonNullable<ReturnType<typeof editor.get>['actionForm']>) {
    const field = [...form.rows, ...form.advancedRows]
      .flatMap((row) => row.cells)
      .find((cell) => cell.isImageList);
    return field
      ? html`<section class="sections">
          <h3>${field.label}</h3>
          <wg-action-rows .field=${field}></wg-action-rows>
        </section>`
      : nothing;
  }

  /** Pictures are drawn as their own thumbnail section, not again as a raw field. */
  private withoutImages(rows: EditorActionRow[]): EditorActionRow[] {
    return rows
      .map((row) => ({ ...row, cells: row.cells.filter((cell) => !cell.isImageList) }))
      .filter((row) => row.cells.length > 0);
  }

  private renderNote(form: NonNullable<ReturnType<typeof editor.get>['actionForm']>) {
    return html`
      <label class="block">
        <span>${t('Add.StepComment')}</span>
        <input .value=${form.meta.comment} placeholder=${t('Add.StepCommentPlaceholder')}
          @change=${(event: Event) => void editor.action.patchActionMeta('comment',
            (event.target as HTMLInputElement).value)} />
      </label>
    `;
  }

  private renderCommonReturn(form: NonNullable<ReturnType<typeof editor.get>['actionForm']>) {
    const wanted = new Set([...((ACTION_SEMANTICS[form.actionKey]?.outputs) ?? [])]);
    const rows = form.returns.filter((row) => wanted.has(row.key));
    return rows.length > 0
      ? html`<section class="sections">
          <h3>${t('Add.Page.Returns')}</h3>
          <wg-action-returns .rows=${rows}></wg-action-returns>
        </section>`
      : nothing;
  }

  /** The fields the action declares as its summary, plus the two merged-action pivots. */
  private commonRows(form: NonNullable<ReturnType<typeof editor.get>['actionForm']>): EditorActionRow[] {
    const wanted = new Set([...(ACTION_SEMANTICS[form.actionKey]?.summary ?? []), 'recognitionMode', 'followUp']);
    return form.rows
      .map((row) => ({ ...row, cells: row.cells.filter((cell) => wanted.has(cell.name)) }))
      .filter((row) => row.cells.length > 0);
  }

  /** The sections the old full form kept below the field rows. */
  private renderAllTail(form: NonNullable<ReturnType<typeof editor.get>['actionForm']>) {
    return html`${this.renderBase(form)}`;
  }
  /** The parameters whose value a node before this one hands in: the form shows no field for them. */
  private locked(): ReadonlySet<string> {
    return new Set(editor.get().feeds.map((feed) => feed.param));
  }

  private callArgumentField(argument: EditorCallArgument): EditorActionField {
    return {
      name: argument.name, label: argument.name, hint: argument.hint, kind: 'Text',
      valueForm: 'Value', value: argument.value, display: argument.value, parts: argument.valueParts,
      options: [], columns: [], condition: null, isApplicable: true, isDefault: false, isMissing: false,
      required: argument.required, advanced: false, group: '', groupLabel: '', offersValue: true,
      takesFormula: true, showsNameMark: false, allowsNewName: false, isNumber: false,
      isNumberFormula: false, isDuration: false, unit: '', unitLabel: '', durationUnits: [],
      isPercent: false, percentValue: 0, channelNote: '', jitterRange: '', isMultiline: false,
      isCode: false, isColor: false, colour: '', isPath: false, pathIntent: '', pathFilter: '',
      isKey: false, isKeys: false, isSelector: false, isBrowserTarget: false, isImage: false,
      isImageList: false, isRegion: false, isRegionList: false, isColourPoints: false,
      isColourRows: false, isKeySequence: false, isNarrow: false, isWindow: false,
      isWindowRule: false, isMacro: false, isStepChoice: false, isRecord: false, isPoint: false,
      isRect: false, placeholder: '', hasToBeAnswered: false, isFollowingWindow: false,
      windowRuleSummary: '', regions: [], images: [], colours: [], colourPoints: [], keys: [],
      narrowRows: [], rows: [], macros: [], steps: [], candidates: [], windowPreview: null,
      imagePreview: null, minimum: null, maximum: null, increment: 1, jitterPercent: null,
      emptyMeans: 'Zero',
    } as unknown as EditorActionField;
  }

  private renderBase(form: NonNullable<ReturnType<typeof editor.get>['actionForm']>): TemplateResult {
    return html`
      <section class="sections surface-card">
        <label class="block">
          <span>${t('Add.StepComment')}</span>
          <input .value=${form.meta.comment} placeholder=${t('Add.StepCommentPlaceholder')}
            @change=${(event: Event) => void editor.action.patchActionMeta('comment',
              (event.target as HTMLInputElement).value)} />
        </label>
        ${form.showsAttempt && form.attemptSummary
          ? html`<div class="summary">${form.attemptSummary}</div>`
          : nothing}
        ${form.showsBranches
          ? html`
            <div class="summary">
              ${form.branchSummary}
              <button class="chip" type="button"
                @click=${() => void editor.action.addActionBranch()}>${t('Add.AddBranch')}</button>
            </div>
          `
          : nothing}
      </section>
      ${form.callArguments.length > 0
        ? html`
          <section class="sections surface-card">
            <h3>${t('Add.CallArguments')}</h3>
            <div class="call">
              ${form.callArguments.map((argument) => html`
                <div class="call-line">
                  <span class="name">${argument.name}${argument.required ? ' *' : ''}
                    ${argument.hint
                      ? html`<wg-info-hint .text=${argument.hint} .label=${argument.name}></wg-info-hint>`
                      : nothing}
                  </span>
                  <wg-value-field .stepId=${''} .target=${'argument'}
                    .parameter=${this.callArgumentField(argument)}></wg-value-field>
                  <label class="inline">
                    <input type="checkbox" .checked=${argument.given}
                      @change=${(event: Event) => void editor.action.patchActionCallArgument(argument.name, {
                        given: (event.target as HTMLInputElement).checked,
                      })} />
                    <span class="note">${t('Add.CallArgumentGiven')}</span>
                  </label>
                </div>
              `)}
            </div>
          </section>
        `
        : nothing}
      ${form.globalDraft
        ? html`<wg-action-global .draft=${form.globalDraft}></wg-action-global>`
        : nothing}
      <section class="sections surface-card">
        <h3>${t('Add.Page.Returns')}
          <wg-info-hint .text=${t('Add.Page.ReturnsHint')} .label=${t('Add.Page.Returns')}></wg-info-hint>
        </h3>
        <wg-action-returns .rows=${form.returns}></wg-action-returns>
      </section>
      ${form.clipboardPreview.shown
        ? html`<p class="note">${form.clipboardPreview.note}</p>`
        : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-action-editor': WgActionEditor;
  }
}
