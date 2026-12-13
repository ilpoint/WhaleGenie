import { describe, expect, it } from 'vitest';
import { feedCandidates, sourcesOf } from '../src/features/graph/graph-feeds.js';
import { parseGraph, type GraphDocument, type GraphNode } from '../src/features/graph/graph-model.js';

/**
 * The upstream results a parameter could take. The form offers what the validator accepts: a named
 * result of a node that execution edges reach before this one, of a type the parameter fits.
 */
const nameOf = (type: string): string => type;

function list(): GraphDocument {
  return parseGraph({
    entry: 'a',
    nodes: [
      { id: 'a', type: 'vision.findImage', title: '找图', params: { returns: [{ key: 'match', name: 'hit' }] } },
      { id: 'b', type: 'control.waitUntil', params: { returns: [{ key: 'elapsed', name: 'took' }] } },
      { id: 'c', type: 'input.mouseClick', params: { returns: [{ key: 'screenPoint', name: 'at' }] } },
      { id: 'd', type: 'control.delay' },
      { id: 'e', type: 'input.mouseClick' },
    ],
    edges: [
      { id: 'x1', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'd', port: 'exec-in' } },
      { id: 'x2', kind: 'exec', from: { node: 'b', port: 'exec-out' }, to: { node: 'd', port: 'exec-in' } },
      { id: 'x3', kind: 'exec', from: { node: 'a', port: 'exec-out' }, to: { node: 'e', port: 'exec-in' } },
    ],
  });
}

function parameterOf(name: string): { name: string; shape: string; picker: string | null } {
  const shapes: Record<string, string> = { ms: 'Number', place: 'Point', window: 'WindowRule' };
  return { name, shape: shapes[name] ?? 'Text', picker: null };
}

describe('the results a parameter could take', () => {
  it('are the named results of the nodes that run before it, of a type it fits', () => {
    const graph = list();

    expect(feedCandidates(graph, 'd', parameterOf('ms'), nameOf)).toEqual([
      { param: 'ms', from: { node: 'b', port: 'result:elapsed' }, source: 'control.waitUntil' },
    ]);
  });

  it('leave out a node that does not run before it', () => {
    const graph = list();

    // c hands back a place, but no execution edge leads from it to e.
    expect(feedCandidates(graph, 'e', parameterOf('place'), nameOf)).toEqual([
      { param: 'place', from: { node: 'a', port: 'result:match' }, source: '找图' },
    ]);
  });

  it('leave out a result the upstream does not name', () => {
    const graph = list();
    const unnamed = graph.nodes.find((node) => node.id === 'b') as GraphNode;
    unnamed.params = {};

    expect(feedCandidates(graph, 'd', parameterOf('ms'), nameOf)).toEqual([]);
  });

  it('leave out a result of a type the parameter does not fit', () => {
    const graph = list();

    // findImage names a record, a list and texts as well; only the record fits a place.
    const place = feedCandidates(graph, 'e', parameterOf('place'), nameOf);
    expect(place.map((candidate) => candidate.from.port)).toEqual(['result:match']);
  });

  it('are listed for every declared port of a node some result could feed', () => {
    const graph = list();
    const click = graph.nodes.find((node) => node.id === 'e') as GraphNode;

    expect(Object.keys(sourcesOf(graph, click, nameOf))).toEqual(['inputMode', 'window', 'place', 'button']);
  });
});
