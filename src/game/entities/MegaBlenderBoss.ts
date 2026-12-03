import { AssetLoader } from '../../engine/AssetLoader';
import { AudioEngine } from '../../engine/AudioEngine';
import { ParticleSystem } from '../../engine/ParticleSystem';
import { clamp, lerp } from '../../engine/Physics';
import { Rect } from '../../engine/Types';
import { Projectile } from './EnemiesAndObjects';

type BossState = 'reposition' | 'volley' | 'swoopWindup' | 'swoopDash' | 'vortex' | 'recover';

export class MegaBlenderBoss {
  public x: number;
  public y: number;
  public readonly w = 92;
  public readonly h = 110;

  public readonly maxHp = 380;
  public hp = 380;
  public alive = true;
  public shieldActive = false;
  public stunTimer = 0;
  public hurtFlash = 0;

  private vx = 0;
  private vy = 0;
  private animTime = 0;

  private state: BossState = 'reposition';
  private stateTimer = 1.0;
  private targetX: number;
  private targetY: number;
  private swoopDir: 1 | -1 = -1;
  private moveCounter = 0;
  private burstShotsLeft = 0;
  private burstInterval = 0;

  private phase2Triggered = false;
  private phase3Triggered = false;

  private readonly minX: number;
  private readonly maxX: number;
  private readonly highY: number;
  private readonly midY: number;
  private readonly lowY: number;

  constructor(arenaLeft: number, arenaTop: number) {
    this.minX = arenaLeft + 80;
    this.maxX = arenaLeft + 1160;
    this.highY = arenaTop + 195;
    this.midY = arenaTop + 265;
    this.lowY = arenaTop + 345;

    this.x = arenaLeft + 960;
    this.y = this.midY;
    this.targetX = this.x;
    this.targetY = this.y;
  }

  public get rect(): Rect {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  public get contactHurtbox(): Rect | null {
    if (!this.alive || this.stunTimer > 0) return null;
    return {
      x: this.x + 16,
      y: this.y + 14,
      w: this.w - 32,
      h: this.h - 24,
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
        this.stunTimer = 2.15;
        this.state = 'recover';
        this.stateTimer = 0.4;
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
    this.hurtFlash = 0.12;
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

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.vx = lerp(this.vx, 0, 1 - Math.exp(-8 * dt));
      this.y = lerp(this.y, this.lowY, 1 - Math.exp(-5 * dt));
      return [];
    }

    // Deferred phase shield activation once stun ends
    if (!this.phase2Triggered && this.phase >= 2) {
      this.phase2Triggered = true;
      this.shieldActive = true;
    } else if (!this.phase3Triggered && this.phase === 3) {
      this.phase3Triggered = true;
      this.shieldActive = true;
    }

    const spawned: Projectile[] = [];
    this.stateTimer -= dt;

    if (this.state === 'reposition') {
      this.steerToward(this.targetX, this.targetY + Math.sin(this.animTime * 3) * 8, this.phase === 3 ? 310 : 255, dt);
      const dist = Math.hypot(this.targetX - this.x, this.targetY - this.y);
      if (dist < 24 || this.stateTimer <= 0) {
        this.chooseNextAttack(playerX);
      }
    } else if (this.state === 'volley') {
      // Hover smoothly while firing aimed bursts at player
      this.vx = lerp(this.vx, 0, 1 - Math.exp(-7 * dt));
      this.vy = lerp(this.vy, Math.cos(this.animTime * 3) * 20, 1 - Math.exp(-6 * dt));
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      this.burstInterval -= dt;
      if (this.burstInterval <= 0 && this.burstShotsLeft > 0) {
        this.burstShotsLeft--;
        this.burstInterval = this.phase === 3 ? 0.34 : 0.45;
        const baseAngle = Math.atan2(playerY - this.centerY, playerX - this.centerX);
        const fanCount = this.phase === 1 ? 3 : 4;
        const spread = 0.24;
        const spd = this.phase === 3 ? 285 : 250;

        for (let i = 0; i < fanCount; i++) {
          const a = baseAngle + (i - (fanCount - 1) * 0.5) * spread;
          spawned.push({
            x: this.centerX,
            y: this.centerY,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            radius: 9,
            fromPlayer: false,
            kind: this.phase >= 2 ? 'bossSaw' : 'oatmeal',
            life: 4.0,
            damage: 1,
          });
        }
      }

      if (this.burstShotsLeft <= 0 && this.stateTimer <= 0) {
        this.pickTacticalFlank(playerX);
      }
    } else if (this.state === 'swoopWindup') {
      // Align vertically to low/mid height and telegraph charge for 0.55s
      this.steerToward(this.targetX, this.lowY - 12, 300, dt);
      this.swoopDir = playerX >= this.centerX ? 1 : -1;
      if (this.stateTimer <= 0) {
        this.state = 'swoopDash';
        this.stateTimer = 1.15;
        this.burstInterval = 0.26;
      }
    } else if (this.state === 'swoopDash') {
      // Fast horizontal charge across the arena + dropping oatmeal hazards
      const dashSpeed = this.phase === 3 ? 490 : this.phase === 2 ? 440 : 395;
      this.vx = lerp(this.vx, this.swoopDir * dashSpeed, 1 - Math.exp(-12 * dt));
      this.vy = lerp(this.vy, 0, 1 - Math.exp(-10 * dt));
      this.x = clamp(this.x + this.vx * dt, this.minX, this.maxX);
      this.y += this.vy * dt;

      this.burstInterval -= dt;
      if (this.burstInterval <= 0) {
        this.burstInterval = this.phase === 3 ? 0.28 : 0.36;
        spawned.push({
          x: this.centerX,
          y: this.y + this.h - 10,
          vx: -this.swoopDir * 40,
          vy: -150,
          radius: 9,
          fromPlayer: false,
          kind: 'oatmeal',
          life: 2.6,
          damage: 1,
        });
      }

      const hitEdge =
        (this.swoopDir === 1 && this.x >= this.maxX - 8) ||
        (this.swoopDir === -1 && this.x <= this.minX + 8);
      if (hitEdge || this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer = this.phase === 3 ? 0.55 : 0.8;
      }
    } else if (this.state === 'vortex') {
      // Center arena ring burst (Phase 2 & 3 signature move)
      const arenaCenterX = (this.minX + this.maxX) * 0.5;
      this.steerToward(arenaCenterX, this.midY - 20, 320, dt);
      if (this.burstShotsLeft > 0 && Math.hypot(arenaCenterX - this.x, this.midY - 20 - this.y) < 36) {
        this.burstShotsLeft--;
        const count = this.phase === 3 ? 10 : 8;
        const rotOffset = this.animTime * 1.7;
        for (let i = 0; i < count; i++) {
          const a = rotOffset + (Math.PI * 2 * i) / count;
          spawned.push({
            x: this.centerX,
            y: this.centerY,
            vx: Math.cos(a) * 235,
            vy: Math.sin(a) * 235,
            radius: 10,
            fromPlayer: false,
            kind: 'bossSaw',
            life: 4.0,
            damage: 1,
          });
        }
        this.stateTimer = 0.65;
      }
      if (this.stateTimer <= 0) {
        this.pickTacticalFlank(playerX);
      }
    } else {
      // Recover pause after swoop
      this.vx = lerp(this.vx, 0, 1 - Math.exp(-8 * dt));
      this.vy = lerp(this.vy, 0, 1 - Math.exp(-8 * dt));
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.stateTimer <= 0) {
        this.pickTacticalFlank(playerX);
      }
    }

    return spawned;
  }

