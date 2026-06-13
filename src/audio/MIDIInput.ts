export interface MIDIMessage {
  type: 'noteOn' | 'noteOff' | 'cc' | 'pitchBend';
  channel: number;
  note?: number;
  velocity?: number;
  controller?: number;
  value?: number;
  bend?: number;
}

export type MIDIHandler = (message: MIDIMessage) => void;

type WebMIDIInput = globalThis.MIDIInput;

export class MIDIInputManager {
  private _midiAccess: MIDIAccess | null = null;
  private _handlers: Set<MIDIHandler> = new Set();
  private _onDeviceChange: (() => void) | null = null;
  private _isSupported: boolean = false;

  constructor() {
    this._isSupported = 'requestMIDIAccess' in navigator;
  }

  get isSupported(): boolean {
    return this._isSupported;
  }

  get inputs(): MIDIInputMap | null {
    return this._midiAccess?.inputs || null;
  }

  get inputCount(): number {
    return this._midiAccess?.inputs.size || 0;
  }

  async init(): Promise<boolean> {
    if (!this._isSupported) {
      console.warn('Web MIDI API is not supported in this browser.');
      return false;
    }

    try {
      this._midiAccess = await navigator.requestMIDIAccess();
      this._midiAccess.onstatechange = this._onStateChange.bind(this);
      this._connectAllInputs();
      return true;
    } catch (error) {
      console.warn('MIDI access denied or unavailable:', error);
      return false;
    }
  }

  private _connectAllInputs(): void {
    if (!this._midiAccess) return;

    this._midiAccess.inputs.forEach((input: WebMIDIInput) => {
      input.onmidimessage = this._handleMIDIMessage.bind(this, input);
    });
  }

  private _onStateChange(event: MIDIConnectionEvent): void {
    if (event.port) {
      console.log('MIDI state change:', event.port.name, event.port.state);
    }
    
    if (this._midiAccess) {
      this._midiAccess.inputs.forEach((input: WebMIDIInput) => {
        if (!input.onmidimessage) {
          input.onmidimessage = this._handleMIDIMessage.bind(this, input);
        }
      });
    }

    if (this._onDeviceChange) {
      this._onDeviceChange();
    }
  }

  private _handleMIDIMessage(_input: WebMIDIInput, event: MIDIMessageEvent): void {
    const data = event.data;
    if (!data || data.length < 2) return;

    const status = data[0];
    const type = status >> 4;
    const channel = status & 0x0f;

    let message: MIDIMessage | null = null;

    switch (type) {
      case 0x09:
        if (data[2] === 0) {
          message = {
            type: 'noteOff',
            channel,
            note: data[1],
            velocity: 0,
          };
        } else {
          message = {
            type: 'noteOn',
            channel,
            note: data[1],
            velocity: data[2] / 127,
          };
        }
        break;

      case 0x08:
        message = {
          type: 'noteOff',
          channel,
          note: data[1],
          velocity: data[2] / 127,
        };
        break;

      case 0x0b:
        message = {
          type: 'cc',
          channel,
          controller: data[1],
          value: data[2] / 127,
        };
        break;

      case 0x0e:
        if (data.length >= 3) {
          const bendValue = (data[2] << 7) | data[1];
          const normalizedBend = (bendValue - 8192) / 8192;
          message = {
            type: 'pitchBend',
            channel,
            bend: normalizedBend,
          };
        }
        break;
    }

    if (message) {
      this._handlers.forEach((handler) => handler(message!));
    }
  }

  subscribe(handler: MIDIHandler): () => void {
    this._handlers.add(handler);
    return () => this._handlers.delete(handler);
  }

  set onDeviceChange(callback: (() => void) | null) {
    this._onDeviceChange = callback;
  }

  getInputNames(): string[] {
    if (!this._midiAccess) return [];
    const names: string[] = [];
    this._midiAccess.inputs.forEach((input: WebMIDIInput) => {
      if (input.name) names.push(input.name);
    });
    return names;
  }

