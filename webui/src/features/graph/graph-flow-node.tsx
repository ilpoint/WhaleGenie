import { Handle, Position, type NodeProps } from '@xyflow/react';
import { t } from '../../shared/strings/strings.js';
import { ACTION_SEMANTICS } from './action-semantics.generated.js';
import { pressIsNotADrag } from './graph-flow-press.js';
import { listNames } from './graph-card-size.js';
import { listArea } from './graph-flow-nest.js';
import {
  ERROR_OUT,
  EXEC_IN,
  EXEC_OUT,
  nodeView,
  pinnedPorts,
  type ActionFlowNode,
  type TriggerFlowNode,
} from './graph-flow-model.js';
import { ListTitle, ParamRow, ResultRow } from './graph-flow-row.js';

/**
 * One action on the canvas: its title and breakpoint, the values it takes in and the results it
 * hands back. A container then shows, for each child list, a title row and an empty area: the
 * steps of that list are drawn by the canvas over the area, inside this card. The card only
 * shows what a node holds; a double-click opens the node form that edits it. The ports are the
 * file's own names, so a connection needs no translation.
 */
export function ActionNode({ id, data, selected }: NodeProps<ActionFlowNode>) {
  const node = data.node;
  const pins = pinnedPorts(node, data.edges);
  const view = nodeView(node, data.edges);
  const summary = view.summary;
  const shown = new Set(summary);
  const hiddenPorts = (ACTION_SEMANTICS[node.type]?.ports ?? []).filter((name) => !shown.has(name));
  const lists = listNames(node).map((name) => ({
    name,
    area: data.flat ? { width: 0, height: 0 } : listArea(node, name),
  }));
  const classes = ['flow-node', lists.length > 0 ? 'container' : '', selected ? 'selected' : '',
    data.highlight ? `run-${data.highlight}` : ''].filter((part) => part.length > 0).join(' ');

  return (
    <div className={classes}>
      <Handle type="target" id={EXEC_IN} position={Position.Left} className="flow-handle exec" />
      <header className="flow-node-title">
        <span title={data.title}>{data.title}</span>
        {data.start ? <span className="flow-node-start">{t('Graph.Start')}</span> : null}
        <button type="button" className={data.armed ? 'flow-break on' : 'flow-break'}
          aria-pressed={data.armed} disabled={!data.canBreak}
          title={t(data.armed ? 'Run.BreakpointOff' : 'Run.BreakpointSet')}
          {...pressIsNotADrag}
          onClick={() => data.onBreakpoint(id)}></button>
      </header>
      <div className="flow-node-rows">
        {summary.map((name) => (
          <ParamRow key={name} node={node} name={name} data={data} pinned={pins.has(name)} />
        ))}
        {hiddenPorts.map((name) => (
          <Handle key={name} type="target" id={`param:${name}`} position={Position.Left}
            className="flow-handle data hidden" />
        ))}
        {view.outputs.map((key) => (
          <ResultRow key={key} node={node} resultKey={key} />
        ))}
      </div>
      {lists.map(({ name, area }, index) => (
        <div className={index === lists.length - 1 ? 'flow-list last' : 'flow-list'} key={name}>
          <ListTitle node={node} name={name} data={data} flowId={id} />
          <div className="flow-list-area" style={{ width: area.width, height: area.height }} />
        </div>
      ))}
      <Handle type="source" id={EXEC_OUT} position={Position.Right} className="flow-handle exec" />
      <Handle type="source" id={ERROR_OUT} position={Position.Bottom} className="flow-handle error" />
    </div>
  );
}

/**
 * One trigger entry of the macro, drawn in front of the node the graph starts at. It stands for an
 * entry of the project rather than for a node of the file, so there is nothing to edit in place:
 * double-clicking it opens the entry's own details.
 */
export function TriggerNode({ data, selected }: NodeProps<TriggerFlowNode>) {
  const trigger = data.trigger;
  const classes = ['flow-trigger', selected ? 'selected' : '', trigger.enabled ? '' : 'off']
    .filter((part) => part.length > 0).join(' ');

  return (
    <div className={classes}>
      <span className="flow-trigger-kind">{trigger.kindLabel}</span>
      <span className="flow-trigger-summary" title={trigger.summary}>{trigger.summary}</span>
      <Handle type="source" id={EXEC_OUT} position={Position.Right} className="flow-handle exec" isConnectable={false} />
    </div>
  );
}
