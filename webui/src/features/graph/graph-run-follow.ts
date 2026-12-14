import { bridge } from '../../shared/bridge/bridge.js';
import { rowKey } from './graph-workbench.js';
import type { RunNode, RunState } from '../../shared/bridge/generated/types.js';

/** What a follower paints: the workbench that outlines the run's rows and the canvas a theme change repaints. */
export interface RunFollowTarget {
  setRun(steps: readonly RunNode[], holds: boolean): void;
  applyTheme(): void;
}

/**
 * The host's run, followed on behalf of the editing page. The run panel's rows outline the nodes
 * they belong to, a load of another macro asks which macro the run holds, and a theme change
 * repaints the canvas: all three arrive as host events, so the canvas follows them without the
 * page having to relay anything.
 */
export class RunFollower {
  private loaded = '';
  private key = '';
  private stops: (() => void)[] = [];

  constructor(private readonly target: () => RunFollowTarget | null,
    private readonly macro: () => string) {}

  /** Hears the host's run events until `stop`; starting again replaces what was heard before. */
  start(): void {
    this.stop();
    this.stops = [
      bridge.value.on('run.steps', (steps) => {
        void this.follow(steps);
      }),
      // A load answers its caller and leaves the rows alone, so the page learns which macro the
      // run holds from the state push that follows it.
      bridge.value.on('run.changed', (state) => {
        if ((state.loaded ?? '') !== this.loaded) {
          void this.reload();
        }
      }),
      bridge.value.on('theme.changed', () => {
        this.target()?.applyTheme();
      }),
    ];
    void this.reload();
  }

  /** Lets go of every host event; what the canvas shows stays as it is. */
  stop(): void {
    for (const stop of this.stops) {
      stop();
    }

    this.stops = [];
    this.key = '';
  }

  /** Arms or disarms one node's breakpoint in the run this page's macro is loaded into. */
  async breakpoint(id: string): Promise<void> {
    const state = await bridge.value.call<RunState>('run.breakpoint', { id });
    this.key = rowKey(state.steps ?? []);
    this.paint(state.steps ?? []);
  }

  /** A run that is already going when the page opens still outlines its node. */
  async reload(): Promise<void> {
    try {
      const state = await bridge.value.call<RunState>('run.state');
      this.loaded = state.loaded ?? '';
      this.key = rowKey(state.steps ?? []);
      this.paint(state.steps ?? []);
    } catch {
      // No run to show yet; the first run.steps event paints the canvas.
    }
  }

  /**
   * The rows arrive on every step of a run. Which macro they belong to is only worth asking when
   * the list itself changed: a load replaces it, a step through the same macro does not.
   */
  private async follow(steps: RunNode[]): Promise<void> {
    this.paint(steps);
    if (rowKey(steps) !== this.key) {
      await this.reload();
    }
  }

  private paint(steps: RunNode[]): void {
    this.target()?.setRun(steps, this.holds());
  }

  /** Whether the run holds this page's macro: only then does a node's breakpoint switch work. */
  private holds(): boolean {
    return this.macro().trim().length > 0
      && this.loaded.trim().toLowerCase() === this.macro().trim().toLowerCase();
  }
}
