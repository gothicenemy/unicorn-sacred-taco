import { AssetLoader } from '../../engine/AssetLoader';
import { AudioEngine } from '../../engine/AudioEngine';
import { InputManager } from '../../engine/InputManager';
import { ParticleSystem } from '../../engine/ParticleSystem';
import {
  JUMP_BUFFER_TIME,
  PhysicsBody,
  clamp,
  lerp,
  stepPhysicsBody,
  tryConsumeJump,
} from '../../engine/Physics';
import { Rect, TilemapData, Vec2 } from '../../engine/Types';
import { TACO_SPECS, TacoElementSystem } from '../mechanics/TacoMechanics';

export interface PlayerSkillEvents {
  spawnCryoOrb?: { x: number; y: number; vx: number; vy: number };
  triggerCheeseShock?: { x: number; y: number; radius: number; damage: number };
  triggerRainbowPulse?: { x: number; y: number; radius: number; damage: number };
  chiliDashActive?: Rect;
  meleeHitbox?: { rect: Rect; damage: number };
}

export class UnicornPlayer {
  public body: PhysicsBody;
  public facing: 1 | -1 = 1;

  public maxHp = 5;
  public hp = 5;
  public invulnTimer = 0;

  private airJumpsLeft = 1;
  private dashTimer = 0;
  private dashDir: 1 | -1 = 1;
  private attackTimer = 0;
  private attackCooldown = 0;
  private animTime = 0;

  public hornPowerMultiplier = 1;
  public fiestaDurationBonus = 0;
  public lastActiveAttackRect: Rect | null = null;

  constructor(
    startX: number,
    startY: number,
    public readonly tacoSystem: TacoElementSystem
  ) {
    this.body = {
      x: startX,
      y: startY,
      w: 34,
      h: 44,
      vx: 0,
      vy: 0,
      grounded: false,
      onWallLeft: false,
      onWallRight: false,
      dropThroughTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      gravityScale: 1,
    };
  }

  public applyUpgrades(maxHpBonus: number, hornPowerBonus: number, fiestaBonus: number): void {
    const prevMax = this.maxHp;
    this.maxHp = 5 + maxHpBonus;
    if (this.maxHp > prevMax) {
      this.hp += this.maxHp - prevMax;
    }
    this.hp = Math.min(this.hp, this.maxHp);
    this.hornPowerMultiplier = 1 + hornPowerBonus * 0.25;
    this.fiestaDurationBonus = fiestaBonus;
  }

  public get centerX(): number {
    return this.body.x + this.body.w * 0.5;
  }

  public get centerY(): number {
    return this.body.y + this.body.h * 0.5;
  }

  public healFull(): void {
    this.hp = this.maxHp;
  }

  public takeDamage(
    amount: number,
    knockbackDirX: number,
    audio: AudioEngine,
    particles: ParticleSystem
  ): boolean {
    if (this.invulnTimer > 0 || this.dashTimer > 0 || this.tacoSystem.fiestaActive) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 1.15;
    this.body.vy = -350;
    this.body.vx = knockbackDirX * 250;
    audio.playHurt();
    particles.addCombatText(this.centerX, this.body.y - 8, `-${amount} HP`, '#e43b44');
    particles.emitRainbowBurst(this.centerX, this.centerY, 8);
    return true;
  }

  public update(
    dt: number,
    input: InputManager,
    tilemap: TilemapData,
    gatesOpen: boolean,
    dynamicSolids: Rect[],
    audio: AudioEngine,
    particles: ParticleSystem,
    worldMouse?: Vec2
  ): PlayerSkillEvents {
    const events: PlayerSkillEvents = {};
    this.lastActiveAttackRect = null;
    this.animTime += dt;
    this.tacoSystem.update(dt);

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);

