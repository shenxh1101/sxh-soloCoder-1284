import { Mixer } from '../audio/Mixer';
import { Track } from '../audio/Track';
import type { Clip } from '../types';
import { generateId } from '../utils/audio';

export class TimelineEditor {
  private _canvas: HTMLCanvasElement;
  private _ctx: CanvasRenderingContext2D;
  private _mixer: Mixer;
  private _width: number;
  private _height: number;
  private _pixelsPerBeat: number = 60;
  private _trackHeight: number = 60;
  private _scrollX: number = 0;
  private _scrollY: number = 0;
  private _isDragging: boolean = false;
  private _dragClip: { trackId: string; clipId: string; startX: number; startBeat: number } | null = null;
  private _selectedClip: { trackId: string; clipId: string } | null = null;
  private _onClipSelect: ((trackId: string, clip: Clip) => void) | null = null;
  private _onClipChange: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, mixer: Mixer) {
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d')!;
    this._mixer = mixer;
    this._width = canvas.width;
    this._height = canvas.height;

    this._bindEvents();
    this.render();
  }

  set onClipSelect(callback: ((trackId: string, clip: Clip) => void) | null) {
    this._onClipSelect = callback;
  }

  set onClipChange(callback: (() => void) | null) {
    this._onClipChange = callback;
  }

  set pixelsPerBeat(value: number) {
    this._pixelsPerBeat = value;
    this.render();
  }

  resize(width: number, height: number): void {
    this._width = width;
    this._height = height;
    this._canvas.width = width;
    this._canvas.height = height;
    this.render();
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
    const rect = this._canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) + this._scrollX;
    const y = (e.clientY - rect.top) + this._scrollY;

    const trackIndex = Math.floor(y / this._trackHeight);
    const beat = x / this._pixelsPerBeat;

    if (trackIndex >= 0 && trackIndex < this._mixer.tracks.length) {
      const track = this._mixer.tracks[trackIndex];
      const clickedClip = this._findClipAt(track, beat);

      if (clickedClip) {
        this._selectedClip = { trackId: track.id, clipId: clickedClip.id };
        this._isDragging = true;
        this._dragClip = {
          trackId: track.id,
          clipId: clickedClip.id,
          startX: x,
          startBeat: clickedClip.start,
        };
        
        if (this._onClipSelect) {
          this._onClipSelect(track.id, clickedClip);
        }
      } else {
        this._selectedClip = null;
      }
    }

    this.render();
  }

  private _onMouseMove(e: MouseEvent): void {
    if (!this._isDragging || !this._dragClip) return;

    const rect = this._canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) + this._scrollX;

    const track = this._mixer.tracks.find((t) => t.id === this._dragClip!.trackId);
    if (!track) return;

    const clip = track.clips.find((c) => c.id === this._dragClip!.clipId);
    if (!clip) return;

    const deltaX = x - this._dragClip.startX;
    const deltaBeat = deltaX / this._pixelsPerBeat;
    let newStart = this._dragClip.startBeat + deltaBeat;
    newStart = Math.max(0, newStart);

    clip.start = newStart;
    
    if (this._onClipChange) {
      this._onClipChange();
    }

    this.render();
  }

  private _onMouseUp(): void {
    this._isDragging = false;
    this._dragClip = null;
  }

  private _onWheel(e: WheelEvent): void {
    e.preventDefault();
    
    if (e.ctrlKey || e.metaKey) {
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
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
    const rect = this._canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) + this._scrollX;
    const y = (e.clientY - rect.top) + this._scrollY;

    const trackIndex = Math.floor(y / this._trackHeight);
    const beat = x / this._pixelsPerBeat;

    if (trackIndex >= 0 && trackIndex < this._mixer.tracks.length) {
      const track = this._mixer.tracks[trackIndex];
      
      const newClip: Clip = {
        id: generateId(),
        name: `Clip ${track.clips.length + 1}`,
        start: Math.floor(beat),
        duration: 4,
        notes: [],
      };
      
      track.addClip(newClip);
      this._selectedClip = { trackId: track.id, clipId: newClip.id };
      
      if (this._onClipSelect) {
        this._onClipSelect(track.id, newClip);
      }
      
      if (this._onClipChange) {
        this._onClipChange();
      }
    }

    this.render();
  }

  private _findClipAt(track: Track, beat: number): Clip | null {
    for (const clip of track.clips) {
      if (beat >= clip.start && beat <= clip.start + clip.duration) {
        return clip;
      }
    }
    return null;
  }

  addClipToSelectedTrack(): void {
    if (!this._selectedClip) {
      if (this._mixer.tracks.length > 0) {
        const track = this._mixer.tracks[0];
        const newClip: Clip = {
          id: generateId(),
          name: `Clip ${track.clips.length + 1}`,
          start: 0,
          duration: 4,
          notes: [],
        };
        track.addClip(newClip);
        this._selectedClip = { trackId: track.id, clipId: newClip.id };
        
        if (this._onClipSelect) {
          this._onClipSelect(track.id, newClip);
        }
        
        if (this._onClipChange) {
          this._onClipChange();
        }
      }
    }
    this.render();
  }

  getSelectedClip(): { trackId: string; clip: Clip } | null {
    if (!this._selectedClip) return null;
    
    const track = this._mixer.getTrack(this._selectedClip.trackId);
    if (!track) return null;
    
    const clip = track.clips.find((c) => c.id === this._selectedClip!.clipId);
    if (!clip) return null;
    
    return { trackId: track.id, clip };
  }

  render(): void {
    const ctx = this._ctx;
    const { _width: w, _height: h } = this;

    ctx.fillStyle = '#0f0f1a';
    ctx.fillRect(0, 0, w, h);

    const beatWidth = this._pixelsPerBeat;
    const offsetX = -this._scrollX;
    const offsetY = -this._scrollY;

    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 1;
    let beat = 0;
    while ((beat * beatWidth + offsetX) < w + this._scrollX) {
      const x = beat * beatWidth + offsetX;
      
      if (beat % 4 === 0) {
        ctx.strokeStyle = '#2a2a4a';
        ctx.lineWidth = 2;
      } else {
        ctx.strokeStyle = '#1a1a2e';
        ctx.lineWidth = 1;
      }
      
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      
      if (beat % 4 === 0) {
        ctx.fillStyle = '#666';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${Math.floor(beat / 4) + 1}`, x + 4, 14);
      }
      
      beat += 1;
    }

    this._mixer.tracks.forEach((track, index) => {
      const y = index * this._trackHeight + offsetY;
      
      if (y + this._trackHeight < 0 || y > h) return;

      ctx.fillStyle = index % 2 === 0 ? '#12121f' : '#0f0f1a';
      ctx.fillRect(0, y, w, this._trackHeight);

      ctx.strokeStyle = '#2a2a4a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      track.clips.forEach((clip) => {
        const clipX = clip.start * beatWidth + offsetX;
        const clipW = clip.duration * beatWidth;
        const clipY = y + 8;
        const clipH = this._trackHeight - 16;

        const isSelected = 
          this._selectedClip?.trackId === track.id && 
          this._selectedClip?.clipId === clip.id;

        ctx.fillStyle = isSelected ? track.color : `${track.color}88`;
        ctx.beginPath();
        ctx.roundRect(clipX, clipY, clipW, clipH, 4);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(clipX, clipY, clipW, 18);

        ctx.fillStyle = '#fff';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        if (clipW > 40) {
          ctx.fillText(clip.name, clipX + 6, clipY + 3);
        }

        const notesY = clipY + 22;
        const notesHeight = clipH - 26;
        const noteRows = 12;
        const noteRowHeight = notesHeight / noteRows;

        clip.notes.forEach((note) => {
          const noteX = clipX + (note.start / clip.duration) * clipW;
          const noteW = (note.duration / clip.duration) * clipW;
          const noteRow = (note.midiNote % noteRows);
          const noteY = notesY + (noteRows - 1 - noteRow) * noteRowHeight;

          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.fillRect(noteX + 1, noteY + 1, Math.max(2, noteW - 2), noteRowHeight - 2);
        });

        if (isSelected) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(clipX, clipY, clipW, clipH, 4);
          ctx.stroke();
        }
      });
    });

    const playheadBeat = this._mixer.transport.position;
    const playheadX = playheadBeat * beatWidth + offsetX;
    
    if (playheadX > 0 && playheadX < w) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(playheadX, 0);
      ctx.lineTo(playheadX, h);
      ctx.stroke();
    }
  }
}
