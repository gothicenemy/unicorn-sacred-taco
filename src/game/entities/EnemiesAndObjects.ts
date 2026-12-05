import { AssetLoader } from '../../engine/AssetLoader';
import { AudioEngine } from '../../engine/AudioEngine';
import { ParticleSystem } from '../../engine/ParticleSystem';
import { PhysicsBody, clamp, rectsOverlap, stepPhysicsBody } from '../../engine/Physics';
import { Rect, TacoElement, TilemapData } from '../../engine/Types';

export type EnemyKind = 'slime' | 'toaster' | 'shieldChef';

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fromPlayer: boolean;
  kind: 'cryo' | 'oatmeal' | 'bossSaw';
  life: number;
  damage: number;
}

export interface IceBridge {
  rect: Rect;
  timer: number;
  maxTimer: number;
}

export interface CollectibleTaco {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  kind: 'goldenTaco' | 'chiliPepper';
}

export interface SacredAltar {
  x: number;
  y: number;
  element: TacoElement;
  claimed: boolean;
}

export interface FoodTruckCheckpoint {
  id: string;
  x: number;
  y: number;
  activated: boolean;
}

export interface ElectricGenerator {
  id: string;
  x: number;
  y: number;
  powered: boolean;
}

export class Enemy {
  public body: PhysicsBody;
  public hp: number;
  public maxHp: number;
  public facing: 1 | -1 = -1;
  public alive = true;
  public freezeTimer = 0;
  public hurtFlash = 0;
  private shootCooldown = 1.6;
  private animTime = Math.random() * 5;

  constructor(
    public readonly kind: EnemyKind,
    x: number,
    y: number
  ) {
    const sizes: Record<EnemyKind, { w: number; h: number; hp: number }> = {
      slime: { w: 36, h: 26, hp: 38 },
      toaster: { w: 36, h: 34, hp: 48 },
      shieldChef: { w: 36, h: 46, hp: 72 },
    };
    const cfg = sizes[kind];
    this.maxHp = cfg.hp;
    this.hp = cfg.hp;
    this.body = {
      x,
      y,
      w: cfg.w,
      h: cfg.h,
      vx: kind === 'toaster' ? 0 : -75,
      vy: 0,
      grounded: false,
      onWallLeft: false,
      onWallRight: false,
      dropThroughTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      gravityScale: kind === 'toaster' ? 0 : 1,
    };
  }

  public get isFrozen(): boolean {
    return this.freezeTimer > 0 && this.alive;
  }

  public get frozenPlatformRect(): Rect {
    return {
      x: this.body.x - 4,
      y: this.body.y - 4,
      w: this.body.w + 8,
      h: this.body.h + 8,
    };
  }

  public freeze(duration = 4.8): void {
    this.freezeTimer = Math.max(this.freezeTimer, duration);
    this.body.vx = 0;
  }

  public takeHit(
    damage: number,
    attackerX: number,
    bypassShield: boolean,
    audio: AudioEngine,
    particles: ParticleSystem
  ): 'blocked' | 'hit' | 'killed' {
    if (!this.alive) return 'blocked';

    const hitFromFront =
      (this.facing === 1 && attackerX > this.body.x + this.body.w * 0.4) ||
      (this.facing === -1 && attackerX < this.body.x + this.body.w * 0.6);

    if (this.kind === 'shieldChef' && hitFromFront && !bypassShield && !this.isFrozen) {
      this.hurtFlash = 0.08;
      particles.addCombatText(this.body.x + 18, this.body.y - 6, 'БЛОК', '#8b9bb4');
      return 'blocked';
    }

    this.hp -= damage;
    this.hurtFlash = 0.14;
    audio.playEnemyHit();
    particles.addCombatText(this.body.x + 18, this.body.y - 8, `-${damage}`, '#f4b41b');

    if (this.hp <= 0) {
      this.alive = false;
      particles.emitRainbowBurst(this.body.x + this.body.w * 0.5, this.body.y + this.body.h * 0.5, 12);
      return 'killed';
    }
    return 'hit';
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    tilemap: TilemapData
  ): Projectile | null {
    if (!this.alive) return null;
    this.animTime += dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);

    if (this.freezeTimer > 0) {
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
      if (this.kind !== 'toaster') {
        stepPhysicsBody(this.body, tilemap, dt);
      }
      return null;
    }

    if (this.kind === 'toaster') {
      this.body.y += Math.sin(this.animTime * 3.2) * 22 * dt;
      this.facing = playerX >= this.body.x ? 1 : -1;
      this.shootCooldown -= dt;
      const dist = Math.hypot(playerX - this.body.x, playerY - this.body.y);
      if (dist < 460 && this.shootCooldown <= 0) {
        this.shootCooldown = 2.05;
        const angle = Math.atan2(playerY - (this.body.y + 16), playerX - (this.body.x + 18));
        return {
          x: this.body.x + 18,
          y: this.body.y + 16,
          vx: Math.cos(angle) * 250,
          vy: Math.sin(angle) * 250,
          radius: 8,
          fromPlayer: false,
          kind: 'oatmeal',
          life: 3.2,
          damage: 1,
        };
      }
      return null;
    }

    const speed = this.kind === 'shieldChef' ? 60 : 80;
    this.body.vx = this.facing * speed;

