import { html, nothing, type TemplateResult } from 'lit';
import type { LookMetadata, RunLook, RunState } from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';
import { outcomeText, whereText } from '../look/index.js';
import '../look/index.js';

/**
 * 页面自己也记一份取景历史时用的条数，与程序侧 LookHistory.Kept 相同：运行中不断有新画面，
 * 整份状态却要等下一次回复才来，这中间的列表由页面自己长。
 */
export const LOOKS_KEPT = 20;

/** 运行面板取景区要做的几件事：换一张、回到最新、打开完整查看、关闭查看器。 */
export interface LookActions {
  select(stepId: string): void;
  latest(): void;
  open(stepId: string): void;
  close(): void;
  save(marked: boolean): void;
}

export interface LookViewerState {
  open: boolean;
  stepId: string;
  image: string | null;
  needle: string | null;
  error: string;
  notice: string;
}

/**
 * 这一步看到了什么：上面是正在看的那张缩略图与摘要，下面是全部取景（按步骤去重，最新的在最后）。
 * 点缩略图只换正在看哪一张，既不重跑，也不重新取景；点大图才向程序要完整分辨率。
 */
export function renderLooks(
  run: RunState | null,
  actions: LookActions,
  viewer: LookViewerState,
): TemplateResult | typeof nothing {
  if (!run) {
    return nothing;
  }

  const looks = run.looks ?? [];
  const active = run.look;
  const viewerLook = viewer.open
    ? (looks.find((look) => look.stepId === viewer.stepId)
      ?? (active?.stepId === viewer.stepId ? active : null))
    : active;
  if (!active && looks.length === 0 && !viewer.open) {
    return html`<div class="looks"><p class="hint">${t('Run.NoLook')}</p></div>`;
  }

  return html`
    <div class="looks" aria-label=${t('Look.Title')}>
      ${active ? activeCard(active, actions) : nothing}
      ${run.lookPinned ? html`
        <div class="look-pinned">
          <span>${t('Look.Pinned')}</span>
          <fluent-button appearance="subtle" @click=${() => actions.latest()}>
            ${t('Look.Latest')}
          </fluent-button>
        </div>
      ` : nothing}
      ${looks.length === 0 ? nothing : html`
        <div class="look-thumbs">
          ${looks.map((look) => html`
            <button type="button" class=${look.stepId === run.activeLook ? 'look-thumb active' : 'look-thumb'}
              title=${t('Run.OpenLook')} data-step=${look.stepId}
              @click=${() => actions.select(look.stepId)}>
              <img src=${look.view.image} alt="" />
              <span>${caption(look)}</span>
            </button>
          `)}
        </div>
      `}
      ${viewer.open ? renderViewer(viewerLook, viewer, actions) : nothing}
    </div>
  `;
}

function activeCard(look: RunLook, actions: LookActions): TemplateResult {
  const found = look.view.marks.filter((mark) => mark.role === 'candidate' || mark.role === 'hit');
  return html`
    <div class="look-card">
      <div class="look-copy">
        <div class="look-step">${caption(look)}</div>
        <div class="look-summary">${outcomeText(look.view)}</div>
        <div class="look-detail">${whereText(look.view)}</div>
        <div class="look-detail">${metadataSummary(look.metadata ?? look.view.metadata)}</div>
        <div class="look-count">${t('Look.FoundCount').replace('{0}', String(found.length))}</div>
        <fluent-button appearance="accent" @click=${() => actions.open(look.stepId)}>
          ${t('Look.OpenFull')}
        </fluent-button>
      </div>
      <button type="button" class="look-preview" title=${t('Look.OpenFull')}
        @click=${() => actions.open(look.stepId)}>
        <img src=${look.view.image} alt="" />
      </button>
    </div>
  `;
}

function renderViewer(look: RunLook | null, viewer: LookViewerState,
  actions: LookActions): TemplateResult {
  if (!viewer.open || look === null) {
    return html`
      <div class="look-modal" role="dialog" aria-modal="true">
        <div class="look-dialog">
          <p class="look-error">${viewer.error || t('Run.NoLook')}</p>
          <fluent-button appearance="subtle" @click=${() => actions.close()}>
            ${t('Common.Close')}
          </fluent-button>
        </div>
      </div>
    `;
  }

  const view = viewer.image === null
    ? look.view
    : {
      ...look.view,
      image: viewer.image,
      imageWidth: look.view.frameWidth,
      imageHeight: look.view.frameHeight,
    };

  return html`
    <div class="look-modal" role="dialog" aria-modal="true">
      <div class="look-dialog">
        ${viewer.error.length > 0 ? html`<p class="look-error">${viewer.error}</p>` : nothing}
        ${viewer.notice.length > 0 ? html`<p class="look-notice">${viewer.notice}</p>` : nothing}
        <wg-look-view
          .view=${view}
          .title=${t('Look.Step').replace('{0}', look.type).replace('{1}', look.stepId)}
          .looking=${look.looking}
          .needle=${viewer.needle}
          @look-close=${() => actions.close()}
          @look-save=${(event: CustomEvent<{ marked: boolean }>) => actions.save(event.detail.marked)}
        ></wg-look-view>
      </div>
    </div>
  `;
}

/** 缩略图下面那一行：哪一步的、用哪种动作看的、找的是什么。 */
function caption(look: RunLook): string {
  return `${look.stepId} · ${look.type}${look.looking ? ' · ' + look.looking : ''}`;
}

/** 取景摘要：这一帧多大、当时的缩放是多少，用来先分清是取景错了还是预览画错了。 */
function metadataSummary(meta: LookMetadata | null): string {
  if (meta === null) {
    return '';
  }

  const scale = meta.scalePercent > 0 ? `${meta.scalePercent}%` : t('Look.Meta.Unknown');
  return `${meta.resolution.width}×${meta.resolution.height} · `
    + t('Look.Meta.Scale').replace('{0}', scale);
}