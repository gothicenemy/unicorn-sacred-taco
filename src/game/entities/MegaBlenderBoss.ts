import { AssetLoader } from '../../engine/AssetLoader';
import { AudioEngine } from '../../engine/AudioEngine';
import { ParticleSystem } from '../../engine/ParticleSystem';
import { lerp } from '../../engine/Physics';
import { Rect } from '../../engine/Types';
import { Projectile } from './EnemiesAndObjects';

export class MegaBlenderBoss {
  public x: number;
  public y: number;
  public readonly w = 96;
  public readonly h = 116;

  public readonly maxHp = 480;
  public hp = 480;
  public alive = true;
  public shieldActive = false;
  public stunTimer = 0;
  public hurtFlash = 0;

  private animTime = 0;
  private attackTimer = 2.0;
  private targetX: number;
  private targetY: number;
  private waypointIdx = 0;
  private phase2Triggered = false;
  private phase3Triggered = false;

  private readonly waypoints: { x: number; y: number }[];

  constructor(arenaLeft: number, arenaTop: number) {
    this.x = arenaLeft + 620;
    this.y = arenaTop + 180;
    this.targetX = this.x;
    this.targetY = this.y;

    this.waypoints = [
      { x: arenaLeft + 640, y: arenaTop + 170 },
      { x: arenaLeft + 180, y: arenaTop + 160 },
      { x: arenaLeft + 410, y: arenaTop + 110 },
      { x: arenaLeft + 660, y: arenaTop + 260 },
      { x: arenaLeft + 170, y: arenaTop + 260 },
    ];
  }

  public get rect(): Rect {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  public get centerX(): number {
    return this.x + this.w * 0.5;
  }

  public get centerY(): number {
    return this.y + this.h * 0.5;
  }

  public get phase(): 1 | 2 | 3 {
    const ratio = this.hp / this.maxHp;
    if (ratio > 0.66) return 1;
    if (ratio > 0.33) return 2;
    return 3;
  }

  public takeDamage(
    amount: number,
    canBreakShield: boolean,
    audio: AudioEngine,
    particles: ParticleSystem
  ): 'shielded' | 'damaged' | 'defeated' {
    if (!this.alive) return 'shielded';

    if (this.shieldActive) {
      if (canBreakShield) {
        this.shieldActive = false;
        this.stunTimer = 2.2;
        audio.playCheeseShock();
        particles.addCombatText(this.centerX, this.y - 12, 'ЩИТ ЗНЯТО!', '#29adff');
        particles.emitElectricShockwave(this.centerX, this.centerY);
      } else {
        particles.addCombatText(this.centerX, this.y - 10, 'ЩИТ!', '#8b9bb4');
        return 'shielded';
      }
    }

    this.hp = Math.max(0, this.hp - amount);
    this.hurtFlash = 0.14;
    audio.playEnemyHit();
    particles.addCombatText(this.centerX, this.y - 6, `-${amount}`, '#f4b41b');

    if (!this.phase2Triggered && this.phase >= 2) {
      this.phase2Triggered = true;
      this.shieldActive = true;
      particles.emitElectricShockwave(this.centerX, this.centerY);
    }
    if (!this.phase3Triggered && this.phase === 3) {
      this.phase3Triggered = true;
      this.shieldActive = true;
      particles.emitChiliFire(this.centerX, this.centerY, -1, 18);
    }

    if (this.hp <= 0) {
      this.alive = false;
      particles.emitRainbowBurst(this.centerX, this.centerY, 36);
      audio.playSacredUnlock();
      return 'defeated';
    }
    return 'damaged';
  }

  public update(dt: number, playerX: number, playerY: number): Projectile[] {
    if (!this.alive) return [];
    this.animTime += dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      return [];
    }

    const moveSpeed = this.phase === 3 ? 3.2 : this.phase === 2 ? 2.4 : 1.7;
    this.x = lerp(this.x, this.targetX, 1 - Math.exp(-moveSpeed * dt));
    this.y = lerp(
      this.y,
      this.targetY + Math.sin(this.animTime * 3) * 14,
      1 - Math.exp(-moveSpeed * dt)
    );

    if (Math.hypot(this.targetX - this.x, this.targetY - this.y) < 34) {
      this.waypointIdx = (this.waypointIdx + 1) % this.waypoints.length;
      this.targetX = this.waypoints[this.waypointIdx].x;
      this.targetY = this.waypoints[this.waypointIdx].y;
    }

    this.attackTimer -= dt;
    const spawned: Projectile[] = [];

    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase === 3 ? 1.35 : this.phase === 2 ? 1.75 : 2.15;
      const baseAngle = Math.atan2(playerY - this.centerY, playerX - this.centerX);
      const count = this.phase === 3 ? 5 : 3;
      const spread = 0.26;

      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (i - (count - 1) / 2) * spread;
        const speed = this.phase === 3 ? 300 : 240;
        spawned.push({
          x: this.centerX,
          y: this.centerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 10,
          fromPlayer: false,
          kind: this.phase >= 2 ? 'bossSaw' : 'oatmeal',
          life: 4.0,
          damage: 1,
        });
      }
    }

    return spawned;
  }

  public render(ctx: CanvasRenderingContext2D, assets: AssetLoader, showHitbox = false): void {
    if (!this.alive) return;

    const frame = this.stunTimer > 0 ? 2 : this.phase === 3 ? 1 : 0;
    ctx.save();

    // 64x64 pixel sprite rendered at 2x = 128x128
    assets.drawRegion(
      ctx,
      'boss',
      frame * 64,
      0,
      64,
      64,
      this.centerX - 64,
      this.centerY - 64,
      128,
      128
    );

    if (this.hurtFlash > 0) {
      ctx.fillStyle = 'rgba(255, 241, 232, 0.5)';
      ctx.fillRect(Math.round(this.x), Math.round(this.y), this.w, this.h);
    }

    if (this.shieldActive) {
      ctx.strokeStyle = '#29adff';
      ctx.lineWidth = 3;
      ctx.strokeRect(
        Math.round(this.x - 8),
        Math.round(this.y - 8),
        this.w + 16,
        this.h + 16
      );
      ctx.fillStyle = 'rgba(41, 173, 255, 0.16)';
      ctx.fillRect(Math.round(this.x - 8), Math.round(this.y - 8), this.w + 16, this.h + 16);
    }

    if (showHitbox) {
      ctx.strokeStyle = '#e43b44';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(this.x), Math.round(this.y), this.w, this.h);
    }
    ctx.restore();
  }
}
