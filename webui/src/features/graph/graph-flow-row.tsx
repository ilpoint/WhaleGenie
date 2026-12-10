import { Handle, Position } from '@xyflow/react';
import { useEffect, useState } from 'react';
import { t } from '../../shared/strings/strings.js';
import { pressIsNotADrag } from './graph-flow-press.js';
import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import type { ActionNodeData } from './graph-flow-model.js';
import type { GraphNode } from './graph-model.js';
import { isPicked, isValued } from './node-params.js';

interface RowProps {
  node: GraphNode;
  data: ActionNodeData;
}

/** A text or number box that commits when the author leaves it or presses Enter. */
function CommitBox({ value, type, onCommit }: {
  value: string;
  type: string;
  onCommit: (text: string) => void;
}) {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  return (
    <input className="flow-row-input" type={type} value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => onCommit(text)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }
      }} />
  );
}

/** The editor one value gets: a box, a choice, a switch, or the shape an expression was written as. */
function ParamEditor({ node, name, shape, options, value, data }: RowProps & {
  name: string;
  shape: string;
  options: readonly string[];
  value: unknown;
}) {
  const commit = (next: unknown): void => {
    data.onParam(node.id, name, next);
  };

  // A value that is not one plain thing — a name, a formula, a record — is written by the value
  // window; the row shows what is stored and stays out of the way.
  if (value !== null && typeof value === 'object') {
    const written = JSON.stringify(value);
    return <span className="flow-row-shape" title={written}>{written}</span>;
  }

  if (options.length > 0) {
    return (
      <select className="flow-row-input" value={String(value ?? '')}
        onChange={(event) => commit(event.target.value)}>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  }

  if (shape === 'Bool') {
    return <input type="checkbox" checked={value === true}
      onChange={(event) => commit(event.target.checked)} />;
  }

  const type = shape === 'Number' ? 'number' : 'text';
  const shown = value === null || value === undefined ? '' : String(value);
  return <CommitBox value={shown} type={type}
    onCommit={(text) => commit(type === 'number' ? Number(text) : text)} />;
}

/** One input of a node: its port, its name, and the value it holds. */
export function ParamRow({ node, name, data }: RowProps & { name: string }) {
  const parameter = ACTION_SEMANTICS[node.type]?.parameters.find((candidate) => candidate.name === name);
  const shape = parameter?.shape ?? 'Text';
  const connected = data.edges.some((edge) => edge.to.node === node.id && edge.to.port === `param:${name}`);

  return (
    <div className="flow-row">
      <Handle type="target" id={`param:${name}`} position={Position.Left} className="flow-handle param" />
      <span className="flow-row-name" title={name}>{name}</span>
      {connected
        ? <span className="flow-row-linked">{t('Graph.Connected')}</span>
        : <ParamEditor node={node} data={data} name={name} shape={shape}
          options={parameter?.options ?? []} value={node.params[name]} />}
      {!connected && isValued(shape) ? (
        <button type="button" className="flow-row-button" title={t('Add.Value')}
          {...pressIsNotADrag}
          onClick={() => data.onValue(node.id, name)}>{t('Add.Value')}</button>
      ) : null}
      {isPicked(shape, parameter?.picker ?? null) ? (
        <button type="button" className="flow-row-button"
          {...pressIsNotADrag}
          onClick={() => data.onPick(node.id, name)}>{t('Graph.Pick')}</button>
      ) : null}
    </div>
  );
}

/** One child list of a node: how many nodes it holds, and the way into it. */
export function ListRow({ node, name, data }: RowProps & { name: string }) {
  const count = node.lists[name]?.nodes.length ?? 0;
  return (
    <div className="flow-row list">
      <span className="flow-row-name" title={name}>{name}</span>
      <span className="flow-row-count">{count}</span>
      <button type="button" className="flow-row-button"
        {...pressIsNotADrag}
        onClick={() => data.onList(node.id, name)}>{t('Graph.EditSubgraph')}</button>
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
