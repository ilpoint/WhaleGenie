import { Handle, Position } from '@xyflow/react';
import { t } from '../../shared/strings/strings.js';
import { pressIsNotADrag } from './graph-flow-press.js';
import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import type { ActionNodeData } from './graph-flow-model.js';
import type { GraphNode } from './graph-model.js';
import { isRegionRow } from './graph-pins.js';

interface RowProps {
  node: GraphNode;
  data: ActionNodeData;
}

/** What a stored value reads as on the card: a record as its JSON, a switch as true or false. */
function shownValue(value: unknown, shape: string): string {
  if (value !== null && typeof value === 'object') {
    return JSON.stringify(value);
  }

  if (shape === 'Bool') {
    return value === true ? 'true' : 'false';
  }

  return value === null || value === undefined ? '' : String(value);
}

/** What a region reads as on the card: what its first row says, else the four numbers it holds. */
function regionText(value: unknown): string {
  const row = Array.isArray(value) ? value[0] : null;
  if (!row || typeof row !== 'object') {
    return '';
  }

  const cells = row as Record<string, unknown>;
  const written = cells['variable'] ?? cells['text'];
  if (typeof written === 'string' && written.length > 0) {
    return written;
  }

  const numbers = ['x', 'y', 'width', 'height'].map((key) => cells[key]);
  return numbers.every((cell) => cell !== undefined && cell !== null && cell !== '')
    ? `${numbers[0]}, ${numbers[1]}, ${numbers[2]}×${numbers[3]}`
    : '';
}

/**
 * One input of a node: its name and the value it holds, with the pin a return value can arrive
 * on when the catalogue has an action that returns a fitting type. The card only shows the value:
 * a parameter is edited in the node form the node opens, not here.
 */
export function ParamRow({ node, name, data, pinned }: RowProps & { name: string; pinned: boolean }) {
  const parameter = ACTION_SEMANTICS[node.type]?.parameters.find((candidate) => candidate.name === name);
  const connected = data.edges.some((edge) => edge.to.node === node.id && edge.to.port === `param:${name}`);
  const text = parameter && isRegionRow(parameter)
    ? regionText(node.params[name])
    : shownValue(node.params[name], parameter?.shape ?? 'Text');

  return (
    <div className="flow-row">
      {pinned
        ? <Handle type="target" id={`param:${name}`} position={Position.Left} className="flow-handle param" />
        : null}
      <span className="flow-row-name" title={name}>{name}</span>
      {connected
        ? <span className="flow-row-linked">{t('Graph.Connected')}</span>
        : <span className="flow-row-value" title={text}>{text}</span>}
    </div>
  );
}

/**
 * The title row of one child list inside its container: the list's name, the number of steps it
 * holds and the button that makes it the list new actions go into. The steps themselves are
 * drawn on the canvas over the area below this row. The row is marked while the list is the one
 * the page adds to.
 */
export function ListTitle({ node, name, data, flowId }: RowProps & { name: string; flowId: string }) {
  const count = node.lists[name]?.nodes.length ?? 0;
  return (
    <div className={data.addTarget === name ? 'flow-list-title target' : 'flow-list-title'}
      onDoubleClick={() => data.onOpenList?.(flowId, name)}>
      <span className="flow-row-name" title={name}>{name}</span>
      <span className="flow-row-count">{count}</span>
      <button type="button" className="flow-row-button flow-list-open" title={t('Editor.OpenSubMacro')}
        aria-label={`${t('Editor.OpenSubMacro')}: ${name}`}
        onClick={() => data.onOpenList?.(flowId, name)}>↗</button>
      <button type="button" className="flow-row-button flow-list-add" title={name} aria-label={`＋ ${name}`}
        {...pressIsNotADrag}
        onClick={() => data.onList(flowId, name)}>＋</button>
    </div>
  );
}

/** One result a node hands back: its name and the port a data edge leaves from. */
export function ResultRow({ node, resultKey }: Omit<RowProps, 'data'> & { resultKey: string }) {
  const result = ACTION_SEMANTICS[node.type]?.returns.find((candidate) => candidate.key === resultKey);
  return (
    <div className="flow-row result">
      <span className="flow-row-name" title={resultKey}>{resultKey}</span>
      <span className="flow-row-count">{result?.type ?? ''}</span>
      <Handle type="source" id={`result:${resultKey}`} position={Position.Right} className="flow-handle result" />
    </div>
  );
}
