import { Instrument } from './Instrument';
import { midiToFreq } from '../utils/audio';
import type { DrumMachineConfig, DrumPadConfig } from '../types';

const DEFAULT_PADS: DrumPadConfig[] = [
  { name: 'Kick', midiNote: 36, volume: 0.8, pitch: 0, pattern: new Array(16).fill(false) },
  { name: 'Snare', midiNote: 38, volume: 0.7, pitch: 0, pattern: new Array(16).fill(false) },
  { name: 'Clap', midiNote: 39, volume: 0.6, pitch: 0, pattern: new Array(16).fill(false) },
  { name: 'Closed HH', midiNote: 42, volume: 0.5, pitch: 0, pattern: new Array(16).fill(false) },
  { name: 'Open HH', midiNote: 46, volume: 0.5, pitch: 0, pattern: new Array(16).fill(false) },
  { name: 'Tom Hi', midiNote: 48, volume: 0.6, pitch: 0, pattern: new Array(16).fill(false) },
  { name: 'Tom Mid', midiNote: 45, volume: 0.6, pitch: 0, pattern: new Array(16).fill(false) },
  { name: 'Tom Lo', midiNote: 41, volume: 0.6, pitch: 0, pattern: new Array(16).fill(false) },
];

export class DrumMachine implements Instrument {
  private _audioContext: AudioContext;
  private _output: GainNode;
  private _volume: number = 0.7;
  private _config: DrumMachineConfig;
  private _bufferCache: Map<number, AudioBuffer> = new Map();
  private _activeSources: Set<AudioBufferSourceNode> = new Set();

  constructor(audioContext: AudioContext, config?: Partial<DrumMachineConfig>) {
    this._audioContext = audioContext;
    this._output = audioContext.createGain();
    this._output.gain.value = this._volume;
    this._config = {
      pads: JSON.parse(JSON.stringify(DEFAULT_PADS)),
      volume: 0.7,
    };
    if (config) {
      Object.assign(this._config, config);
    }
    this._generateDefaultSounds();
  }

  get output(): AudioNode {
    return this._output;
  }

  setVolume(value: number): void {
    this._volume = value;
    this._output.gain.setTargetAtTime(value, this._audioContext.currentTime, 0.01);
  }

  getVolume(): number {
    return this._volume;
  }

  getConfig(): DrumMachineConfig {
    return JSON.parse(JSON.stringify(this._config));
  }

  setPadConfig(padIndex: number, config: Partial<DrumPadConfig>): void {
    if (this._config.pads[padIndex]) {
      Object.assign(this._config.pads[padIndex], config);
    }
  }

  setStep(padIndex: number, step: number, active: boolean): void {
    if (this._config.pads[padIndex] && this._config.pads[padIndex].pattern[step] !== undefined) {
      this._config.pads[padIndex].pattern[step] = active;
    }
  }

  getStep(padIndex: number, step: number): boolean {
    return this._config.pads[padIndex]?.pattern[step] ?? false;
  }

  toggleStep(padIndex: number, step: number): void {
    if (this._config.pads[padIndex] && this._config.pads[padIndex].pattern[step] !== undefined) {
      this._config.pads[padIndex].pattern[step] = !this._config.pads[padIndex].pattern[step];
    }
  }

  get pads(): DrumPadConfig[] {
    return this._config.pads;
  }

  noteOn(midiNote: number, velocity: number, time: number): void {
    const pad = this._config.pads.find((p) => p.midiNote === midiNote);
    if (!pad) {
      const padIndex = midiNote % this._config.pads.length;
      this._playPad(padIndex, velocity, time);
    } else {
      const padIndex = this._config.pads.indexOf(pad);
      this._playPad(padIndex, velocity, time);
    }
  }

  noteOff(_midiNote: number, _time: number): void {
  }

  allNotesOff(_time: number): void {
  }

  playStep(step: number, time: number): void {
    this._config.pads.forEach((pad, index) => {
      if (pad.pattern[step]) {
        this._playPad(index, 1, time);
      }
    });
  }

