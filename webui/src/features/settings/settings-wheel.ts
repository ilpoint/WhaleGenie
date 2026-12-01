import { html, nothing, svg, type SVGTemplateResult } from 'lit';
import type {
  SettingsWheelIcon,
  SettingsWheelSlot,
  SettingsWheelState,
} from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';
import '../../shared/input/hotkey-keys.js';
import { controlRow, rowLabel, switchCell, switchRow } from './settings-rows.js';
import { renderWheelBlockedRules } from './settings-wheel-blocked.js';
import type { WheelSlotDraft } from './settings-wheel-draft.js';

export interface WheelActions {
  update(field: string, value: string): void;
  setLauncher(value: string): void;
  setEnabled(value: boolean): void;
  enableSystem(): void;
  beginRepeatCapture(): void;
  captureRepeatKey(event: KeyboardEvent): void;
  selectScene(key: string): void;
  addScene(): void;
  editScene(key: string): void;
  removeScene(key: string): void;
  moveScene(step: number): void;
  addBlockedRule(): void;
  editBlockedRule(key: string): void;
  removeBlockedRule(key: string): void;
  selectSlot(slot: SettingsWheelSlot): void;
  editDraft(field: 'macro' | 'note', value: string): void;
  pickIcon(): void;
  clearIcon(): void;
  saveSlot(): void;
  clearSlot(): void;
}

export function renderWheelSettings(
  state: SettingsWheelState,
  capturingRepeat: boolean,
  actions: WheelActions,
) {
  return html`
    <section class="card" data-settings-section="wheel">
      <div class="card-head">
        <h2>${t('Settings.WheelTitle')}</h2>
        <span class="note">${t('Settings.WheelTitleNote')}</span>
      </div>
      <p class="hint">${t('Settings.WheelGestureHint')}</p>

      ${controlRow('Settings.WheelLauncher', html`
        <select ?disabled=${!state.enabled}
          @change=${(event: Event) => actions.setLauncher(
            (event.target as HTMLSelectElement).value)}>
          <option value="" ?selected=${state.launcher === ''}>${t('Common.None')}</option>
          ${state.launcherChoices.map((choice) => html`
            <option value=${choice.value} ?selected=${choice.value === state.launcher}>
              ${choice.label}
            </option>
          `)}
        </select>
      `)}
      ${switchRow('Settings.WheelEnabled', state.enabled, actions.setEnabled,
        { hint: 'Settings.WheelEnabledHint' })}
      ${switchRow('Settings.WheelOnlyInPrograms', state.onlyInPrograms,
        (value) => actions.update('onlyInPrograms', String(value)),
        { hint: 'Settings.WheelOnlyInProgramsHint', info: 'Settings.WheelOnlyInProgramsInfo' })}
      <p class="status">${state.launcherStatus}</p>
      ${state.isSystemOff
        ? html`<div class="actions">
            <fluent-button appearance="accent" @click=${actions.enableSystem}>
              ${t('Settings.WheelEnableSystem')}
            </fluent-button>
          </div>`
        : nothing}

      ${controlRow('Settings.WheelSize', html`
        <span class="inline-unit">
          <input type="number" min="150" max="600" step="10" .value=${String(state.diameter)}
            @change=${(event: Event) => actions.update('diameter',
              (event.target as HTMLInputElement).value)} />
          <em>${t('Settings.WheelSizeUnit')}</em>
        </span>
      `, { hint: 'Settings.WheelSizeHint' })}
      ${controlRow('Settings.WheelTextSize', html`
        <span class="inline-unit">
          <input type="number" min="8" max="24" step="1" .value=${String(state.fontSize)}
            @change=${(event: Event) => actions.update('fontSize',
              (event.target as HTMLInputElement).value)} />
          <em>${t('Settings.WheelSizeUnit')}</em>
        </span>
      `, { hint: 'Settings.WheelTextSizeHint' })}
      ${controlRow('Settings.WheelThird', html`
        <select @change=${(event: Event) => actions.update('thirdCapacity',
          (event.target as HTMLSelectElement).value)}>
          ${state.thirdChoices.map((choice) => html`
            <option value=${String(choice.value)}
              ?selected=${String(choice.value) === String(state.thirdCapacity)}>
              ${choice.label}
            </option>
          `)}
        </select>
      `, { hint: 'Settings.WheelThirdHint', info: 'Settings.WheelThirdInfo' })}
      ${controlRow('Settings.WheelTimeout', html`
        <span class="inline-unit">
          <input type="number" min="0" max="120000" step="1000" .value=${String(state.timeoutMs)}
            @change=${(event: Event) => actions.update('timeoutMs',
              (event.target as HTMLInputElement).value)} />
          <em>${t('Settings.WheelTimeoutUnit')}</em>
        </span>
      `, { hint: 'Settings.WheelTimeoutHint', info: 'Settings.WheelTimeoutInfo' })}
      <div class="hotkey">
        ${renderWheelRepeat(state, capturingRepeat, actions)}
      </div>

      ${renderWheelSwitches(state, actions)}
      ${state.problem ? html`<p class="error">${state.problem}</p>` : nothing}
    </section>
  `;
}

