import { html, nothing, type TemplateResult } from 'lit';
import type { LookMark, LookMetadata, LookView } from '../../shared/bridge/generated/types.js';
import { t } from '../../shared/strings/strings.js';
import { markDetail, markShort, outcomeText, roleLabel, scoreText } from './look-view-model.js';

export interface LookViewTemplate {
  view: LookView;
  title: string;
  looking: string;
  needle: string | null;
  highlight: number;
  checked: boolean[];
  filter: string;
  fullscreen: boolean;
  copied: boolean;
  onHighlight(index: number): void;
  onToggle(index: number): void;
  onFilter(value: string): void;
  onAll(): void;
  onInvert(): void;
  onCopy(): void;
  onFullscreen(): void;
  onSaveMarked(): void;
  onSaveRaw(): void;
  onClose(): void;
  onZoomOut(): void;
  onZoomIn(): void;
  onFit(): void;
  onWheel(event: WheelEvent): void;
  onPointerDown(event: PointerEvent): void;
  onPointerUp(event: PointerEvent): void;
  onPointerMove(event: PointerEvent): void;
}

function markSearch(mark: LookMark): string {
  return [roleLabel(mark.role), markDetail(mark), mark.label, String(mark.score)]
    .join(' ')
    .toLowerCase();
}

/**
 * The name of a capture way. Written as one literal per way rather than composed from the method
 * name so the word table generator can see every key the page asks for; a method it does not know
 * is shown as it came.
 */
function wayLabel(method: string): string {
  switch (method) {
    case 'gdi':
      return t('Look.Way.gdi');
    case 'printWindow':
      return t('Look.Way.printWindow');
    case 'graphicsCapture':
      return t('Look.Way.graphicsCapture');
    case 'desktopDuplication':
      return t('Look.Way.desktopDuplication');
    default:
      return method;
  }
}

export function lookViewTemplate(p: LookViewTemplate): TemplateResult {
  const search = p.filter.trim().toLowerCase();
  const shown = p.view.marks.map((mark) => search.length === 0 || markSearch(mark).includes(search));
  return html`
    <section class="look-view ${p.fullscreen ? 'fullscreen' : ''}" aria-label=${t('Look.Title')}>
      ${header(p)}
      <div class="body">
        ${board(p)}
        ${markList(p, shown)}
      </div>
      ${footer(p)}
    </section>
  `;
}

function header(p: LookViewTemplate): TemplateResult {
  const look = p.view;
  const where = look.method.length === 0
    ? ''
    : t('Look.Where')
      .replace('{0}', look.source.length > 0
        ? t('Look.Source.window').replace('{0}', look.source)
        : t('Look.Source.desktop'))
      .replace('{1}', wayLabel(look.method));
  return html`
    <header>
      <div class="head-copy">
        <h2>${p.title}</h2>
        ${p.looking.length > 0 ? html`<p class="hint">${p.looking}</p>` : nothing}
        ${where.length > 0 ? html`<p class="hint">${where}</p>` : nothing}
        ${metadataLines(look.metadata)}
        ${look.note.length > 0 ? html`<p class="hint">${t('Look.Note').replace('{0}', look.note)}</p>` : nothing}
        <p class="outcome">${outcomeText(look)}</p>
        ${p.copied ? html`<p class="hint">${t('Look.TextCopied')}</p>` : nothing}
      </div>
      ${p.needle !== null
        ? html`<figure class="needle"><img src=${p.needle} alt="" /></figure>`
        : nothing}
      <fluent-button appearance="subtle" class="close"
        title=${t('Common.Close')} aria-label=${t('Common.Close')}
        @click=${p.onClose}>✕</fluent-button>
    </header>
  `;
}