    if (input.wasPressed('Digit1') && this.tacoSystem.selectElement('rainbow')) audio.playSwitchElement(0);
    if (input.wasPressed('Digit2') && this.tacoSystem.selectElement('chili')) audio.playSwitchElement(1);
    if (input.wasPressed('Digit3') && this.tacoSystem.selectElement('guac')) audio.playSwitchElement(2);
    if (input.wasPressed('Digit4') && this.tacoSystem.selectElement('cheese')) audio.playSwitchElement(3);
    if (input.wasPressed('KeyQ')) {
      this.tacoSystem.cycle(-1);
      audio.playSwitchElement(1);
    }
    if (input.wasPressed('KeyE')) {
      this.tacoSystem.cycle(1);
      audio.playSwitchElement(2);
    }

    if (input.fiestaPressed && this.tacoSystem.tryActivateFiesta(this.fiestaDurationBonus)) {
      this.hp = Math.min(this.maxHp, this.hp + 1);
      audio.playFiestaStart();
      particles.addCombatText(this.centerX, this.body.y - 12, 'СУПЕР-ФІЄСТА!', '#f4b41b');
      particles.emitRainbowBurst(this.centerX, this.centerY, 22);
    }

    this.body.gravityScale = this.tacoSystem.activeElement === 'cheese' ? 0.78 : 1.0;

    const wantDropDown =
      this.body.grounded &&
      (input.dropDownPressed || input.isCrouchDown) &&
      this.isStandingOnOneWay(tilemap);

    if (wantDropDown) {
      this.body.dropThroughTimer = 0.25;
      this.body.grounded = false;
      this.body.coyoteTimer = 0;
      this.body.y += 3;
      this.body.vy = Math.max(this.body.vy, 95);
    } else if (input.jumpPressed) {
      this.body.jumpBufferTimer = JUMP_BUFFER_TIME;
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.body.vx = this.dashDir * 680;
      this.body.vy = 0;
      particles.emitChiliFire(this.centerX, this.centerY, this.dashDir, 2);
      this.breakAdjacentCrates(tilemap, particles);

      const dashRect: Rect = {
        x: this.body.x - 8,
        y: this.body.y - 4,
        w: this.body.w + 16,
        h: this.body.h + 8,
      };
      events.chiliDashActive = dashRect;
      this.lastActiveAttackRect = dashRect;
    } else {
      const moveX = input.moveAxisX;
      if (moveX !== 0) {
        this.facing = moveX > 0 ? 1 : -1;
      }
      const speedMult = this.tacoSystem.fiestaActive ? 1.3 : 1.0;
      const targetVx = moveX * 310 * speedMult;
      const accel = this.body.grounded ? 18 : 12;
      this.body.vx = lerp(this.body.vx, targetVx, 1 - Math.exp(-accel * dt));
    }

    const jumpPower = this.tacoSystem.activeElement === 'cheese' ? 670 : 630;
    if (tryConsumeJump(this.body, jumpPower)) {
      this.airJumpsLeft = 1;
      audio.playJump(false);
      particles.emitDust(this.centerX, this.body.y + this.body.h, 6);
    } else if (
      input.jumpPressed &&
      !this.body.grounded &&
      this.body.coyoteTimer <= 0 &&
      this.airJumpsLeft > 0
    ) {
      this.airJumpsLeft--;
      this.body.jumpBufferTimer = 0;
      this.body.vy = -jumpPower * 0.92;
      audio.playJump(true);
      particles.emitRainbowBurst(this.centerX, this.body.y + this.body.h, 8);
    }

    if (!input.jumpHeld && this.body.vy < -210 && this.dashTimer <= 0) {
      this.body.vy *= 0.62;
    }

    if (input.attackPressed && this.attackCooldown <= 0) {
      this.attackTimer = 0.16;
      this.attackCooldown = this.tacoSystem.fiestaActive ? 0.18 : 0.28;
      audio.playHornAttack();
    }