function renderWheelRepeat(state: SettingsWheelState, capturingRepeat: boolean,
  actions: WheelActions) {
  return html`
    ${rowLabel('Settings.WheelRepeat', { hint: 'Settings.WheelRepeatHint' })}
    <div class="hotkey-row">
      <button type="button" class="binding hotkey-binding ${capturingRepeat ? 'capture-target' : ''}"
        data-wheel-repeat aria-label=${t('Settings.WheelRepeat')}
        @click=${actions.beginRepeatCapture}
        @keydown=${(event: KeyboardEvent) => actions.captureRepeatKey(event)}
        @auxclick=${(event: MouseEvent) => event.preventDefault()}>
        ${capturingRepeat
          ? html`<span>${t('Settings.HotkeyPress')}</span>`
          : html`<wg-hotkey-keys .display=${state.repeatDisplay}></wg-hotkey-keys>`}
      </button>
      ${capturingRepeat
        ? nothing
        : html`<fluent-button appearance="subtle" @click=${actions.beginRepeatCapture}>
            ${t('Settings.HotkeySet')}
          </fluent-button>`}
    </div>
  `;
}

function renderWheelSwitches(state: SettingsWheelState, actions: WheelActions) {
  return html`
    <h3>${t('Settings.WheelLayout')}</h3>
    <p class="hint">${t('Settings.WheelLayoutHint')}</p>
    <div class="settings-grid compact">
      ${switchCell('Settings.WheelWideOuter', state.wideOuter,
        (value) => actions.update('wideOuter', String(value)))}
      ${switchCell('Settings.WheelHideEmptyOuter', state.hideEmptyOuter,
        (value) => actions.update('hideEmptyOuter', String(value)))}
      ${switchCell('Settings.WheelIconOnly', state.hideLabelWithIcon,
        (value) => actions.update('hideLabelWithIcon', String(value)))}
      ${switchCell('Settings.WheelCenterName', state.centerName,
        (value) => actions.update('centerName', String(value)))}
    </div>

    <h3>${t('Settings.WheelBehaviour')}</h3>
    <p class="hint">${t('Settings.WheelBehaviourHint')}</p>
    <div class="settings-grid compact">
      ${switchCell('Settings.WheelClamp', state.clampToScreen,
        (value) => actions.update('clampToScreen', String(value)))}
      ${switchCell('Settings.WheelMovePointer', state.movePointerToCenter,
        (value) => actions.update('movePointerToCenter', String(value)))}
      ${switchCell('Settings.WheelGuide', state.showGuide,
        (value) => actions.update('showGuide', String(value)))}
      ${switchCell('Settings.WheelExtendedHint', state.extendedHint,
        (value) => actions.update('extendedHint', String(value)))}
    </div>

    <h3>${t('Settings.WheelAppearance')}</h3>
    <p class="hint">${t('Settings.WheelAppearanceHint')}</p>
    <div class="settings-grid compact">
      ${switchCell('Settings.WheelFollowTheme', state.followTheme,
        (value) => actions.update('followTheme', String(value)))}
      ${switchCell('Settings.WheelGloss', state.gloss,
        (value) => actions.update('gloss', String(value)))}
      ${switchCell('Settings.WheelHoverBorder', state.hoverBorder,
        (value) => actions.update('hoverBorder', String(value)))}
      ${switchCell('Settings.WheelPopAnimation', state.popAnimation,
        (value) => actions.update('popAnimation', String(value)))}
    </div>
    <div class="slider-row">
      <div class="slider-head">
        <span class="label-text">${t('Settings.WheelPopDuration')}</span>
        <span class="slider-value">${state.popAnimationMs} ${t('Settings.WheelTimeoutUnit')}</span>
      </div>
      <input type="range" min="60" max="600" step="10" .value=${String(state.popAnimationMs)}
        aria-label=${t('Settings.WheelPopDuration')}
        @input=${(event: Event) => actions.update('popAnimationMs',
          (event.target as HTMLInputElement).value)} />
    </div>
  `;
}

