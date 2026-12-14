import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bridge } from '../src/shared/bridge/bridge.js';
import type { EditorValueSnapshot } from '../src/shared/bridge/protocol.js';
import { GraphValueController, pickGraphValue, type GraphValueTarget } from '../src/features/graph/graph-value.js';
import { FakeBridge } from './fakes/bridge.js';

/**
 * 图页的取值窗口：打开时把页面手上的值交给宿主，按键原样交回，确定后只把宿主给的值写回
 * 页面自己的编辑路径，取消什么都不写。
 */

const picture = { title: '取值', text: '' } as unknown as EditorValueSnapshot;
const target: GraphValueTarget = { nodeId: 'n1', type: 'control.delay', name: 'ms', value: 1000 };

interface Mounted {
  controller: GraphValueController;
  applied: Array<[string, string, unknown]>;
  changed: ReturnType<typeof vi.fn>;
}

function mount(): Mounted {
  const applied: Array<[string, string, unknown]> = [];
  const changed = vi.fn();
  return {
    controller: new GraphValueController((nodeId, name, value) => applied.push([nodeId, name, value]), changed),
    applied,
    changed,
  };
}

let fake: FakeBridge;

beforeEach(() => {
  fake = new FakeBridge();
  bridge.connect(fake);
});

describe('graph value window', () => {
  it('opens on the parameter as the page shows it and keeps the host picture', async () => {
    fake.reply('graph.value', picture);
    const { controller, changed } = mount();

    await controller.open(target);

    expect(fake.calls).toEqual([{
      method: 'graph.value',
      params: { kind: 'open', type: 'control.delay', parameter: 'ms', value: 1000 },
    }]);
    expect(controller.snapshot).toBe(picture);
    expect(controller.isOpen).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('hands a key back to the host as it came', async () => {
    fake.reply('graph.value', picture);
    const { controller } = mount();
    await controller.open(target);

    await controller.command('typingText', { text: '2500' });

    expect(fake.calls[1]).toEqual({
      method: 'graph.value',
      params: { kind: 'command', action: 'typingText', text: '2500' },
    });
  });

  it('writes the host value through the page when the window confirms', async () => {
    fake.reply('graph.value', (params: unknown) => (params as { kind: string }).kind === 'confirm'
      ? { closed: true, applied: true, snapshot: picture, value: 2500 }
      : picture);
    const { controller, applied } = mount();
    await controller.open(target);

    await controller.confirm();

    expect(applied).toEqual([['n1', 'ms', 2500]]);
    expect(controller.snapshot).toBeNull();
    expect(controller.isOpen).toBe(false);
  });

  it('writes nothing when the window is left', async () => {
    fake.reply('graph.value', (params: unknown) => (params as { kind: string }).kind === 'cancel'
      ? { closed: true, applied: false, snapshot: picture }
      : picture);
    const { controller, applied } = mount();
    await controller.open(target);

    await controller.cancel();

    expect(applied).toEqual([]);
    expect(controller.isOpen).toBe(false);
  });

  it('keeps the window open while the host says the value is not finished', async () => {
    fake.reply('graph.value', (params: unknown) => (params as { kind: string }).kind === 'confirm'
      ? { closed: false, applied: false, snapshot: picture }
      : picture);
    const { controller, applied } = mount();
    await controller.open(target);

    await controller.confirm();

    expect(applied).toEqual([]);
    expect(controller.isOpen).toBe(true);
    expect(controller.snapshot).toBe(picture);
  });

  it('sends nothing without an open window', async () => {
    const { controller, applied } = mount();

    await controller.command('undo', {});
    await controller.confirm();
    await controller.cancel();

    expect(fake.calls).toEqual([]);
    expect(applied).toEqual([]);
  });

  it('lets a refusal from the host reach the caller', async () => {
    fake.fail('graph.value', { code: 'BadArgument', message: '这一项不能在取值窗口里编辑。' });
    const { controller } = mount();

    await expect(controller.open({ ...target, name: 'returns' })).rejects.toMatchObject({
      code: 'BadArgument',
    });
    expect(controller.isOpen).toBe(false);
  });

  it('puts a desktop picker up with what the node already says', async () => {
    fake.reply('graph.pick', { chosen: true, value: '#FF0000' });

    const outcome = await pickGraphValue('vision.waitColor', 'color', null, { region: [] });

    expect(fake.calls).toEqual([{
      method: 'graph.pick',
      params: { type: 'vision.waitColor', parameter: 'color', value: null, params: { region: [] } },
    }]);
    expect(outcome).toEqual({ chosen: true, value: '#FF0000' });
  });
});