    if (this.attackTimer > 0) {
      const fiestaMult = this.tacoSystem.fiestaActive ? 1.6 : 1.0;
      const dmg = Math.round(24 * this.hornPowerMultiplier * fiestaMult);
      const reach = 52;
      const hb: Rect = {
        x: this.facing === 1 ? this.body.x + this.body.w - 2 : this.body.x - reach + 2,
        y: this.body.y + 4,
        w: reach,
        h: this.body.h - 8,
      };
      events.meleeHitbox = { rect: hb, damage: dmg };
      this.lastActiveAttackRect = hb;
    }

    if (input.tacoSkillPressed && this.tacoSystem.canUseSkill()) {
      const el = this.tacoSystem.activeElement;
      const fiestaMult = this.tacoSystem.fiestaActive ? 1.5 : 1.0;
      this.tacoSystem.triggerSkillCooldown();

      if (el === 'chili') {
        this.dashTimer = 0.19;
        this.dashDir = this.facing;
        audio.playChiliDash();
        particles.emitChiliFire(this.centerX, this.centerY, this.facing, 14);
      } else if (el === 'guac') {
        const originX = this.centerX;
        const originY = this.centerY - 6;
        const rawDx = worldMouse ? worldMouse.x - originX : this.facing;
        const rawDy = worldMouse ? worldMouse.y - originY : 0;
        const dist = Math.hypot(rawDx, rawDy);
        const ux = dist > 1 ? rawDx / dist : this.facing;
        const uy = dist > 1 ? rawDy / dist : 0;
        this.facing = ux >= 0 ? 1 : -1;

        audio.playCryoShot();
        particles.emitCryoFrost(originX + ux * 20, originY + uy * 20, 6);
        events.spawnCryoOrb = {
          x: originX + ux * 20,
          y: originY + uy * 20,
          vx: ux * 520,
          vy: uy * 520,
        };
      } else if (el === 'cheese') {
        this.body.vy = -515;
        audio.playCheeseShock();
        particles.emitElectricShockwave(this.centerX, this.centerY);
        events.triggerCheeseShock = {
          x: this.centerX,
          y: this.centerY,
          radius: 150,
          damage: Math.round(30 * this.hornPowerMultiplier * fiestaMult),
        };
      } else {
        audio.playJump(true);
        particles.emitRainbowBurst(this.centerX, this.centerY, 14);
        events.triggerRainbowPulse = {
          x: this.centerX,
          y: this.centerY,
          radius: 115,
          damage: Math.round(20 * this.hornPowerMultiplier * fiestaMult),
        };
      }
    }

    const wasGrounded = this.body.grounded;
    const report = stepPhysicsBody(this.body, tilemap, dt, {
      gatesOpen,
      dynamicSolids,
      applyGravity: this.dashTimer <= 0,
    });

    if (report.conveyorVx !== 0 && this.dashTimer <= 0) {
      this.body.x = clamp(
        this.body.x + report.conveyorVx * dt,
        0,
        tilemap.cols * tilemap.tileSize - this.body.w
      );
    }

    if (this.body.grounded) {
      this.airJumpsLeft = 1;
      if (!wasGrounded) {
        particles.emitDust(this.centerX, this.body.y + this.body.h, 5);
      }
    }

    if (report.hitBouncePad) {
      this.airJumpsLeft = 1;
      audio.playBounce();
      particles.emitDust(this.centerX, this.body.y + this.body.h, 8);
    }

    if (report.touchedHazard) {
      this.takeDamage(1, -this.facing, audio, particles);
      if (this.hp > 0) {
        this.body.vy = -500;
      }
    }

    if (this.tacoSystem.fiestaActive && Math.random() < 0.5) {
      particles.emitRainbowBurst(this.centerX, this.centerY, 1);
    }

