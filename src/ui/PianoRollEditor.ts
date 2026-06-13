import type { Note, Clip } from '../types';
import { generateId, midiNoteName, quantize, quantizeFloor } from '../utils/audio';

interface PianoRollOptions {
  width?: number;
  height?: number;
  startNote?: number;
  endNote?: number;
  pixelsPerBeat?: number;
  gridDivision?: number;
  snapToGrid?: boolean;
}

export class PianoRollEditor {
  private _canvas: HTMLCanvasElement;
  private _ctx: CanvasRenderingContext2D;
  private _width: number;
  private _height: number;
  private _startNote: number;
  private _endNote: number;
  private _pixelsPerBeat: number;
  private _gridDivision: number;
  private _snapToGrid: boolean;
  private _clip: Clip | null = null;
  private _selectedNoteId: string | null = null;
  private _isDragging: boolean = false;
  private _dragMode: 'move' | 'resize' | 'create' | null = null;
  private _dragStartX: number = 0;
  private _dragStartY: number = 0;
  private _dragNote: Note | null = null;
  private _playhead: number = 0;
  private _onNoteChange: (() => void) | null = null;
  private _onNotePlay: ((midiNote: number, velocity: number) => void) | null = null;
  private _scrollX: number = 0;
  private _scrollY: number = 0;

  constructor(canvas: HTMLCanvasElement, options: PianoRollOptions = {}) {
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d')!;
    this._width = options.width || 800;
    this._height = options.height || 400;
    this._startNote = options.startNote || 36;
    this._endNote = options.endNote || 96;
    this._pixelsPerBeat = options.pixelsPerBeat || 60;
    this._gridDivision = options.gridDivision || 0.25;
    this._snapToGrid = options.snapToGrid !== false;

    this._canvas.width = this._width;
    this._canvas.height = this._height;

    this._bindEvents();
    this.render();
  }

  get clip(): Clip | null {
    return this._clip;
  }

  set clip(value: Clip | null) {
    this._clip = value;
    this._selectedNoteId = null;
    this.render();
  }

  get playhead(): number {
    return this._playhead;
  }

  set playhead(value: number) {
    this._playhead = value;
    this.render();
  }

  set pixelsPerBeat(value: number) {
    this._pixelsPerBeat = value;
    this.render();
  }

  set onNoteChange(callback: (() => void) | null) {
    this._onNoteChange = callback;
  }

  set onNotePlay(callback: ((midiNote: number, velocity: number) => void) | null) {
    this._onNotePlay = callback;
  }

  private _bindEvents(): void {
    this._canvas.addEventListener('mousedown', this._onMouseDown.bind(this));
    this._canvas.addEventListener('mousemove', this._onMouseMove.bind(this));
    this._canvas.addEventListener('mouseup', this._onMouseUp.bind(this));
    this._canvas.addEventListener('mouseleave', this._onMouseUp.bind(this));
    this._canvas.addEventListener('wheel', this._onWheel.bind(this));
    this._canvas.addEventListener('dblclick', this._onDoubleClick.bind(this));
  }

  private _onMouseDown(e: MouseEvent): void {
    if (!this._clip) return;

    const rect = this._canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (this._canvas.width / rect.width) + this._scrollX;
    const y = (e.clientY - rect.top) * (this._canvas.height / rect.height);

    const beat = x / this._pixelsPerBeat;
    const noteHeight = this._height / (this._endNote - this._startNote);
    const midiNote = this._endNote - Math.floor(y / noteHeight);

    const clickedNote = this._findNoteAt(beat, midiNote);

    if (clickedNote) {
      this._selectedNoteId = clickedNote.id;
      
      const noteEnd = clickedNote.start + clickedNote.duration;
      const endX = noteEnd * this._pixelsPerBeat;
      
      if (Math.abs(x - endX) < 8) {
        this._dragMode = 'resize';
      } else {
        this._dragMode = 'move';
      }
      
      this._dragStartX = x;
      this._dragStartY = y;
      this._dragNote = { ...clickedNote };
      this._isDragging = true;
    } else {
      if (e.button === 0) {
        this._dragMode = 'create';
        this._isDragging = true;
        this._dragStartX = x;
        this._dragStartY = y;
        
        let startBeat = beat;
        if (this._snapToGrid) {
          startBeat = quantize(beat, this._gridDivision);
        }
        
        const newNote: Note = {
          id: generateId(),
          midiNote: Math.max(this._startNote, Math.min(this._endNote - 1, midiNote)),
          start: startBeat,
          duration: this._gridDivision,
          velocity: 0.8,
        };
        
        this._clip.notes.push(newNote);
        this._selectedNoteId = newNote.id;
        this._dragNote = { ...newNote };
        
        if (this._onNotePlay) {
          this._onNotePlay(newNote.midiNote, newNote.velocity);
        }
        
        this._notifyChange();
      }
    }
    
    this.render();
  }