export function renderWheelActions(
  state: SettingsWheelState,
  selected: { ring: string; index: number } | null,
  draft: WheelSlotDraft | null,
  actions: WheelActions,
) {
  const scene = state.scenes.find((candidate) => candidate.key === state.selectedScene);
  return html`
    <section class="card" data-settings-section="wheel">
      <div class="card-head">
        <h2>${t('Settings.WheelActions')}</h2>
        <span class="note">${t('Settings.WheelActionsNote')}</span>
      </div>
      <p class="hint">${t('Settings.WheelActionsHint')}</p>
      <div class="wheel-layout">
        <div class="scene-panel">
          <label class="field">
            <span>${t('Wheel.Scenes')}</span>
            <select
              @change=${(event: Event) => actions.selectScene(
                (event.target as HTMLSelectElement).value)}>
              ${state.scenes.map((item) => html`
                <option value=${item.key} ?selected=${item.key === state.selectedScene}>
                  ${item.summary}
                </option>
              `)}
            </select>
          </label>
          <div class="actions">
            <fluent-button appearance="subtle" @click=${actions.addScene}>
              ${t('Wheel.SceneAdd')}
            </fluent-button>
            <fluent-button appearance="subtle" ?disabled=${scene?.isGlobal ?? true}
              @click=${() => actions.editScene(state.selectedScene)}>
              ${t('Wheel.SceneEdit')}
            </fluent-button>
            <fluent-button appearance="subtle" ?disabled=${scene?.isGlobal ?? true}
              @click=${() => actions.removeScene(state.selectedScene)}>
              ${t('Wheel.SceneRemove')}
            </fluent-button>
            <fluent-button appearance="subtle" ?disabled=${scene?.isGlobal ?? true}
              @click=${() => actions.moveScene(-1)}>
              ${t('Wheel.SceneUp')}
            </fluent-button>
            <fluent-button appearance="subtle" ?disabled=${scene?.isGlobal ?? true}
              @click=${() => actions.moveScene(1)}>
              ${t('Wheel.SceneDown')}
            </fluent-button>
          </div>
          <p class="hint">${t('Wheel.EditorHint')}</p>
          <p class="hint">${t('Wheel.SlotHint')}</p>
          ${renderWheelBlockedRules(state, actions)}
        </div>
        <div class="wheel-stage">
          <p class="hint">${t('Settings.WheelSectorHint')}</p>
          ${renderWheel(state, state.slots, selected, true, actions)}
          <div class="legend">
            <span data-tone="global">${t('Wheel.LegendGlobal')}</span>
            <span data-tone="override">${t('Wheel.LegendOverride')}</span>
            <span data-tone="extended">${t('Wheel.LegendExtended')}</span>
          </div>
          ${selected && draft
            ? renderSlotEditor(state, draft, actions)
            : html`<p class="hint">${t('Wheel.SlotHint')}</p>`}
        </div>
      </div>
    </section>
  `;
}

function sectorWedges(state: SettingsWheelState, slots: SettingsWheelSlot[]): SVGTemplateResult[] {
  const geometry = state.geometry;
  const center = geometry.diameter / 2;
  const byKey = new Map(slots.map((slot) => [`${slot.ring}:${slot.index}`, slot]));
  const rings: { key: string; from: number; to: number; count: number }[] = [
    { key: 'inner', from: geometry.center, to: geometry.inner,
      count: slots.filter((slot) => slot.ring === 'inner').length },
  ];
  if (geometry.hasOuter) {
    rings.push({ key: 'outer', from: geometry.inner, to: geometry.outer,
      count: geometry.outerCount });
  }
  if (geometry.hasThird) {
    rings.push({ key: 'third', from: geometry.outer, to: geometry.third,
      count: geometry.thirdCount });
  }

  return rings.flatMap((ring) => Array.from({ length: ring.count }, (_, index) => {
    const slot = byKey.get(`${ring.key}:${index}`);
    return svg`<path class="sector ${slot?.tone ?? 'empty'}"
      d=${sectorPath(center, ring.from, ring.to, index, ring.count)}></path>`;
  }));
}

/** 一段外弧加一段内弧，和桌面轮盘用同一组点。 */
function sectorPath(centre: number, from: number, to: number, index: number,
  count: number): string {
  const step = (Math.PI * 2) / count;
  const start = index * step - step / 2;
  const points: string[] = [];
  const segments = 12;
  for (let part = 0; part <= segments; part += 1) {
    points.push(point(centre, to, start + step * (part / segments)));
  }
  for (let part = segments; part >= 0; part -= 1) {
    points.push(point(centre, from, start + step * (part / segments)));
  }

  return `M ${points.join(' L ')} Z`;
}

