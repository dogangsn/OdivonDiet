import { Component, ElementRef, afterNextRender, output, signal, viewChild } from '@angular/core';

/** Finger / mouse signature on a canvas; emits a PNG data URL (or null when cleared). */
@Component({
  selector: 'app-signature-pad',
  host: { class: 'block' },
  template: `
    <div class="relative rounded-xl border-2 border-dashed border-slate-300 bg-white dark:border-slate-600">
      <canvas
        #canvas
        class="block h-40 w-full touch-none cursor-crosshair"
        role="img"
        aria-label="İmza alanı: parmağınızla ya da fareyle imzalayın"
        (pointerdown)="start($event)"
        (pointermove)="move($event)"
        (pointerup)="end()"
        (pointerleave)="end()"
      ></canvas>
      @if (empty()) {
        <span class="pointer-events-none absolute inset-0 grid place-items-center text-xs text-slate-400">Buraya imzalayın</span>
      }
    </div>
    <button type="button" class="odv-btn-ghost mt-1 !text-xs" (click)="clear()" [disabled]="empty()">
      <span class="material-symbols-rounded !text-base" aria-hidden="true">ink_eraser</span>Temizle
    </button>
  `,
})
export class SignaturePad {
  readonly signed = output<string | null>();
  readonly empty = signal(true);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private drawing = false;
  private ctx: CanvasRenderingContext2D | null = null;

  constructor() {
    afterNextRender(() => this.setup());
  }

  private setup(): void {
    const el = this.canvas().nativeElement;
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    el.width = el.clientWidth * ratio;
    el.height = el.clientHeight * ratio;
    this.ctx = el.getContext('2d');
    if (!this.ctx) return;
    this.ctx.scale(ratio, ratio);
    this.ctx.lineWidth = 2.2;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = '#0f172a';
  }

  private point(e: PointerEvent): [number, number] {
    const rect = this.canvas().nativeElement.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }

  start(e: PointerEvent): void {
    const el = this.canvas().nativeElement;
    if (!this.ctx || el.width === 0 || el.height === 0) {
      this.setup();
    }
    if (!this.ctx) return;
    this.drawing = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const [x, y] = this.point(e);
    this.ctx.beginPath();
    this.ctx.moveTo(x, y);
  }

  move(e: PointerEvent): void {
    if (!this.drawing || !this.ctx) return;
    const [x, y] = this.point(e);
    this.ctx.lineTo(x, y);
    this.ctx.stroke();
    this.empty.set(false);
  }

  end(): void {
    if (!this.drawing) return;
    this.drawing = false;
    if (!this.empty()) this.signed.emit(this.toDataUrl());
  }

  clear(): void {
    const el = this.canvas().nativeElement;
    this.ctx?.clearRect(0, 0, el.width, el.height);
    this.empty.set(true);
    this.signed.emit(null);
  }

  /** Downscaled PNG on a white background, small enough for MainAPI. */
  private toDataUrl(): string {
    const src = this.canvas().nativeElement;
    const out = document.createElement('canvas');
    out.width = 600;
    out.height = Math.round((600 * src.height) / Math.max(1, src.width));
    const ctx = out.getContext('2d');
    if (!ctx) return src.toDataURL('image/png');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }
}
