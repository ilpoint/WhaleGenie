/**
 * The popup's view of the bridge contracts.
 *
 * The files restored from the old editor import the pre-migration names from the protocol barrel,
 * which no longer exports the editor shapes. This module keeps those imports working by aliasing
 * them to today's generated snapshots, and adds the two shapes only the node form answers with.
 */
import type {
  EditorActionFieldSnapshot,
  EditorActionFormSnapshot,
  EditorActionRowSnapshot,
  EditorCallArgumentSnapshot,
  EditorConditionNodeSnapshot,
  EditorDurationSnapshot,
  EditorGlobalDraftSnapshot,
  EditorImageRowSnapshot,
  EditorKeyPadSnapshot,
  EditorKeyRowSnapshot,
  EditorNarrowRowSnapshot,
  EditorRegionRowSnapshot,
  EditorReturnsRowSnapshot,
  EditorWindowPreviewSnapshot,
} from '../../../shared/bridge/generated/types.js';

export type {
  EditorActionCommand,
  EditorCatalogue,
  EditorTrialReply,
  EditorTrialResult,
  EditorValueCommand,
  EditorValueKeyCommand,
  EditorValueOpenCommand,
  EditorValueOutcome,
  EditorValueSnapshot,
} from '../../../shared/bridge/generated/types.js';

export type { WindowEntryState, WindowRuleState } from '../../../shared/bridge/protocol.js';

export type EditorActionField = EditorActionFieldSnapshot;
export type EditorActionForm = EditorActionFormSnapshot;
export type EditorActionRow = EditorActionRowSnapshot;
export type EditorCallArgument = EditorCallArgumentSnapshot;
export type EditorConditionNode = EditorConditionNodeSnapshot;
export type EditorDuration = EditorDurationSnapshot;
export type EditorGlobalDraft = EditorGlobalDraftSnapshot;
export type EditorImageRow = EditorImageRowSnapshot;
export type EditorKeyPad = EditorKeyPadSnapshot;
export type EditorKeyRow = EditorKeyRowSnapshot;
export type EditorNarrowRow = EditorNarrowRowSnapshot;
export type EditorRegionRow = EditorRegionRowSnapshot;
export type EditorReturnsRow = EditorReturnsRowSnapshot;
export type EditorWindowPreview = EditorWindowPreviewSnapshot;

/** The condition tree commands, in the shape the host's `editor.condition` takes. */
export type EditorConditionCommand =
  | { kind: 'rowAdd'; stepId: string; name: string; path: number[] }
  | { kind: 'groupAdd'; stepId: string; name: string; path: number[] }
  | { kind: 'rowRemove'; stepId: string; name: string; path: number[] }
  | { kind: 'row'; stepId: string; name: string; path: number[]; field: string; value: string }
  | { kind: 'join'; stepId: string; name: string; path: number[]; join: string };

/** One node as the graph page stores it, after the draft is confirmed. */
export interface GraphNodeFormNode {
  id: string;
  type: string;
  params: Record<string, unknown>;
  meta: Record<string, unknown>;
  lists: Record<string, unknown>;
}

/** A parameter whose value comes from an upstream node's return value. */
export interface GraphNodeFormFeed {
  param: string;
  from: { node: string; port: string };
}

/** One such parameter with the words the popup shows for the node its value comes from. */
export interface PopupFeed extends GraphNodeFormFeed {
  source: string;
}

/** What the graph says about where a node's values come from when its form opens. */
export interface PopupDraft {
  /** The links the document already has into the node. */
  feeds: PopupFeed[];
  /** The parameters the node turned an input pin on for. */
  pins: string[];
  /** The upstream results each parameter could take, by parameter name. */
  sources: Record<string, PopupFeed[]>;
}

/**
 * What `editor.actionConfirm` answers with. The popup does not touch any document: the page
 * replaces the node's params, meta and lists, then rewrites the data edges from `feeds` and `cut`
 * and the node's pins from `pins`. Those three are the page's own reading of the draft: the
 * host's step has no edges and no pins.
 */
export interface GraphNodeFormResult {
  isNew: boolean;
  node: GraphNodeFormNode;
  feeds: GraphNodeFormFeed[];
  /** The parameters the person disconnected from their upstream node while the draft was open. */
  cut: string[];
  /** The parameters the node turns an input pin on for after this draft. */
  pins: string[];
}
