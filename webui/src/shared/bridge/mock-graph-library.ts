/**
 * The mock host's answers for the action library: what a recording keeps and the nodes a finished
 * one hands back, and the workflows a call node may name with the import of a public Subflow. What
 * the mock holds of it is kept here, beside the graph host, as the inspector's answers are.
 */
import type {
  EditorRecordingSnapshot,
  GraphRecordCommand,
  GraphRecordState,
  GraphSubflowCommand,
  GraphSubflowImport,
  GraphSubflowSnapshot,
  GraphSubflowsSnapshot,
} from './generated/types.js';
import type { MockGraphDocument, MockGraphHost } from './mock-graph.js';

const refusal = (message: string): Error => Object.assign(new Error(message), { code: 'BadArgument' });

/** The other workflows of the project, with what each takes and hands back. */
const OTHER_WORKFLOWS: readonly GraphSubflowSnapshot[] = [
  { name: '登录助手', description: '登录到门户并停在首页', group: '', parameters: 2, results: 1 },
  { name: '导出报表', description: '把这个月的数据写成报表', group: '', parameters: 1, results: 2 },
];

/** The one public Subflow the mock library offers; adding it copies it into the project first. */
const PUBLIC_SUBFLOW = {
  id: 'public.tidy',
  version: 3,
  name: '整理桌面',
  description: '把桌面上的图标排整齐',
  source: 'local',
};

/** The options a recording starts with, as the host holds them. */
function freshOptions(): EditorRecordingSnapshot {
  return {
    positionIndex: 0,
    positionOptions: ['不记录位置', '相对位置', '绝对位置'],
    mouseMovement: true,
    mouseButtons: true,
    keyboardKeys: true,
    gamepadButtons: false,
    delays: true,
    ignoreDelaysBelowMs: 20,
    delayScale: 1,
    delayScaleDisplay: '1',
    hasDelayScale: false,
  };
}

/** What the mock holds of the library: the recording that runs and the Subflows imported so far. */
interface LibraryState {
  recording: boolean;
  captured: number;
  options: EditorRecordingSnapshot;
  imported: string[];
}

const states = new WeakMap<MockGraphHost, LibraryState>();

function stateOf(host: MockGraphHost): LibraryState {
  let state = states.get(host);
  if (!state) {
    state = { recording: false, captured: 0, options: freshOptions(), imported: [] };
    states.set(host, state);
  }

  return state;
}

/** How the recording stands, with a copy of the options the panel shows. */
function answerOf(state: LibraryState): GraphRecordState {
  return {
    recording: state.recording,
    captured: state.captured,
    options: { ...state.options, positionOptions: [...state.options.positionOptions] },
  };
}

/** Writes one option of a recording; an option the host does not keep is refused. */
function option(state: LibraryState, command: GraphRecordCommand): void {
  const field = command.field ?? '';
  const value = command.value ?? '';
  const options = state.options;
  switch (field) {
    case 'positionCapture': {
      const index = Number(value);
      if (!Number.isInteger(index) || index < 0 || index >= options.positionOptions.length) {
        throw refusal(`there is no position capture ${value}`);
      }

      options.positionIndex = index;
      break;
    }
    case 'mouseMovement':
    case 'mouseButtons':
    case 'keyboardKeys':
    case 'gamepadButtons':
    case 'delays':
      options[field] = value === 'true';
      break;
    case 'ignoreDelaysBelowMs': {
      const limit = Number(value);
      if (!Number.isFinite(limit) || limit < 0) {
        throw refusal(`${field} needs a number of milliseconds`);
      }

      options.ignoreDelaysBelowMs = Math.round(limit);
      break;
    }
    default:
      throw refusal(`unknown recording option ${field}`);
  }
}

/** The nodes a finished recording hands back: what was done on screen, in the order it was done. */
function recorded(): MockGraphDocument {
  return {
    entry: 'r1',
    nodes: [
      { id: 'r1', type: 'control.delay', title: '延迟', x: 0, y: 0, params: { ms: 500 }, meta: {}, lists: {} },
      { id: 'r2', type: 'input.mouseMove', title: '移动鼠标', x: 0, y: 0, params: { x: 120, y: 80 }, meta: {}, lists: {} },
    ],
    edges: [
      { id: 'e1', kind: 'exec', from: { node: 'r1', port: 'exec-out' }, to: { node: 'r2', port: 'exec-in' } },
    ],
  };
}

/** One recording command: start, stop, the state the page polls, or one option. */
export function handleRecord(host: MockGraphHost, params: Record<string, unknown>): unknown {
  const state = stateOf(host);
  const command = params as unknown as GraphRecordCommand;
  switch (command.kind) {
    case 'start':
      state.recording = true;
      state.captured = 0;
      return answerOf(state);
    case 'state':
      // Something is being done on screen while the recording runs.
      if (state.recording) {
        state.captured += 1;
      }

      return answerOf(state);
    case 'option':
      option(state, command);
      return answerOf(state);
    case 'stop':
      state.recording = false;
      state.captured = 0;
      return { captured: 2, steps: 2, graph: recorded() };
    default:
      throw refusal(`unknown recording command ${String(command.kind)}`);
  }
}

/** The workflows a call node may name: the open one, the others of the project and the public ones. */
function subflowsOf(host: MockGraphHost, state: LibraryState): GraphSubflowsSnapshot {
  const macro = host.graphState.macro;
  const copied = state.imported
    .filter((name) => name !== macro)
    .map((name): GraphSubflowSnapshot => ({
      name,
      description: PUBLIC_SUBFLOW.description,
      group: '',
      parameters: 0,
      results: 0,
    }));
  return {
    macro,
    workflows: [...OTHER_WORKFLOWS.filter((entry) => entry.name !== macro), ...copied],
    public: [{ ...PUBLIC_SUBFLOW }],
  };
}

export function handleSubflows(host: MockGraphHost): GraphSubflowsSnapshot {
  return subflowsOf(host, stateOf(host));
}

/** Copies a public Subflow into the project; the answered name is what a call node names. */
export function handleSubflow(host: MockGraphHost, params: Record<string, unknown>): GraphSubflowImport {
  const command = params as unknown as GraphSubflowCommand;
  if (command.kind !== 'import') {
    throw refusal(`unknown Subflow command ${String(command.kind)}`);
  }

  if (command.id !== PUBLIC_SUBFLOW.id || command.version !== PUBLIC_SUBFLOW.version) {
    throw refusal(`the public library has no Subflow ${String(command.id)} ${String(command.version)}`);
  }

  const state = stateOf(host);
  if (!state.imported.includes(PUBLIC_SUBFLOW.name)) {
    state.imported.push(PUBLIC_SUBFLOW.name);
  }

  return { name: PUBLIC_SUBFLOW.name, subflows: subflowsOf(host, state) };
}

/** The action library's methods; anything else is a method this host does not answer. */
export function handleLibrary(host: MockGraphHost, method: string, params: Record<string, unknown>): unknown {
  switch (method) {
    case 'graph.record':
      return handleRecord(host, params);
    case 'graph.subflows':
      return handleSubflows(host);
    case 'graph.subflow':
      return handleSubflow(host, params);
    default:
      throw Object.assign(new Error(method), { code: 'NoSuchMethod' });
  }
}
