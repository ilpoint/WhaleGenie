import type {
  AppInfo,
  ProjectState,
  RunState,
  SettingsState,
  StringsBundle,
  SystemSwitchState,
  SurfaceMenuSnapshot,
  SurfacePanelSnapshot,
  SurfaceWheelSnapshot,
  ThemeState,
  WindowState,
} from './protocol.js';
import type { MockValueEditor } from './mock-value-editor.js';

/** The mutable state a mock handler may read or write. */
export interface MockContext {
  info: AppInfo;
  settingsState: SettingsState;
  /** The side bar's side of the switch: current state plus the key that flips it. */
  system(): SystemSwitchState;
  push(event: string, payload: unknown): void;
  bundle(): StringsBundle;
}

/** Run state the run handler reads and replaces. */
export interface MockRunContext {
  runState: RunState;
  breakpointValue: MockValueEditor | null;
}

/** Shell state the app/strings/theme/window handler reads. */
export interface MockShellContext {
  info: AppInfo;
  theme: ThemeState;
  windowState: WindowState;
  projectState: ProjectState;
  surfaceMenu: SurfaceMenuSnapshot;
  surfaceWheel: SurfaceWheelSnapshot;
  surfacePanel: SurfacePanelSnapshot;
  push(event: string, payload: unknown): void;
  bundle(): StringsBundle;
}
