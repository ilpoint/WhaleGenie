import { html, render } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';
import type { EditorActionField } from '../../../src/shared/bridge/protocol.js';
import '../../../src/features/editor/action-rows.js';

function field(overrides: Partial<EditorActionField> = {}): EditorActionField {
  return {
    name: 'regions', label: 'Regions', hint: '', kind: 'Region', valueForm: 'Value',
    value: '', display: '', parts: [], options: [], columns: [], condition: null,
    isApplicable: true, isDefault: false, isMissing: false, required: false, advanced: false,
    group: '', groupLabel: '', offersValue: true, takesFormula: true, showsNameMark: false,
    allowsNewName: false, isNumber: false, isNumberFormula: false, isDuration: false,
    unit: '', unitLabel: '', durationUnits: [], isPercent: false, percentValue: 0,
    channelNote: '', jitterRange: '', isMultiline: false, isCode: false, isColor: false,
    colour: '', isPath: false, pathIntent: '', pathFilter: '', isKey: false, isKeys: false,
    isSelector: false, isBrowserTarget: false, isImage: false, isImageList: false,
    isRegion: true, isRegionList: true, isColourPoints: false, isColourRows: false,
    isKeySequence: false, isNarrow: false, isWindow: false, isWindowRule: false,
    isMacro: false, isStepChoice: false, isRecord: false, isPoint: false, isRect: false,
    placeholder: '', hasToBeAnswered: false, isFollowingWindow: false,
    windowRuleSummary: '', regions: [{
      x: { text: '10', parts: [] }, y: { text: '20', parts: [] },
      width: { text: '30', parts: [] }, height: { text: '40', parts: [] },
      variable: { text: 'rect', parts: [] },
    }], images: [], colours: [], colourPoints: [], keys: [], narrowRows: [], rows: [],
    macros: [], steps: [], candidates: [], windowPreview: null, imagePreview: null,
    minimum: null, maximum: null, increment: 1, jitterPercent: null, emptyMeans: 'Zero',
    ...overrides,
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('action rows', () => {
  it('renders every region cell through wg-value-field with its row target', async () => {
    render(html`<wg-action-rows .field=${field()}></wg-action-rows>`, document.body);
    const rows = document.querySelector('wg-action-rows') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await rows.updateComplete;

    const cells = [...(rows.shadowRoot?.querySelectorAll('wg-value-field') ?? [])] as Array<
      HTMLElement & { target: string; rowIndex: number; column: string; rowValue: string }
    >;
    expect(cells).toHaveLength(5);
    expect(cells.map((cell) => [cell.target, cell.rowIndex, cell.column, cell.rowValue]))
      .toEqual([
        ['row', 0, 'x', '10'],
        ['row', 0, 'y', '20'],
        ['row', 0, 'width', '30'],
        ['row', 0, 'height', '40'],
        ['row', 0, 'variable', 'rect'],
      ]);
  });
});