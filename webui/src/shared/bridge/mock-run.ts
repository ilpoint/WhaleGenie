import type {
  EditorParameter,
  EditorSnapshot,
  LookView,
  RunArgument,
  RunGlobal,
  RunLocal,
  RunLook,
  RunState,
  RunNode,
  RunTrigger,
  RunWatch,
} from './protocol.js';
import { MockValueEditor } from './mock-value-editor.js';
import { defaultValueFunctions } from './mock-editor-fixtures.js';
import type { MockRunContext } from './mock-context.js';
import raw from './data/run.json';

/**
 * 运行页 mock：装宏时给出的取景、断点候选、触发等待、监视值、参数与每步结局都是固定样例，
 * 放在 data/run.json；这里只留下随命令推进的状态机。
 */

interface RunFixtures {
  lookImage: string;
  looks: Omit<RunLook, 'view'>[];
  breakpointChoices: string[];
  triggers: RunTrigger[];
  watches: RunWatch[];
  arguments: RunArgument[];
  globals: RunGlobal[];
  locals: RunLocal[];
  steps: { id: string; label: string; outcome: string; result: string }[];
  stepDefaults: Omit<RunNode, 'id' | 'label' | 'outcome' | 'result'>;
  unload: Partial<RunState>;
}

const DATA = raw as unknown as RunFixtures;

function mockView(image: string): LookView {
  return {
    image,
    frameWidth: 100,
    frameHeight: 100,
    imageWidth: 100,
    imageHeight: 100,
    originX: 0,
    originY: 0,
    centreX: 50,
    centreY: 50,
    marks: [
      { x: 10, y: 20, width: 30, height: 40, role: 'candidate', score: 0.72, label: '' },
      { x: 44, y: 30, width: 16, height: 12, role: 'hit', score: 0.93, label: 'Save' },
      { x: 52, y: 36, width: 1, height: 1, role: 'target', score: 1, label: '' },
    ],
    chosenIndex: 2,
    kind: 'text',
    minimum: 0.9,
    note: '',
    source: '',
    method: 'gdi',
    pictureNumber: 2,
    pictureCount: 3,
    metadata: null,
  };
}

const LOOK_A: RunLook = { ...DATA.looks[0]!, view: mockView(DATA.lookImage) };
const LOOK_B: RunLook = { ...DATA.looks[1]!, view: mockView(DATA.lookImage) };

/** handleRun-domain answers for the mock host. The transport routes by the method prefix. */
export function handleRun(host: MockRunContext, method: string, params: Record<string, unknown>): unknown {
  switch (method) {
    case 'run.state':
    case 'run.answer':
      return host.runState;
    case 'run.unload':
      return unload(host);
    case 'run.load':
      return load(host, params);
    case 'run.command':
      return command(host, params);
    case 'run.lookSelect':
      return lookSelect(host, params);
    case 'run.lookLatest':
      return lookLatest(host);
    case 'run.lookImage':
      return lookImage(params);
    case 'run.lookSave':
      return { saved: true, path: 'C:\\mock\\look.png' };
    case 'run.argument':
      return setArgument(host, params);
    case 'run.breakpointRule':
      return setRule(host, params);
    case 'run.breakpoint':
      return toggleBreakpoint(host, params);
    case 'run.breakpointValue':
      return breakpointValue(host, params);
    default:
      return undefined;
  }
}

/** 装一个宏：既有程序算出的那些区块，也有页面要画的每步结局与结果。 */
function load(host: MockRunContext, params: Record<string, unknown>): unknown {
  const name = String(params['name'] ?? '');
  const was = host.runState.loaded;
  host.runState = {
    ...host.runState,
    loaded: name,
    status: 'Loaded', statusKind: 'Ready', canRun: true, canStep: true, busy: false, paused: false,
    swapNote: was.length > 0 && was !== name ? swapNote(was, name) : '',
    inputRate: 120,
    inputRateOwner: '正在发输入：' + name,
    triggers: DATA.triggers,
    watches: DATA.watches,
    looks: [LOOK_A, LOOK_B],
    activeLook: 's1',
    look: LOOK_A,
    lookPinned: false,
    breakpointChoices: DATA.breakpointChoices,
    arguments: DATA.arguments,
    globals: DATA.globals,
    locals: DATA.locals,
    steps: DATA.steps.map((entry) => step(entry.id, entry.label, entry.outcome, entry.result)),
  };
  return host.runState;
}

/** 换宏时程序写在面板上的那句话，与程序里的词表同形。 */
function swapNote(was: string, name: string): string {
  return '已停止“' + was + '”的运行，改为调试“' + name + '”。';
}

function step(id: string, label: string, outcome = '', result = ''): RunNode {
  return {
    ...structuredClone(DATA.stepDefaults),
    id,
    nodeId: id,
    label,
    outcome,
    result,
    hasLook: id === 's1' || id === 's2',
  };
}

