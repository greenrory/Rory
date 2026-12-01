// Events the simulation emits for scoring, sound, particles and the HUD.

export type LandingQuality = 'clean' | 'sketchy';

export interface AirSummary {
  kind: 'lip' | 'hop';
  airTime: number;
  /** Peak height above the lip at takeoff (metres, can be negative for hops). */
  height: number;
  /** Net signed rotation about the vertical axis (radians). */
  spin: number;
  /** Net signed rotation about the board's lateral axis (radians, positive = nose up / back flip). */
  flip: number;
  grabTime: number;
  speed: number;
  quality: LandingQuality;
}

export type SimEvent =
  | { type: 'launch'; kind: 'lip' | 'hop'; speed: number }
  | { type: 'land'; air: AirSummary; impact: number }
  | { type: 'wipeout'; reason: string; tilt?: number; yawError?: number; impact?: number }
  | { type: 'recover' }
  | { type: 'snap'; amount: number }
  | { type: 'trick'; name: string; points: number; multiplier: number; pending: number; repeat: boolean }
  | { type: 'bank'; amount: number }
  | { type: 'comboLost'; amount: number }
  | { type: 'countdown'; beat: number }
  | { type: 'go' }
  | { type: 'finish' };