  private steerToward(tx: number, ty: number, maxSpeed: number, dt: number): void {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) {
      this.vx = lerp(this.vx, 0, 1 - Math.exp(-8 * dt));
      this.vy = lerp(this.vy, 0, 1 - Math.exp(-8 * dt));
    } else {
      const spd = Math.min(maxSpeed, dist * 3.2);
      this.vx = lerp(this.vx, (dx / dist) * spd, 1 - Math.exp(-6.5 * dt));
      this.vy = lerp(this.vy, (dy / dist) * spd, 1 - Math.exp(-6.5 * dt));
    }
    this.x = clamp(this.x + this.vx * dt, this.minX, this.maxX);
    this.y += this.vy * dt;
  }

  private pickTacticalFlank(playerX: number): void {
    const midArena = (this.minX + this.maxX) * 0.5;
    // Move to the side opposite the player to set up the next attack cleanly
    this.targetX = playerX < midArena ? this.maxX - 110 : this.minX + 110;
    this.targetY = this.moveCounter % 2 === 0 ? this.midY : this.highY;
    this.state = 'reposition';
    this.stateTimer = 1.6;
  }

  private chooseNextAttack(playerX: number): void {
    this.moveCounter++;
    const roll = this.moveCounter % 3;

    if (roll === 1) {
      // Prepare low horizontal Blender Swoop!
      this.targetX = playerX < (this.minX + this.maxX) * 0.5 ? this.maxX - 90 : this.minX + 90;
      this.state = 'swoopWindup';
      this.stateTimer = this.phase === 3 ? 0.48 : 0.6;
    } else if (roll === 2 && this.phase >= 2) {
      // Phase 2/3 Center Sawblade Vortex!
      this.state = 'vortex';
      this.burstShotsLeft = this.phase === 3 ? 2 : 1;
      this.stateTimer = 1.9;
    } else {
      // Aimed Fan Volley (1 burst in P1, 2 bursts in P2/P3)
      this.state = 'volley';
      this.burstShotsLeft = this.phase === 1 ? 1 : 2;
      this.burstInterval = 0.15;
      this.stateTimer = this.phase === 1 ? 0.75 : 1.15;
    }
  }

  public render(ctx: CanvasRenderingContext2D, assets: AssetLoader, showHitbox = false): void {
    if (!this.alive) return;

    const frame = this.stunTimer > 0 ? 2 : this.phase === 3 || this.state === 'swoopDash' ? 1 : 0;
    ctx.save();

    // Visual telegraph border during swoop windup so player can react smartly!
    if (this.state === 'swoopWindup') {
      ctx.strokeStyle = '#ff004d';
      ctx.lineWidth = 3;
      ctx.strokeRect(Math.round(this.x - 6), Math.round(this.y - 6), this.w + 12, this.h + 12);
      ctx.fillStyle = '#ff004d';
      ctx.font = '700 13px "Tektur", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.swoopDir === 1 ? 'ШТУРМ >>' : '<< ШТУРМ', this.centerX, Math.round(this.y - 12));
    }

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