  dispose(): void {
    if (this._midiAccess) {
      this._midiAccess.inputs.forEach((input: WebMIDIInput) => {
        input.onmidimessage = null;
      });
    }
    this._handlers.clear();
  }
}

export class VirtualKeyboard {
  private _container: HTMLElement | null = null;
  private _octaves: number = 3;
  private _startOctave: number = 4;
  private _onNoteOn: ((note: number, velocity: number) => void) | null = null;
  private _onNoteOff: ((note: number) => void) | null = null;
  private _activeKeys: Set<number> = new Set();
  private _keyMap: Record<string, number> = {};

  constructor(options: { octaves?: number; startOctave?: number } = {}) {
    this._octaves = options.octaves || 3;
    this._startOctave = options.startOctave || 4;
    this._setupKeyboardMap();
  }

  private _setupKeyboardMap(): void {
    const baseNote = this._startOctave * 12;
    const keyPattern = [
      { key: 'a', note: 0 },
      { key: 'w', note: 1 },
      { key: 's', note: 2 },
      { key: 'e', note: 3 },
      { key: 'd', note: 4 },
      { key: 'f', note: 5 },
      { key: 't', note: 6 },
      { key: 'g', note: 7 },
      { key: 'y', note: 8 },
      { key: 'h', note: 9 },
      { key: 'u', note: 10 },
      { key: 'j', note: 11 },
      { key: 'k', note: 12 },
      { key: 'o', note: 13 },
      { key: 'l', note: 14 },
      { key: 'p', note: 15 },
      { key: ';', note: 16 },
    ];

    keyPattern.forEach(({ key, note }) => {
      this._keyMap[key] = baseNote + note;
    });
  }

  set onNoteOn(callback: ((note: number, velocity: number) => void) | null) {
    this._onNoteOn = callback;
  }

  set onNoteOff(callback: ((note: number) => void) | null) {
    this._onNoteOff = callback;
  }

  attach(container: HTMLElement): void {
    this._container = container;
    this._buildKeyboard();
    this._attachKeyboardListeners();
  }

