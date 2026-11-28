import { Rect, TilemapData, Vec2 } from './Types';

export interface PhysicsBody {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  grounded: boolean;
  onWallLeft: boolean;
  onWallRight: boolean;
  dropThroughTimer: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  gravityScale: number;
}

export interface CollisionReport {
  touchedHazard: boolean;
  hitBouncePad: boolean;
  conveyorVx: number;
}

export const WORLD_GRAVITY = 1580;
export const MAX_FALL_SPEED = 920;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.12;

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function rectCenter(r: Rect): Vec2 {
  return { x: r.x + r.w * 0.5, y: r.y + r.h * 0.5 };
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function isSolidTile(tileId: number, gatesOpen: boolean): boolean {
  if (tileId === 1 || tileId === 4 || tileId === 6 || tileId === 7) return true;
  if (tileId === 8) return !gatesOpen;
  return false;
}

// Separate X/Y AABB tilemap sweep with one-way platforms, dynamic ice bridges, and coyote time
export function stepPhysicsBody(
  body: PhysicsBody,
  tilemap: TilemapData,
  dt: number,
  options: {
    gatesOpen?: boolean;
    dynamicSolids?: Rect[];
    applyGravity?: boolean;
  } = {}
): CollisionReport {
  const gatesOpen = options.gatesOpen ?? false;
  const dynamicSolids = options.dynamicSolids ?? [];
  const applyGravity = options.applyGravity ?? true;
  const ts = tilemap.tileSize;

  const report: CollisionReport = {
    touchedHazard: false,
    hitBouncePad: false,
    conveyorVx: 0,
  };

  if (body.dropThroughTimer > 0) {
    body.dropThroughTimer = Math.max(0, body.dropThroughTimer - dt);
  }
  if (body.jumpBufferTimer > 0) {
    body.jumpBufferTimer = Math.max(0, body.jumpBufferTimer - dt);
  }

  if (applyGravity) {
    body.vy = Math.min(MAX_FALL_SPEED, body.vy + WORLD_GRAVITY * body.gravityScale * dt);
  }

  const prevBottom = body.y + body.h;

  // --- 1. Рух і колізія по осі X ---
  body.x += body.vx * dt;
  body.onWallLeft = false;
  body.onWallRight = false;

  // Межі карти по X
  if (body.x < 0) {
    body.x = 0;
    body.vx = 0;
    body.onWallLeft = true;
  }
  const mapWidth = tilemap.cols * ts;
  if (body.x + body.w > mapWidth) {
    body.x = mapWidth - body.w;
    body.vx = 0;
    body.onWallRight = true;
  }

  const minRowX = clamp(Math.floor(body.y / ts), 0, tilemap.rows - 1);
  const maxRowX = clamp(Math.floor((body.y + body.h - 0.01) / ts), 0, tilemap.rows - 1);
  const minColX = clamp(Math.floor(body.x / ts), 0, tilemap.cols - 1);
  const maxColX = clamp(Math.floor((body.x + body.w - 0.01) / ts), 0, tilemap.cols - 1);

  for (let r = minRowX; r <= maxRowX; r++) {
    for (let c = minColX; c <= maxColX; c++) {
      const tile = tilemap.tiles[r]?.[c] ?? 0;
      if (!isSolidTile(tile, gatesOpen)) continue;
      const tileRect: Rect = { x: c * ts, y: r * ts, w: ts, h: ts };
      if (rectsOverlap(body, tileRect)) {
        if (body.vx > 0) {
          body.x = tileRect.x - body.w;
          body.vx = 0;
          body.onWallRight = true;
        } else if (body.vx < 0) {
          body.x = tileRect.x + tileRect.w;
          body.vx = 0;
          body.onWallLeft = true;
        }
      }
    }
  }

  for (const dyn of dynamicSolids) {
    if (rectsOverlap(body, dyn)) {
      if (body.vx > 0 && body.x + body.w - body.vx * dt <= dyn.x + 6) {
        body.x = dyn.x - body.w;
        body.vx = 0;
        body.onWallRight = true;
      } else if (body.vx < 0 && body.x - body.vx * dt >= dyn.x + dyn.w - 6) {
        body.x = dyn.x + dyn.w;
        body.vx = 0;
        body.onWallLeft = true;
      }
    }
  }

  // --- 2. Рух і колізія по осі Y ---
  body.y += body.vy * dt;
  body.grounded = false;

  const minRowY = clamp(Math.floor(body.y / ts), 0, tilemap.rows - 1);
  const maxRowY = clamp(Math.floor((body.y + body.h - 0.01) / ts), 0, tilemap.rows - 1);
  const minColY = clamp(Math.floor(body.x / ts), 0, tilemap.cols - 1);
  const maxColY = clamp(Math.floor((body.x + body.w - 0.01) / ts), 0, tilemap.cols - 1);

  for (let r = minRowY; r <= maxRowY; r++) {
    for (let c = minColY; c <= maxColY; c++) {
      const tile = tilemap.tiles[r]?.[c] ?? 0;
      if (tile === 0) continue;

      const tileRect: Rect = { x: c * ts, y: r * ts, w: ts, h: ts };

      if (tile === 3) {
        // Зменшений хітбокс шипів/кислоти для чесного платформингу
        const hazardRect: Rect = {
          x: tileRect.x + 6,
          y: tileRect.y + 12,
          w: ts - 12,
          h: ts - 12,
        };
        if (rectsOverlap(body, hazardRect)) {
          report.touchedHazard = true;
        }
        continue;
      }

      if (tile === 5) {
        const padRect: Rect = { x: tileRect.x + 4, y: tileRect.y + 14, w: ts - 8, h: ts - 14 };
        if (rectsOverlap(body, padRect) && body.vy >= -80) {
          body.y = padRect.y - body.h;
          body.vy = -790;
          body.grounded = false;
          report.hitBouncePad = true;
        }
        continue;
      }

      // Одностороння платформа
      if (tile === 2) {
        if (
          body.vy >= 0 &&
          body.dropThroughTimer <= 0 &&
          prevBottom <= tileRect.y + 8 &&
          rectsOverlap(body, { x: tileRect.x, y: tileRect.y, w: ts, h: 12 })
        ) {
          body.y = tileRect.y - body.h;
          body.vy = 0;
          body.grounded = true;
        }
        continue;
      }

      if (isSolidTile(tile, gatesOpen) && rectsOverlap(body, tileRect)) {
        if (body.vy >= 0) {
          body.y = tileRect.y - body.h;
          body.vy = 0;
          body.grounded = true;
          if (tile === 6) report.conveyorVx = -135;
          if (tile === 7) report.conveyorVx = 135;
        } else if (body.vy < 0) {
          body.y = tileRect.y + tileRect.h;
          body.vy = 0;
        }
      }
    }
  }

  // Динамічні платформи (крижані кубики ворогів, крижані містки поверх кислоти, рухомі платформи)
  for (const dyn of dynamicSolids) {
    if (rectsOverlap(body, dyn)) {
      if (body.vy >= 0 && prevBottom <= dyn.y + 14) {
        body.y = dyn.y - body.h;
        body.vy = 0;
        body.grounded = true;
        // Якщо крижаний місток лежить над шипами/кислотою, гравець у безпеці!
        report.touchedHazard = false;
      } else if (body.vy < 0 && body.y - body.vy * dt >= dyn.y + dyn.h - 10) {
        body.y = dyn.y + dyn.h;
        body.vy = 0;
      }
    }
  }

  // Оновлюємо Coyote Time
  if (body.grounded) {
    body.coyoteTimer = COYOTE_TIME;
  } else {
    body.coyoteTimer = Math.max(0, body.coyoteTimer - dt);
  }

  return report;
}

/**
 * Перевіряє, чи можна виконати стрибок з урахуванням Coyote Time та Jump Buffering
 */
export function tryConsumeJump(body: PhysicsBody, jumpImpulse: number): boolean {
  if (body.jumpBufferTimer > 0 && (body.grounded || body.coyoteTimer > 0)) {
    body.vy = -jumpImpulse;
    body.grounded = false;
    body.coyoteTimer = 0;
    body.jumpBufferTimer = 0;
    return true;
  }
  return false;
}
