import type { ReactiveControllerHost } from 'lit';
import { StoreController } from '../../shared/lit/store-controller.js';
import { displayName, sourcesOf } from './graph-feeds.js';
import { serializeGraph } from './graph-model.js';
import { feedsOf } from './graph-node-form.js';
import type { GraphWorkbench } from './graph-workbench.js';
import { popup } from './popup/popup-store.js';
import type { GraphNodeFormResult, PopupDraft } from './popup/popup-types.js';

/**
 * The page's end of the node form. The popup keeps the draft and never touches a document: this
 * redraws the element with the popup's state, opens a node's draft over the subgraph the node
 * lives in, and writes a confirmed draft back through the workbench as one undo step.
 */
export class NodePopup {
  private openedId = '';
  private catalogueAsked = false;

  constructor(host: ReactiveControllerHost) {
    new StoreController<void>(host, popup);
  }

  /** The value window the popup's draft opened, or null while none is open. */
  get snapshot() {
    return popup.get().valueEditor;
  }

  readonly command = (action: string, params?: Record<string, unknown>): void => {
    void popup.value.valueCommand(action, params ?? {});
  };

  readonly confirmValue = (): void => {
    void popup.value.confirmValue();
  };

  readonly cancelValue = (): void => {
    void popup.value.cancelValue();
  };

  /**
   * Opens the draft of the node a canvas id stands for. The host reads the subgraph the node lives
   * in and the node's own id in it; an id the macro no longer holds opens nothing. What the graph
   * says about where the node's values come from goes along: the links it already has, the pins it
   * turned on and the upstream results each parameter could take.
   */
  open(workbench: GraphWorkbench, flowId: string, macro: string, nameOf: (type: string) => string): void {
    const found = workbench.locate(flowId);
    if (!found) {
      return;
    }

    this.openedId = flowId;
    const draft: PopupDraft = {
      feeds: feedsOf(found.list, found.node.id).map((feed) => ({
        ...feed,
        source: displayName(
          found.list.nodes.find((candidate) => candidate.id === feed.from.node) ?? found.node, nameOf),
      })),
      pins: [...found.node.pins],
      sources: sourcesOf(found.list, found.node, nameOf),
    };
    void popup.action.openNode(serializeGraph(found.list), found.node.id, macro, draft);

    // The condition editor lists the host's shared tables, which a draft does not carry. One ask
    // for the page is enough, and it goes behind the open so a slow table never holds the form back.
    if (!this.catalogueAsked) {
      this.catalogueAsked = true;
      void popup.ensureCatalogue();
    }
  }

  /** Applies an automatic save while the floating editor stays open. */
  save(workbench: GraphWorkbench | null, event: Event): void {
    const result = (event as CustomEvent<GraphNodeFormResult>).detail;
    if (!workbench || !result || result.isNew || this.openedId.length === 0) {
      return;
    }

    workbench.applyFormResult(this.openedId, result);
  }

  /**
   * Applies what the popup confirmed for the node it was opened on, and selects that node. A new
   * step (`isNew`) is not added yet: the page has no place to put it.
   */
  async confirm(workbench: GraphWorkbench | null, event: Event): Promise<void> {
    const result = (event as CustomEvent<GraphNodeFormResult>).detail;
    const flowId = this.openedId;
    this.openedId = '';
    if (!workbench || !result || result.isNew || flowId.length === 0) {
      return;
    }

    if (workbench.applyFormResult(flowId, result)) {
      workbench.select(flowId);
    }
  }
}