  private _buildKeyboard(): void {
    if (!this._container) return;

    this._container.innerHTML = '';
    this._container.style.display = 'flex';
    this._container.style.justifyContent = 'center';
    this._container.style.padding = '16px';
    this._container.style.backgroundColor = '#0a0a14';
    this._container.style.borderTop = '1px solid #2a2a4a';

    const keyboard = document.createElement('div');
    keyboard.style.position = 'relative';
    keyboard.style.display = 'flex';
    keyboard.style.height = '120px';
    keyboard.style.userSelect = 'none';

    const whiteKeys = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
    const blackKeys = [1, 3, 6, 8, 10];
    const whiteKeyWidth = 50;

    for (let octave = 0; octave < this._octaves + 1; octave++) {
      whiteKeys.forEach((note, i) => {
        const midiNote = (this._startOctave + octave) * 12 + [0, 2, 4, 5, 7, 9, 11][i];
        const keyEl = document.createElement('div');
        keyEl.className = 'white-key';
        keyEl.dataset.midiNote = String(midiNote);
        keyEl.style.width = `${whiteKeyWidth}px`;
        keyEl.style.height = '120px';
        keyEl.style.backgroundColor = '#f0f0f0';
        keyEl.style.border = '1px solid #999';
        keyEl.style.borderRadius = '0 0 4px 4px';
        keyEl.style.cursor = 'pointer';
        keyEl.style.marginRight = '-1px';
        keyEl.style.position = 'relative';
        keyEl.style.zIndex = '1';
        keyEl.style.boxSizing = 'border-box';

        const label = document.createElement('span');
        label.textContent = note;
        label.style.position = 'absolute';
        label.style.bottom = '6px';
        label.style.left = '50%';
        label.style.transform = 'translateX(-50%)';
        label.style.fontSize = '10px';
        label.style.color = '#666';
        keyEl.appendChild(label);

        keyEl.addEventListener('mousedown', (e) => {
          e.preventDefault();
          this._noteOn(midiNote);
        });
        keyEl.addEventListener('mouseup', () => {
          this._noteOff(midiNote);
        });
        keyEl.addEventListener('mouseleave', () => {
          if (this._activeKeys.has(midiNote)) {
            this._noteOff(midiNote);
          }
        });

        keyboard.appendChild(keyEl);
      });
    }

    const blackKeyWidth = 30;
    const blackKeyHeight = 75;
    const whiteKeyWidthNum = 50;

    for (let octave = 0; octave < this._octaves + 1; octave++) {
      blackKeys.forEach((note) => {
        const midiNote = (this._startOctave + octave) * 12 + note;
        const whiteKeyIndex = [1, 2, 4, 5, 6][blackKeys.indexOf(note)];
        const x = octave * 7 * whiteKeyWidthNum + whiteKeyIndex * whiteKeyWidthNum - blackKeyWidth / 2;

        const keyEl = document.createElement('div');
        keyEl.className = 'black-key';
        keyEl.dataset.midiNote = String(midiNote);
        keyEl.style.position = 'absolute';
        keyEl.style.left = `${x}px`;
        keyEl.style.top = '0';
        keyEl.style.width = `${blackKeyWidth}px`;
        keyEl.style.height = `${blackKeyHeight}px`;
        keyEl.style.backgroundColor = '#1a1a1a';
        keyEl.style.borderRadius = '0 0 3px 3px';
        keyEl.style.cursor = 'pointer';
        keyEl.style.zIndex = '2';
        keyEl.style.boxShadow = '0 2px 4px rgba(0,0,0,0.3)';

        keyEl.addEventListener('mousedown', (e) => {
          e.preventDefault();
          this._noteOn(midiNote);
        });
        keyEl.addEventListener('mouseup', () => {
          this._noteOff(midiNote);
        });
        keyEl.addEventListener('mouseleave', () => {
          if (this._activeKeys.has(midiNote)) {
            this._noteOff(midiNote);
          }
        });

        keyboard.appendChild(keyEl);
      });
    }

    this._container.appendChild(keyboard);
  }

  private _attachKeyboardListeners(): void {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      const midiNote = this._keyMap[key];
      if (midiNote !== undefined && !this._activeKeys.has(midiNote)) {
        this._noteOn(midiNote);
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      const midiNote = this._keyMap[key];
      if (midiNote !== undefined) {
        this._noteOff(midiNote);
      }
    });
  }

  private _noteOn(midiNote: number, velocity: number = 0.8): void {
    if (this._activeKeys.has(midiNote)) return;
    
    this._activeKeys.add(midiNote);
    
    const keyEl = this._container?.querySelector(`[data-midi-note="${midiNote}"]`) as HTMLElement;
    if (keyEl) {
      if (keyEl.classList.contains('white-key')) {
        keyEl.style.backgroundColor = '#a5b4fc';
      } else {
        keyEl.style.backgroundColor = '#4338ca';
      }
    }

    if (this._onNoteOn) {
      this._onNoteOn(midiNote, velocity);
    }
  }

  private _noteOff(midiNote: number): void {
    if (!this._activeKeys.has(midiNote)) return;
    
    this._activeKeys.delete(midiNote);

    const keyEl = this._container?.querySelector(`[data-midi-note="${midiNote}"]`) as HTMLElement;
    if (keyEl) {
      if (keyEl.classList.contains('white-key')) {
        keyEl.style.backgroundColor = '#f0f0f0';
      } else {
        keyEl.style.backgroundColor = '#1a1a1a';
      }
    }

    if (this._onNoteOff) {
      this._onNoteOff(midiNote);
    }
  }

  allNotesOff(): void {
    this._activeKeys.forEach((note) => {
      this._noteOff(note);
    });
  }

  dispose(): void {
    this.allNotesOff();
    this._container = null;
  }
}
