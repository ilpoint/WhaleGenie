import type { ProjectState } from './protocol.js';

/**
 * The mock project's replacement commands. The real host owns these rows in the project file;
 * the mock keeps the same shape so the page's add/fill/switch/remove path is exercised without a
 * second settings implementation.
 */
export function applyProjectReplacement(state: ProjectState, method: string,
  params: Record<string, unknown>): ProjectState | null {
  const index = Number(params['index'] ?? -1);
  const next = (keyReplacements: ProjectState['keyReplacements']): ProjectState => ({
    ...state,
    keyReplacements,
    dirty: true,
    revision: state.revision + 1,
  });

  switch (method) {
    case 'project.replacement.add':
      return next([...state.keyReplacements, { source: '', target: '', enabled: true }]);
    case 'project.replacement.remove':
      return next(state.keyReplacements.filter((_, at) => at !== index));
    case 'project.replacement.update':
      return next(state.keyReplacements.map((row, at) => at === index
        ? {
          ...row,
          source: params['source'] === undefined ? row.source : String(params['source']),
          target: params['target'] === undefined ? row.target : String(params['target']),
        }
        : row));
    case 'project.replacement.enabled': {
      const enabled = params['enabled'] === true;
      return next(state.keyReplacements.map((row, at) =>
        at === index ? { ...row, enabled } : row));
    }
    default:
      return null;
  }
}
