import '@hidemikimura/canvas-flow/lit';
import type { CanvasFlowEditor } from '@hidemikimura/canvas-flow/lit';
import { fromCanvasGraph, toCanvasGraph, type CanvasGraph } from './graph-adapter.js';
import { applyOps, planSync, type CanvasSurface } from './graph-sync.js';
import type { GraphDocument } from './graph-model.js';
import { highlightKind, type NodeHighlight } from './run-highlight.js';

/**
 * The only file that imports the canvas component. It owns the element's lifecycle, the theme
 * mapping from Fluent tokens, and the conversion between the file model and the canvas shape.
 * The built-in toolbar, search and context menu are disabled: their wording is not ours.
 */
export class GraphEditor {
  readonly element: CanvasFlowEditor;

  private document: GraphDocument | null = null;
  private changeHandler: ((document: GraphDocument) => void) | null = null;
  private selectHandler: ((nodeId: string | null) => void) | null = null;
  private gestureHandler: ((active: boolean) => void) | null = null;
  private displayName: ((type: string) => string) | null = null;
  private highlights: Map<string, NodeHighlight> | null = null;
  private readyHandler: (() => void) | null = null;
  private suppressChange = false;
  private ready = false;

  constructor(host: HTMLElement) {
    this.element = document.createElement('canvas-flow-editor') as CanvasFlowEditor;
    this.element.toolbar = false;
    this.element.contextMenu = false;
    this.element.minimap = true;
    this.element.style.display = 'block';
    this.element.style.width = '100%';
    this.element.style.height = '100%';
    host.append(this.element);

    this.element.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);

    this.element.addEventListener('ready', () => {
      this.ready = true;
      this.applyTheme();
      if (this.document) {
        this.syncIntoCanvas(this.document);
      }
      this.readyHandler?.();
    });

    this.element.addEventListener('graph-change', () => {
      if (!this.document || this.suppressChange) {
        return;
      }

      this.document = fromCanvasGraph(this.document, this.element.toJSON() as CanvasGraph);
      this.changeHandler?.(this.document);
    });

    this.element.addEventListener('selection-change', (event) => {
      this.selectHandler?.(event.detail.nodes[0] ?? null);
    });
  }

  onReady(handler: () => void): void {
    this.readyHandler = handler;
    if (this.ready) {
      handler();
    }
  }

  onChange(handler: ((document: GraphDocument) => void) | null): void {
    this.changeHandler = handler;
  }

  /** The node the canvas has selected, or null while nothing is; the first one when several are. */
  onSelect(handler: ((nodeId: string | null) => void) | null): void {
    this.selectHandler = handler;
  }

  /**
   * Whether a pointer gesture on the canvas is open. A drag reports a change for every step; the
   * document history wants one step for the whole gesture.
   */
  onGesture(handler: ((active: boolean) => void) | null): void {
    this.gestureHandler = handler;
  }

  /** The name a node without a title of its own shows; the page hands over the localized one. */
  setDisplayName(nameOf: ((type: string) => string) | null): void {
    this.displayName = nameOf;
  }

  /**
   * Brings the canvas in line with a document. Nothing is reloaded: the component keeps its
   * selection, its viewport and its own history, and only what differs is touched.
   */
  sync(document: GraphDocument): void {
    this.document = document;
    if (this.ready) {
      this.syncIntoCanvas(document);
    }
  }

  private syncIntoCanvas(document: GraphDocument): void {
    if (!this.element.editor) {
      return;
    }

    const current = this.element.toJSON() as CanvasGraph;
    const ops = planSync(current, toCanvasGraph(document, this.displayName ?? undefined));
    // A change made through the component's API raises its graph-change as well; without this guard
    // the page would treat its own sync as an edit and record an undo step for it.
    this.suppressChange = true;
    try {
      applyOps(this.surface(), ops);
    } finally {
      this.suppressChange = false;
    }
  }

  private surface(): CanvasSurface {
    const element = this.element;
    return {
      addNode: (node) => {
        element.addNode(node);
      },
      removeNode: (id) => {
        element.removeNode(id);
      },
      updateNode: (id, patch) => {
        element.updateNode(id, patch);
      },
      addEdge: (edge) => {
        element.addEdge(edge);
      },
      removeEdge: (id) => {
        element.removeEdge(id);
      },
      addGroup: (group) => {
        element.addGroup(group);
      },
      updateGroup: (id, patch) => {
        element.updateGroup(id, patch);
      },
      removeGroup: (id) => {
        element.removeGroup(id);
      },
      requestRender: () => {
        element.editor?.requestRender();
      },
    };
  }

  read(): GraphDocument | null {
    return this.document;
  }

  /** Brings a node into view; a problem that names one points at it this way. */
  focus(nodeId: string): void {
    this.element.focusNode(nodeId, { animate: true });
  }

  /** Outlines the running node and any armed breakpoints; colours come from Fluent tokens. */
  setRunHighlights(highlights: Map<string, NodeHighlight>): void {
    this.highlights = highlights;
    this.paintHighlights();
  }

  /**
   * Paints the outlines from the tokens as they are now. A token the theme does not define leaves
   * the stroke alone rather than falling back to a colour of the page's own.
   */
  private paintHighlights(): void {
    const highlights = this.highlights;
    if (!highlights) {
      return;
    }

    const style = getComputedStyle(document.documentElement);
    const current = style.getPropertyValue('--colorStrokeFocus2').trim();
    const breakpoint = style.getPropertyValue('--colorPaletteMarigoldBorder2').trim();
    const neutral = style.getPropertyValue('--colorNeutralStroke1').trim();

    this.suppressChange = true;
    try {
      for (const node of this.document?.nodes ?? []) {
        const kind = highlightKind(highlights.get(node.id));
        const stroke = kind === 'current' ? current : kind === 'breakpoint' ? breakpoint : neutral;
        this.element.updateNode(node.id, {
          style: {
            ...(stroke.length > 0 ? { stroke } : {}),
            strokeWidth: kind ? 3 : 1,
          },
        });
      }
    } finally {
      this.suppressChange = false;
    }
  }

  /** Fluent tokens to the canvas component's theme: the page owns the palette, not the library. */
  applyTheme(): void {
    const editor = this.element.editor;
    if (!editor) {
      return;
    }

    const style = getComputedStyle(document.documentElement);
    editor.setTheme({
      background: style.getPropertyValue('--colorNeutralBackground1').trim(),
      node: {
        fill: style.getPropertyValue('--colorNeutralBackground2').trim(),
        titleColor: style.getPropertyValue('--colorNeutralForeground1').trim(),
      },
    });
    // The outlines were painted with the tokens of the previous theme; paint them again.
    this.paintHighlights();
  }

  dispose(): void {
    this.element.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.element.remove();
  }

  private readonly onPointerDown = (): void => {
    this.gestureHandler?.(true);
  };

  private readonly onPointerUp = (): void => {
    this.gestureHandler?.(false);
  };
}
