import { html, type TemplateResult } from 'lit';
import { icon } from '../../shared/icons.js';
import { t } from '../../shared/strings/strings.js';

/** One follow switch for a scrolling pane; the label changes when the pane stops following. */
export function renderFollowToggle(follow: boolean, followingLabel: string,
  stoppedLabel: string, change: (follow: boolean) => void): TemplateResult {
  const label = follow ? followingLabel : stoppedLabel;
  return html`
    <button class="follow-toggle ${follow ? 'active' : ''}" type="button"
      aria-pressed=${String(follow)} title=${t(label)}
      @click=${() => change(!follow)}>
      ${icon('arrow-down')}<span>${t(label)}</span>
    </button>
  `;
}