import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type {
  GraphTriggerCommand,
  GraphTriggerSnapshot,
  GraphTriggersSnapshot,
} from '../../shared/bridge/generated/types.js';
import { triggerOfNodeId, type GraphTriggers } from './graph-triggers.js';
import './trigger-details.js';

/**
 * The trigger entries of the macro the page edits, and the window one entry's details open in. The
 * entries belong to the project rather than to the macro body, so this element talks to the host
 * itself; the page around it hears `triggers-change` and draws what that says.
 */
@customElement('wg-trigger-window')
export class TriggerWindow extends LitElement {
  @property({ attribute: false })
  client: GraphTriggers | null = null;

  @state()
  private snapshot: GraphTriggersSnapshot | null = null;

  @state()
  private opened: string | null = null;

  /** Whether the keys are being held back from the page while the window is open. */
  private listening = false;

  static styles = css`
    :host {
      display: contents;
    }
    .backdrop {
      position: absolute;
      inset: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: center;
      background: color-mix(in srgb, var(--colorNeutralForeground1) 28%, transparent);
    }
    .dialog {
      width: min(560px, calc(100% - 48px));
      max-height: calc(100% - 48px);
      overflow: auto;
      border: 1px solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusLarge, 8px);
      background: var(--colorNeutralBackground1);
      box-shadow: 0 8px 32px color-mix(in srgb, var(--colorNeutralForeground1) 24%, transparent);
    }
  `;

  protected firstUpdated(): void {
    void this.reload();
  }

  protected updated(): void {
    // A key pressed outside the window must not reach the canvas behind it, wherever the focus is.
    // The listener sits on the window itself in the capture phase, which is the only place that
    // sees every key before the page's own handlers do.
    const open = this.opened !== null;
    if (open === this.listening) {
      return;
    }

    this.listening = open;
    if (open) {
      window.addEventListener('keydown', this.onWindowKey, true);
    } else {
      window.removeEventListener('keydown', this.onWindowKey, true);
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.onWindowKey, true);
    this.listening = false;
  }

  /** Reads the entries again: the macro on the page or the host's language changed. */
  async reload(): Promise<void> {
    const client = this.client;
    if (!client) {
      return;
    }

    try {
      this.adopt(await client.read());
    } catch {
      // A host without the command leaves the canvas as it was; the page shows no entries.
    }
  }

  /** Opens the details of the entry a drawn node stands for. */
  open(nodeId: string): void {
    const entry = triggerOfNodeId(nodeId, this.snapshot?.entries ?? []);
    if (entry) {
      this.opened = entry.id;
    }
  }

  /** Adds an entry of this kind and opens it. */
  add(kind: string): void {
    const client = this.client;
    if (!client) {
      return;
    }

    void this.attempt(async () => {
      const before = new Set(this.snapshot?.entries.map((entry) => entry.id) ?? []);
      const snapshot = await client.send({ kind: 'add', triggerKind: kind });
      this.adopt(snapshot);
      const added = snapshot.entries.find((entry) => !before.has(entry.id));
      if (added) {
        this.opened = added.id;
      }
    });
  }

  /** Whether an entry's details are open; the page holds the canvas's keys back while they are. */
  get isOpen(): boolean {
    return this.opened !== null;
  }

  render() {
    const entry = this.openedEntry;
    return entry ? html`
      <div class="backdrop" @click=${this.close}>
        <div class="dialog" role="dialog" aria-modal="true" @keydown=${this.onDialogKey}
          @click=${(event: Event) => event.stopPropagation()}>
          <wg-trigger-details .trigger=${entry} .command=${this.onCommand} @close=${this.close}></wg-trigger-details>
        </div>
      </div>
    ` : nothing;
  }

  private get dialog(): HTMLElement | null {
    return this.renderRoot.querySelector('.dialog');
  }

  /** Escape inside the window closes it, unless a capture or the rule form took the key. */
  private readonly onDialogKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      this.opened = null;
    }
  };

  /** Escape outside the window closes it; any other key pressed out there stops there. */
  private readonly onWindowKey = (event: KeyboardEvent): void => {
    if (this.opened === null || this.dialog === null || event.composedPath().includes(this.dialog)) {
      return;
    }

    if (event.key === 'Escape' && !event.defaultPrevented) {
      this.opened = null;
    }

    event.stopPropagation();
  };

  private get openedEntry(): GraphTriggerSnapshot | null {
    if (this.opened === null) {
      return null;
    }

    return this.snapshot?.entries.find((entry) => entry.id === this.opened) ?? null;
  }

  private adopt(snapshot: GraphTriggersSnapshot): void {
    this.snapshot = snapshot;
    if (this.opened !== null && !snapshot.entries.some((entry) => entry.id === this.opened)) {
      this.opened = null;
    }
    this.dispatchEvent(new CustomEvent<GraphTriggersSnapshot>('triggers-change', {
      detail: snapshot,
      bubbles: true,
      composed: true,
    }));
  }

  private readonly onCommand = (command: GraphTriggerCommand): void => {
    const client = this.client;
    if (!client) {
      return;
    }

    void this.attempt(async () => {
      this.adopt(await client.send(command));
    });
  };

  private readonly close = (): void => {
    this.opened = null;
  };

  /** One command; the host's refusal becomes a notice the page shows. */
  private async attempt(work: () => Promise<void>): Promise<void> {
    try {
      await work();
      this.dispatchEvent(new CustomEvent('graph-notice', { detail: null, bubbles: true, composed: true }));
    } catch (error) {
      this.dispatchEvent(new CustomEvent('graph-notice', { detail: error, bubbles: true, composed: true }));
    }
  }
}
