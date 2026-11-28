import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { strings, t } from '../../shared/strings/strings.js';
import { StoreController } from '../../shared/lit/store-controller.js';
import { SubscriptionController } from '../../shared/lit/subscription-controller.js';
import type { WindowPickFrame } from '../../shared/bridge/generated/types.js';

/**
 * 取窗口的桌面覆盖层。原生窗口把框中间挖空，指针和点击落到目标窗口；网页这一版同样让宿主
 * 只留下框边和读数卡的区域，页面只画这两块。目标窗口、程序名与提示由 window.pick.state 下发，
 * 页面不自己量屏幕。
 */
@customElement('wg-window-pick')
export class WgWindowPick extends LitElement {
  @state()
  private frame: WindowPickFrame | null = null;

  static styles = css`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      pointer-events: none;
      background: transparent;
      overflow: hidden;
    }

    .frame {
      position: absolute;
      box-sizing: border-box;
      border: 3px solid var(--colorStrokeFocus2);
      border-radius: 2px;
    }

    .hint {
      position: absolute;
      box-sizing: border-box;
      max-width: 100%;
      padding: var(--spacingVerticalS) var(--spacingHorizontalM);
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusMedium);
      box-shadow: var(--shadow8);
      font-size: var(--fontSizeBase300);
      line-height: var(--lineHeightBase300);
    }

    .title {
      font-weight: var(--fontWeightSemibold);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .where,
    .how {
      color: var(--colorNeutralForeground2);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;

  protected readonly stringsController = new StoreController(this, strings);

  protected readonly stateController = new SubscriptionController(this, () =>
    bridge.value.on('window.pick.state', (frame) => {
      this.frame = frame;
    }));

  render() {
    const frame = this.frame;
    if (frame === null) {
      return html``;
    }

    const title = frame.hasTarget
      ? (frame.title.length > 0 ? frame.title : t('WindowPick.Untitled'))
      : t('WindowPick.Empty');
    const where = frame.hasTarget ? frame.program : '';
    const how = frame.hasTarget && !frame.canConfirm ? t('WindowPick.NoTitle') : t('WindowPick.Confirm');

    return html`
      ${frame.hasTarget
        ? html`
            <div
              class="frame"
              style="left:${frame.left}px;top:${frame.top}px;width:${frame.width}px;height:${frame.height}px"
            ></div>
          `
        : nothing}
      <div
        class="hint"
        role="status"
        style="left:${frame.hintLeft}px;top:${frame.hintTop}px;width:${frame.hintWidth}px;height:${frame.hintHeight}px"
      >
        <div class="title">${title}</div>
        <div class="where">${where}</div>
        <div class="how">${how}</div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-window-pick': WgWindowPick;
  }
}