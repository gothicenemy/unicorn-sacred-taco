import { clamp, lerp } from './Physics';
import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from './InputManager';

// 2D camera with horizontal look-ahead, world bounds clamping, and trauma shake
export class Camera2D {
  public x = 0;
  public y = 0;
  private shakeIntensity = 0;
  private shakeTimer = 0;
  private shakeDuration = 0.001;
  public offsetX = 0;
  public offsetY = 0;

  public follow(
    targetX: number,
    targetY: number,
    facingDir: number,
    worldWidth: number,
    worldHeight: number,
    dt: number,
    enableShake = true
  ): void {
    const desiredX = clamp(
      targetX + facingDir * 95 - VIRTUAL_WIDTH * 0.5,
      0,
      Math.max(0, worldWidth - VIRTUAL_WIDTH)
    );
    const maxCamY = Math.max(0, worldHeight - 144 - VIRTUAL_HEIGHT);
    const desiredY = clamp(
      targetY - VIRTUAL_HEIGHT * 0.66,
      0,
      maxCamY
    );

    const smooth = 1 - Math.exp(-7.5 * dt);
    this.x = lerp(this.x, desiredX, smooth);
    this.y = lerp(this.y, desiredY, smooth);

    if (this.shakeTimer > 0 && enableShake) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / this.shakeDuration;
      const mag = this.shakeIntensity * decay;
      this.offsetX = (Math.random() * 2 - 1) * mag;
      this.offsetY = (Math.random() * 2 - 1) * mag;
    } else {
      this.offsetX = 0;
      this.offsetY = 0;
    }
  }

  public snapTo(targetX: number, targetY: number, worldWidth: number, worldHeight: number): void {
    this.x = clamp(targetX - VIRTUAL_WIDTH * 0.5, 0, Math.max(0, worldWidth - VIRTUAL_WIDTH));
    const maxCamY = Math.max(0, worldHeight - 144 - VIRTUAL_HEIGHT);
    this.y = clamp(targetY - VIRTUAL_HEIGHT * 0.66, 0, maxCamY);
  }

  public shake(intensity: number, duration = 0.22): void {
    if (intensity >= this.shakeIntensity || this.shakeTimer <= 0) {
      this.shakeIntensity = intensity;
      this.shakeDuration = Math.max(0.01, duration);
      this.shakeTimer = duration;
    }
  }

  public begin(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(-Math.round(this.x - this.offsetX), -Math.round(this.y - this.offsetY));
  }

  public end(ctx: CanvasRenderingContext2D): void {
    ctx.restore();
  }
}
