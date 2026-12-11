import { html, type TemplateResult } from 'lit';
import type { EditorActionField, EditorConditionNode } from '../popup-types.js';
import type { ActionFieldHost } from './host.js';
import { t } from '../../../../shared/strings/strings.js';
import { popup as editor } from '../popup-store.js';

/** The condition tree of one field: its join, its nodes, and the two ways to add one. */
export function renderCondition(host: ActionFieldHost, field: EditorActionField): TemplateResult {
  return html`
    <div class="condition">
      <div class="inline">
        <span class="hint">${t('Editor.ConditionJoin')}</span>
        <select .value=${field.condition?.join ?? 'All'}
          @change=${(event: Event) => void editor.steps.setConditionJoin(
            host.stepId, field.name, [], (event.target as HTMLSelectElement).value)}>
          <option value="All">${t('Condition.All')}</option>
          <option value="Any">${t('Condition.Any')}</option>
          <option value="None">${t('Condition.None')}</option>
        </select>
      </div>
      ${(field.condition?.nodes ?? []).map((node, index) =>
        renderConditionNode(host, field, node, [index]))}
      <div class="condition-add">
        <button class="chip" type="button"
          @click=${() => void editor.steps.addConditionRow(host.stepId, field.name, [])}>
          ${t('Editor.AddRow')}
        </button>
        <button class="chip" type="button"
          @click=${() => void editor.steps.addConditionGroup(host.stepId, field.name, [])}>
          ${t('Editor.AddGroup')}
        </button>
      </div>
    </div>
  `;
}

/** One row of the tree, or one group with its own children; `path` is its place in the draft. */
export function renderConditionNode(host: ActionFieldHost, field: EditorActionField, node: EditorConditionNode,
  path: number[]): TemplateResult {
  if (node.kind === 'group') {
    return html`
      <div class="condition-nested">
        <div class="inline">
          <select .value=${node.join}
            @change=${(event: Event) => void editor.steps.setConditionJoin(
              host.stepId, field.name, path, (event.target as HTMLSelectElement).value)}>
            <option value="All">${t('Condition.All')}</option>
            <option value="Any">${t('Condition.Any')}</option>
            <option value="None">${t('Condition.None')}</option>
          </select>
          <button class="chip" type="button"
            @click=${() => void editor.steps.removeConditionNode(host.stepId, field.name, path)}>
            ${t('Editor.RemoveRow')}
          </button>
        </div>
        ${node.children.map((child, index) => renderConditionNode(host, field, child, [...path, index]))}
        <div class="condition-add">
          <button class="chip" type="button"
            @click=${() => void editor.steps.addConditionRow(host.stepId, field.name, path)}>
            ${t('Editor.AddRow')}
          </button>
          <button class="chip" type="button"
            @click=${() => void editor.steps.addConditionGroup(host.stepId, field.name, path)}>
            ${t('Editor.AddGroup')}
          </button>
        </div>
      </div>
    `;
  }

  return html`
    <div class="condition-row">
      <div class="inline">
        <input .value=${node.left} @change=${(event: Event) => void editor.steps.setConditionRow(
          host.stepId, field.name, path, 'left', (event.target as HTMLInputElement).value)} />
        <button class="chip" type="button"
          @click=${() => void editor.value.openConditionValue(host.stepId, field.name, path, 'left')}>ƒ</button>
      </div>
      <select .value=${node.compare}
        @change=${(event: Event) => void editor.steps.setConditionRow(
          host.stepId, field.name, path, 'compare', (event.target as HTMLSelectElement).value)}>
        ${(editor.get().catalogue?.conditionCompares ?? []).map((compare) => html`
          <option value=${compare.value}>${compare.label}</option>`)}
      </select>
      <div class="inline">
        <input .value=${node.right} @change=${(event: Event) => void editor.steps.setConditionRow(
          host.stepId, field.name, path, 'right', (event.target as HTMLInputElement).value)} />
        <button class="chip" type="button"
          @click=${() => void editor.value.openConditionValue(host.stepId, field.name, path, 'right')}>ƒ</button>
      </div>
      <button class="chip" type="button"
        @click=${() => void editor.steps.removeConditionNode(host.stepId, field.name, path)}>×</button>
    </div>
  `;
}
