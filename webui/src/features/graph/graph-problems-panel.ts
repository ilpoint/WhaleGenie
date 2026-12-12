import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { t } from '../../shared/strings/strings.js';
import { pointsAt, problemText } from './graph-problems.js';
import type { GraphProblem } from './graph-validation.js';

/**
 * The problems of the graph on the page, newest state first. A problem that names a node is a
 * button: the page brings that node into view, so "which node is this" is one click away.
 */
@customElement('wg-graph-problems')
export class GraphProblemsPanel extends LitElement {
  @property({ attribute: false }) problems: readonly GraphProblem[] = [];

  static styles = css`
    :host {
      display: block;
      max-height: 160px;
      overflow: auto;
      color: var(--colorNeutralForeground1);
      background: var(--colorNeutralBackground2);
      border-bottom: 1px solid var(--colorNeutralStroke2);
      font: var(--fontFamilyBase, 13px system-ui);
    }
    .title {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      font-weight: 600;
    }
    .count {
      color: var(--colorPaletteRedForeground2, var(--colorNeutralForeground3));
    }
    ul {
      margin: 0;
      padding: 0 0 6px;
      list-style: none;
    }
    li {
      padding: 2px 12px;
    }
    button {
      width: 100%;
      text-align: left;
      color: inherit;
      background: none;
      border: none;
      border-radius: var(--borderRadiusMedium, 4px);
      padding: 4px 8px;
      font: inherit;
      cursor: pointer;
    }
    button:hover {
      background: var(--colorNeutralBackground1Hover);
    }
  `;

  render() {
    if (this.problems.length === 0) {
      return nothing;
    }

    return html`
      <div class="title">${t('Graph.Problems')}<span class="count">${this.problems.length}</span></div>
      <ul>
        ${this.problems.map((problem) => this.renderProblem(problem))}
      </ul>
    `;
  }

  private renderProblem(problem: GraphProblem) {
    const text = problemText(problem, t);
    if (!pointsAt(problem)) {
      return html`<li>${text}</li>`;
    }

    return html`
      <li>
        <button type="button" @click=${() => this.point(problem)}>${text}</button>
      </li>
    `;
  }

  private point(problem: GraphProblem): void {
    this.dispatchEvent(new CustomEvent('problem-focus', {
      detail: { nodeId: problem.nodeId, edgeId: problem.edgeId, path: problem.path },
    }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wg-graph-problems': GraphProblemsPanel;
  }
}