    return events;
  }

  private isStandingOnOneWay(tilemap: TilemapData): boolean {
    const ts = tilemap.tileSize;
    const footRow = Math.floor((this.body.y + this.body.h + 2) / ts);
    if (footRow < 0 || footRow >= tilemap.rows) return false;
    const minCol = clamp(Math.floor((this.body.x + 2) / ts), 0, tilemap.cols - 1);
    const maxCol = clamp(Math.floor((this.body.x + this.body.w - 2) / ts), 0, tilemap.cols - 1);
    let hasOneWay = false;
    for (let c = minCol; c <= maxCol; c++) {
      const t = tilemap.tiles[footRow]?.[c] ?? 0;
      if (t === 1 || t === 4 || t === 6 || t === 7) return false;
      if (t === 2) hasOneWay = true;
    }
    return hasOneWay;
  }

  private breakAdjacentCrates(tilemap: TilemapData, particles: ParticleSystem): void {
    const ts = tilemap.tileSize;
    const probeX = this.dashDir === 1 ? this.body.x + this.body.w + 10 : this.body.x - 10;
    const col = Math.floor(probeX / ts);
    const minRow = clamp(Math.floor((this.body.y - 4) / ts), 0, tilemap.rows - 1);
    const maxRow = clamp(Math.floor((this.body.y + this.body.h + 4) / ts), 0, tilemap.rows - 1);

    for (let r = minRow; r <= maxRow; r++) {
      if (tilemap.tiles[r]?.[col] === 4) {
        tilemap.tiles[r][col] = 0;
        particles.emitChiliFire(col * ts + ts * 0.5, r * ts + ts * 0.5, -this.dashDir, 14);
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, assets: AssetLoader, showHitbox = false): void {
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 16) % 2 === 0) {
      return;
    }

    const spec = TACO_SPECS[this.tacoSystem.activeElement];
    let frameCol = 0;
    if (this.attackTimer > 0) {
      frameCol = 5;
    } else if (!this.body.grounded || this.dashTimer > 0) {
      frameCol = 4;
    } else if (Math.abs(this.body.vx) > 25) {
      frameCol = 2 + (Math.floor(this.animTime * 11) % 2);
    } else {
      frameCol = Math.floor(this.animTime * 3) % 2;
    }

    // 24x24 pixel sprite rendered at 2.5x = 60x60; rows 22-23 are empty (5px), +6 plants hooves cleanly on grass
    const drawW = 60;
    const drawH = 60;
    const dx = this.centerX - drawW * 0.5;
    const dy = this.body.y + this.body.h - drawH + 6;

    if (this.tacoSystem.fiestaActive) {
      ctx.strokeStyle = '#f4b41b';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(this.body.x - 4), Math.round(this.body.y - 4), this.body.w + 8, this.body.h + 8);
    }

    assets.drawRegion(
      ctx,
      'entities',
      frameCol * 24,
      spec.spriteRow * 24,
      24,
      24,
      dx,
      dy,
      drawW,
      drawH,
      this.facing === -1
    );

    // Pixel slash effect during horn attack
    if (this.attackTimer > 0) {
      ctx.fillStyle = spec.primaryColor;
      const sx = this.facing === 1 ? this.body.x + this.body.w + 4 : this.body.x - 28;
      ctx.fillRect(Math.round(sx), Math.round(this.centerY - 14), 24, 5);
      ctx.fillStyle = '#fff1e8';
      ctx.fillRect(Math.round(sx + (this.facing === 1 ? 6 : 0)), Math.round(this.centerY - 6), 18, 3);
    }

    if (showHitbox) {
      ctx.save();
      ctx.strokeStyle = '#29adff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(Math.round(this.body.x), Math.round(this.body.y), this.body.w, this.body.h);

      // Velocity vector
      ctx.strokeStyle = '#a7f070';
      ctx.beginPath();
      ctx.moveTo(this.centerX, this.centerY);
      ctx.lineTo(this.centerX + this.body.vx * 0.12, this.centerY + this.body.vy * 0.12);
      ctx.stroke();

      if (this.lastActiveAttackRect) {
        ctx.strokeStyle = '#f4b41b';
        ctx.strokeRect(
          Math.round(this.lastActiveAttackRect.x),
          Math.round(this.lastActiveAttackRect.y),
          this.lastActiveAttackRect.w,
          this.lastActiveAttackRect.h
        );
      }
      ctx.restore();
    }
  }
}
