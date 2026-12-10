import { Handle, Position, type NodeProps } from '@xyflow/react';
import { t } from '../../shared/strings/strings.js';
import { pressIsNotADrag } from './graph-flow-press.js';
import {
  EXEC_IN,
  EXEC_OUT,
  childLists,
  inputPorts,
  outputPorts,
  type ActionFlowNode,
} from './graph-flow-model.js';
import { ListRow, ParamRow, ResultRow } from './graph-flow-row.js';

/**
 * One action on the canvas: its title and breakpoint, the values it takes in, the child lists it
 * owns and the results it hands back. Every value is edited in place; the ports are the file's own
 * names, so a connection needs no translation.
 */
export function ActionNode({ data, selected }: NodeProps<ActionFlowNode>) {
  const node = data.node;
  const classes = ['flow-node', selected ? 'selected' : '', data.highlight ? `run-${data.highlight}` : '']
    .filter((part) => part.length > 0).join(' ');

  return (
    <div className={classes}>
      <Handle type="target" id={EXEC_IN} position={Position.Left} className="flow-handle exec" />
      <header className="flow-node-title">
        <span title={data.title}>{data.title}</span>
        <button type="button" className={data.armed ? 'flow-break on' : 'flow-break'}
          aria-pressed={data.armed} disabled={!data.canBreak}
          title={t(data.armed ? 'Run.BreakpointOff' : 'Run.BreakpointSet')}
          {...pressIsNotADrag}
          onClick={() => data.onBreakpoint(node.id)}></button>
      </header>
      <div className="flow-node-rows">
        {inputPorts(node, data.edges).map((name) => (
          <ParamRow key={name} node={node} name={name} data={data} />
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
 * Where the graph starts. The canvas draws it in front of the node the file names as its entry;
 * the file holds no such node, so there is nothing here to select, drag or connect.
 */
export function EntryNode() {
  return (
    <div className="flow-entry">
      <span className="flow-entry-mark" aria-hidden="true">▶</span>
      <span>{t('Graph.Entry')}</span>
      <Handle type="source" id={EXEC_OUT} position={Position.Right} className="flow-handle exec" isConnectable={false} />
    </div>
  );
}
