import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { SubscriptionController } from '../../shared/lit/subscription-controller.js';
import type { PickerBubbleState } from '../../shared/bridge/generated/types.js';

/**
 * The shared web bubble for native pickers. The native frame does the pointing; this page only
 * paints the title/detail/hint card in a tiny prewarmed overlay window.
 */
@customElement('wg-picker-bubble')
export class WgPickerBubble extends LitElement {
  @state()
  private state: PickerBubbleState | null = null;

  static styles = css`
    :host {
      display: block;
      width: 100vw;
      height: 100vh;
      background: transparent;
      overflow: hidden;
      font-family: var(--fontFamilyBase);
      color: var(--colorNeutralForeground1);
      user-select: none;
    }

    .card {
      display: grid;
      grid-template-rows: auto auto auto;
      gap: 2px;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      overflow: hidden;
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      box-shadow: var(--shadow8);
    }

    .title,
    .detail,
    .hint {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .title {
      font-size: var(--fontSizeBase300);
      font-weight: var(--fontWeightSemibold);
    }

    .detail,
    .hint {
      color: var(--colorNeutralForeground2);
      font-size: var(--fontSizeBase200);
    }
  `;

  protected readonly stateController = new SubscriptionController(this, () =>
    bridge.value.on('picker.bubble', (next) => {
      this.state = next;
    }));

  render() {
    const state = this.state;
    if (state === null) {
      return nothing;
    }

    return html`
      <div class="card" role="status">
        <div class="title" title=${state.title}>${state.title}</div>
        <div class="detail" title=${state.detail}>${state.detail}</div>
        <div class="hint" title=${state.hint}>${state.hint}</div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-picker-bubble': WgPickerBubble;
  }
}