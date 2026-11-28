import { EngineTelemetry, Scene } from './Types';
import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from './InputManager';

export class SceneManager {
  private current: Scene | null = null;
  private next: Scene | null = null;
  private fadeAlpha = 0;
  private fadeState: 'idle' | 'fadingOut' | 'fadingIn' = 'idle';

  public showProfiler = false;
  public showHitboxes = false;

  public switchImmediate(scene: Scene): void {
    this.current?.onExit?.();
    this.current = scene;
    this.current.onEnter?.();
    this.fadeAlpha = 0;
    this.fadeState = 'idle';
  }

  public transitionTo(scene: Scene): void {
    if (!this.current) {
      this.switchImmediate(scene);
      return;
    }
    this.next = scene;
    this.fadeState = 'fadingOut';
  }

  public get activeScene(): Scene | null {
    return this.current;
  }

  public update(dt: number): void {
    if (this.fadeState === 'fadingOut') {
      this.fadeAlpha = Math.min(1, this.fadeAlpha + dt * 4.2);
      if (this.fadeAlpha >= 1 && this.next) {
        this.current?.onExit?.();
        this.current = this.next;
        this.next = null;
        this.current.onEnter?.();
        this.fadeState = 'fadingIn';
      }
    } else if (this.fadeState === 'fadingIn') {
      this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 4.2);
      if (this.fadeAlpha <= 0) {
        this.fadeState = 'idle';
      }
    }

    this.current?.update(dt);
  }

  public render(
    ctx: CanvasRenderingContext2D,
    alpha: number,
    telemetry: EngineTelemetry,
    particleCount: number
  ): void {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    this.current?.render(ctx, alpha);

    if (this.fadeAlpha > 0.01) {
      ctx.fillStyle = `rgba(24, 20, 37, ${this.fadeAlpha})`;
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    }

    if (this.showProfiler) {
      this.renderDebugOverlay(ctx, telemetry, particleCount);
    }
  }

  private renderDebugOverlay(
    ctx: CanvasRenderingContext2D,
    telemetry: EngineTelemetry,
    particleCount: number
  ): void {
    const x = VIRTUAL_WIDTH - 252;
    const y = 12;
    ctx.save();
    ctx.fillStyle = 'rgba(24, 20, 37, 0.92)';
    ctx.fillRect(x, y, 240, 118);
    ctx.strokeStyle = '#38b764';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 240, 118);

    ctx.fillStyle = '#a7f070';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText('DEBUG OVERLAY [F3]', x + 10, y + 20);

    ctx.fillStyle = '#e6e8f0';
    ctx.font = '500 11.5px "JetBrains Mono", monospace';
    const entities = this.current?.getEntityCount?.() ?? 0;
    const rows = [
      `Scene:     ${this.current?.name ?? '-'}`,
      `FPS:       ${telemetry.fps} (${telemetry.frameTimeMs.toFixed(1)}ms)`,
      `Step 60Hz: ${telemetry.fixedUpdateMs}ms`,
      `Objects:   ${entities} | Part: ${particleCount}`,
      `Hitboxes:  ${this.showHitboxes ? 'ON [F2]' : 'OFF [F2]'}`,
    ];
    rows.forEach((line, i) => {
      ctx.fillText(line, x + 10, y + 40 + i * 15);
    });
    ctx.restore();
  }
}