  private _playPad(padIndex: number, velocity: number, time: number): void {
    const pad = this._config.pads[padIndex];
    if (!pad) return;

    const buffer = this._bufferCache.get(padIndex);
    if (!buffer) return;

    const source = this._audioContext.createBufferSource();
    source.buffer = buffer;

    const gain = this._audioContext.createGain();
    const vol = pad.volume * velocity * 0.7;
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + buffer.duration);

    const pitchRatio = Math.pow(2, pad.pitch / 12);
    source.playbackRate.value = pitchRatio;

    source.connect(gain);
    gain.connect(this._output);

    source.start(time);
    source.stop(time + buffer.duration);

    this._activeSources.add(source);
    source.onended = () => {
      this._activeSources.delete(source);
    };
  }

  private _generateDefaultSounds(): void {
    this._generateKick(0);
    this._generateSnare(1);
    this._generateClap(2);
    this._generateHiHat(3, true);
    this._generateHiHat(4, false);
    this._generateTom(5, 300);
    this._generateTom(6, 200);
    this._generateTom(7, 120);
  }

  private _generateKick(padIndex: number): void {
    const sampleRate = this._audioContext.sampleRate;
    const duration = 0.5;
    const buffer = this._audioContext.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const freq = 60 * Math.exp(-t * 8) + 40;
      const env = Math.exp(-t * 15);
      data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.8;
      
      if (t < 0.01) {
        const clickEnv = 1 - t / 0.01;
        data[i] += (Math.random() * 2 - 1) * clickEnv * 0.3;
      }
    }

    this._bufferCache.set(padIndex, buffer);
  }

  private _generateSnare(padIndex: number): void {
    const sampleRate = this._audioContext.sampleRate;
    const duration = 0.2;
    const buffer = this._audioContext.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const noise = (Math.random() * 2 - 1);
      const tone = Math.sin(2 * Math.PI * 200 * t) * Math.exp(-t * 20);
      const noiseEnv = Math.exp(-t * 12);
      const toneEnv = Math.exp(-t * 15);
      data[i] = noise * noiseEnv * 0.4 + tone * toneEnv * 0.3;
    }

    this._bufferCache.set(padIndex, buffer);
  }

  private _generateClap(padIndex: number): void {
    const sampleRate = this._audioContext.sampleRate;
    const duration = 0.15;
    const buffer = this._audioContext.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const noise = (Math.random() * 2 - 1);
      
      let env = 0;
      const claps = [0.005, 0.012, 0.02];
      claps.forEach((start) => {
        if (t >= start) {
          const localT = t - start;
          env += Math.exp(-localT * 30) * (1 - localT * 2);
        }
      });
      
      data[i] = noise * Math.min(1, env) * 0.6;
    }

    this._bufferCache.set(padIndex, buffer);
  }

  private _generateHiHat(padIndex: number, closed: boolean): void {
    const sampleRate = this._audioContext.sampleRate;
    const duration = closed ? 0.05 : 0.3;
    const buffer = this._audioContext.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const noise = (Math.random() * 2 - 1);
      const noise2 = (Math.random() * 2 - 1);
      const metallic = noise * noise2;
      const env = Math.exp(-t * (closed ? 60 : 8));
      data[i] = metallic * env * 0.4;
    }

    this._bufferCache.set(padIndex, buffer);
  }

  private _generateTom(padIndex: number, baseFreq: number): void {
    const sampleRate = this._audioContext.sampleRate;
    const duration = 0.4;
    const buffer = this._audioContext.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      const t = i / sampleRate;
      const freq = baseFreq * Math.exp(-t * 5) + baseFreq * 0.8;
      const env = Math.exp(-t * 6);
      const osc1 = Math.sin(2 * Math.PI * freq * t);
      const osc2 = Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.3;
      data[i] = (osc1 + osc2) * env * 0.5;
    }

    this._bufferCache.set(padIndex, buffer);
  }

  setSample(padIndex: number, buffer: AudioBuffer): void {
    this._bufferCache.set(padIndex, buffer);
  }

  connect(node: AudioNode): void {
    this._output.connect(node);
  }

  disconnect(): void {
    this._output.disconnect();
  }

  dispose(): void {
    this._activeSources.forEach((source) => {
      try {
        source.stop();
      } catch (e) {}
    });
    this._activeSources.clear();
    this._bufferCache.clear();
    this._output.disconnect();
  }
}
