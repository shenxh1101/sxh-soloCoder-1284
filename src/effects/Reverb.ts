import { Effect } from './Effect';

export class Reverb implements Effect {
  type = 'reverb';

  private _audioContext: AudioContext;
  private _input: GainNode;
  private _output: GainNode;
  private _wetGain: GainNode;
  private _dryGain: GainNode;
  private _convolver: ConvolverNode;
  private _preDelay: DelayNode;
  private _wet: number = 0.3;
  private _bypassed: boolean = false;
  private _decay: number = 2;
  private _preDelayTime: number = 0.01;

  constructor(audioContext: AudioContext) {
    this._audioContext = audioContext;
    this._input = audioContext.createGain();
    this._output = audioContext.createGain();
    this._wetGain = audioContext.createGain();
    this._dryGain = audioContext.createGain();
    this._convolver = audioContext.createConvolver();
    this._preDelay = audioContext.createDelay(5);

    this._dryGain.gain.value = 1 - this._wet;
    this._wetGain.gain.value = this._wet;
    this._preDelay.delayTime.value = this._preDelayTime;

    this._input.connect(this._dryGain);
    this._dryGain.connect(this._output);

    this._input.connect(this._preDelay);
    this._preDelay.connect(this._convolver);
    this._convolver.connect(this._wetGain);
    this._wetGain.connect(this._output);

    this._generateImpulseResponse(this._decay);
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
      this._input.connect(this._preDelay);
    }
  }

  setDecay(value: number): void {
    this._decay = Math.max(0.1, Math.min(10, value));
    this._generateImpulseResponse(this._decay);
  }

  setPreDelay(value: number): void {
    this._preDelayTime = Math.max(0, Math.min(1, value));
    this._preDelay.delayTime.setTargetAtTime(
      this._preDelayTime,
      this._audioContext.currentTime,
      0.01
    );
  }

  private _generateImpulseResponse(decay: number): void {
    const sampleRate = this._audioContext.sampleRate;
    const duration = decay;
    const length = sampleRate * duration;
    const impulse = this._audioContext.createBuffer(2, length, sampleRate);

    for (let channel = 0; channel < 2; channel++) {
      const channelData = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t * (3 / decay));
        const noise = (Math.random() * 2 - 1);
        const lowPassNoise = this._lowPassNoise(channelData, i, noise);
        channelData[i] = lowPassNoise * envelope * 0.5;
      }
    }

    this._convolver.buffer = impulse;
  }

  private _lowPassNoise(prevData: Float32Array, index: number, noise: number): number {
    if (index === 0) return noise * 0.5;
    const prev = prevData[index - 1];
    return prev * 0.5 + noise * 0.5;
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
    this._convolver.buffer = null;
  }
}
