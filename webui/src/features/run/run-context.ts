import { html, nothing, type TemplateResult } from 'lit';
import type { RunState } from '../../shared/bridge/protocol.js';
import { t } from '../../shared/strings/strings.js';

export interface ContextActions {
  argument(name: string, value: string): void;
  answer(kind: string, choice: string, text: string): void;
}

/** Parameters and questions sit directly under the command bar, before the step workspace. */
export function renderRunContext(run: RunState, actions: ContextActions): TemplateResult | typeof nothing {
  const args = run.arguments ?? [];
  const swapNote = run.swapNote ?? '';
  const missing = args.some((argument) => argument.required && argument.missing);
  const hasContext = args.length > 0 || run.isAskingUser || run.isAsking || swapNote.length > 0;
  if (!hasContext) {
    return nothing;
  }

  return html`
    <div class="context">
      ${swapNote.length > 0 ? html`<p class="swap">${swapNote}</p>` : nothing}
      ${missing ? html`<p class="banner inline">${t('Run.MissingArguments')}</p>` : nothing}
      ${args.length > 0 ? html`
        <section class="args" aria-label=${t('Run.Arguments')}>
          <h3>${t('Run.Arguments')}</h3>
          <div class="args-grid">
            ${args.map((argument) => html`
              <label class="arg ${argument.missing ? 'missing' : ''}">
                <span class="arg-label">${argument.label}${argument.required ? ' *' : ''}</span>
                <input .value=${argument.value}
                  @change=${(event: Event) => actions.argument(argument.name, (event.target as HTMLInputElement).value)} />
                <span class="hint">${argument.hint}</span>
              </label>
            `)}
          </div>
        </section>
      ` : nothing}
      ${ask(run, actions)}
    </div>
  `;
}

function ask(run: RunState, actions: ContextActions): TemplateResult | typeof nothing {
  if (run.isAskingUser) {
    return html`
      <section class="ask" role="alertdialog" aria-live="assertive">
        <div>${run.question}</div>
        ${run.wantsTypedAnswer ? html`
          <input id="run-answer" .value=${run.answerText}
            @keydown=${(event: KeyboardEvent) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                const text = (event.target as HTMLInputElement).value;
                actions.answer('user', 'ok', text);
              }
            }} />
        ` : nothing}
        <div class="ask-actions">
          <fluent-button appearance="accent"
            @click=${(event: Event) => actions.answer('user', 'ok', typedAnswer(event, run))}>${t('Common.Ok')}</fluent-button>
          <fluent-button appearance="subtle"
            @click=${(event: Event) => actions.answer('user', 'cancel', typedAnswer(event, run))}>${t('Common.Cancel')}</fluent-button>
        </div>
      </section>
    `;
  }

  if (run.isAsking) {
    return html`
      <section class="ask" role="alertdialog" aria-live="assertive">
        <div>${run.question}</div>
        <div class="ask-actions">
          <fluent-button appearance="accent"
            @click=${() => actions.answer('failure', 'retry', '')}>${t('Run.AskRetry')}</fluent-button>
          <fluent-button appearance="subtle"
            @click=${() => actions.answer('failure', 'skip', '')}>${t('Run.AskSkip')}</fluent-button>
          <fluent-button appearance="subtle"
            @click=${() => actions.answer('failure', 'stop', '')}>${t('Run.AskStop')}</fluent-button>
        </div>
      </section>
    `;
  }

  return nothing;
}

function typedAnswer(event: Event, run: RunState): string {
  const section = (event.currentTarget as HTMLElement).closest('.ask');
  return section?.querySelector<HTMLInputElement>('input')?.value ?? run.answerText;
}