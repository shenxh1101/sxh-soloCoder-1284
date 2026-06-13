export type NoteName = 'C' | 'C#' | 'D' | 'D#' | 'E' | 'F' | 'F#' | 'G' | 'G#' | 'A' | 'A#' | 'B';

export interface Note {
  id: string;
  midiNote: number;
  start: number;
  duration: number;
  velocity: number;
}

export interface Clip {
  id: string;
  name: string;
  start: number;
  duration: number;
  notes: Note[];
}

export type InstrumentType = 'subtractive' | 'drumMachine' | 'sampler';

export interface OscillatorConfig {
  type: OscillatorType;
  detune: number;
  octave: number;
  semi: number;
  fine: number;
}

export interface FilterConfig {
  type: BiquadFilterType;
  frequency: number;
  Q: number;
  gain: number;
}

export interface EnvelopeConfig {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export interface LFOConfig {
  type: OscillatorType;
  rate: number;
  depth: number;
  target: 'filter' | 'pitch' | 'volume';
}

export interface SubtractiveSynthConfig {
  oscillators: OscillatorConfig[];
  filter: FilterConfig;
  filterEnv: EnvelopeConfig;
  ampEnv: EnvelopeConfig;
  lfo: LFOConfig;
  volume: number;
}

export interface DrumPadConfig {
  name: string;
  midiNote: number;
  volume: number;
  pitch: number;
  pattern: boolean[];
}

export interface DrumMachineConfig {
  pads: DrumPadConfig[];
  volume: number;
}

export interface SamplerConfig {
  samples: Map<number, AudioBuffer | null>;
  volume: number;
}

export type EffectType = 'reverb' | 'delay' | 'distortion' | 'compressor' | 'eq' | 'sidechain';

export interface ReverbConfig {
  wet: number;
  decay: number;
  preDelay: number;
}

export interface DelayConfig {
  wet: number;
  time: number;
  feedback: number;
  highCut: number;
}

export interface DistortionConfig {
  wet: number;
  amount: number;
  tone: number;
}

export interface CompressorConfig {
  threshold: number;
  ratio: number;
  attack: number;
  release: number;
  knee: number;
  makeupGain: number;
}

export interface EQBand {
  type: BiquadFilterType;
  frequency: number;
  Q: number;
  gain: number;
}

export interface EQConfig {
  bands: EQBand[];
}

export interface SideChainConfig {
  threshold: number;
  ratio: number;
  attack: number;
  release: number;
  sourceTrackId: string | null;
}

export type AutomationTarget = 'volume' | 'pan' | 'filterFreq';

export interface AutomationPoint {
  time: number;
  value: number;
  curve: number;
}

export interface AutomationLane {
  target: AutomationTarget;
  points: AutomationPoint[];
}

export interface TrackConfig {
  id: string;
  name: string;
  instrumentType: InstrumentType;
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  armed: boolean;
  color: string;
  clips: Clip[];
  effects: { type: EffectType; config: any; bypassed: boolean }[];
  automation: AutomationLane[];
}

export interface Project {
  name: string;
  bpm: number;
  timeSignature: [number, number];
  sampleRate: number;
  loopStart: number;
  loopEnd: number;
  isLooping: boolean;
  tracks: TrackConfig[];
}

export interface DrumPatternStep {
  padIndex: number;
  step: number;
  active: boolean;
  velocity: number;
}
