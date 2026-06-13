import { Transport } from './Transport';
import { beatsToSeconds } from '../utils/audio';

export interface ScheduledEvent {
  id: string;
  time: number;
  beat: number;
  type: string;
  data: any;
  played: boolean;
}

export type SchedulerCallback = (events: ScheduledEvent[], beat: number) => void;

export class AudioScheduler {
  private _transport: Transport;
  private _audioContext: AudioContext;
  private _scheduleAheadTime: number = 0.1;
  private _lookahead: number = 25;
  private _intervalId: number | null = null;
  private _lastScheduledBeat: number = 0;
  private _events: ScheduledEvent[] = [];
  private _callbacks: Set<SchedulerCallback> = new Set();
  private _beatCallbacks: Map<number, Set<SchedulerCallback>> = new Map();

  constructor(audioContext: AudioContext, transport: Transport) {
    this._audioContext = audioContext;
    this._transport = transport;
    this._transport.subscribe(this._onTransportChange.bind(this));
  }

  get scheduleAheadTime(): number {
    return this._scheduleAheadTime;
  }

  set scheduleAheadTime(value: number) {
    this._scheduleAheadTime = value;
  }

  addEvent(event: Omit<ScheduledEvent, 'played' | 'time'>): void {
    const time = this._transport.getScheduledTime(event.beat);
    this._events.push({
      ...event,
      time,
      played: false,
    });
  }

  clearEvents(): void {
    this._events = [];
  }

  onBeat(beatDivision: number, callback: SchedulerCallback): () => void {
    if (!this._beatCallbacks.has(beatDivision)) {
      this._beatCallbacks.set(beatDivision, new Set());
    }
    const callbacks = this._beatCallbacks.get(beatDivision)!;
    callbacks.add(callback);
    return () => callbacks.delete(callback);
  }

  subscribe(callback: SchedulerCallback): () => void {
    this._callbacks.add(callback);
    return () => this._callbacks.delete(callback);
  }

  start(): void {
    if (this._intervalId !== null) return;
    this._lastScheduledBeat = this._transport.position;
    this._intervalId = window.setInterval(() => this._schedulerTick(), this._lookahead);
  }

  stop(): void {
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
    this._events = [];
    this._lastScheduledBeat = 0;
  }

  private _onTransportChange(): void {
    if (this._transport.isPlaying) {
      this._lastScheduledBeat = this._transport.position;
      this.start();
    } else {
      this.stop();
    }
  }

  private _schedulerTick(): void {
    if (!this._transport.isPlaying) return;

    const currentBeat = this._transport.position;
    const aheadBeats = (this._scheduleAheadTime * this._transport.bpm) / 60;
    const scheduleEndBeat = currentBeat + aheadBeats;

    const beatEvents: ScheduledEvent[] = [];
    
    this._beatCallbacks.forEach((callbacks, division) => {
      const startBeat = Math.ceil(this._lastScheduledBeat / division) * division;
      for (let beat = startBeat; beat < scheduleEndBeat; beat += division) {
        const time = this._transport.getScheduledTime(beat);
        const event: ScheduledEvent = {
          id: `beat-${beat}`,
          time,
          beat,
          type: 'beat',
          data: { beat, division },
          played: false,
        };
        beatEvents.push(event);
        callbacks.forEach((cb) => cb([event], beat));
      }
    });

    const dueEvents = this._events.filter(
      (e) => !e.played && e.time <= this._audioContext.currentTime + this._scheduleAheadTime
    );
    
    dueEvents.forEach((e) => {
      e.played = true;
    });

    if (dueEvents.length > 0) {
      this._callbacks.forEach((cb) => cb(dueEvents, currentBeat));
    }

    this._lastScheduledBeat = scheduleEndBeat;

    if (this._transport.isLooping) {
      const loopEnd = this._transport.loopEnd;
      const loopStart = this._transport.loopStart;
      const loopLength = loopEnd - loopStart;
      
      if (this._lastScheduledBeat >= loopEnd) {
        this._lastScheduledBeat = loopStart + ((this._lastScheduledBeat - loopStart) % loopLength);
      }
    }
  }

  getCurrentBeat(): number {
    return this._transport.position;
  }

  beatToTime(beat: number): number {
    return this._transport.getScheduledTime(beat);
  }

  get audioContext(): AudioContext {
    return this._audioContext;
  }
}
