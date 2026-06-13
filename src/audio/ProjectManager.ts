import type { Project } from '../types';
import { Mixer } from '../audio/Mixer';

export class ProjectManager {
  private _mixer: Mixer;
  private _audioContext: AudioContext;

  constructor(audioContext: AudioContext, mixer: Mixer) {
    this._mixer = mixer;
    this._audioContext = audioContext;
  }

  saveToJSON(): string {
    const project = this._mixer.toProject();
    return JSON.stringify(project, null, 2);
  }

  downloadProject(filename: string = 'project.json'): void {
    const json = this.saveToJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async loadFromJSON(jsonString: string): Promise<void> {
    try {
      const project: Project = JSON.parse(jsonString);
      this._mixer.loadProject(project);
    } catch (e) {
      console.error('Failed to load project:', e);
      throw new Error('Invalid project file');
    }
  }

  async loadFromFile(file: File): Promise<void> {
    const text = await file.text();
    await this.loadFromJSON(text);
  }

  async renderToWAV(durationInBeats: number): Promise<Blob> {
    const sampleRate = this._audioContext.sampleRate;
    const duration = (durationInBeats * 60) / this._mixer.transport.bpm;
    const offlineContext = new OfflineAudioContext(2, sampleRate * duration, sampleRate);

    const masterGain = offlineContext.createGain();
    masterGain.gain.value = 0.8;
    masterGain.connect(offlineContext.destination);

    await this._renderTracks(offlineContext, masterGain, duration);

    const renderedBuffer = await offlineContext.startRendering();
    return this._audioBufferToWAVBlob(renderedBuffer);
  }

  private async _renderTracks(
    offlineContext: OfflineAudioContext,
    masterGain: AudioNode,
    duration: number
  ): Promise<void> {
    const bpm = this._mixer.transport.bpm;

    for (const track of this._mixer.tracks) {
      if (track.muted) continue;

      const trackGain = offlineContext.createGain();
      trackGain.gain.value = track.volume;

      const panner = offlineContext.createStereoPanner();
      panner.pan.value = track.pan;

      trackGain.connect(panner);
      panner.connect(masterGain);

      for (const clip of track.clips) {
        const clipEndBeat = clip.start + clip.duration;
        if (clip.start >= (duration * bpm) / 60) continue;

        for (const note of clip.notes) {
          const noteStartBeat = clip.start + note.start;
          const noteEndBeat = noteStartBeat + note.duration;
          
          const noteStartTime = (noteStartBeat * 60) / bpm;
          const noteDuration = (note.duration * 60) / bpm;

          if (noteStartTime < duration && track.instrumentType === 'subtractive') {
            this._renderSynthNote(offlineContext, trackGain, note, noteStartTime, noteDuration);
          }
        }
      }

      if (track.instrumentType === 'drumMachine') {
        this._renderDrumMachine(offlineContext, trackGain, bpm, duration);
      }
    }
  }

  private _renderSynthNote(
    ctx: OfflineAudioContext,
    output: AudioNode,
    note: { midiNote: number; velocity: number },
    startTime: number,
    duration: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 440 * Math.pow(2, (note.midiNote - 69) / 12);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2000;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(note.velocity * 0.5, startTime + 0.01);
    gain.gain.linearRampToValueAtTime(note.velocity * 0.4, startTime + 0.1);
    gain.gain.setValueAtTime(note.velocity * 0.4, startTime + duration);
    gain.gain.linearRampToValueAtTime(0, startTime + duration + 0.1);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(output);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.15);
  }

  private _renderDrumMachine(
    ctx: OfflineAudioContext,
    output: AudioNode,
    bpm: number,
    duration: number
  ): void {
    const beatDuration = 60 / bpm;
    const stepDuration = beatDuration / 4;

    const kickFreq = 60;
    const kickDecay = 0.15;

    for (let t = 0; t < duration; t += stepDuration) {
      const step = Math.floor(t / stepDuration) % 16;
      
      if (step % 4 === 0) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.frequency.setValueAtTime(kickFreq * 2, t);
        osc.frequency.exponentialRampToValueAtTime(kickFreq, t + 0.05);
        gain.gain.setValueAtTime(0.8, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + kickDecay);
        
        osc.connect(gain);
        gain.connect(output);
        osc.start(t);
        osc.stop(t + kickDecay + 0.05);
      }

      if (step % 8 === 4) {
        const bufferSize = ctx.sampleRate * 0.1;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
        }
        
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = 0.4;
        
        source.connect(gain);
        gain.connect(output);
        source.start(t);
      }

      if (step % 2 === 1) {
        const bufferSize = ctx.sampleRate * 0.03;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.5));
        }
        
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = 0.2;
        
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 5000;
        
        source.connect(filter);
        filter.connect(gain);
        gain.connect(output);
        source.start(t);
      }
    }
  }

  private _audioBufferToWAVBlob(buffer: AudioBuffer): Blob {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1;
    const bitDepth = 16;

    const bytesPerSample = bitDepth / 8;
    const blockAlign = numChannels * bytesPerSample;

    const dataLength = buffer.length * blockAlign;
    const bufferLength = 44 + dataLength;

    const arrayBuffer = new ArrayBuffer(bufferLength);
    const view = new DataView(arrayBuffer);

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeString(view, 36, 'data');
    view.setUint32(40, dataLength, true);

    const channels: Float32Array[] = [];
    for (let i = 0; i < numChannels; i++) {
      channels.push(buffer.getChannelData(i));
    }

    let offset = 44;
    for (let i = 0; i < buffer.length; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const sample = Math.max(-1, Math.min(1, channels[ch][i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }

    return new Blob([arrayBuffer], { type: 'audio/wav' });

    function writeString(view: DataView, offset: number, str: string): void {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    }
  }

  async downloadWAV(durationInBeats: number, filename: string = 'output.wav'): Promise<void> {
    const blob = await this.renderToWAV(durationInBeats);
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
