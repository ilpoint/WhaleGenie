import { setTheme } from '@fluentui/web-components';
import { webDarkTheme } from '@fluentui/tokens';
import '@hidemikimura/canvas-flow/lit';
import type { CanvasFlowEditor } from '@hidemikimura/canvas-flow/lit';
import type { EdgeInput, NodeInput } from '@hidemikimura/canvas-flow/core';

/**
 * T2 spike：验证 canvas-flow 的容器嵌套、500 节点性能、Fluent 令牌映射与无障碍表现。
 * 这个页面不进入正式构建，只作为设计决策的证据。
 */

setTheme(webDarkTheme);

declare global {
  interface Window {
    __spikeReport?: unknown;
  }
}

const editorEl = document.querySelector<CanvasFlowEditor>('#editor');
const resultEl = document.querySelector<HTMLElement>('#result');
if (!editorEl || !resultEl) {
  throw new Error('spike page is missing its editor or result node');
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function css(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function report(): Record<string, unknown> {
  return {
    theme: {
      background1: css('--colorNeutralBackground1'),
      background2: css('--colorNeutralBackground2'),
      foreground1: css('--colorNeutralForeground1'),
    },
  };
}

const containerNodes: NodeInput[] = [
  {
    id: 'if1',
    type: 'control.if',
    title: 'IF 容器',
    x: 80,
    y: 80,
    input: true,
    output: true,
    items: [{ id: 'cond', label: 'condition', input: true }],
    childs: [
      {
        id: 'loop1',
        type: 'control.loop',
        title: 'LOOP 容器',
        input: true,
        output: true,
        items: [{ id: 'count', label: 'count', input: true }],
        childs: [
          {
            id: 'a1',
            type: 'input.mouseClick',
            title: '动作 A',
            input: true,
            output: true,
            items: [{ id: 'p1', label: 'x', input: true, output: true }],
          },
          {
            id: 'a2',
            type: 'control.delay',
            title: '动作 B',
            input: true,
            output: true,
            items: [{ id: 'p2', label: 'ms', input: true, output: true }],
          },
          {
            id: 'a3',
            type: 'control.sequence',
            title: '动作 C',
            input: true,
            output: true,
            items: [{ id: 'p3', label: 'value', input: true, output: true }],
          },
        ],
      },
    ],
  },
  {
    id: 'out1',
    type: 'external',
    title: '外部节点',
    x: 640,
    y: 80,
    input: true,
    output: true,
    items: [{ id: 'in', label: 'in', input: true }],
  },
];

const containerEdges: EdgeInput[] = [
  { id: 'e-exec', source: 'if1', sourcePort: 'out', target: 'out1', targetPort: 'in' },
  {
    id: 'e-data',
    source: 'a2',
    sourcePort: 'item:p2:out',
    target: 'out1',
    targetPort: 'item:in:in',
  },
];

function largeGraph(count: number): { nodes: NodeInput[]; edges: EdgeInput[] } {
  const nodes: NodeInput[] = [];
  const edges: EdgeInput[] = [];
  for (let index = 0; index < count; index += 1) {
    nodes.push({
      id: `n${index}`,
      type: 'action',
      title: `动作 ${index}`,
      x: (index % 25) * 260,
      y: Math.floor(index / 25) * 120,
      input: true,
      output: true,
      items: [{ id: 'v', label: 'value', input: true, output: true }],
    });
    if (index > 0) {
      edges.push({
        id: `e${index}`,
        source: `n${index - 1}`,
        sourcePort: 'out',
        target: `n${index}`,
        targetPort: 'in',
      });
    }
  }
  return { nodes, edges };
}

function accessibility(editorEl: CanvasFlowEditor): Record<string, unknown> {
  const roots = [editorEl.shadowRoot, editorEl];
  const canvas = roots
    .map((root) => root?.querySelector('canvas'))
    .find((candidate) => candidate instanceof HTMLCanvasElement);
  return {
    canvasTabIndex: canvas?.getAttribute('tabindex') ?? null,
    canvasRole: canvas?.getAttribute('role') ?? null,
    canvasAriaLabel: canvas?.getAttribute('aria-label') ?? null,
    hostTabIndex: editorEl.getAttribute('tabindex'),
    shadowTextLength: editorEl.shadowRoot?.textContent?.trim().length ?? 0,
    lightDomTextLength: editorEl.textContent?.trim().length ?? 0,
  };
}

editorEl.addEventListener('ready', () => {
  void (async () => {
    const editor = editorEl.editor;
    if (!editor) {
      throw new Error('ready fired without an editor');
    }

    const background = css('--colorNeutralBackground1');
    const fill = css('--colorNeutralBackground2');
    const titleColor = css('--colorNeutralForeground1');
    editor.setTheme({
      background,
      node: { fill, titleColor },
    });

    const containerStart = performance.now();
    editor.load({ nodes: containerNodes, edges: containerEdges });
    await nextFrame();
    await nextFrame();
    const containerLoadedMs = performance.now() - containerStart;
    const containerJson = editor.graph.toJSON();
    // 容器图仍是当前图时记录父子关系，避免被后面的 500 节点 load 清掉。
    const containerParentBefore = {
      loop: editor.graph.getNode('loop1')?.parent ?? null,
      action: editor.graph.getNode('a1')?.parent ?? null,
      depthLoop: editor.graph.depthOf('loop1'),
      rootOfAction: editor.graph.rootOf('a1')?.id ?? null,
      childrenOfIf: editor.graph.childrenOf('if1').map((node) => node.id),
      childrenOfLoop: editor.graph.childrenOf('loop1').map((node) => node.id),
    };
    const containerStats = { ...editor.renderer.stats };

    const large = largeGraph(500);
    const largeStart = performance.now();
    editor.load(large);
    await nextFrame();
    await nextFrame();
    const largeLoadedMs = performance.now() - largeStart;
    const largeStats = { ...editor.renderer.stats };
    const largeJson = editor.graph.toJSON();

    const layoutStart = performance.now();
    editor.autoLayout({ fit: false, animate: false });
    await nextFrame();
    const layoutMs = performance.now() - layoutStart;

    // 回到容器图，验证 setParent 与 addNode 的 parent 选项。
    editor.load({ nodes: containerNodes, edges: containerEdges });
    await nextFrame();
    await nextFrame();
    const repair = {
      loop: editor.setParent('loop1', 'if1'),
      action: editor.setParent('a1', 'loop1'),
    };
    const repaired = {
      loop: editor.graph.getNode('loop1')?.parent ?? null,
      action: editor.graph.getNode('a1')?.parent ?? null,
      depthLoop: editor.graph.depthOf('loop1'),
      rootOfAction: editor.graph.rootOf('a1')?.id ?? null,
      childrenOfIf: editor.graph.childrenOf('if1').map((node) => node.id),
    };
    const probe = editor.graph.addNode(
      { id: 'probe', title: 'probe', items: [] },
      { parent: 'if1' },
    );
    const addNodeParent = {
      parent: probe.parent ?? null,
      childrenOfIf: editor.graph.childrenOf('if1').map((node) => node.id),
    };
    editor.removeNode('probe');

    const finalReport = {
      ...report(),
      themeApplied: { background, fill, titleColor },
      container: {
        loadedMs: Math.round(containerLoadedMs * 10) / 10,
        rootNodes: containerJson.nodes.filter((node) => !node.parent).map((node) => node.id),
        parentBefore: containerParentBefore,
        edgeCount: containerJson.edges.length,
        edgeIds: containerJson.edges.map((edge) => edge.id),
        nestedJson: {
          ifChildCount: containerJson.nodes.find((node) => node.id === 'if1')?.childs?.length ?? 0,
          loopChildCount: containerJson.nodes
            .find((node) => node.id === 'if1')
            ?.childs?.[0]?.childs?.length ?? 0,
        },
        stats: containerStats,
        repair,
        repaired,
        addNodeParent,
      },
      large: {
        loadedMs: Math.round(largeLoadedMs * 10) / 10,
        stats: largeStats,
        layoutMs: Math.round(layoutMs * 10) / 10,
        nodeCount: largeJson.nodes.length,
        edgeCount: largeJson.edges.length,
      },
      accessibility: accessibility(editorEl),
    };

    // 截图停在干净的容器图上。
    editor.load({ nodes: containerNodes, edges: containerEdges });
    await nextFrame();
    await nextFrame();
    editor.fitView();
    await nextFrame();

    window.__spikeReport = finalReport;
    resultEl.textContent = JSON.stringify(finalReport, null, 2);
    document.body.dataset['ready'] = '1';
  })().catch((error: unknown) => {
    window.__spikeReport = { error: String(error) };
    resultEl.textContent = String(error);
    document.body.dataset['ready'] = '1';
  });
});

window.addEventListener('unhandledrejection', (event) => {
  window.__spikeReport = { error: String(event.reason) };
  resultEl.textContent = String(event.reason);
  document.body.dataset['ready'] = '1';
});