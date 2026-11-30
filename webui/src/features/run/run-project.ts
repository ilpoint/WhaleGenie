import type { ReactiveControllerHost } from 'lit';
import type { ProjectState } from '../../shared/bridge/protocol.js';
import { bridge } from '../../shared/bridge/bridge.js';
import { SubscriptionController } from '../../shared/lit/subscription-controller.js';

/** Keeps a page's copy of the project current when a trigger starts or stops a macro. */
export function projectChanges(host: ReactiveControllerHost,
  apply: (project: ProjectState) => void): SubscriptionController {
  return new SubscriptionController(host, () =>
    bridge.value.on('project.changed', (payload) => apply(payload as ProjectState)));
}