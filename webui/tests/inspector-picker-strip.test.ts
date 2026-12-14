import { describe, expect, it } from 'vitest';
import { WgInspectorPickerStrip } from '../src/features/graph/popup/inspector-picker-strip.js';
import type { EditorActionField, EditorActionForm, EditorActionRow } from '../src/features/graph/popup/popup-types.js';

function field(name: string, flags: Partial<EditorActionField>): EditorActionField {
  return { name, label: name, kind: 'Text', value: '', display: '', hint: '', jitterRange: '', channelNote: '', ...flags } as unknown as EditorActionField;
}

function row(cells: EditorActionField[], mode: string): EditorActionRow {
  return { groupKey: '', groupTitle: '', groupHint: '', groupIndex: 0, isGroupStart: true, isQuad: false, cells, picker: { kind: mode, label: mode, hint: '', mode } };
}

function form(rows: EditorActionRow[]): EditorActionForm {
  return { actionKey: 'vision.findImage', rows, advancedRows: [] } as unknown as EditorActionForm;
}

describe('the Inspector picker strip', () => {
  it('shows the window and region pickers the action declares', async () => {
    const strip = new WgInspectorPickerStrip();
    strip.form = form([
      row([field('window', { isWindow: true, windowRuleSummary: '前台窗口' })], 'window'),
      row([field('region', { isRegionList: true, regions: [] })], 'region'),
    ]);
    document.body.append(strip);
    await strip.updateComplete;

    expect([...strip.shadowRoot!.querySelectorAll('.card')]).toHaveLength(2);
    expect(strip.shadowRoot!.querySelectorAll('button')).toHaveLength(2);
  });

  it('leaves out a picker for a field a data edge already feeds', async () => {
    const strip = new WgInspectorPickerStrip();
    strip.form = form([row([field('window', { isWindow: true })], 'window')]);
    strip.locked = new Set(['window']);
    document.body.append(strip);
    await strip.updateComplete;

    expect(strip.shadowRoot!.querySelectorAll('.card')).toHaveLength(0);
  });
});