  private _onMouseMove(e: MouseEvent): void {
    if (!this._isDragging || !this._clip || !this._dragNote) return;

    const rect = this._canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (this._canvas.width / rect.width) + this._scrollX;
    const y = (e.clientY - rect.top) * (this._canvas.height / rect.height);

    const deltaBeat = (x - this._dragStartX) / this._pixelsPerBeat;
    const noteHeight = this._height / (this._endNote - this._startNote);
    const deltaNote = Math.round((this._dragStartY - y) / noteHeight);

    const note = this._clip.notes.find((n) => n.id === this._selectedNoteId);
    if (!note) return;

    if (this._dragMode === 'move') {
      let newStart = this._dragNote.start + deltaBeat;
      let newMidiNote = this._dragNote.midiNote + deltaNote;

      if (this._snapToGrid) {
        newStart = quantize(newStart, this._gridDivision);
      }

      newStart = Math.max(0, newStart);
      newMidiNote = Math.max(this._startNote, Math.min(this._endNote - 1, newMidiNote));

      note.start = newStart;
      note.midiNote = newMidiNote;
    } else if (this._dragMode === 'resize') {
      let newDuration = this._dragNote.duration + deltaBeat;
      
      if (this._snapToGrid) {
        newDuration = quantize(newDuration, this._gridDivision);
      }
      
      newDuration = Math.max(this._gridDivision, newDuration);
      note.duration = newDuration;
    } else if (this._dragMode === 'create') {
      let newDuration = (x - this._dragStartX) / this._pixelsPerBeat;
      
      if (this._snapToGrid) {
        newDuration = quantize(Math.abs(newDuration), this._gridDivision);
      }
      
      newDuration = Math.max(this._gridDivision, newDuration);
      note.duration = newDuration;
    }

    this._notifyChange();
    this.render();
  }

  private _onMouseUp(): void {
    if (this._isDragging && this._dragNote && this._onNotePlay) {
      const note = this._clip?.notes.find((n) => n.id === this._selectedNoteId);
      if (note) {
      }
    }
    
    this._isDragging = false;
    this._dragMode = null;
    this._dragNote = null;
  }

  private _onWheel(e: WheelEvent): void {
    e.preventDefault();
    e.stopPropagation();
    
    if (e.ctrlKey || e.metaKey) {
      const delta = e.deltaY > 0 ? 0.8 : 1.2;
      this._pixelsPerBeat = Math.max(20, Math.min(200, this._pixelsPerBeat * delta));
    } else {
      this._scrollX += e.deltaX;
      this._scrollY += e.deltaY;
      this._scrollX = Math.max(0, this._scrollX);
      this._scrollY = Math.max(0, this._scrollY);
    }
    
    this.render();
  }

  private _onDoubleClick(e: MouseEvent): void {
    if (!this._clip) return;

    const rect = this._canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (this._canvas.width / rect.width) + this._scrollX;
    const y = (e.clientY - rect.top) * (this._canvas.height / rect.height);

    const beat = x / this._pixelsPerBeat;
    const noteHeight = this._height / (this._endNote - this._startNote);
    const midiNote = this._endNote - Math.floor(y / noteHeight);

    const clickedNote = this._findNoteAt(beat, midiNote);
    if (clickedNote) {
      this._clip.notes = this._clip.notes.filter((n) => n.id !== clickedNote.id);
      this._selectedNoteId = null;
      this._notifyChange();
      this.render();
    }
  }

  private _findNoteAt(beat: number, midiNote: number): Note | null {
    if (!this._clip) return null;

    for (const note of this._clip.notes) {
      if (note.midiNote === midiNote && beat >= note.start && beat <= note.start + note.duration) {
        return note;
      }
    }
    return null;
  }

  quantizeAll(): void {
    if (!this._clip) return;

    this._clip.notes.forEach((note) => {
      note.start = quantize(note.start, this._gridDivision);
      note.duration = quantize(note.duration, this._gridDivision);
    });

    this._notifyChange();
    this.render();
  }

  deleteSelected(): void {
    if (!this._clip || !this._selectedNoteId) return;

    this._clip.notes = this._clip.notes.filter((n) => n.id !== this._selectedNoteId);
    this._selectedNoteId = null;
    this._notifyChange();
    this.render();
  }