function point(centre: number, radius: number, angle: number): string {
  return `${(centre + radius * Math.sin(angle)).toFixed(2)} `
    + `${(centre - radius * Math.cos(angle)).toFixed(2)}`;
}

function renderWheel(
  state: SettingsWheelState,
  slots: SettingsWheelSlot[],
  selected: { ring: string; index: number } | null,
  editable: boolean,
  actions?: WheelActions,
) {
  const geometry = state.geometry;
  const center = geometry.diameter / 2;
  return html`
    <div class="wheel" style="width: ${geometry.diameter}px; height: ${geometry.diameter}px">
      <svg class="wheel-rings" viewBox="0 0 ${geometry.diameter} ${geometry.diameter}"
        aria-hidden="true">
        ${sectorWedges(state, slots)}
        <circle cx=${center} cy=${center} r=${geometry.center} />
        <circle cx=${center} cy=${center} r=${geometry.inner} />
        ${geometry.hasOuter
          ? html`<circle cx=${center} cy=${center} r=${geometry.outer} />`
          : nothing}
        ${geometry.hasThird
          ? html`<circle cx=${center} cy=${center} r=${geometry.third} />`
          : nothing}
        <circle cx=${center} cy=${center} r=${geometry.edge} />
      </svg>
      ${slots.map((slot) => slot.empty && !editable ? nothing : html`
        <button type="button" class="wheel-slot" data-tone=${slot.tone}
          data-selected=${String(selected?.ring === slot.ring && selected.index === slot.index)}
          style="left: calc(50% + ${slot.x}px); top: calc(50% + ${slot.y}px);
            font-size: ${Math.max(8, Math.min(14, state.fontSize))}px"
          ?disabled=${!editable}
          title=${slot.position}
          @click=${() => { if (editable) actions?.selectSlot(slot); }}>
          ${slot.empty
            ? html`<span class="empty">+</span>`
            : html`<span class="slot-label">${slot.inherited
                ? t('Wheel.Inherited').replace('{0}', slot.label)
                : slot.label}</span>`}
        </button>
      `)}
      <div class="wheel-centre">${state.scenes.find((item) => item.key === state.selectedScene)?.summary ?? ''}</div>
    </div>
  `;
}

function renderSlotEditor(state: SettingsWheelState, draft: WheelSlotDraft, actions: WheelActions) {
  return html`
    <div class="slot-editor">
      <div class="card-head">
        <h3>${draft.position}</h3>
        <span class="note">${draft.inherited ? t('Wheel.ActionInherited') : ''}</span>
      </div>
      <label class="field">
        <span>${t('Wheel.ActionMacro')}</span>
        <select
          @change=${(event: Event) => actions.editDraft('macro',
            (event.target as HTMLSelectElement).value)}>
          <option value="" ?selected=${draft.macro === ''}>${t('Common.None')}</option>
          ${state.macros.map((macro) => html`
            <option value=${macro.name} ?disabled=${!macro.enabled}
              ?selected=${macro.name === draft.macro}>${macro.name}</option>
          `)}
        </select>
      </label>
      <label class="field">
        <span>${t('Wheel.ActionNote')}</span>
        <input .value=${draft.note} placeholder=${t('Wheel.ActionNotePlaceholder')}
          @input=${(event: Event) => actions.editDraft('note',
            (event.target as HTMLInputElement).value)} />
      </label>
      <div class="field">
        <span>${t('Wheel.ActionIcon')}</span>
        <div class="icon-row">
          <code class="binding">${iconName(draft.icon)}</code>
          <fluent-button appearance="subtle" @click=${actions.pickIcon}>
            ${t('Wheel.ActionPickIcon')}
          </fluent-button>
          <fluent-button appearance="subtle" ?disabled=${draft.icon === null}
            @click=${actions.clearIcon}>
            ${t('Wheel.ActionClearIcon')}
          </fluent-button>
        </div>
      </div>
      <div class="actions">
        <fluent-button appearance="subtle" @click=${actions.clearSlot}>
          ${t('Wheel.ActionClearSlot')}
        </fluent-button>
        <fluent-button appearance="accent" @click=${actions.saveSlot}>
          ${t('Common.Save')}
        </fluent-button>
      </div>
    </div>
  `;
}

function iconName(icon: SettingsWheelIcon | null): string {
  if (!icon) {
    return t('Common.None');
  }
  if (icon.kind === 'image') {
    return icon.value.split(/[\\/]/).pop() ?? icon.value;
  }
  return icon.value || t('Common.None');
}