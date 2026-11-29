import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { strings } from '../../shared/strings/strings.js';
import { StoreController } from '../../shared/lit/store-controller.js';
import { SubscriptionController } from '../../shared/lit/subscription-controller.js';
import type { PromptRequest } from '../../shared/bridge/generated/types.js';
import { scrollbarRules } from '../../shared/scrollbars.js';

/**
 * 程序在无编辑页面时问话的固定卡片窗口。它不再占满桌面：窗口就是一个 520×400 的问答卡，
 * 卡片超高时内部滚动，答案经 prompt.respond 回到等待的人。这里与 shell 内的 wg-confirm
 * 共享同一组 Fluent 令牌，但多了文本输入和最多三个按钮，因为后台运行的问话不只有“是/否”。
 */
@customElement('wg-prompt')
export class WgPrompt extends LitElement {
  @state()
  private request: PromptRequest | null = null;

  @state()
  private text = '';

  static styles = css`
    :host {
      display: block;
      width: 100vw;
      height: 100vh;
      background: transparent;
      overflow: hidden;
    }

    .overlay {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      display: grid;
      place-items: center;
      padding: 10px;
      overflow: hidden;
      z-index: 100;
    }

    .card {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      max-height: 100%;
      overflow: auto;
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusLarge);
      padding: var(--spacingVerticalL) var(--spacingHorizontalXL)
        var(--spacingVerticalL);
      box-shadow: var(--shadow16);
      outline: none;
    }

    h2 {
      font-size: var(--fontSizeBase400);
      font-weight: var(--fontWeightSemibold);
      margin: 0 0 var(--spacingVerticalM);
    }

    p {
      color: var(--colorNeutralForeground1);
      white-space: pre-line;
      margin: 0 0 var(--spacingVerticalL);
      overflow-wrap: anywhere;
    }

    input {
      width: 100%;
      box-sizing: border-box;
      margin: 0 0 var(--spacingVerticalL);
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      font: inherit;
    }

    input:focus {
      outline: 2px solid var(--colorStrokeFocus2);
      outline-offset: 1px;
      border-color: var(--colorStrokeFocus2);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalS);
      margin-top: auto;
      padding-top: var(--spacingVerticalM);
    }

    .danger {
      --colorBrandBackground: var(--colorPaletteRedBackground3);
      --colorBrandBackgroundHover: var(--colorPaletteRedBackground2);
      --colorBrandBackgroundPressed: var(--colorPaletteRedBorder2);
      --colorBrandForeground1: var(--colorNeutralForegroundOnBrand);
    }

    ${scrollbarRules}
  `;

  protected readonly stringsController = new StoreController(this, strings);

  protected readonly promptController = new SubscriptionController(this, () =>
    bridge.value.on('prompt.request', (request) => {
      this.request = request;
      this.text = request.value;
      void this.updateComplete.then(() => this.focusFirst());
    }));

  render() {
    const request = this.request;
    if (request === null) {
      return nothing;
    }

    return html`
      <div class="overlay" @click=${this.onDismiss}>
        <div
          class="card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prompt-title"
          @click=${(event: Event) => event.stopPropagation()}
          @keydown=${this.onKeyDown}
        >
          <h2 id="prompt-title">${request.title}</h2>
          <p>${request.message}</p>
          ${request.kind === 'text'
            ? html`
                <input
                  class="value"
                  .value=${this.text}
                  @input=${this.onInput}
                  aria-label=${request.title}
                />
              `
            : nothing}
          <div class="actions">
            ${request.cancelLabel
              ? html`
                  <fluent-button appearance="subtle" @click=${() => this.answer('cancel')}>
                    ${request.cancelLabel}
                  </fluent-button>
                `
              : nothing}
            ${request.secondaryLabel
              ? html`
                  <fluent-button appearance="subtle" @click=${() => this.answer('secondary')}>
                    ${request.secondaryLabel}
                  </fluent-button>
                `
              : nothing}
            <fluent-button
              class=${request.tone === 'danger' ? 'danger' : ''}
              appearance="accent"
              @click=${() => this.answer('primary')}
            >
              ${request.primaryLabel}
            </fluent-button>
          </div>
        </div>
      </div>
    `;
  }

  private focusFirst(): void {
    const root = this.renderRoot;
    const input = root.querySelector<HTMLInputElement>('input.value');
    if (input) {
      input.focus();
      input.select();
      return;
    }

    const buttons = root.querySelectorAll<HTMLElement>('fluent-button');
    const target = this.request?.defaultPrimary ? buttons[buttons.length - 1] : buttons[0];
    target?.focus();
  }

  private onInput(event: Event): void {
    this.text = (event.target as HTMLInputElement).value;
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.answer('cancel');
      return;
    }

    if (event.key === 'Enter' && this.request?.kind === 'text') {
      event.preventDefault();
      this.answer('primary');
    }
  }

  private answer(choice: 'primary' | 'secondary' | 'cancel'): void {
    const request = this.request;
    if (request === null) {
      return;
    }

    this.request = null;
    void bridge.value.call('prompt.respond', {
      requestId: request.requestId,
      choice,
      text: this.text,
    });
  }

  private onDismiss(): void {
    this.answer('cancel');
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-prompt': WgPrompt;
  }
}
