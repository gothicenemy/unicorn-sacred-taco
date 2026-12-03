import { AssetLoader } from '../../engine/AssetLoader';
import { AudioEngine } from '../../engine/AudioEngine';
import { ParticleSystem } from '../../engine/ParticleSystem';
import { clamp, lerp } from '../../engine/Physics';
import { Rect } from '../../engine/Types';
import { Projectile } from './EnemiesAndObjects';

export class MegaBlenderBoss {
  public x: number;
  public y: number;
  public readonly w = 92;
  public readonly h = 110;

  public readonly maxHp = 300;
  public hp = 300;
  public alive = true;
  public shieldActive = false;
  public stunTimer = 0;
  public hurtFlash = 0;

  private vx = 0;
  private vy = 0;
  private animTime = 0;
  private attackTimer = 2.4;
  private dwellTimer = 0.9;
  private waypointIdx = 0;
  private phase2Triggered = false;
  private phase3Triggered = false;

  private readonly waypoints: { x: number; y: number }[];
  private readonly stunRestY: number;

  constructor(arenaLeft: number, arenaTop: number) {
    // Comfortable heights reachable from ground & low platforms
    this.waypoints = [
      { x: arenaLeft + 920, y: arenaTop + 260 },
      { x: arenaLeft + 580, y: arenaTop + 210 },
      { x: arenaLeft + 240, y: arenaTop + 260 },
      { x: arenaLeft + 580, y: arenaTop + 310 },
    ];
    this.stunRestY = arenaTop + 340;
    this.x = this.waypoints[0].x;
    this.y = this.waypoints[0].y;
  }

  // Hitbox for receiving player attacks
  public get rect(): Rect {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  // Forgiving smaller body box for dealing contact damage (disabled while stunned!)
  public get contactHurtbox(): Rect | null {
    if (!this.alive || this.stunTimer > 0) return null;
    return {
      x: this.x + 18,
      y: this.y + 16,
      w: this.w - 36,
      h: this.h - 28,
    };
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

    let justBrokeShield = false;
    if (this.shieldActive) {
      if (canBreakShield) {
        this.shieldActive = false;
        justBrokeShield = true;
        this.stunTimer = 3.2;
        this.vx = 0;
        this.vy = 0;
        audio.playCheeseShock();
        particles.addCombatText(this.centerX, this.y - 12, 'ЩИТ ЗНЯТО!', '#29adff');
        particles.emitElectricShockwave(this.centerX, this.centerY);
      } else {
        particles.addCombatText(this.centerX, this.y - 10, 'ЩИТ! [2 або 4]', '#8b9bb4');
        return 'shielded';
      }
    }

    this.hp = Math.max(0, this.hp - amount);
    this.hurtFlash = 0.14;
    audio.playEnemyHit();
    particles.addCombatText(this.centerX, this.y - 6, `-${amount}`, '#f4b41b');

    if (!justBrokeShield && this.stunTimer <= 0) {
      if (!this.phase2Triggered && this.phase >= 2) {
        this.phase2Triggered = true;
        this.shieldActive = true;
        particles.emitElectricShockwave(this.centerX, this.centerY);
      } else if (!this.phase3Triggered && this.phase === 3) {
        this.phase3Triggered = true;
        this.shieldActive = true;
        particles.emitChiliFire(this.centerX, this.centerY, -1, 18);
      }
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

    // When stunned, smoothly settle lower so the player can easily combo him
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.y = lerp(this.y, this.stunRestY, 1 - Math.exp(-5 * dt));
      return [];
    }

    const wp = this.waypoints[this.waypointIdx];
    const hoverTargetY = wp.y + Math.sin(this.animTime * 2.2) * 8;
    const dx = wp.x - this.x;
    const dy = hoverTargetY - this.y;
    const dist = Math.hypot(dx, dy);

    if (this.dwellTimer > 0) {
      // Calm hover pause at station — no sudden direction snapping
      this.dwellTimer -= dt;
      this.vx = lerp(this.vx, 0, 1 - Math.exp(-8 * dt));
      this.vy = lerp(this.vy, Math.cos(this.animTime * 2.2) * 16, 1 - Math.exp(-6 * dt));
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    } else if (dist < 18) {
      this.waypointIdx = (this.waypointIdx + 1) % this.waypoints.length;
      this.dwellTimer = this.phase === 3 ? 0.85 : 1.25;
    } else {
      const maxSpeed = this.phase === 3 ? 235 : this.phase === 2 ? 195 : 165;
      // Smooth slowdown as boss approaches waypoint
      const desiredSpeed = Math.min(maxSpeed, dist * 2.4);
      const desiredVx = (dx / dist) * desiredSpeed;
      const desiredVy = (dy / dist) * desiredSpeed;
      this.vx = lerp(this.vx, desiredVx, 1 - Math.exp(-4.5 * dt));
      this.vy = lerp(this.vy, desiredVy, 1 - Math.exp(-4.5 * dt));
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    this.attackTimer -= dt;
    const spawned: Projectile[] = [];

    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase === 3 ? 2.1 : this.phase === 2 ? 2.5 : 2.9;
      const baseAngle = Math.atan2(playerY - this.centerY, playerX - this.centerX);
      const count = this.phase === 1 ? 2 : 3;
      const spread = 0.28;
      const speed = this.phase === 3 ? 215 : 185;

      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (i - (count - 1) / 2) * spread;
        spawned.push({
          x: this.centerX,
          y: this.centerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 9,
          fromPlayer: false,
          kind: this.phase >= 2 ? 'bossSaw' : 'oatmeal',
          life: 4.2,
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
      const cb = this.contactHurtbox;
      if (cb) {
        ctx.strokeStyle = '#ff7700';
        ctx.strokeRect(Math.round(cb.x), Math.round(cb.y), cb.w, cb.h);
      }
    }
    ctx.restore();
  }
}
