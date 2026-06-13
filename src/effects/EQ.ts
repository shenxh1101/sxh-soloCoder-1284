import { Effect } from './Effect';
import type { EQBand, EQConfig } from '../types';

export class EQ implements Effect {
  type = 'eq';

  private _audioContext: AudioContext;
  private _input: GainNode;
  private _output: GainNode;
  private _bands: BiquadFilterNode[] = [];
  private _wet: number = 1;
  private _bypassed: boolean = false;
  private _config: EQConfig;

  constructor(audioContext: AudioContext) {
    this._audioContext = audioContext;
    this._input = audioContext.createGain();
    this._output = audioContext.createGain();
    
    this._config = {
      bands: [
        { type: 'lowshelf', frequency: 80, Q: 1, gain: 0 },
        { type: 'peaking', frequency: 250, Q: 1.4, gain: 0 },
        { type: 'peaking', frequency: 1000, Q: 1.4, gain: 0 },
        { type: 'peaking', frequency: 4000, Q: 1.4, gain: 0 },
        { type: 'highshelf', frequency: 12000, Q: 1, gain: 0 },
      ],
    };

    this._buildFilters();
  }

  private _buildFilters(): void {
    this._bands.forEach((band) => band.disconnect());
    this._bands = [];

    let lastNode: AudioNode = this._input;

    this._config.bands.forEach((bandConfig, index) => {
      const filter = this._audioContext.createBiquadFilter();
      filter.type = bandConfig.type;
      filter.frequency.value = bandConfig.frequency;
      filter.Q.value = bandConfig.Q;
      filter.gain.value = bandConfig.gain;

      lastNode.connect(filter);
      this._bands.push(filter);
      lastNode = filter;
    });

    lastNode.connect(this._output);
  }

  get input(): AudioNode {
    return this._input;
  }

  get output(): AudioNode {
    return this._output;
  }

  get wet(): number {
    return this._wet;
  }

  get bypassed(): boolean {
    return this._bypassed;
  }

  get bandCount(): number {
    return this._bands.length;
  }

  setWet(value: number): void {
    this._wet = Math.max(0, Math.min(1, value));
  }

  setBypassed(value: boolean): void {
    this._bypassed = value;
    if (value) {
      this._input.disconnect();
      this._input.connect(this._output);
    } else {
      this._input.disconnect();
      this._buildFilters();
    }
  }

  setBandFrequency(bandIndex: number, frequency: number): void {
    if (this._bands[bandIndex]) {
      this._bands[bandIndex].frequency.setTargetAtTime(
        frequency,
        this._audioContext.currentTime,
        0.01
      );
      this._config.bands[bandIndex].frequency = frequency;
    }
  }

  setBandGain(bandIndex: number, gain: number): void {
    if (this._bands[bandIndex]) {
      this._bands[bandIndex].gain.setTargetAtTime(
        gain,
        this._audioContext.currentTime,
        0.01
      );
      this._config.bands[bandIndex].gain = gain;
    }
  }

  setBandQ(bandIndex: number, Q: number): void {
    if (this._bands[bandIndex]) {
      this._bands[bandIndex].Q.setTargetAtTime(
        Q,
        this._audioContext.currentTime,
        0.01
      );
      this._config.bands[bandIndex].Q = Q;
    }
  }

  getBandConfig(bandIndex: number): EQBand | null {
    return this._config.bands[bandIndex] || null;
  }

  connect(node: AudioNode): void {
    this._output.connect(node);
  }

  disconnect(): void {
    this._output.disconnect();
  }

  dispose(): void {
    this._input.disconnect();
    this._output.disconnect();
    this._bands.forEach((band) => band.disconnect());
    this._bands = [];
  }
}