    const ts = tilemap.tileSize;
    const probeX = this.facing === 1 ? this.body.x + this.body.w + 4 : this.body.x - 4;
    const footRow = clamp(Math.floor((this.body.y + this.body.h + 4) / ts), 0, tilemap.rows - 1);
    const probeCol = clamp(Math.floor(probeX / ts), 0, tilemap.cols - 1);
    const groundAhead = tilemap.tiles[footRow]?.[probeCol] ?? 0;

    if (this.body.grounded && (groundAhead === 0 || groundAhead === 3)) {
      this.facing = this.facing === 1 ? -1 : 1;
      this.body.vx = this.facing * speed;
    }

    stepPhysicsBody(this.body, tilemap, dt);

    if (this.body.onWallLeft) this.facing = 1;
    if (this.body.onWallRight) this.facing = -1;

    return null;
  }

  public render(ctx: CanvasRenderingContext2D, assets: AssetLoader, showHitbox = false): void {
    if (!this.alive) return;
    const { x, y, w, h } = this.body;

    const baseCol = this.kind === 'slime' ? 0 : this.kind === 'toaster' ? 2 : 4;
    const animFrame = this.isFrozen ? 0 : Math.floor(this.animTime * 6) % 2;

    const drawSize = 54;
    const dx = x + w * 0.5 - drawSize * 0.5;
    const dy = y + h - drawSize + (this.kind === 'slime' ? 16 : 2);

    // Base sprite faces left (-1), so flip when facing === 1
    assets.drawRegion(
      ctx,
      'entities',
      (baseCol + animFrame) * 24,
      96,
      24,
      24,
      dx,
      dy,
      drawSize,
      drawSize,
      this.facing === 1
    );

    if (this.hurtFlash > 0) {
      ctx.fillStyle = 'rgba(255, 241, 232, 0.55)';
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    }

    if (this.hp < this.maxHp) {
      const ratio = Math.max(0, this.hp / this.maxHp);
      const bx = Math.round(x + w * 0.5 - 18);
      const by = Math.round(y - 10);
      ctx.fillStyle = '#181425';
      ctx.fillRect(bx - 1, by - 1, 38, 6);
      ctx.fillStyle = '#38b764';
      ctx.fillRect(bx, by, Math.round(36 * ratio), 4);
    }

    if (this.isFrozen) {
      const fr = this.frozenPlatformRect;
      ctx.fillStyle = 'rgba(41, 173, 255, 0.48)';
      ctx.fillRect(Math.round(fr.x), Math.round(fr.y), fr.w, fr.h);
      ctx.strokeStyle = '#c2f3ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(fr.x), Math.round(fr.y), fr.w, fr.h);
    }

    if (showHitbox) {
      ctx.strokeStyle = '#e43b44';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(Math.round(x), Math.round(y), w, h);
    }
  }
}

export function updateProjectiles(
  projectiles: Projectile[],
  iceBridges: IceBridge[],
  tilemap: TilemapData,
  dt: number,
  particles: ParticleSystem,
  audio: AudioEngine
): void {
  const ts = tilemap.tileSize;

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.life <= 0) {
      projectiles.splice(i, 1);
      continue;
    }

    const col = Math.floor(p.x / ts);
    const row = Math.floor(p.y / ts);

    if (p.kind === 'cryo') {
      for (let checkR = row; checkR <= Math.min(tilemap.rows - 1, row + 2); checkR++) {
        if (tilemap.tiles[checkR]?.[col] === 3) {
          // Expand left/right up to 1 tile only into non-solid cells so ice bridges never clip into dirt walls
          let startCol = col;
          let endCol = col;
          if (col > 0 && (tilemap.tiles[checkR]?.[col - 1] ?? 1) !== 1) startCol = col - 1;
          if (col < tilemap.cols - 1 && (tilemap.tiles[checkR]?.[col + 1] ?? 1) !== 1) endCol = col + 1;

          const bridgeX = startCol * ts;
          const bridgeW = (endCol - startCol + 1) * ts;
          const bridgeY = checkR * ts - 2;
          const newBridge: Rect = { x: bridgeX, y: bridgeY, w: bridgeW, h: 18 };
          const alreadyExists = iceBridges.some(
            (b) => Math.abs(b.rect.x - newBridge.x) < 28 && Math.abs(b.rect.y - newBridge.y) < 20
          );
          if (!alreadyExists) {
            iceBridges.push({ rect: newBridge, timer: 6.5, maxTimer: 6.5 });
            audio.playFreeze();
            particles.emitCryoFrost(newBridge.x + newBridge.w * 0.5, newBridge.y, 14);
            projectiles.splice(i, 1);
          }
          break;
        }
      }
    }

    const hitTile = tilemap.tiles[row]?.[col] ?? 0;
    if (hitTile === 1 || hitTile === 4 || hitTile === 6 || hitTile === 7) {
      if (p.kind === 'cryo') {
        particles.emitCryoFrost(p.x, p.y, 8);
      }
      projectiles.splice(i, 1);
    }
  }

  for (let i = iceBridges.length - 1; i >= 0; i--) {
    iceBridges[i].timer -= dt;
    if (iceBridges[i].timer <= 0) {
      iceBridges.splice(i, 1);
    }
  }
}

export function checkRectCircle(rect: Rect, cx: number, cy: number, r: number): boolean {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

export { rectsOverlap };
