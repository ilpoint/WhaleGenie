import { beforeEach, describe, expect, it } from 'vitest';
import { WgMcpPanel } from '../src/features/mcp/mcp-panel.js';
import { bridge, type BridgeApi } from '../src/shared/bridge/bridge.js';
import type { McpApplyAsk, McpState } from '../src/shared/bridge/protocol.js';
import { strings } from '../src/shared/strings/strings.js';

strings.load({
  language: 'zh-Hans',
  entries: {
    'Mcp.Title': 'MCP',
    'Mcp.Intro': '说明',
    'Mcp.Control': '允许直接控制',
    'Mcp.Run': '允许运行',
    'Mcp.SwitchOn': '开',
    'Mcp.SwitchOff': '关',
    'Mcp.CopyConfig': '复制配置',
    'Mcp.GrantsNote': '备注',
    'Mcp.OpenAudit': '查看调用记录',
    'Mcp.ApplyTitle': 'AI 客户端要把草稿写进工程',
    'Mcp.ApplyIntro': '你选择之前什么都不会写。应用它会：',
    'Mcp.ApplyAdded': '新增',
    'Mcp.ApplyChanged': '修改',
    'Mcp.ApplyRemoved': '删除',
    'Mcp.ApplyBlocking': '校验报了 {0} 个阻断问题，应用后仍然照写。',
    'Mcp.ApplyAccept': '应用',
    'Mcp.ApplyRefuse': '拒绝',
  },
});

const quiet: McpState = {
  allowControl: true,
  allowRun: false,
  config: '{}',
  auditFile: 'mcp.log',
  apply: null,
};

const ask: McpApplyAsk = {
  id: 'a1',
  draftId: 'd1',
  forced: false,
  blocking: 1,
  added: 1,
  changed: 1,
  removed: 0,
  macros: [
    { name: '甲', change: 'added', nodes: 2, nodesBefore: 0 },
    { name: '乙', change: 'changed', nodes: 3, nodesBefore: 2 },
  ],
};

interface Calls {
  method: string;
  params: unknown;
}

function connect(): { calls: Calls[]; push: (state: McpState) => void } {
  const calls: Calls[] = [];
  let changed: ((state: McpState) => void) | null = null;
  const api = {
    call: async (method: string, params?: unknown) => {
      calls.push({ method, params });
      return undefined;
    },
    on: (event: string, handler: (payload: unknown) => void) => {
      if (event === 'mcp.changed') {
        changed = handler as (state: McpState) => void;
      }

      return () => {
        changed = null;
      };
    },
  } as unknown as BridgeApi;
  bridge.connect(api);
  return { calls, push: (state) => changed?.(state) };
}

async function mount(state: McpState): Promise<WgMcpPanel> {
  const panel = new WgMcpPanel();
  document.body.append(panel);
  panel.load(state);
  await panel.updateComplete;
  return panel;
}

describe('mcp panel', () => {
  let link: ReturnType<typeof connect>;

  beforeEach(() => {
    document.body.replaceChildren();
    link = connect();
  });

  it('shows no question while no apply is waiting', async () => {
    await mount(quiet);

    expect(document.querySelector('wg-mcp-panel')!.shadowRoot!.querySelector('.ask')).toBeNull();
  });

  it('shows what an apply would change, with the question open or closed', async () => {
    const panel = await mount(quiet);

    panel.load({ ...quiet, apply: ask });
    await panel.updateComplete;

    const card = panel.shadowRoot!.querySelector('.ask')!;
    const text = card.textContent ?? '';
    expect(text).toContain('AI 客户端要把草稿写进工程');
    expect(text).toContain('新增');
    expect(text).toContain('甲');
    expect(text).toContain('修改');
    expect(text).toContain('乙');
    expect(text).toContain('校验报了 1 个阻断问题');
  });

  it('answers a question once, with what the person chose', async () => {
    const panel = await mount(quiet);

    link.push({ ...quiet, apply: ask });
    await panel.updateComplete;
    const buttons = panel.shadowRoot!.querySelectorAll('.ask fluent-button');
    (buttons[1] as HTMLElement).click();
    await panel.updateComplete;

    expect(link.calls).toEqual([{ method: 'mcp.answerApply', params: { id: 'a1', accept: false } }]);
    expect((buttons[0] as HTMLElement).hasAttribute('disabled')).toBe(true);
    expect((buttons[1] as HTMLElement).hasAttribute('disabled')).toBe(true);

    // The host answers with the new state: the question is gone.
    link.push(quiet);
    await panel.updateComplete;
    expect(panel.shadowRoot!.querySelector('.ask')).toBeNull();
  });
});
