import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import type {
  EditorValueSnapshot,
  ProjectState,
  RunLook,
  RunLookImage,
  RunState,
} from '../../shared/bridge/protocol.js';
import { strings, t } from '../../shared/strings/strings.js';
import { StoreController } from '../../shared/lit/store-controller.js';
import { SubscriptionController } from '../../shared/lit/subscription-controller.js';
import { WindowEventController } from '../../shared/lit/window-event-controller.js';
import { isTextEntryEvent } from '../../shared/input/typing.js';
import { editorBase } from '../../shared/styles/editor-base.js';
import {
  answerRun,
  latestRunLook,
  loadRunMacro,
  selectRunLook,
  sendRunCommand,
  setRunArgument,
  setRunBreakpointRule,
  toggleRunBreakpoint,
} from './run-commands.js';
import { renderCommandBar } from './run-command-bar.js';
import { renderRunContext } from './run-context.js';
import { renderInspector, type InspectorTab } from './run-inspector.js';
import { renderLog } from './run-log.js';
import {
  cancelBreakpointValue as requestCancelBreakpointValue,
  confirmBreakpointValue as requestConfirmBreakpointValue,
  openBreakpointValue as requestOpenBreakpointValue,
  sendBreakpointValueCommand as requestBreakpointValueCommand,
} from './run-breakpoint-value.js';
import { renderMacroRail } from './run-macro-rail.js';
import { LOOKS_KEPT, type LookViewerState } from './run-look.js';
import { keepRunLook } from './run-look-history.js';
import { saveRunLook } from './run-look-save.js';
import { runPageCss } from './run-page-css.js';
import { projectChanges } from './run-project.js';
import { renderSteps, type StepActions } from './run-steps.js';
import { logText, shortcutCommand, type LogFilter } from './run-view-model.js';
/**
 * 运行面板的装配：装一个宏、经桥驱动程序里那一个 RunViewModel，再把状态交给各区块画。
 * 页面只做视图——草稿、校验与历史都在程序里；这里记的只是推来的快照与命令的回复。
 */
@customElement('wg-run')
export class WgRun extends LitElement {
  @state() private project: ProjectState | null = null;
  @state() private run: RunState | null = null;

  @state()
  private error = '';

  @state()
  private lookViewer: LookViewerState = {
    open: false,
    stepId: '',
    image: null,
    needle: null,
    error: '',
    notice: '',
  };

  @state()
  private macroQuery = '';

  @state()
  private stepQuery = '';

  @state()
  private variableQuery = '';

  @state()
  private logQuery = '';

  @state()
  private logFilter: LogFilter = 'all';

  @state()
  private followSteps = true;

  @state()
  private followLog = true;

  @state()
  private inspectorTab: InspectorTab = 'variables';

  @state()
  private breakpointValue: EditorValueSnapshot | null = null;

  private lastCurrentStepId = '';

  private lastLogCount = 0;

  protected readonly stringsController = new StoreController(this, strings);

  protected readonly projectController = projectChanges(this, (project) => {
    this.project = project;
  });

  /** 推送来的整份状态。行、日志与取景走各自的差量，所以带着上一次的副本合并。 */
  protected readonly runController = new SubscriptionController(this, () =>
    bridge.value.on('run.changed', (payload) => {
      const next = payload as RunState;
      this.run = {
        ...next,
        steps: this.run?.steps ?? [],
        log: this.run?.log ?? [],
        look: this.run?.look ?? null,
        looks: this.run?.looks ?? [],
      };
    }));

  protected readonly stepsController = new SubscriptionController(this, () =>
    bridge.value.on('run.steps', (steps) => {
      if (this.run) {
        this.run = { ...this.run, steps };
      }
    }));

  protected readonly logController = new SubscriptionController(this, () =>
    bridge.value.on('run.log', (batch) => {
      if (!this.run) {
        return;
      }

      const seen = this.run.log.length;
      this.run = {
        ...this.run,
        log: batch.logFrom === 0 || batch.logFrom > seen
          ? batch.lines
          : [...this.run.log, ...batch.lines],
      };
    }));

  protected readonly lookController = new SubscriptionController(this, () =>
    bridge.value.on('run.look', (look) => this.keepLook(look)));

  protected readonly keydownController = new WindowEventController(this, 'keydown', (event) => {
    this.onKeydown(event);
  });

  static styles = [editorBase, runPageCss];

  connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.breakpointValue = null;
    void bridge.value.call<RunState>('run.unload');
  }

  render(): TemplateResult {
    return html`
      <div class="side">
        ${renderMacroRail(this.project, this.run, this.macroQuery, {
          query: (value) => { this.macroQuery = value; },
          load: (name) => void this.loadMacro(name),
        })}
      </div>
      <div class="workspace">
        ${this.error ? html`<p class="error banner">${this.error}</p>` : nothing}
        ${this.run && (this.run.loaded ?? '').length > 0
          ? html`
            ${renderCommandBar(this.run, { command: (command) => void this.send(command) })}
            ${renderRunContext(this.run, {
              argument: (name, value) => void this.argument(name, value),
              answer: (kind, choice, text) => void this.answer(kind, choice, text),
            })}
            <div class="debug-grid">
              ${renderSteps(this.run, this.stepActions(), {
                query: this.stepQuery,
                follow: this.followSteps,
              })}
              ${renderInspector(this.run, this.inspectorTab, this.variableQuery, this.lookViewer, {
                tab: (value) => { this.inspectorTab = value; },
                variableQuery: (value) => { this.variableQuery = value; },
                look: this.lookActions(),
              })}
              ${renderLog(this.run.log ?? [], {
                filter: this.logFilter,
                query: this.logQuery,
                follow: this.followLog,
              }, {
                filter: (value) => { this.logFilter = value; },
                query: (value) => { this.logQuery = value; },
                follow: (value) => {
                  this.followLog = value;
                  if (value) {
                    void this.updateComplete.then(() => this.scrollLogToBottom());
                  }
                },
                copy: () => void this.copyLog(),
              })}
            </div>
            <wg-value-editor
              .controlled=${true}
              .snapshot=${this.breakpointValue}
              .onCommand=${(action: string, params?: Record<string, unknown>) =>
                void this.breakpointValueCommand(action, params ?? {})}
              .onConfirm=${() => void this.confirmBreakpointValue()}
              .onCancel=${() => void this.cancelBreakpointValue()}
            ></wg-value-editor>
          `
          : html`
            <div class="empty-panel">
              <span>${t('Run.NotLoaded')}</span>
              <span class="hint">${t('Run.DebugFromCard')}</span>
            </div>
          `}
      </div>
    `;
  }

  protected updated(): void {
    const current = this.run?.steps?.find((step) => step.current)?.id ?? '';
    if (this.followSteps && current.length > 0 && current !== this.lastCurrentStepId) {
      this.scrollToCurrent();
    }
    this.lastCurrentStepId = current;

    const logCount = this.run?.log.length ?? 0;
    if (this.followLog && logCount !== this.lastLogCount) {
      this.scrollLogToBottom();
    }
    this.lastLogCount = logCount;
  }

  private stepActions(): StepActions {
    return {
      breakpoint: (id) => void this.breakpoint(id),
      rule: (id, hitTimes, expression) => void this.rule(id, hitTimes, expression),
      openCondition: (id) => void this.openBreakpointCondition(id),
      openLook: (id) => void this.openLook(id),
      filter: (value) => { this.stepQuery = value; },
      follow: (value) => {
        this.followSteps = value;
        if (value) {
          void this.updateComplete.then(() => this.scrollToCurrent());
        }
      },
    };
  }

  private lookActions() {
    return {
      select: (stepId: string) => void this.lookSelect(stepId),
      latest: () => void this.lookLatest(),
      open: (stepId: string) => void this.openLook(stepId),
      close: () => { this.lookViewer = { ...this.lookViewer, open: false }; },
      save: (marked: boolean) => this.saveLook(marked),
    };
  }

  private onKeydown(event: KeyboardEvent): void {
    if (this.breakpointValue !== null
      || this.getClientRects().length === 0
      || isTextEntryEvent(event)) {
      return;
    }

    const command = shortcutCommand(event, this.run);
    if (command === null) {
      return;
    }

    event.preventDefault();
    void this.send(command);
  }

  private scrollToCurrent(): void {
    const container = this.renderRoot.querySelector<HTMLElement>('.steps-scroll');
    const step = container?.querySelector<HTMLElement>('.step.is-current');
    if (!container || !step) {
      return;
    }

    const box = container.getBoundingClientRect();
    const row = step.getBoundingClientRect();
    if (row.top < box.top) {
      container.scrollTop -= box.top - row.top;
    } else if (row.bottom > box.bottom) {
      container.scrollTop += row.bottom - box.bottom;
    }
  }

  private scrollLogToBottom(): void {
    const log = this.renderRoot.querySelector<HTMLElement>('.log-scroll');
    if (log) {
      log.scrollTop = log.scrollHeight;
    }
  }

  private copyLog(): void {
    void navigator.clipboard?.writeText(
      logText(this.run?.log ?? [], this.logFilter, this.logQuery));
  }

  /** 推来的取景：历史按步骤去重、只留最近几张，与程序侧同一条规则。 */
  private keepLook(look: RunLook | null): void {
    if (!this.run || !look) {
      return;
    }

    this.run = keepRunLook(this.run, look, LOOKS_KEPT);
  }

  private async load(): Promise<void> {
    try {
      this.project = await bridge.value.call<ProjectState>('project.state');
      this.run = await bridge.value.call<RunState>('run.state');
    } catch (error) {
      this.error = String(error);
    }
  }

  private apply(request: Promise<RunState>): void {
    void request.then((run) => {
      this.run = run;
      this.error = '';
    }).catch((error: unknown) => {
      this.error = String(error);
    });
  }

  private argument(name: string, value: string): void {
    this.apply(setRunArgument(name, value));
  }

  private rule(id: string, hitTimes: number, expression: string | null): void {
    this.apply(setRunBreakpointRule(id, hitTimes, expression));
  }

  private async openBreakpointCondition(stepId: string): Promise<void> {
    try {
      this.breakpointValue = await requestOpenBreakpointValue(stepId);
      this.error = '';
    } catch (error) {
      this.error = String(error);
    }
  }

  private async breakpointValueCommand(action: string,
    params: Record<string, unknown>): Promise<void> {
    try {
      this.breakpointValue = await requestBreakpointValueCommand(action, params);
      this.error = '';
    } catch (error) {
      this.error = String(error);
    }
  }

  private async confirmBreakpointValue(): Promise<void> {
    try {
      const outcome = await requestConfirmBreakpointValue();
      this.breakpointValue = outcome.closed ? null : outcome.snapshot;
      if (outcome.applied) {
        this.run = await bridge.value.call<RunState>('run.state');
      }
      this.error = '';
    } catch (error) {
      this.error = String(error);
    }
  }

  private async cancelBreakpointValue(): Promise<void> {
    try {
      await requestCancelBreakpointValue();
      this.breakpointValue = null;
      this.error = '';
    } catch (error) {
      this.error = String(error);
    }
  }

  private answer(kind: string, choice: string, text: string): void {
    this.apply(answerRun(kind, choice, text));
  }

  private loadMacro(name: string): void {
    this.apply(loadRunMacro(name));
  }

  private send(command: string): void {
    this.apply(sendRunCommand(command));
  }

  private breakpoint(id: string): void {
    this.apply(toggleRunBreakpoint(id));
  }

  /** 换一张取景来看：只切正在看哪张，不重跑、也不重新抓屏。 */
  private lookSelect(stepId: string): void {
    this.apply(selectRunLook(stepId));
  }

  /** 让运行重新接管取景，不再固定在看的那一帧。 */
  private lookLatest(): void {
    this.apply(latestRunLook());
  }

  /** 打开完整查看器：先显示缩略图，再向程序要这一帧的原分辨率像素。 */
  private async openLook(stepId: string): Promise<void> {
    this.inspectorTab = 'looks';
    const look = (this.run?.looks ?? []).find((item) => item.stepId === stepId)
      ?? (this.run?.look?.stepId === stepId ? this.run.look : null);
    if (!look) {
      this.lookViewer = {
        open: true,
        stepId,
        image: null,
        needle: null,
        error: t('Run.LookGone'),
        notice: '',
      };
      return;
    }

    this.lookViewer = {
      open: true, stepId, image: null, needle: null, error: '', notice: '',
    };
    try {
      const detail = await bridge.value.call<RunLookImage>('run.lookImage', { stepId });
      if (!this.lookViewer.open || this.lookViewer.stepId !== stepId) {
        return;
      }

      this.lookViewer = {
        open: true,
        stepId,
        image: detail.image,
        needle: detail.needle,
        error: '',
        notice: '',
      };
      this.error = '';
    } catch (error) {
      if (this.lookViewer.open && this.lookViewer.stepId === stepId) {
        this.lookViewer = { ...this.lookViewer, error: String(error), notice: '' };
      }
    }
  }

  /** Saves the frame being viewed: the marked copy or the screen itself. */
  private saveLook(marked: boolean): void {
    const stepId = this.lookViewer.stepId;
    if (stepId.length === 0) {
      return;
    }

    void saveRunLook(stepId, marked, this.lookViewer).then((viewer) => {
      this.lookViewer = viewer;
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-run': WgRun;
  }
}