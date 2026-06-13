import { Track } from './Track';
import { Transport } from './Transport';
import { AudioScheduler } from './AudioScheduler';
import type { TrackConfig, Project } from '../types';
import { generateId } from '../utils/audio';

export class Mixer {
  private _audioContext: AudioContext;
  private _tracks: Track[] = [];
  private _masterGain: GainNode;
  private _masterCompressor: DynamicsCompressorNode;
  private _masterAnalyser: AnalyserNode;
  private _transport: Transport;
  private _scheduler: AudioScheduler;
  private _soloActive: boolean = false;
  private _listeners: Set<() => void> = new Set();
  private _activeNotes: Map<string, Set<number>> = new Map();

  constructor(
    audioContext: AudioContext,
    transport: Transport,
    scheduler: AudioScheduler
  ) {
    this._audioContext = audioContext;
    this._transport = transport;
    this._scheduler = scheduler;

    this._masterGain = audioContext.createGain();
    this._masterGain.gain.value = 0.8;

    this._masterCompressor = audioContext.createDynamicsCompressor();
    this._masterCompressor.threshold.value = -6;
    this._masterCompressor.ratio.value = 3;
    this._masterCompressor.attack.value = 0.003;
    this._masterCompressor.release.value = 0.25;

    this._masterAnalyser = audioContext.createAnalyser();
    this._masterAnalyser.fftSize = 256;

    this._masterGain.connect(this._masterCompressor);
    this._masterCompressor.connect(this._masterAnalyser);

    this._scheduler.onBeat(0.25, this._on16thNote.bind(this));
  }

  get tracks(): Track[] {
    return this._tracks;
  }

  get masterGain(): number {
    return this._masterGain.gain.value;
  }

  set masterGain(value: number) {
    this._masterGain.gain.setTargetAtTime(
      Math.max(0, Math.min(1, value)),
      this._audioContext.currentTime,
      0.01
    );
  }

  get masterOutput(): AudioNode {
    return this._masterAnalyser;
  }

  get masterAnalyser(): AnalyserNode {
    return this._masterAnalyser;
  }

  get transport(): Transport {
    return this._transport;
  }

  get scheduler(): AudioScheduler {
    return this._scheduler;
  }

  get audioContext(): AudioContext {
    return this._audioContext;
  }

  addTrack(config?: Partial<TrackConfig>): Track {
    const track = new Track(this._audioContext, config);
    track.output.connect(this._masterGain);
    this._tracks.push(track);
    this._activeNotes.set(track.id, new Set());
    this._notify();
    return track;
  }

  removeTrack(id: string): void {
    const index = this._tracks.findIndex((t) => t.id === id);
    if (index !== -1) {
      const track = this._tracks[index];
      track.output.disconnect();
      track.dispose();
      this._tracks.splice(index, 1);
      this._activeNotes.delete(id);
      this._updateSoloState();
      this._notify();
    }
  }

  getTrack(id: string): Track | undefined {
    return this._tracks.find((t) => t.id === id);
  }

  private _on16thNote(events: any[], beat: number): void {
    const currentStep = Math.floor(beat * 4) % 16;
    const time = events[0]?.time || this._audioContext.currentTime;

    this._tracks.forEach((track) => {
      const instrument = track.instrument;
      if (!instrument || track.muted) return;

      if (track.instrumentType === 'drumMachine') {
        const drumMachine = instrument as any;
        if (drumMachine && typeof drumMachine.playStep === 'function') {
          drumMachine.playStep(currentStep, time);
        }
      }

      this._playClipNotes(track, beat, time);
    });
  }

  private _playClipNotes(track: Track, beat: number, time: number): void {
    const trackId = track.id;
    const activeNotes = this._activeNotes.get(trackId);
    if (!activeNotes) return;

    track.clips.forEach((clip) => {
      const clipEnd = clip.start + clip.duration;
      if (beat < clip.start || beat >= clipEnd) return;

      const clipBeat = beat - clip.start;
      const grid = 0.25;

      clip.notes.forEach((note) => {
        const noteStart = note.start;
        const noteEnd = note.start + note.duration;

        if (Math.abs(clipBeat - noteStart) < grid * 0.5) {
          if (!activeNotes.has(note.midiNote + noteStart * 1000)) {
            track.noteOn(note.midiNote, note.velocity, time);
            activeNotes.add(note.midiNote + noteStart * 1000);
          }
        }

        if (Math.abs(clipBeat - noteEnd) < grid * 0.5) {
          if (activeNotes.has(note.midiNote + noteStart * 1000)) {
            track.noteOff(note.midiNote, time);
            activeNotes.delete(note.midiNote + noteStart * 1000);
          }
        }
      });
    });
  }

  noteOn(trackId: string, midiNote: number, velocity: number, time?: number): void {
    const track = this.getTrack(trackId);
    if (track) {
      const t = time !== undefined ? time : this._audioContext.currentTime;
      track.noteOn(midiNote, velocity, t);
    }
  }

  noteOff(trackId: string, midiNote: number, time?: number): void {
    const track = this.getTrack(trackId);
    if (track) {
      const t = time !== undefined ? time : this._audioContext.currentTime;
      track.noteOff(midiNote, t);
    }
  }

  allNotesOff(): void {
    const now = this._audioContext.currentTime;
    this._tracks.forEach((track) => {
      track.allNotesOff(now);
    });
    this._activeNotes.forEach((notes) => notes.clear());
  }

  updateSolo(): void {
    this._updateSoloState();
  }

  private _updateSoloState(): void {
    const hasSolo = this._tracks.some((t) => t.solo);
    this._soloActive = hasSolo;

    this._tracks.forEach((track) => {
      if (hasSolo) {
        if (track.solo) {
          track.volume = track.volume;
        } else {
          track.muted = true;
        }
      } else {
        track.muted = false;
      }
    });
  }

  getMasterLevel(): number {
    const dataArray = new Uint8Array(this._masterAnalyser.frequencyBinCount);
    this._masterAnalyser.getByteTimeDomainData(dataArray);
    
    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
      const v = (dataArray[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / dataArray.length);
  }

  toProject(): Project {
    return {
      name: 'Untitled Project',
      bpm: this._transport.bpm,
      timeSignature: [...this._transport.timeSignature] as [number, number],
      sampleRate: this._audioContext.sampleRate,
      loopStart: this._transport.loopStart,
      loopEnd: this._transport.loopEnd,
      isLooping: this._transport.isLooping,
      tracks: this._tracks.map((t) => t.toConfig()),
    };
  }

  loadProject(project: Project): void {
    this.allNotesOff();
    
    this._tracks.forEach((t) => {
      t.output.disconnect();
      t.dispose();
    });
    this._tracks = [];
    this._activeNotes.clear();

    this._transport.bpm = project.bpm;
    this._transport.timeSignature = project.timeSignature;
    this._transport.loopStart = project.loopStart;
    this._transport.loopEnd = project.loopEnd;
    this._transport.isLooping = project.isLooping;

    project.tracks.forEach((trackConfig) => {
      this.addTrack(trackConfig);
    });

    this._notify();
  }

  subscribe(callback: () => void): () => void {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  private _notify(): void {
    this._listeners.forEach((cb) => cb());
  }

  dispose(): void {
    this.allNotesOff();
    this._tracks.forEach((track) => track.dispose());
    this._masterGain.disconnect();
    this._masterCompressor.disconnect();
    this._masterAnalyser.disconnect();
  }
}
