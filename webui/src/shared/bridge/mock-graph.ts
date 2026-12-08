/**
 * The mock host's graph document. It answers the same snapshot/file/macro commands the real host
 * does, so the graph page can be driven in a browser without the program.
 */

export interface MockGraphDocument {
  entry: string;
  nodes: Record<string, unknown>[];
  edges: Record<string, unknown>[];
}

export interface MockGraphSnapshot {
  documentId: string;
  revision: number;
  macro: string;
  packagePath: string;
  graph: MockGraphDocument;
}

export interface MockGraphHost {
  macroGraphs: Record<string, MockGraphDocument>;
  graphState: MockGraphSnapshot;
}

export function handleGraph(
  host: MockGraphHost,
  method: string,
  params: Record<string, unknown>,
): unknown {
  switch (method) {
    case 'graph.snapshot':
      return host.graphState;
    case 'graph.open':
      return open(host, params);
    case 'graph.openMacro':
      return openMacro(host, params);
    case 'graph.saveMacro':
      return saveMacro(host, params);
    case 'graph.save':
      return save(host, params);
    case 'graph.apply':
      return apply(host, params);
    default:
      throw Object.assign(new Error(method), { code: 'NoSuchMethod' });
  }
}

function open(host: MockGraphHost, params: Record<string, unknown>): MockGraphSnapshot {
  host.graphState = {
    ...host.graphState,
    documentId: String(params['path'] ?? params['name'] ?? 'graph'),
    revision: host.graphState.revision + 1,
    macro: '',
    packagePath: String(params['path'] ?? ''),
  };
  return host.graphState;
}

function openMacro(host: MockGraphHost, params: Record<string, unknown>): MockGraphSnapshot {
  const key = macroKey(params);
  const body = structuredClone(host.macroGraphs[key] ?? empty());
  host.graphState = {
    documentId: key,
    revision: host.graphState.revision + 1,
    macro: key,
    packagePath: String(params['path'] ?? ''),
    graph: body,
  };
  return host.graphState;
}

function saveMacro(host: MockGraphHost, params: Record<string, unknown>): unknown {
  const key = macroKey(params);
  const body = structuredClone(graphOf(host, params));
  host.macroGraphs[key] = body;
  host.graphState = {
    documentId: key,
    revision: host.graphState.revision + 1,
    macro: key,
    packagePath: String(params['path'] ?? host.graphState.packagePath),
    graph: body,
  };
  return { revision: host.graphState.revision, macro: key };
}

function save(host: MockGraphHost, params: Record<string, unknown>): unknown {
  replace(host, graphOf(host, params));
  return { revision: host.graphState.revision };
}

function apply(host: MockGraphHost, params: Record<string, unknown>): unknown {
  replace(host, graphOf(host, params));
  return { status: 'applied', revision: host.graphState.revision };
}

function replace(host: MockGraphHost, graph: MockGraphDocument): void {
  host.graphState = {
    ...host.graphState,
    revision: host.graphState.revision + 1,
    graph: structuredClone(graph),
  };
}

function graphOf(host: MockGraphHost, params: Record<string, unknown>): MockGraphDocument {
  return params['graph'] as MockGraphDocument | undefined ?? host.graphState.graph;
}

function macroKey(params: Record<string, unknown>): string {
  const path = String(params['path'] ?? '');
  if (path.length > 0 && path.endsWith('.wgmacro')) {
    return path.split(/[\\/]/).pop()?.replace(/\.wgmacro$/, '') ?? path;
  }

  return String(params['macro'] ?? params['name'] ?? path ?? 'graph');
}

function empty(): MockGraphDocument {
  return { entry: '', nodes: [], edges: [] };
}