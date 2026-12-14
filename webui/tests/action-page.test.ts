import { describe, expect, it } from 'vitest';
import { WgActionPage } from '../src/features/graph/popup/action-page.js';
import type { EditorActionField, EditorActionRow } from '../src/features/graph/popup/popup-types.js';

/**
 * An action page whose node has parameters the graph feeds. A fed parameter is drawn by the
 * dialog above the page, so the page itself leaves its field out.
 */
/**
 * A switch: the one field kind the page draws without another component of its own, so the test
 * reads what the page itself decided to draw.
 */
function cell(name: string): EditorActionField {
  return {
    name, label: name, kind: 'Bool', value: 'false', isApplicable: true, isMissing: false, required: false,
    takesFormula: false, hint: '', jitterRange: '', channelNote: '',
  } as unknown as EditorActionField;
}

function row(cells: EditorActionField[], picker: EditorActionRow['picker'] = null): EditorActionRow {
  return {
    groupKey: '', groupTitle: '', groupHint: '', groupIndex: 0, isGroupStart: true, isQuad: false, cells, picker,
  };
}

async function mount(rows: EditorActionRow[], locked: string[] = [], compact = false): Promise<WgActionPage> {
  const page = new WgActionPage();
  page.rows = rows;
  page.compact = compact;
  page.locked = new Set(locked);
  document.body.append(page);
  await page.updateComplete;
  return page;
}

function fields(page: WgActionPage): string[] {
  return [...page.shadowRoot!.querySelectorAll('wg-action-field')]
    .map((field) => (field as unknown as { field: EditorActionField }).field.name);
}

describe('an action page with fed parameters', () => {
  it('draws every field when nothing is fed', async () => {
    const page = await mount([row([cell('x'), cell('y')]), row([cell('place')])]);

    expect(fields(page)).toEqual(['x', 'y', 'place']);
  });

  it('leaves out the field of a fed parameter and keeps its neighbours', async () => {
    const page = await mount([row([cell('x'), cell('y'), cell('width')])], ['y']);

    expect(fields(page)).toEqual(['x', 'width']);
  });

  it('leaves out a row whose every parameter is fed', async () => {
    const page = await mount([row([cell('place')]), row([cell('button')])], ['place']);

    expect(fields(page)).toEqual(['button']);
    expect(page.shadowRoot!.querySelectorAll('section.group')).toHaveLength(1);
  });

  it('keeps the picker of a row whose first parameter is not fed', async () => {
    const page = await mount([row([cell('x')], { kind: 'point', label: '取点', hint: '', mode: 'point' })], ['y']);

    expect(page.shadowRoot!.querySelectorAll('button.chip')).toHaveLength(1);
  });

  it('drops the picker of a row whose first parameter is fed', async () => {
    const page = await mount([row([cell('x')], { kind: 'point', label: '取点', hint: '', mode: 'point' })], ['x']);

    expect(page.shadowRoot!.querySelectorAll('button.chip')).toHaveLength(0);
  });

  it('draws each compact row as a single column', async () => {
    const page = await mount([row([cell('x'), cell('y')])], [], true);

    expect(page.shadowRoot!.querySelector('.row.compact')).not.toBeNull();
    expect(page.shadowRoot!.querySelector('wg-action-field[compact]')).not.toBeNull();
  });
});