function metadataLines(meta: LookMetadata | null): TemplateResult | typeof nothing {
  if (meta === null) {
    return nothing;
  }

  const unknown = t('Look.Meta.Unknown');
  const scale = meta.scalePercent > 0 ? `${meta.scalePercent}%` : unknown;
  const ratio = meta.devicePixelRatio > 0 ? String(meta.devicePixelRatio) : unknown;
  const way = meta.captureMethod.length > 0 ? wayLabel(meta.captureMethod) : unknown;
  const window = meta.targetWindow.length > 0 ? meta.targetWindow : t('Look.Source.desktop');
  const rect = t('Look.Meta.Rect')
    .replace('{0}', String(meta.captureRect.x))
    .replace('{1}', String(meta.captureRect.y))
    .replace('{2}', String(meta.captureRect.width))
    .replace('{3}', String(meta.captureRect.height));

  return html`
    <p class="hint">
      ${t('Look.Meta.Resolution').replace('{0}', String(meta.resolution.width))
        .replace('{1}', String(meta.resolution.height))}
      · ${t('Look.Meta.Scale').replace('{0}', scale)}
      · ${t('Look.Meta.PixelRatio').replace('{0}', ratio)}
    </p>
    <p class="hint">
      ${t('Look.Meta.Render').replace('{0}', meta.renderMethod)}
      · ${t('Look.Meta.Capture').replace('{0}', way)}
    </p>
    <p class="hint">${t('Look.Meta.Window').replace('{0}', window)} · ${rect}</p>
  `;
}

function board(p: LookViewTemplate): TemplateResult {
  return html`
    <div class="board-wrap" id="look-board-wrap">
      <canvas class="board"
        @pointerdown=${p.onPointerDown}
        @pointerup=${p.onPointerUp}
        @pointermove=${p.onPointerMove}
        @wheel=${p.onWheel}
        @contextmenu=${(event: Event) => event.preventDefault()}
      ></canvas>
      <canvas class="markers" aria-hidden="true"></canvas>
    </div>
  `;
}

function markList(p: LookViewTemplate, shown: boolean[]): TemplateResult {
  return html`
    <aside class="marks">
      <div class="marks-head">
        <h3>${t('Look.Marks')}</h3>
        <fluent-button appearance="subtle" @click=${p.onAll}>${t('Look.SelectAll')}</fluent-button>
        <fluent-button appearance="subtle" @click=${p.onInvert}>${t('Look.Invert')}</fluent-button>
        <fluent-button appearance="subtle" @click=${p.onCopy}>${t('Look.CopyMarks')}</fluent-button>
      </div>
      <input class="filter" .value=${p.filter}
        placeholder=${t('Look.FilterMarks')} aria-label=${t('Look.FilterMarks')}
        @input=${(event: Event) => p.onFilter((event.target as HTMLInputElement).value)} />
      <div class="mark-list">
        ${p.view.marks.map((mark: LookMark, index: number) => shown[index]
          ? markRow(p, mark, index)
          : nothing)}
      </div>
    </aside>
  `;
}

function markRow(p: LookViewTemplate, mark: LookMark, index: number): TemplateResult {
  const short = markShort(mark, p.view);
  return html`
    <div class="mark ${index === p.highlight ? 'highlight' : ''}"
      data-mark=${index}
      @mouseenter=${() => p.onHighlight(index)}
      @mouseleave=${() => p.onHighlight(-1)}>
      <input type="checkbox" class="pick" .checked=${p.checked[index] !== false}
        aria-label=${roleLabel(mark.role)}
        @change=${() => p.onToggle(index)} />
      <span class="chip ${mark.role}"></span>
      <span class="mark-copy">
        <span class="role">${roleLabel(mark.role)}</span>
        <span class="detail">${markDetail(mark)}</span>
        ${mark.label.length > 0 ? html`
          <span class="reading">
            <span class="tag">${t('Look.ReadTag')}</span>
            <code>${mark.label}</code>
          </span>
        ` : nothing}
        ${short !== null ? html`<span class="short">${short}</span>` : nothing}
      </span>
      <span class="score">${mark.role === 'area' ? '' : scoreText(mark.score, p.view.kind)}</span>
    </div>
  `;
}

function footer(p: LookViewTemplate): TemplateResult {
  return html`
    <footer>
      <fluent-button appearance="subtle" @click=${p.onZoomOut}>−</fluent-button>
      <fluent-button appearance="subtle" @click=${p.onZoomIn}>+</fluent-button>
      <fluent-button appearance="subtle" @click=${p.onFit}>${t('Look.ZoomFit')}</fluent-button>
      <fluent-button appearance="subtle" @click=${p.onFullscreen}>
        ${p.fullscreen ? t('Look.FullScreenExit') : t('Look.FullScreen')}
      </fluent-button>
      <fluent-button appearance="subtle" @click=${p.onSaveRaw}>${t('Look.SaveRaw')}</fluent-button>
      <fluent-button appearance="accent" @click=${p.onSaveMarked}>${t('Look.Save')}</fluent-button>
    </footer>
  `;
}