import { EngineTelemetry } from './Types';

export class GameLoop {
  public readonly fixedDt = 1 / 60;
  private accumulator = 0;
  private lastTimestamp = 0;
  private running = false;
  private rafId = 0;

  private fpsCounter = 0;
  private fpsTimer = 0;

  public readonly telemetry: EngineTelemetry = {
    fps: 60,
    frameTimeMs: 16.6,
    fixedUpdateMs: 0,
    fixedStepsLastFrame: 0,
    totalTicks: 0,
  };

  constructor(
    private readonly onFixedUpdate: (dt: number) => void,
    private readonly onRender: (alpha: number) => void
  ) {}

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private tick = (now: number): void => {
    if (!this.running) return;

    const rawDeltaMs = now - this.lastTimestamp;
    this.lastTimestamp = now;
    this.telemetry.frameTimeMs = rawDeltaMs;

    // clamp large tab-switch delta
    const frameSeconds = Math.min(rawDeltaMs / 1000, 0.1);
    this.accumulator += frameSeconds;

    this.fpsCounter++;
    this.fpsTimer += frameSeconds;
    if (this.fpsTimer >= 0.5) {
      this.telemetry.fps = Math.round(this.fpsCounter / this.fpsTimer);
      this.fpsCounter = 0;
      this.fpsTimer = 0;
    }

    const t0 = performance.now();
    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < 6) {
      this.onFixedUpdate(this.fixedDt);
      this.accumulator -= this.fixedDt;
      this.telemetry.totalTicks++;
      steps++;
    }
    this.telemetry.fixedUpdateMs = Number((performance.now() - t0).toFixed(2));
    this.telemetry.fixedStepsLastFrame = steps;

    this.onRender(this.accumulator / this.fixedDt);
    this.rafId = requestAnimationFrame(this.tick);
  };
}