  setSelectedVelocity(velocity: number): void {
    if (!this._clip || !this._selectedNoteId) return;

    const note = this._clip.notes.find((n) => n.id === this._selectedNoteId);
    if (note) {
      note.velocity = Math.max(0, Math.min(1, velocity));
      this._notifyChange();
      this.render();
    }
  }

  resize(width: number, height: number): void {
    this._width = width;
    this._height = height;
    this._canvas.width = width;
    this._canvas.height = height;
    this.render();
  }

  private _notifyChange(): void {
    if (this._onNoteChange) {
      this._onNoteChange();
    }
  }

  render(): void {
    const ctx = this._ctx;
    const { _width: w, _height: h } = this;

    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, w, h);

    const noteCount = this._endNote - this._startNote;
    const noteHeight = h / noteCount;
    const beatWidth = this._pixelsPerBeat;
    const gridWidth = beatWidth * this._gridDivision;
    const offsetX = -this._scrollX;

    const pianoWidth = 60;
    
    for (let i = 0; i < noteCount; i++) {
      const midiNote = this._endNote - i;
      const y = i * noteHeight;
      
      const isBlackKey = [1, 3, 6, 8, 10].includes(midiNote % 12);
      
      ctx.fillStyle = isBlackKey ? '#2d2d44' : '#3d3d5c';
      ctx.fillRect(pianoWidth, y, w - pianoWidth, noteHeight);
      
      ctx.fillStyle = isBlackKey ? '#1a1a2e' : '#4a4a6a';
      ctx.fillRect(0, y, pianoWidth, noteHeight);
      
      ctx.strokeStyle = '#2a2a3e';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      
      if (midiNote % 12 === 0) {
        ctx.fillStyle = '#aaa';
        ctx.font = `${Math.min(11, noteHeight * 0.7)}px monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(midiNoteName(midiNote), pianoWidth - 5, y + noteHeight / 2);
      }
    }

    ctx.strokeStyle = '#3a3a5a';
    ctx.lineWidth = 1;
    
    let beat = 0;
    while ((beat * beatWidth + offsetX) < w) {
      const x = beat * beatWidth + offsetX + pianoWidth;
      
      if (beat % 4 === 0) {
        ctx.strokeStyle = '#5a5a7a';
        ctx.lineWidth = 2;
      } else {
        ctx.strokeStyle = '#2a2a4a';
        ctx.lineWidth = 1;
      }
      
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      
      if (beat % 4 === 0) {
        ctx.fillStyle = '#888';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`${beat + 1}`, x + 3, 2);
      }
      
      beat += this._gridDivision;
    }

    if (this._clip) {
      this._clip.notes.forEach((note) => {
        const noteY = (this._endNote - note.midiNote - 1) * noteHeight;
        const noteX = note.start * beatWidth + offsetX + pianoWidth;
        const noteW = note.duration * beatWidth;
        const noteH = noteHeight - 1;

        const isSelected = note.id === this._selectedNoteId;
        const isBlackKey = [1, 3, 6, 8, 10].includes(note.midiNote % 12);
        
        const baseColor = isBlackKey ? '#6366f1' : '#818cf8';
        const selectedColor = isBlackKey ? '#818cf8' : '#a5b4fc';
        
        ctx.fillStyle = isSelected ? selectedColor : baseColor;
        ctx.fillRect(noteX, noteY + 1, noteW, noteH);
        
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(noteX, noteY + 1, noteW, 2);
        
        const velocityBarH = noteH * 0.3;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(noteX, noteY + noteH - velocityBarH, noteW, velocityBarH);
        ctx.fillStyle = `rgba(255,255,255,${note.velocity * 0.5})`;
        ctx.fillRect(noteX, noteY + noteH - velocityBarH, noteW * note.velocity, velocityBarH);
        
        if (noteW > 30) {
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.font = `${Math.min(11, noteH * 0.6)}px sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(midiNoteName(note.midiNote), noteX + 4, noteY + noteH * 0.35);
        }
        
        if (isSelected) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.strokeRect(noteX, noteY + 1, noteW, noteH);
          
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(noteX + noteW, noteY + noteH / 2, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    const playheadX = this._playhead * beatWidth + offsetX + pianoWidth;
    if (playheadX > pianoWidth && playheadX < w) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(playheadX, 0);
      ctx.lineTo(playheadX, h);
      ctx.stroke();
      
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(playheadX - 6, 0);
      ctx.lineTo(playheadX + 6, 0);
      ctx.lineTo(playheadX, 10);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, pianoWidth, h);
    ctx.strokeStyle = '#3a3a5a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pianoWidth, 0);
    ctx.lineTo(pianoWidth, h);
    ctx.stroke();
  }
}
