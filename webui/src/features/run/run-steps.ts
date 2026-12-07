import { html, nothing, type TemplateResult } from 'lit';
import type { RunLook, RunState, RunNode } from '../../shared/bridge/protocol.js';
import { icon } from '../../shared/icons.js';
import { renderFollowToggle } from './run-follow-toggle.js';
import { t } from '../../shared/strings/strings.js';
import { stepMatches, stepStateClass } from './run-view-model.js';

export interface StepActions {
  breakpoint(id: string): void;
  rule(id: string, hitTimes: number, expression: string | null): void;
  openCondition(id: string): void;
  openLook(id: string): void;
  filter(value: string): void;
  follow(value: boolean): void;
}

export interface StepViewState {
  query: string;
  follow: boolean;
}

/** The main execution pane: one row per visible step, with its breakpoint controls and last look. */
export function renderSteps(run: RunState | null, actions: StepActions,
  view: StepViewState): TemplateResult {
  const allSteps = (run?.steps ?? []).filter((step) => step.shown);
  const steps = allSteps.filter((step) => stepMatches(step, view.query));
  const looks = new Map((run?.looks ?? []).map((look) => [look.stepId, look]));

  return html`
    <section class="steps">
      <div class="pane-head">
        <h2>${t('Run.Steps')} <span class="count">${steps.length}</span></h2>
        <label class="step-filter">
          <span class="visually-hidden">${t('Run.FilterSteps')}</span>
          <input type="search" .value=${view.query} placeholder=${t('Run.FilterSteps')}
            @input=${(event: Event) => actions.filter((event.target as HTMLInputElement).value)} />
        </label>
        ${renderFollowToggle(view.follow, 'Run.FollowCurrent', 'Run.BackToCurrent', actions.follow)}
      </div>
      <div class="steps-scroll"
        @wheel=${() => actions.follow(false)}>
        ${steps.map((step) => stepRow(step, looks.get(step.id), actions))}
        ${steps.length === 0
          ? html`<p class="hint">${t(allSteps.length === 0 ? 'Run.Empty' : 'Run.NoStepsMatch')}</p>`
          : nothing}
      </div>
    </section>
  `;
}

function stepRow(step: RunNode, look: RunLook | undefined,
  actions: StepActions): TemplateResult {
  const state = stepStateClass(step);
  return html`
    <div class="step ${state}" data-step-id=${step.id} style="padding-left: ${String(step.depth * 12)}px">
      ${step.canBreak
        ? html`<button type="button" class="break ${step.breakpoint ? 'on' : ''}"
            aria-pressed=${String(step.breakpoint)} title=${t(step.breakpoint ? 'Run.BreakpointOff' : 'Run.BreakpointSet')}
            @click=${() => actions.breakpoint(step.id)}></button>`
        : html`<span class="break-placeholder"></span>`}
      <div class="step-body">
        <div class="step-line">
          <span class="step-state" aria-hidden="true"></span>
          <span class="label">${step.label}</span>
          ${step.time ? html`<span class="time">${step.time}</span>` : nothing}
        </div>
        ${step.detail ? html`<div class="detail">${step.detail}</div>` : nothing}
        ${step.condition ? html`<div class="detail condition">${step.condition}</div>` : nothing}
        ${step.outcome ? html`<div class="outcome">${step.outcome}</div>` : nothing}
        ${step.result ? html`<div class="result">${step.result}</div>` : nothing}
        ${step.failure ? html`<div class="detail error">${step.failure}</div>` : nothing}
        ${step.hasLook && look ? stepLook(step, look, actions) : nothing}
        ${step.breakpoint ? rule(step, actions) : nothing}
      </div>
    </div>
  `;
}

function stepLook(step: RunNode, look: RunLook | undefined, actions: StepActions): TemplateResult {
  return html`
    <button type="button" class="step-look" title=${t('Run.OpenLook')}
      @click=${() => actions.openLook(step.id)}>
      ${look ? html`<img src=${look.view.image} alt="" />` : html`<span class="look-icon">${icon('eye')}</span>`}
    </button>
  `;
}

function rule(step: RunNode, actions: StepActions): TemplateResult {
  return html`
    <div class="rule">
      <label class="rule-hits">
        <span class="visually-hidden">${t('Run.BreakpointHitsLabel')}</span>
        <input type="number" class="hits" min="1" .value=${String(step.hitTimes)}
          @change=${(event: Event) => hitsChanged(step, event, actions)} />
      </label>
      <button type="button" class="condition-field" title=${t('Run.BreakpointWhenLabel')}
        @click=${() => actions.openCondition(step.id)}>
        <span class=${step.expression.length > 0 ? 'condition-value' : 'condition-placeholder'}>
          ${step.expression || t('Run.BreakpointCondition')}
        </span>
        <span class="value-chip">${t('Add.Value')}</span>
      </button>
    </div>
  `;
}

function hitsChanged(step: RunNode, event: Event, actions: StepActions): void {
  const row = (event.target as HTMLElement).closest('.step');
  actions.rule(step.id, hits(row), null);
}

function hits(row: Element | null | undefined): number {
  const value = Number(row?.querySelector<HTMLInputElement>('input.hits')?.value ?? 1);
  return Number.isFinite(value) ? Math.max(1, Math.trunc(value)) : 1;
}