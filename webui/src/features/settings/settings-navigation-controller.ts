import type { ReactiveController, ReactiveControllerHost } from 'lit';

export interface SettingsNavigationHost extends ReactiveControllerHost {
  readonly renderRoot: HTMLElement | DocumentFragment;
}

/**
 * The settings page's own navigation: the search hides cards, the rail marks the section being
 * read, and jumping scrolls to it. Kept out of the page so it can be read and changed on its own.
 */
export class SettingsNavigationController implements ReactiveController {
  search = '';

  activeSection = 'general';

  noMatch = false;

  /** A jump owns the rail until its smooth scroll has had time to move the cards. */
  private jumpUntil = 0;

  private scrollQueued = false;

  constructor(private readonly host: SettingsNavigationHost) {
    host.addController(this);
  }

  hostConnected(): void {
    this.activeSection = 'general';
  }

  jump(key: string): void {
    this.activeSection = key;
    this.jumpUntil = Date.now() + 900;
    this.host.requestUpdate();

    const content = this.content();
    const card = this.node(key);
    if (!content || !card) {
      return;
    }

    // Scroll the settings pane itself. scrollIntoView can also move the surrounding workbench,
    // which leaves the chosen card under the search row instead of at its top.
    const top = content.scrollTop
      + card.getBoundingClientRect().top
      - content.getBoundingClientRect().top;
    content.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  setSearch(value: string): void {
    this.search = value;
    this.host.requestUpdate();
  }

  readonly scroll = (): void => {
    if (this.scrollQueued) {
      return;
    }

    this.scrollQueued = true;
    requestAnimationFrame(() => {
      this.scrollQueued = false;
      this.updateActiveSection();
    });
  };

  private node(key: string): HTMLElement | null {
    return this.host.renderRoot.querySelector<HTMLElement>(`[data-settings-section="${key}"]`);
  }

  private content(): HTMLElement | null {
    return this.host.renderRoot.querySelector<HTMLElement>('.content');
  }

  private cards(): HTMLElement[] {
    return [...this.host.renderRoot.querySelectorAll<HTMLElement>('.cards > .card')];
  }

  /** Called after every render: a card that Lit replaced must be hidden again. */
  apply(): void {
    const wanted = this.search.trim().toLocaleLowerCase();
    let visible = 0;
    for (const card of this.cards()) {
      card.hidden = wanted.length > 0
        && !(card.textContent ?? '').toLocaleLowerCase().includes(wanted);
      if (!card.hidden) {
        visible++;
      }
    }

    const noMatch = wanted.length > 0 && visible === 0;
    if (noMatch !== this.noMatch) {
      this.noMatch = noMatch;
      this.host.requestUpdate();
    }

    this.updateActiveSection();
  }

  /** 卡片滚到搜索栏下方就算正在看：左侧分类跟着亮，长页面里知道自己在哪一段。 */
  private updateActiveSection(): void {
    if (Date.now() < this.jumpUntil) {
      return;
    }

    const content = this.content();
    if (!content) {
      return;
    }

    const top = content.getBoundingClientRect().top + 12;
    const cards = this.cards();
    let current = '';
    for (const card of cards) {
      if (!card.hidden && card.getBoundingClientRect().top <= top) {
        current = card.dataset['settingsSection'] ?? '';
      }
    }

    // The last card of a long pane may not be able to reach the top. At the end of the scroll
    // range the user is reading the last visible section, so marking the previous one would be
    // wrong even though its card is the last one above the threshold.
    if (content.scrollTop + content.clientHeight >= content.scrollHeight - 2) {
      current = [...cards].reverse()
        .find((card) => !card.hidden)?.dataset['settingsSection'] ?? current;
    }

    if (current.length > 0 && current !== this.activeSection) {
      this.activeSection = current;
      this.host.requestUpdate();
    }
  }
}