export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type TacoElement = 'rainbow' | 'chili' | 'guac' | 'cheese';

// Tile IDs: 0=air, 1=solid, 2=one-way plank, 3=spikes/oatmeal, 4=crate, 5=spring, 6/7=conveyor, 8=gate
export type TileId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface TilemapData {
  tileSize: number;
  cols: number;
  rows: number;
  tiles: number[][];
}

export interface Scene {
  readonly name: string;
  onEnter?(): void;
  onExit?(): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D, alpha: number): void;
  getEntityCount?(): number;
}

export interface EngineTelemetry {
  fps: number;
  frameTimeMs: number;
  fixedUpdateMs: number;
  fixedStepsLastFrame: number;
  totalTicks: number;
}
