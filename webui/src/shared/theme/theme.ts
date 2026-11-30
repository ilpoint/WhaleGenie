import { setTheme } from '@fluentui/web-components';
import {
  createDarkTheme,
  createLightTheme,
  webDarkTheme,
  webLightTheme,
  type Theme,
} from '@fluentui/tokens';
import { Store } from '../store.js';
import { PROJECT_ACCENT, brandFromHex } from './brand.js';
import type { ThemeState } from '../bridge/protocol.js';

/**
 * 主题：深浅两套走 Fluent 自带的主题令牌，自定义强调色由品牌色阶现场派生一套。程序里
 * `ThemeController` 是唯一权威——它先做对比度底线检查并落盘，这里只把派生结果铺给页面。
 * 页面不读设置文件，也不自己发明颜色。
 */

class ThemeStore {
  private readonly state = new Store<ThemeState>({
    mode: 'dark',
    baseLight: false,
    accentHex: null,
    accentUsable: true,
    material: false,
    fill: PROJECT_ACCENT,
    surface: '#f5e6e2',
    text: PROJECT_ACCENT,
    defaultAccent: PROJECT_ACCENT,
  });

  subscribe(listener: (theme: ThemeState) => void): () => void {
    return this.state.subscribe(listener);
  }

  get(): ThemeState {
    return this.state.get();
  }

  /**
   * 仅供启动装配与事件处理：灌入一份主题状态并立刻铺开。铺开不能等订阅者——启动时
   * `theme.get` 的结果到达时页面上还没有人订阅，而令牌是全局的，迟一拍页面就按默认色画了。
   */
  load(theme: ThemeState): void {
    this.state.set(theme);
    this.paint(theme);
  }

  private paint(theme: ThemeState): void {
    // Theme 对象本身就是"键 camelCase、值真实颜色"的形状，setTheme 直接铺它；themeToTokensObject
    // 产出的是 var() 引用层，铺上去只会得到一整页自引用。
    setTheme(tokensFor(theme));
    document.documentElement.dataset['theme'] = theme.baseLight ? 'light' : 'dark';

    // 壳自己的覆盖令牌：标题、侧栏与遮罩。标题和侧栏只做半透明着色，模糊由窗口材质
    // 提供；页面不再叠 backdrop-filter，免得 Windows 10 与 Windows 11 出现两套结果。
    const root = document.documentElement.style;
    root.setProperty('--shell-title-surface',
      'color-mix(in srgb, var(--colorNeutralBackground1) 46%, transparent)');
    root.setProperty('--shell-sidebar-surface',
      'color-mix(in srgb, var(--colorNeutralBackground2) 62%, transparent)');
    root.setProperty(
      '--shell-scrim',
      theme.baseLight ? 'rgba(0, 0, 0, 0.35)' : 'rgba(0, 0, 0, 0.55)',
    );
  }
}

/**
 * 这一种选择用哪一套令牌：内置两套也取自项目强调色，自定义强调色用同一套派生。程序侧的
 * ThemeController 已对自定义颜色做完对比度底线检查；这里只把颜色展开成 Fluent 的十六档。
 */
function tokensFor(theme: ThemeState): Theme {
  const accent = theme.mode === 'custom'
    ? theme.accentHex
    : theme.defaultAccent ?? PROJECT_ACCENT;
  const brand = brandFromHex(accent ?? null);
  if (brand === null) {
    // 没给颜色（或给的不是一个颜色）时回到 Fluent 内置主题：派生失败不是页面自己能修的事。
    return theme.baseLight ? webLightTheme : webDarkTheme;
  }

  return theme.baseLight ? createLightTheme(brand) : createDarkTheme(brand);
}

export const theme = new ThemeStore();
