import { describe, expect, it } from 'vitest';
import { GraphProblemsPanel } from '../src/features/graph/graph-problems-panel.js';
import { GraphProblemCode, type GraphProblem } from '../src/features/graph/graph-validation.js';
import { strings } from '../src/shared/strings/strings.js';

strings.load({
  language: 'zh-Hans',
  entries: {
    'Graph.Problems': '这个图的问题',
    'Graph.Problem.MissingParameter': '节点“{0}”缺少必填参数“{1}”。',
    'Graph.Problem.NoIncomingExec': '节点“{0}”没有进入的执行边，也不是入口。',
    'Graph.Problem.Cycle': '图里有环，执行顺序排不出来。',
    'Graph.Problem.EntryMissing': '入口后面还没有动作。',
  },
});

function problem(overrides: Partial<GraphProblem> & Pick<GraphProblem, 'code'>): GraphProblem {
  return { nodeId: '', edgeId: '', detail: '', path: [], ...overrides };
}

async function mount(problems: GraphProblem[]): Promise<GraphProblemsPanel> {
  const panel = new GraphProblemsPanel();
  panel.problems = problems;
  document.body.append(panel);
  await panel.updateComplete;
  return panel;
}

describe('graph problems panel', () => {
  it('shows nothing while the graph has no problems', async () => {
    const panel = await mount([]);

    expect(panel.shadowRoot!.querySelector('.title')).toBeNull();
  });

  it('counts the problems and words each one with what it names', async () => {
    const panel = await mount([
      problem({ code: GraphProblemCode.MissingParameter, nodeId: 'n1', detail: 'ms' }),
      problem({ code: GraphProblemCode.Cycle }),
    ]);

    expect(panel.shadowRoot!.querySelector('.count')?.textContent).toBe('2');
    const items = [...panel.shadowRoot!.querySelectorAll('li')];
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('n1');
    expect(items[0]?.textContent).toContain('ms');
    expect(items[1]?.textContent).toContain('环');
  });

  it('points at the node a problem names', async () => {
    const panel = await mount([problem({ code: GraphProblemCode.NoIncomingExec, nodeId: 'n3' })]);
    let detail: unknown = null;
    panel.addEventListener('problem-focus', (event) => {
      detail = (event as CustomEvent).detail;
    });

    panel.shadowRoot!.querySelector<HTMLButtonElement>('button')!.click();

    expect(detail).toEqual({ nodeId: 'n3', edgeId: '', path: [] });
  });

  it('offers no button for a problem that names nothing', async () => {
    const panel = await mount([problem({ code: GraphProblemCode.EntryMissing })]);

    expect(panel.shadowRoot!.querySelector('button')).toBeNull();
    expect(panel.shadowRoot!.querySelector('li')?.textContent).toContain('入口后面');
  });
});
