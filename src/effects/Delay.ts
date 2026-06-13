import { Effect } from './Effect';

export class Delay implements Effect {
  type = 'delay';

  private _audioContext: AudioContext;
  private _input: GainNode;
  private _output: GainNode;
  private _wetGain: GainNode;
  private _dryGain: GainNode;
  private _delayNode: DelayNode;
  private _feedback: GainNode;
  private _highCut: BiquadFilterNode;
  private _wet: number = 0.3;
  private _bypassed: boolean = false;
  private _time: number = 0.25;
  private _feedbackAmount: number = 0.4;
  private _highCutFreq: number = 5000;

  constructor(audioContext: AudioContext) {
    this._audioContext = audioContext;
    this._input = audioContext.createGain();
    this._output = audioContext.createGain();
    this._wetGain = audioContext.createGain();
    this._dryGain = audioContext.createGain();
    this._delayNode = audioContext.createDelay(5);
    this._feedback = audioContext.createGain();
    this._highCut = audioContext.createBiquadFilter();

    this._dryGain.gain.value = 1 - this._wet;
    this._wetGain.gain.value = this._wet;
    this._delayNode.delayTime.value = this._time;
    this._feedback.gain.value = this._feedbackAmount;
    this._highCut.type = 'lowpass';
    this._highCut.frequency.value = this._highCutFreq;
    this._highCut.Q.value = 1;

    this._input.connect(this._dryGain);
    this._dryGain.connect(this._output);

    this._input.connect(this._highCut);
    this._highCut.connect(this._delayNode);
    this._delayNode.connect(this._wetGain);
    this._wetGain.connect(this._output);

    this._delayNode.connect(this._feedback);
    this._feedback.connect(this._delayNode);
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
      this._input.connect(this._highCut);
    }
  }

  setTime(value: number): void {
    this._time = Math.max(0.01, Math.min(5, value));
    this._delayNode.delayTime.setTargetAtTime(
      this._time,
      this._audioContext.currentTime,
      0.02
    );
  }

  setFeedback(value: number): void {
    this._feedbackAmount = Math.max(0, Math.min(0.99, value));
    this._feedback.gain.setTargetAtTime(
      this._feedbackAmount,
      this._audioContext.currentTime,
      0.02
    );
  }

  setHighCut(value: number): void {
    this._highCutFreq = Math.max(200, Math.min(20000, value));
    this._highCut.frequency.setTargetAtTime(
      this._highCutFreq,
      this._audioContext.currentTime,
      0.02
    );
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
