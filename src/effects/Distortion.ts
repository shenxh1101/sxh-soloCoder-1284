import { Effect } from './Effect';

export class Distortion implements Effect {
  type = 'distortion';

  private _audioContext: AudioContext;
  private _input: GainNode;
  private _output: GainNode;
  private _wetGain: GainNode;
  private _dryGain: GainNode;
  private _waveshaper: WaveShaperNode;
  private _toneFilter: BiquadFilterNode;
  private _preGain: GainNode;
  private _wet: number = 0.5;
  private _bypassed: boolean = false;
  private _amount: number = 50;
  private _tone: number = 3000;

  constructor(audioContext: AudioContext) {
    this._audioContext = audioContext;
    this._input = audioContext.createGain();
    this._output = audioContext.createGain();
    this._wetGain = audioContext.createGain();
    this._dryGain = audioContext.createGain();
    this._waveshaper = audioContext.createWaveShaper();
    this._toneFilter = audioContext.createBiquadFilter();
    this._preGain = audioContext.createGain();

    this._dryGain.gain.value = 1 - this._wet;
    this._wetGain.gain.value = this._wet;
    this._preGain.gain.value = 1;
    this._toneFilter.type = 'lowpass';
    this._toneFilter.frequency.value = this._tone;
    this._toneFilter.Q.value = 1;

    this._input.connect(this._dryGain);
    this._dryGain.connect(this._output);

    this._input.connect(this._preGain);
    this._preGain.connect(this._waveshaper);
    this._waveshaper.connect(this._toneFilter);
    this._toneFilter.connect(this._wetGain);
    this._wetGain.connect(this._output);

    this._generateCurve(this._amount);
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

  setWet(value: number): void {
    this._wet = Math.max(0, Math.min(1, value));
    const time = this._audioContext.currentTime;
    this._dryGain.gain.setTargetAtTime(1 - this._wet, time, 0.01);
    this._wetGain.gain.setTargetAtTime(this._wet, time, 0.01);
  }

  setBypassed(value: boolean): void {
    this._bypassed = value;
    if (value) {
      this._input.disconnect();
      this._input.connect(this._output);
    } else {
      this._input.disconnect();
      this._input.connect(this._dryGain);
      this._input.connect(this._preGain);
    }
  }

  setAmount(value: number): void {
    this._amount = Math.max(0, Math.min(100, value));
    this._generateCurve(this._amount);
    this._preGain.gain.setTargetAtTime(
      1 + this._amount / 50,
      this._audioContext.currentTime,
      0.01
    );
  }

  setTone(value: number): void {
    this._tone = Math.max(200, Math.min(20000, value));
    this._toneFilter.frequency.setTargetAtTime(
      this._tone,
      this._audioContext.currentTime,
      0.02
    );
  }

  private _generateCurve(amount: number): void {
    const samples = 1024;
    const curve = new Float32Array(samples);
    const drive = (amount / 100) * 10 + 1;

    for (let i = 0; i < samples; i++) {
      const x = (i / samples) * 2 - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }

    this._waveshaper.curve = curve;
    this._waveshaper.oversample = '4x';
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
  }
}
