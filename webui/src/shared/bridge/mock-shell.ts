import type { ThemeState } from './protocol.js';
import type { MockShellContext } from './mock-context.js';

/** handleShell-domain answers for the mock host. The transport routes by the method prefix. */
export function handleShell(host: MockShellContext, method: string, params: Record<string, unknown>): unknown {
  let result: unknown;
  switch (method) {
        case 'app.info':
          result = host.info;
          break;
        case 'strings.bundle':
          result = host.bundle();
          break;
        case 'theme.get':
          result = host.theme;
          break;
        case 'theme.set':
          result = setTheme(host, params);
          break;
        case 'window.minimize':
          host.windowState = { ...host.windowState, state: 'minimized' };
          host.push('window.changed', host.windowState);
          break;
        case 'window.maximize':
          host.windowState = {
            ...host.windowState,
            state: host.windowState.state === 'maximized' ? 'normal' : 'maximized',
          };
          host.push('window.changed', host.windowState);
          break;
        case 'window.pin':
          host.windowState = { ...host.windowState, topmost: !host.windowState.topmost };
          host.push('window.changed', host.windowState);
          break;
        case 'window.close':
        case 'window.drag':
        case 'window.focus':
        case 'window.resize':
        case 'app.quit':
        case 'app.restartElevated':
        case 'app.openExternal':
          break;
        case 'app.openRun':
          host.push('run.openRequested', { name: String(params['name'] ?? '') });
          break;
        case 'app.openEditor':
          host.push('editor.openRequested', { name: String(params['name'] ?? '') });
          break;
        case 'app.newEditor':
          host.push('editor.openRequested', { name: '' });
          break;
        case 'workbench.focusMain':
          break;
        case 'workbench.window.minimize':
        case 'workbench.window.maximize':
        case 'workbench.window.close':
        case 'workbench.window.pin':
        case 'workbench.window.drag':
        case 'workbench.window.focus':
          break;
        case 'app.about':
          result = {
            projectUrl: 'https://github.com/ilpoint/WhaleGenie',
            notices: '第三方组件\n\n- Avalonia — MIT\n- Lit — BSD-3-Clause',
          };
          break;
        case 'app.openManual':
  }

  return result;
}

function setTheme(host: MockShellContext, params: Record<string, unknown>): ThemeState {
  const mode = String(params['mode'] ?? 'dark') as ThemeState['mode'];
  const accentHex = (params['accentHex'] as string | null) ?? null;
  host.theme = {
    mode,
    baseLight: mode === 'custom' ? params['baseLight'] === true : mode === 'light',
    accentHex,
    accentUsable: true,
    material: params['material'] === true,
    fill: accentHex ?? '#c8401c',
    surface: accentHex ?? '#f5e6e2',
    text: accentHex ?? '#c8401c',
    defaultAccent: '#c8401c',
  };
  host.push('theme.changed', host.theme);
  return host.theme;
}