import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'lit';
import { lookViewTemplate, type LookViewTemplate } from '../../../src/features/look/look-view-template.js';
import type { LookView } from '../../../src/shared/bridge/generated/types.js';
import wordTables from '../../../src/shared/bridge/generated/strings.json';
import { strings } from '../../../src/shared/strings/strings.js';

function view(): LookView {
  return {
    image: 'data:image/png;base64,AA',
    frameWidth: 2560,
    frameHeight: 1400,
    imageWidth: 2560,
    imageHeight: 1400,
    originX: 0,
    originY: 40,
    centreX: 1280,
    centreY: 740,
    marks: [],
    chosenIndex: 0,
    kind: 'template',
    minimum: null,
    note: '',
    source: 'Edge',
    method: 'graphicsCapture',
    pictureNumber: 0,
    pictureCount: 0,
    metadata: {
      resolution: { width: 2560, height: 1400 },
      scalePercent: 100,
      devicePixelRatio: 1,
      renderMethod: 'bgra',
      captureMethod: 'graphicsCapture',
      targetWindow: 'Edge',
      captureRect: { x: 0, y: 0, width: 2560, height: 1400 },
    },
  };
}

function template(v: LookView): LookViewTemplate {
  const noop = (): void => {};
  return {
    view: v,
    title: 'vision.findImage',
    looking: 'button.png',
    needle: null,
    highlight: -1,
    checked: [],
    filter: '',
    fullscreen: false,
    copied: false,
    onHighlight: noop,
    onToggle: noop,
    onFilter: noop,
    onAll: noop,
    onInvert: noop,
    onCopy: noop,
    onFullscreen: noop,
    onSaveMarked: noop,
    onSaveRaw: noop,
    onClose: noop,
    onZoomOut: noop,
    onZoomIn: noop,
    onFit: noop,
    onWheel: noop,
    onPointerDown: noop,
    onPointerUp: noop,
    onPointerMove: noop,
  };
}

beforeEach(() => {
  strings.load({ language: 'zh-Hans', entries: wordTables.zh });
});

describe('look view metadata', () => {
  it('shows the capture resolution, scaling and rectangle beside the picture', () => {
    const host = document.createElement('div');
    render(lookViewTemplate(template(view())), host);

    const text = host.textContent ?? '';
    expect(text).toContain('分辨率：2560×1400');
    expect(text).toContain('缩放：100%');
    expect(text).toContain('设备像素比：1');
    expect(text).toContain('渲染方式：bgra');
    expect(text).toContain('取景方式：Graphics Capture');
    expect(text).toContain('窗口：Edge');
    expect(text).toContain('取景矩形：0,0 2560×1400');
  });

  it('shows unknown for a look that carries no metadata', () => {
    const bare = view();
    bare.metadata = null;
    const host = document.createElement('div');
    render(lookViewTemplate(template(bare)), host);

    expect(host.textContent).not.toContain('分辨率：');
  });
});
