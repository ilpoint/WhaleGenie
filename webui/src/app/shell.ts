import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { currentRoute, go, type Route } from '../shared/navigation/router.js';
import './titlebar.js';
import './nav.js';
import '../features/dialogs/confirm.js';
import '../features/transfer/transfer-dialog.js';
import '../features/macros/macros-page.js';
import '../features/library/library-page.js';
import '../features/replacements/replacements-page.js';
import '../features/settings/settings-page.js';
import '../features/settings/settings-window.js';
import '../features/about/about-page.js';
import '../shared/window/window-grips.js';
import { strings } from '../shared/strings/strings.js';
import { StoreController } from '../shared/lit/store-controller.js';
import { WindowEventController } from '../shared/lit/window-event-controller.js';
import { scrollbarRules } from '../shared/scrollbars.js';

/**
 * 应用壳：网页标题栏 + 左侧导航 + 内容区。窗口按钮、置顶与拖动都在标题栏里；这里管当前路由
 * 与当前编辑文档的保存状态。设置是内容区里的一扇窗口，关掉它回到打开前的那一页。
 */
@customElement('wg-shell')
export class WgShell extends LitElement {
  @state()
  private route: Route = currentRoute();

  /** 设置窗口背后的页面；设置自己不是它自己的背景。 */
  private baseRoute: Route = currentRoute() === 'settings' ? 'macros' : currentRoute();

  protected readonly stringsController = new StoreController(this, strings);

  protected readonly popstateController = new WindowEventController(this, 'popstate', () => {
    const next = currentRoute();
    if (next !== 'settings') {
      this.baseRoute = next === 'editor' || next === 'run' ? 'macros' : next;
    }
    this.route = next;
  });

  static styles = css`
    :host {
      display: grid;
      grid-template-rows: auto 1fr;
      grid-template-columns: auto 1fr;
      grid-template-areas:
        'titlebar titlebar'
        'nav content';
      height: 100vh;
      background: transparent;
      color: var(--colorNeutralForeground1);
      font-family: var(--fontFamilyBase);
      font-size: var(--fontSizeBase300);
    }

    wg-titlebar {
      grid-area: titlebar;
      position: relative;
      z-index: 30;
    }

    wg-nav {
      grid-area: nav;
    }

    .content {
      grid-area: content;
      overflow: auto;
      min-width: 0;
      min-height: 0;
      background: var(--colorNeutralBackground1);
    }

    .content.editor {
      overflow: hidden;
    }

    /* 设置窗口浮在当前页面上，但不挡住标题栏与活动栏：这一层只接住窗口自己的指针。
       它不建自己的层叠上下文——标题栏的菜单在上，窗口里打开的模态框也能盖住整扇窗口。 */
    .window-layer {
      grid-area: content;
      position: relative;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      pointer-events: none;
    }

    ${scrollbarRules}
  `;

  private onNavigate(event: CustomEvent<{ route: Route }>): void {
    void this.navigate(event.detail.route);
  }

  private async navigate(route: Route): Promise<void> {
    await go(route);
    this.route = currentRoute();
  }

  render() {
    return html`
      <wg-titlebar></wg-titlebar>
      <wg-nav .active=${this.route} @wg-navigate=${this.onNavigate}></wg-nav>
      <div class="content">${this.renderRoute()}</div>
      <div class="window-layer">
        ${this.route === 'settings'
          ? html`<wg-settings-window @wg-close=${this.closeSettings}></wg-settings-window>`
          : nothing}
      </div>
      <wg-window-grips></wg-window-grips>
      <wg-confirm></wg-confirm>
      <wg-transfer></wg-transfer>
    `;
  }

  private closeSettings(): void {
    void go(this.baseRoute).then(() => {
      this.renderRoot.querySelector<HTMLElement & { focusSettings?: () => void }>('wg-nav')
        ?.focusSettings?.();
    });
  }

  private renderRoute() {
    switch (this.contentRoute()) {
      case 'macros':
        return html`<wg-macros></wg-macros>`;
      case 'library':
        return html`<wg-library></wg-library>`;
      case 'replacements':
        return html`<wg-replacements></wg-replacements>`;
      case 'about':
        return html`<wg-about></wg-about>`;
      default:
        return nothing;
    }
  }

  /** 设置窗口背后的页面；主壳没有编辑器与运行页，深链接落到宏列表。 */
  private contentRoute(): Route {
    const route = this.route === 'settings' ? this.baseRoute : this.route;
    return route === 'editor' || route === 'run' ? 'macros' : route;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-shell': WgShell;
  }
}
