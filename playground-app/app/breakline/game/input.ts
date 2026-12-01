// Player input as the simulation sees it. Keyboard and touch both write into one InputState.

export interface InputState {
  left: boolean;
  right: boolean;
  /** W / up: compress on the face, front flip in the air. */
  up: boolean;
  /** S / down: stall on the face, back flip in the air. */
  down: boolean;
  /** Space: hold to load a pop, release to launch. */
  pop: boolean;
  /** Set when pop was pressed since the last simulation step, so a quick tap is never lost. */
  popTapped: boolean;
  /** Shift: grab in the air. */
  grab: boolean;
}

export const createInput = (): InputState => ({
  left: false,
  right: false,
  up: false,
  down: false,
  pop: false,
  popTapped: false,
  grab: false,
});

export function clearInput(input: InputState) {
  input.left = false;
  input.right = false;
  input.up = false;
  input.down = false;
  input.pop = false;
  input.popTapped = false;
  input.grab = false;
}

export type HeldControl = 'left' | 'right' | 'up' | 'down' | 'pop' | 'grab';
export type Command = 'restart' | 'pause' | 'confirm' | 'mute';

const HELD: Record<string, HeldControl> = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  Space: 'pop',
  ShiftLeft: 'grab',
  ShiftRight: 'grab',
};

const COMMANDS: Record<string, Command> = {
  KeyR: 'restart',
  Escape: 'pause',
  KeyP: 'pause',
  Enter: 'confirm',
  NumpadEnter: 'confirm',
  KeyM: 'mute',
};

export const heldControlFor = (code: string): HeldControl | undefined => HELD[code];
export const commandFor = (code: string): Command | undefined => COMMANDS[code];

/** Applies a held control change. Returns true if the state changed. */
export function setHeld(input: InputState, control: HeldControl, down: boolean) {
  if (input[control] === down) return false;
  input[control] = down;
  if (control === 'pop' && down) input.popTapped = true;
  return true;
}

/** Horizontal steering from -1 (right) to 1 (left). */
export const steerAxis = (input: InputState) => (input.left ? 1 : 0) - (input.right ? 1 : 0);
/** Pitch input: 1 for W (forward), -1 for S (backward). */
export const pitchAxis = (input: InputState) => (input.up ? 1 : 0) - (input.down ? 1 : 0);
