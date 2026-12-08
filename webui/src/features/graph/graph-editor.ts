import '@hidemikimura/canvas-flow/lit';
import type { CanvasFlowEditor } from '@hidemikimura/canvas-flow/lit';
import { fromCanvasGraph, toCanvasGraph } from './graph-adapter.js';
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

    this.element.addEventListener('ready', () => {
      this.ready = true;
      this.applyTheme();
      if (this.document) {
        this.loadIntoCanvas(this.document);
      }
      this.readyHandler?.();
    });

    this.element.addEventListener('graph-change', () => {
      if (!this.document || this.suppressChange) {
        return;
      }

      this.document = fromCanvasGraph(this.document, this.element.toJSON() as never);
      this.changeHandler?.(this.document);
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

  load(document: GraphDocument): void {
    this.document = document;
    if (this.ready) {
      this.loadIntoCanvas(document);
    }
  }

  private loadIntoCanvas(document: GraphDocument): void {
    const canvas = toCanvasGraph(document);
    // A programmatic load also raises the canvas component's graph-change; without this guard the
    // page would treat its own load as an edit and rebuild the workbench again.
    this.suppressChange = true;
    try {
      this.element.load({ nodes: canvas.nodes as never, edges: canvas.edges as never, groups: canvas.groups });
    } finally {
      this.suppressChange = false;
    }
    this.applyTheme();
  }

  read(): GraphDocument | null {
    return this.document;
  }

  /** Outlines the running node and any armed breakpoints; colours come from Fluent tokens. */
  setRunHighlights(highlights: Map<string, NodeHighlight>): void {
    const style = getComputedStyle(document.documentElement);
    const current = style.getPropertyValue('--colorStrokeFocus2').trim() || '#d13438';
    const breakpoint = style.getPropertyValue('--colorPaletteMarigoldBorder2').trim() || '#f7a501';
    const neutral = style.getPropertyValue('--colorNeutralStroke1').trim() || '#444';

    this.suppressChange = true;
    try {
      for (const node of this.document?.nodes ?? []) {
        const kind = highlightKind(highlights.get(node.id));
        this.element.updateNode(node.id, {
          style: {
            stroke: kind === 'current' ? current : kind === 'breakpoint' ? breakpoint : neutral,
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
  }

  dispose(): void {
    this.element.remove();
  }
}
