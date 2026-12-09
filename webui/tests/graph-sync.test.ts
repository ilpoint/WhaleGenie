import { describe, expect, it } from 'vitest';
import { applyOps, planSync, type CanvasOp, type CanvasSurface } from '../src/features/graph/graph-sync.js';
import type { CanvasGraph, CanvasNode } from '../src/features/graph/graph-adapter.js';

function canvasNode(overrides: Partial<CanvasNode> & Pick<CanvasNode, 'id'>): CanvasNode {
  return {
    type: 'control.delay',
    title: 'control.delay',
    x: 0,
    y: 0,
    input: true,
    output: true,
    items: [],
    data: {},
    ...overrides,
  };
}

function graph(nodes: CanvasNode[], edges: CanvasGraph['edges'] = [], groups: CanvasGraph['groups'] = []): CanvasGraph {
  return { nodes, edges, groups, viewport: { tx: 0, ty: 0, zoom: 1 } };
}

class RecordingSurface implements CanvasSurface {
  readonly calls: string[] = [];
  readonly patches: Array<{ id: string; patch: Partial<CanvasNode> }> = [];

  addNode(node: CanvasNode): void {
    this.calls.push(`addNode:${node.id}`);
  }

  removeNode(id: string): void {
    this.calls.push(`removeNode:${id}`);
  }

  updateNode(id: string, patch: Partial<CanvasNode>): void {
    this.calls.push(`updateNode:${id}`);
    this.patches.push({ id, patch });
  }

  addEdge(edge: CanvasGraph['edges'][number]): void {
    this.calls.push(`addEdge:${edge.id}`);
  }

  removeEdge(id: string): void {
    this.calls.push(`removeEdge:${id}`);
  }

  addGroup(group: NonNullable<CanvasGraph['groups']>[number]): void {
    this.calls.push(`addGroup:${group.id}`);
  }

  updateGroup(id: string): void {
    this.calls.push(`updateGroup:${id}`);
  }

  removeGroup(id: string): void {
    this.calls.push(`removeGroup:${id}`);
  }

  requestRender(): void {
    this.calls.push('requestRender');
  }
}

describe('planning a canvas sync', () => {
  it('asks for nothing when the canvas already shows the document', () => {
    const current = graph([canvasNode({ id: 'a' })]);

    expect(planSync(current, graph([canvasNode({ id: 'a' })]))).toEqual([]);
  });

  it('adds a node the canvas does not have', () => {
    const ops = planSync(graph([]), graph([canvasNode({ id: 'a' })]));

    expect(ops).toEqual([{ kind: 'add-node', node: canvasNode({ id: 'a' }) }]);
  });

  it('removes the edges that touched a node before the node itself', () => {
    const current = graph(
      [canvasNode({ id: 'a' }), canvasNode({ id: 'b' })],
      [{ id: 'e1', source: 'a', sourcePort: 'out', target: 'b', targetPort: 'in' }],
    );

    const ops = planSync(current, graph([canvasNode({ id: 'a' })]));

    expect(ops.map((op) => op.kind)).toEqual(['remove-edge', 'remove-node']);
  });

  it('updates only the fields that changed', () => {
    const current = graph([canvasNode({ id: 'a', title: 'old', x: 5 })]);
    const target = graph([canvasNode({ id: 'a', title: 'new', x: 5, items: [{ id: 'param:ms', label: 'ms', value: 30, input: true, data: { param: 'ms' } }] })]);

    const ops = planSync(current, target);

    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ kind: 'update-node', id: 'a' });
    expect((ops[0] as Extract<CanvasOp, { kind: 'update-node' }>).patch).toEqual({
      title: 'new',
      items: target.nodes[0]?.items,
    });
  });

  it('leaves a field the page does not own alone', () => {
    const current = graph([{ ...canvasNode({ id: 'a' }), style: { stroke: '#f00' } } as CanvasNode]);

    expect(planSync(current, graph([canvasNode({ id: 'a' })]))).toEqual([]);
  });

  it('replaces an edge whose ports changed', () => {
    const current = graph(
      [canvasNode({ id: 'a' }), canvasNode({ id: 'b' })],
      [{ id: 'e1', source: 'a', sourcePort: 'out', target: 'b', targetPort: 'in' }],
    );
    const target = graph(
      [canvasNode({ id: 'a' }), canvasNode({ id: 'b' })],
      [{ id: 'e1', source: 'a', sourcePort: 'out', target: 'b', targetPort: 'item:param:ms:in' }],
    );

    expect(planSync(current, target).map((op) => op.kind)).toEqual(['remove-edge', 'add-edge']);
  });

  it('adds a group before the nodes that sit in it', () => {
    const target = graph(
      [{ ...canvasNode({ id: 'a' }), group: 'g1' } as CanvasNode],
      [],
      [{ id: 'g1', label: '组', x: 0, y: 0, width: 10, height: 10 }],
    );

    expect(planSync(graph([]), target).map((op) => op.kind)).toEqual(['add-group', 'add-node']);
  });
});

describe('applying a canvas sync', () => {
  it('applies the plan in order and asks for one render', () => {
    const surface = new RecordingSurface();
    const ops = planSync(
      graph([canvasNode({ id: 'a' })], [{ id: 'e1', source: 'a', sourcePort: 'out', target: 'a', targetPort: 'in' }]),
      graph([canvasNode({ id: 'b' })], [{ id: 'e2', source: 'b', sourcePort: 'out', target: 'b', targetPort: 'in' }]),
    );

    applyOps(surface, ops);

    expect(surface.calls).toEqual([
      'removeEdge:e1',
      'removeNode:a',
      'addNode:b',
      'addEdge:e2',
      'requestRender',
    ]);
  });

  it('asks for a render even when there is nothing to change', () => {
    const surface = new RecordingSurface();

    applyOps(surface, []);

    expect(surface.calls).toEqual(['requestRender']);
  });
});