/** 一次运行命令：按钮的可用状态跟着走，换宏的说明在真的开始运行时让开。 */
function command(host: MockRunContext, params: Record<string, unknown>): unknown {
  const running = params['command'] === 'run';
  const command = String(params['command'] ?? '');
  host.runState = {
    ...host.runState,
    status: command,
    statusKind: command === 'run' ? 'Running'
      : command === 'stop' ? 'Done'
        : command === 'step' ? 'Paused' : host.runState.statusKind,
    busy: running,
    canStop: running,
    canRun: !running,
    canStep: !running,
    swapNote: running ? '' : host.runState.swapNote,
  };
  return host.runState;
}

/** 换一张取景：只把正在看的那张换成另一张，不重跑。 */
function lookSelect(host: MockRunContext, params: Record<string, unknown>): unknown {
  const stepId = String(params['stepId'] ?? '');
  const picked = (host.runState.looks ?? []).find((look) => look.stepId === stepId);
  host.runState = {
    ...host.runState,
    activeLook: stepId,
    look: picked ?? host.runState.look,
    lookPinned: picked !== undefined,
  };
  return host.runState;
}

/** 回到最新：运行重新接管正在看的那张。 */
function lookLatest(host: MockRunContext): unknown {
  const latest = (host.runState.looks ?? []).at(-1) ?? host.runState.look;
  host.runState = {
    ...host.runState,
    activeLook: latest?.stepId ?? '',
    look: latest,
    lookPinned: false,
  };
  return host.runState;
}

/** 完整查看器要的原分辨率画面；样例里缩略图就是它。 */
function lookImage(params: Record<string, unknown>): unknown {
  return {
    stepId: String(params['stepId'] ?? ''),
    image: DATA.lookImage,
    needle: null,
  };
}

function setArgument(host: MockRunContext, params: Record<string, unknown>): unknown {
  const value = String(params['value'] ?? '');
  host.runState = {
    ...host.runState,
    arguments: host.runState.arguments.map((argument) => argument.name === params['name']
      ? { ...argument, value, given: value.length > 0, missing: false }
      : argument),
  };
  return host.runState;
}

function setRule(host: MockRunContext, params: Record<string, unknown>): unknown {
  host.runState = {
    ...host.runState,
    steps: (host.runState.steps ?? []).map((item) => item.id === params['id']
      ? { ...item, hitTimes: Number(params['hitTimes'] ?? 1),
          expression: String(params['expression'] ?? '') }
      : item),
  };
  return host.runState;
}

const VALUE_PARAMETER = {
  label: 'breakpoint',
  value: '',
  valueForm: 'Value',
  isNumber: false,
} as unknown as EditorParameter;

const VALUE_DOCUMENT = { valueChoices: [] } as unknown as EditorSnapshot;

function breakpointValue(host: MockRunContext, params: Record<string, unknown>): unknown {
  const kind = String(params['kind'] ?? '');
  const handlers: Record<string, () => unknown> = {
    open: () => openBreakpointValue(host, params),
    command: () => host.breakpointValue?.command(String(params['action'] ?? ''), params) ?? null,
    confirm: () => closeBreakpointValue(host, true),
    cancel: () => closeBreakpointValue(host, false),
  };
  return handlers[kind]?.() ?? null;
}

function openBreakpointValue(host: MockRunContext, params: Record<string, unknown>): unknown {
  const stepId = String(params['step'] ?? '');
  const step = host.runState.steps?.find((item) => item.id === stepId);
  host.breakpointValue = new MockValueEditor(
    VALUE_DOCUMENT,
    { ...VALUE_PARAMETER, value: step?.expression ?? '' },
    defaultValueFunctions(),
    (value) => {
      host.runState = {
        ...host.runState,
        steps: (host.runState.steps ?? []).map((item) => item.id === stepId
          ? { ...item, breakpoint: true, expression: value }
          : item),
      };
    },
  );
  return host.breakpointValue.snapshot();
}

function closeBreakpointValue(host: MockRunContext, confirm: boolean): unknown {
  const outcome = confirm ? host.breakpointValue?.confirm() : host.breakpointValue?.cancel();
  host.breakpointValue = null;
  return outcome ?? null;
}

function toggleBreakpoint(host: MockRunContext, params: Record<string, unknown>): unknown {
  host.runState = {
    ...host.runState,
    steps: (host.runState.steps ?? []).map((item) => item.id === params['id']
      ? { ...item, breakpoint: !item.breakpoint }
      : item),
  };
  return host.runState;
}

function unload(host: MockRunContext): unknown {
  host.runState = { ...host.runState, ...structuredClone(DATA.unload) };
  host.breakpointValue = null;
  return host.runState;
}
