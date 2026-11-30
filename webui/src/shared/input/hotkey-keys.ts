import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../strings/strings.js';

/**
 * A shortcut is stored as `Ctrl+K+L`; the display is one keycap per part with a plus between.
 * "+" itself is stored as `Plus`, so splitting on the separator does not lose it.
 */
export function hotkeyKeys(display: string): string[] {
  return display
    .split('+')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/** The same keycaps the side bar uses, at the size a settings row or a menu field has room for. */
@customElement('wg-hotkey-keys')
export class WgHotkeyKeys extends LitElement {
  @property()
  display = '';

  /** `stack` puts one key per line, which is what the 64px activity bar has room for. */
  @property()
  layout: 'inline' | 'stack' = 'inline';

  @property()
  size: 'normal' | 'compact' = 'normal';

  static styles = css`
    :host {
      display: inline-flex;
      min-width: 0;
    }

    .keys {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 2px;
      min-width: 0;
    }

    .keys[data-layout='stack'] {
      flex-direction: column;
      flex-wrap: nowrap;
      align-items: center;
      gap: 1px;
    }

    .key {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      min-width: 26px;
      height: 26px;
      padding: 0 7px;
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-bottom-width: var(--strokeWidthThick);
      border-radius: var(--borderRadiusMedium);
      background: var(--colorNeutralBackground1);
      color: var(--colorNeutralForeground1);
      font-family: var(--fontFamilyMonospace);
      font-size: var(--fontSizeBase200);
      line-height: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .plus {
      color: var(--colorNeutralForeground3);
      font-size: var(--fontSizeBase200);
      line-height: 1;
    }

    .key.empty {
      border-style: dashed;
      background: transparent;
      color: var(--colorNeutralForeground3);
      font-family: var(--fontFamilyBase);
    }

    [data-size='compact'] .key {
      min-width: 20px;
      height: 17px;
      padding: 0 4px;
      border-bottom-width: var(--strokeWidthThin);
      border-radius: var(--borderRadiusSmall);
      font-size: 10px;
    }

    [data-size='compact'] .key {
      max-width: 54px;
    }

    [data-size='compact'] .plus {
      font-size: 10px;
    }
  `;

  render() {
    const keys = hotkeyKeys(this.display);
    if (keys.length === 0) {
      return html`<span class="keys" data-layout=${this.layout} data-size=${this.size}>
        <span class="key empty">${t('Common.None')}</span>
      </span>`;
    }

    return html`
      <span class="keys" data-layout=${this.layout} data-size=${this.size}
        role="img" aria-label=${keys.join(' + ')}>
        ${keys.map((key, index) => html`
          ${index > 0 ? html`<span class="plus" aria-hidden="true">+</span>` : nothing}
          <span class="key">${key}</span>
        `)}
      </span>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-hotkey-keys': WgHotkeyKeys;
  }
}