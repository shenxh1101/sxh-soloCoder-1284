import { Instrument } from './Instrument';
import { midiToFreq } from '../utils/audio';
import type {
  SubtractiveSynthConfig,
  OscillatorConfig,
  EnvelopeConfig,
  FilterConfig,
  LFOConfig,
} from '../types';

interface ActiveVoice {
  oscillators: OscillatorNode[];
  gains: GainNode[];
  filter: BiquadFilterNode;
  envGain: GainNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  midiNote: number;
}

export class SubtractiveSynth implements Instrument {
  private _audioContext: AudioContext;
  private _output: GainNode;
  private _volume: number = 0.5;
  private _voices: Map<number, ActiveVoice> = new Map();
  private _config: SubtractiveSynthConfig;

  constructor(audioContext: AudioContext, config?: Partial<SubtractiveSynthConfig>) {
    this._audioContext = audioContext;
    this._output = audioContext.createGain();
    this._output.gain.value = this._volume;
    this._config = this._defaultConfig();
    if (config) {
      Object.assign(this._config, config);
    }
  }

  private _defaultConfig(): SubtractiveSynthConfig {
    return {
      oscillators: [
        { type: 'sawtooth', detune: 0, octave: 0, semi: 0, fine: 0 },
      ],
      filter: { type: 'lowpass', frequency: 2000, Q: 1, gain: 0 },
      filterEnv: { attack: 0.01, decay: 0.2, sustain: 0.7, release: 0.3 },
      ampEnv: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 },
      lfo: { type: 'sine', rate: 5, depth: 0, target: 'filter' },
      volume: 0.5,
    };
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

  setConfig(config: Partial<SubtractiveSynthConfig>): void {
    Object.assign(this._config, config);
  }

  getConfig(): SubtractiveSynthConfig {
    return { ...this._config };
  }

  setOscillatorConfig(index: number, config: Partial<OscillatorConfig>): void {
    if (this._config.oscillators[index]) {
      Object.assign(this._config.oscillators[index], config);
    }
  }

  setFilterConfig(config: Partial<FilterConfig>): void {
    Object.assign(this._config.filter, config);
  }

  setFilterEnv(config: Partial<EnvelopeConfig>): void {
    Object.assign(this._config.filterEnv, config);
  }

  setAmpEnv(config: Partial<EnvelopeConfig>): void {
    Object.assign(this._config.ampEnv, config);
  }

  setLFO(config: Partial<LFOConfig>): void {
    Object.assign(this._config.lfo, config);
  }

  noteOn(midiNote: number, velocity: number, time: number): void {
    if (this._voices.has(midiNote)) {
      this._stopVoice(midiNote, time);
    }

    const voice = this._createVoice(midiNote, velocity, time);
    this._voices.set(midiNote, voice);
  }

  noteOff(midiNote: number, time: number): void {
    this._stopVoice(midiNote, time);
  }

  allNotesOff(time: number): void {
    this._voices.forEach((_, midiNote) => {
      this._stopVoice(midiNote, time);
    });
  }

