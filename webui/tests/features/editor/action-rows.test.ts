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
    minimum: null, maximum: null, increment: 1, jitterPercent: null, emptyMeans: 'Zero', suggestions: [],
    ...overrides,
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('action rows', () => {
  it('renders a variable region row as one variable cell', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    render(html`<wg-action-rows .field=${field()}></wg-action-rows>`, host);
    const rows = document.querySelector('wg-action-rows') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await rows.updateComplete;

    const cells = [...(rows.shadowRoot?.querySelectorAll('wg-value-field') ?? [])] as Array<
      HTMLElement & { target: string; rowIndex: number; column: string; rowValue: string }
    >;
    expect(cells).toHaveLength(1);
    expect([cells[0]!.target, cells[0]!.rowIndex, cells[0]!.column, cells[0]!.rowValue])
      .toEqual(['row', 0, 'variable', 'rect']);
    expect(rows.shadowRoot?.querySelectorAll('.region-mode button')).toHaveLength(2);
    expect(rows.shadowRoot?.querySelectorAll('.region-actions button')).toHaveLength(2);
  });

  it('renders a coordinate region row as the four coordinate cells', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const blank = field({
      regions: [{
        x: { text: '10', parts: [] }, y: { text: '20', parts: [] },
        width: { text: '30', parts: [] }, height: { text: '40', parts: [] },
        variable: { text: '', parts: [] },
      }],
    });
    render(html`<wg-action-rows .field=${blank}></wg-action-rows>`, host);
    const rows = document.querySelector('wg-action-rows') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await rows.updateComplete;

    const cells = [...(rows.shadowRoot?.querySelectorAll('wg-value-field') ?? [])] as Array<
      HTMLElement & { target: string; rowIndex: number; column: string; rowValue: string }
    >;
    expect(cells).toHaveLength(4);
    expect(cells.map((cell) => [cell.target, cell.rowIndex, cell.column, cell.rowValue]))
      .toEqual([
        ['row', 0, 'x', '10'],
        ['row', 0, 'y', '20'],
        ['row', 0, 'width', '30'],
        ['row', 0, 'height', '40'],
      ]);
  });

  it('renders a picture row with the picture variable names as suggestions', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const pictures = field({
      name: 'images',
      isRegion: false,
      isRegionList: false,
      isImageList: true,
      regions: [],
      images: [{
        text: '', canMoveUp: false, canMoveDown: false, preview: null, parts: [],
        suggestions: ['shot', 'icon'],
      }],
    });
    render(html`<wg-action-rows .field=${pictures}></wg-action-rows>`, host);
    const rows = document.querySelector('wg-action-rows') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await rows.updateComplete;
    const cell = rows.shadowRoot?.querySelector('wg-value-field') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await cell.updateComplete;
    const input = cell.shadowRoot?.querySelector('input.row-value') as HTMLInputElement;
    const list = cell.shadowRoot?.querySelector(`datalist#${input.getAttribute('list')}`);
    expect(input.getAttribute('list')).toBeTruthy();
    expect([...(list?.querySelectorAll('option') ?? [])].map((option) => option.getAttribute('value')))
      .toEqual(['shot', 'icon']);
  });

  it('renders the transparent colours as one line and ordered previews', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const colours = field({
      name: 'transparentColors',
      isRegion: false,
      isRegionList: false,
      isColourRows: true,
      isColor: true,
      colours: [
        { colour: '#FFFFFF', tolerance: '' },
        { colour: '#C0C0C0', tolerance: '5' },
      ],
    });
    render(html`<wg-action-rows .field=${colours}></wg-action-rows>`, host);
    const rows = document.querySelector('wg-action-rows') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await rows.updateComplete;

    const colour = rows.shadowRoot?.querySelector('wg-colour-rows') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    expect(colour).not.toBeNull();
    await colour.updateComplete;

    const line = colour.shadowRoot?.querySelector('wg-value-field') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    expect(line).not.toBeNull();
    await line.updateComplete;
    expect(line.shadowRoot?.querySelector('.swatch')).toBeNull();
    expect(colour.shadowRoot?.querySelector('.colour-pick')).not.toBeNull();
    expect(colour.shadowRoot?.querySelectorAll('input[type="color"]')).toHaveLength(0);
    expect(colour.shadowRoot?.querySelectorAll('.colour-swatch')).toHaveLength(2);
    expect(colour.shadowRoot?.querySelectorAll('.swatch-tolerance')).toHaveLength(2);
  });
});