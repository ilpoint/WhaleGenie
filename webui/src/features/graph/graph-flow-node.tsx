import { Handle, Position, type NodeProps } from '@xyflow/react';
import { t } from '../../shared/strings/strings.js';
import { pressIsNotADrag } from './graph-flow-press.js';
import {
  EXEC_IN,
  EXEC_OUT,
  childLists,
  inputPorts,
  outputPorts,
  pinnedPorts,
  type ActionFlowNode,
  type TriggerFlowNode,
} from './graph-flow-model.js';
import { ListRow, ParamRow, ResultRow } from './graph-flow-row.js';

/**
 * One action on the canvas: its title and breakpoint, the values it takes in, the child lists it
 * owns and the results it hands back. The card only shows what a node holds; a double-click opens
 * the node form that edits it. The ports are the file's own names, so a connection needs no
 * translation.
 */
export function ActionNode({ data, selected }: NodeProps<ActionFlowNode>) {
  const node = data.node;
  const pins = pinnedPorts(node, data.edges);
  const classes = ['flow-node', selected ? 'selected' : '', data.highlight ? `run-${data.highlight}` : '']
    .filter((part) => part.length > 0).join(' ');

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
          onClick={() => data.onBreakpoint(node.id)}></button>
      </header>
      <div className="flow-node-rows">
        {inputPorts(node, data.edges).map((name) => (
          <ParamRow key={name} node={node} name={name} data={data} pinned={pins.has(name)} />
        ))}
        {childLists(node).map((name) => (
          <ListRow key={name} node={node} name={name} data={data} />
        ))}
        {outputPorts(node, data.edges).map((key) => (
          <ResultRow key={key} node={node} resultKey={key} />
        ))}
      </div>
      <Handle type="source" id={EXEC_OUT} position={Position.Right} className="flow-handle exec" />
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