  private _createVoice(midiNote: number, velocity: number, time: number): ActiveVoice {
    const baseFreq = midiToFreq(midiNote);
    const { oscillators: oscConfigs, filter, filterEnv, ampEnv, lfo: lfoConfig } = this._config;

    const oscillators: OscillatorNode[] = [];
    const gains: GainNode[] = [];
    const oscGain = this._audioContext.createGain();
    oscGain.gain.value = 1 / oscConfigs.length;

    oscConfigs.forEach((oscConfig) => {
      const osc = this._audioContext.createOscillator();
      osc.type = oscConfig.type;
      const freqMultiplier = Math.pow(2, oscConfig.octave + oscConfig.semi / 12);
      osc.frequency.value = baseFreq * freqMultiplier;
      osc.detune.value = oscConfig.detune + oscConfig.fine;

      const gain = this._audioContext.createGain();
      gain.gain.value = 1;

      osc.connect(gain);
      gain.connect(oscGain);
      osc.start(time);

      oscillators.push(osc);
      gains.push(gain);
    });

    const filterNode = this._audioContext.createBiquadFilter();
    filterNode.type = filter.type;
    filterNode.frequency.value = filter.frequency;
    filterNode.Q.value = filter.Q;

    const envGain = this._audioContext.createGain();
    envGain.gain.value = 0;

    const lfo = this._audioContext.createOscillator();
    lfo.type = lfoConfig.type;
    lfo.frequency.value = lfoConfig.rate;

    const lfoGain = this._audioContext.createGain();
    lfoGain.gain.value = lfoConfig.depth;

    if (lfoConfig.target === 'filter') {
      lfo.connect(lfoGain);
      lfoGain.connect(filterNode.frequency);
    } else if (lfoConfig.target === 'pitch') {
      lfo.connect(lfoGain);
      oscillators.forEach((osc) => lfoGain.connect(osc.frequency));
    }

    lfo.start(time);

    oscGain.connect(filterNode);
    filterNode.connect(envGain);
    envGain.connect(this._output);

    this._triggerAttack(envGain, filterNode, velocity, time);

    const releaseTime = time + 10;
    oscillators.forEach((osc) => osc.stop(releaseTime));
    lfo.stop(releaseTime);

    return { oscillators, gains, filter: filterNode, envGain, lfo, lfoGain, midiNote };
  }

  private _triggerAttack(
    envGain: GainNode,
    filter: BiquadFilterNode,
    velocity: number,
    time: number
  ): void {
    const { ampEnv, filterEnv, filter: filterConfig } = this._config;
    const peakGain = velocity * 0.5 + 0.5;

    envGain.gain.cancelScheduledValues(time);
    envGain.gain.setValueAtTime(0, time);
    envGain.gain.linearRampToValueAtTime(peakGain, time + ampEnv.attack);
    envGain.gain.linearRampToValueAtTime(
      peakGain * ampEnv.sustain,
      time + ampEnv.attack + ampEnv.decay
    );

    const filterPeak = filterConfig.frequency + (filterEnv.sustain * filterConfig.frequency);
    filter.frequency.cancelScheduledValues(time);
    filter.frequency.setValueAtTime(filterConfig.frequency, time);
    filter.frequency.linearRampToValueAtTime(filterPeak, time + filterEnv.attack);
    filter.frequency.linearRampToValueAtTime(
      filterConfig.frequency + filterEnv.sustain * filterConfig.frequency,
      time + filterEnv.attack + filterEnv.decay
    );
  }

  private _stopVoice(midiNote: number, time: number): void {
    const voice = this._voices.get(midiNote);
    if (!voice) return;

    const { ampEnv, filterEnv, filter: filterConfig } = this._config;

    voice.envGain.gain.cancelScheduledValues(time);
    voice.envGain.gain.setValueAtTime(voice.envGain.gain.value, time);
    voice.envGain.gain.linearRampToValueAtTime(0, time + ampEnv.release);

    voice.filter.frequency.cancelScheduledValues(time);
    voice.filter.frequency.setValueAtTime(voice.filter.frequency.value, time);
    voice.filter.frequency.linearRampToValueAtTime(
      filterConfig.frequency,
      time + filterEnv.release
    );

    const stopTime = time + Math.max(ampEnv.release, filterEnv.release) + 0.05;
    voice.oscillators.forEach((osc) => {
      try {
        osc.stop(stopTime);
      } catch (e) {}
    });
    try {
      voice.lfo.stop(stopTime);
    } catch (e) {}

    this._voices.delete(midiNote);
  }

  connect(node: AudioNode): void {
    this._output.connect(node);
  }

  disconnect(): void {
    this._output.disconnect();
  }

  dispose(): void {
    const now = this._audioContext.currentTime;
    this.allNotesOff(now);
    this._output.disconnect();
  }
}
