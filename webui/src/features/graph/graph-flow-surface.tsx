import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeChangeset,
  type NodeChangeset,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FlowCanvas } from './graph-flow-canvas.js';
import type { ActionFlowEdge, FlowNode } from './graph-flow-model.js';
import { ActionNode, TriggerNode } from './graph-flow-node.js';

const NODE_TYPES = { action: ActionNode, trigger: TriggerNode };

export type SetNodes = (nodes: FlowNode[]) => void;
export type SetEdges = (edges: ActionFlowEdge[]) => void;

/**
 * The React surface the canvas draws itself with. It owns no state of its own: the nodes and the
 * edges come from the canvas, which hands them over through `initial` and `attach` and hears
 * about every change the library reports.
 */
export function FlowSurface({ canvas }: { canvas: FlowCanvas }) {
  return (
    <ReactFlowProvider>
      <FlowInner canvas={canvas} />
    </ReactFlowProvider>
  );
}

function FlowInner({ canvas }: { canvas: FlowCanvas }) {
  const start = useMemo(() => canvas.initial(), [canvas]);
  const [nodes, setNodes] = useState(start.nodes);
  const [edges, setEdges] = useState(start.edges);
  const flow = useReactFlow<FlowNode, ActionFlowEdge>();

  useEffect(() => {
    canvas.attach(flow, setNodes, setEdges);
    return () => {
      canvas.detach();
    };
  }, [canvas, flow]);

  const onNodesChange = useCallback((changes: NodeChangeset<FlowNode>) => {
    setNodes((current) => {
      const next = changes.applyTo(current);
      canvas.nodesChanged(changes.toArray(), next);
      return next;
    });
  }, [canvas]);

  const onEdgesChange = useCallback((changes: EdgeChangeset<ActionFlowEdge>) => {
    setEdges((current) => {
      const next = changes.applyTo(current);
      canvas.edgesChanged(next);
      return next;
    });
  }, [canvas]);

  return (
    <ReactFlow<FlowNode, ActionFlowEdge>
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      fitView
      fitViewOptions={{ maxZoom: 1 }}
      deleteKeyCode={['Delete', 'Backspace']}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={(connection) => canvas.connected(connection)}
      onNodeDoubleClick={(_event, node) => canvas.opened(node.id)}
      onNodesDelete={(deleted) => canvas.removed(deleted.map((node) => node.id), [])}
      onEdgesDelete={(deleted) => canvas.removed([], deleted.map((edge) => edge.id))}
      onSelectionChange={(selection) => canvas.selected(selection.nodes)}
      onPointerDownCapture={(event) => canvas.pressed(event.nativeEvent.composedPath())}
      onNodeDragStart={() => canvas.gesture(true)}
      onNodeDragStop={() => canvas.gesture(false)}
      onMoveEnd={(_event, viewport) => canvas.moved(viewport)}
      onDragOver={(event) => {
        // A card of the library may be dropped anywhere on the canvas, into a list's area as well.
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(event) => {
        event.preventDefault();
        canvas.dropped(event.dataTransfer, event.clientX, event.clientY);
      }}
      isValidConnection={(connection) => canvas.valid(connection)}>
      <Background />
      <Controls />
      <MiniMap pannable zoomable />
    </ReactFlow>
  );
}
