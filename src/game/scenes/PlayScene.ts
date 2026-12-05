import { AssetLoader } from '../../engine/AssetLoader';
import { AudioEngine } from '../../engine/AudioEngine';
import { Camera2D } from '../../engine/Camera2D';
import { InputManager, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../../engine/InputManager';
import { ParticleSystem } from '../../engine/ParticleSystem';
import { clamp, lerp } from '../../engine/Physics';
import { SaveManager } from '../../engine/SaveManager';
import { SceneManager } from '../../engine/SceneManager';
import { Rect, Scene, Vec2 } from '../../engine/Types';
import {
  IceBridge,
  Projectile,
  checkRectCircle,
  rectsOverlap,
  updateProjectiles,
} from '../entities/EnemiesAndObjects';
import { UnicornPlayer } from '../entities/UnicornPlayer';
import { BuiltLevel, DialogueLine, TILE_SIZE, buildLevel } from '../levels/LevelsData';
import { TACO_SPECS, TacoElementSystem } from '../mechanics/TacoMechanics';
import {
  drawPixelButton,
  drawPixelPanel,
  handleUpgradeModalInput,
  pointInRect,
  renderDialogueBox,
  renderGameplayHUD,
  renderUpgradeModal,
} from '../ui/GameUI';

export class PlayScene implements Scene {
  public readonly name: string;
  private level!: BuiltLevel;
  private player!: UnicornPlayer;
  private camera = new Camera2D();

  private projectiles: Projectile[] = [];
  private iceBridges: IceBridge[] = [];
  private respawnPoint: Vec2 = { x: 100, y: 300 };

  private dialogueQueue: DialogueLine[] = [];
  private dialogueCharIndex = 0;
  private onDialogueDone: (() => void) | null = null;

  private shopOpen = false;
  private paused = false;
  private victoryState: 'none' | 'levelComplete' | 'gameWon' = 'none';
  private bossDefeatDelay = -1;
  private elapsedSec = 0;
  private worldTime = 0;
  private hitstopTimer = 0;
  private colorRestore = 0.35;
  private targetColorRestore = 0.35;
  private pepperRespawnTimer = 0;

  constructor(
    private readonly levelId: number,
    private readonly input: InputManager,
    private readonly audio: AudioEngine,
    private readonly save: SaveManager,
    private readonly assets: AssetLoader,
    private readonly particles: ParticleSystem,
    private readonly scenes: SceneManager,
    private readonly onExitToMenu: () => void,
    private readonly onAdvanceLevel: (nextLevelId: number) => void
  ) {
    this.name = `Level_${levelId}`;
    this.initLevel();
  }

  private initLevel(skipIntro = false): void {
    this.particles.clear();
    this.projectiles = [];
    this.iceBridges = [];
    this.victoryState = 'none';
    this.bossDefeatDelay = -1;

    this.level = buildLevel(
      this.levelId,
      this.save.data.collectedTacoIds,
      this.save.data.unlockedElements
    );
    this.respawnPoint = { ...this.level.playerStart };

    const tacoSys = new TacoElementSystem([...this.save.data.unlockedElements]);
    this.player = new UnicornPlayer(this.respawnPoint.x, this.respawnPoint.y, tacoSys);
    this.syncPlayerUpgrades();
    this.player.healFull();

    const worldW = this.level.tilemap.cols * TILE_SIZE;
    const worldH = this.level.tilemap.rows * TILE_SIZE;
    this.camera.snapTo(this.player.centerX, this.player.centerY, worldW, worldH);

    const anyUnclaimedAltar = this.level.altars.some((a) => !a.claimed);
    this.colorRestore = anyUnclaimedAltar ? this.level.blueprint.initialColorRestore : 1.0;
    this.targetColorRestore = this.colorRestore;

    this.audio.setMusicMood(this.level.blueprint.music);
    if (!skipIntro && this.level.blueprint.introDialogue.length > 0) {
      this.enqueueDialogue(this.level.blueprint.introDialogue);
    }
  }

  private syncPlayerUpgrades(): void {
    const u = this.save.data.upgrades;
    this.player.applyUpgrades(u.maxHpBonus, u.hornPowerBonus, u.fiestaDurationBonus);
  }

  public syncUnlockedElements(): void {
    this.player.tacoSystem.setUnlocked([...this.save.data.unlockedElements]);
  }

  private enqueueDialogue(lines: DialogueLine[], onDone?: () => void): void {
    this.dialogueQueue = [...lines];
    this.dialogueCharIndex = 0;
    this.onDialogueDone = onDone ?? null;
  }

  public getEntityCount(): number {
    return (
      1 +
      this.level.enemies.filter((e) => e.alive).length +
      this.projectiles.length +
      this.iceBridges.length +
      (this.level.boss && this.level.boss.alive ? 1 : 0)
    );
  }

  private get gatesOpen(): boolean {
    return (
      this.level.generators.length > 0 &&
      this.level.generators.every((g) => g.powered)
    );
  }

  public update(dt: number): void {
    this.worldTime += dt;
    this.particles.update(dt);
    this.colorRestore = lerp(this.colorRestore, this.targetColorRestore, 1 - Math.exp(-2.5 * dt));

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.victoryState !== 'none') {
      if (Math.random() < 0.28) {
        this.particles.emitRainbowBurst(
          220 + Math.random() * (VIRTUAL_WIDTH - 440),
          140 + Math.random() * 220,
          5
        );
      }

      const isFinal = this.victoryState === 'gameWon';
      const nextBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 180, y: 348, w: 360, h: 50 };
      const menuBtn: Rect = {
        x: VIRTUAL_WIDTH * 0.5 - 180,
        y: isFinal ? 366 : 416,
        w: 360,
        h: 50,
      };

      if (!isFinal && this.levelId < 4) {
        const clickedNext =
          this.input.mouseLeftClicked && pointInRect(this.input.mouseX, this.input.mouseY, nextBtn);
        if (clickedNext || this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
          this.onAdvanceLevel(this.levelId + 1);
          return;
        }
      }

      const clickedMenu =
        this.input.mouseLeftClicked && pointInRect(this.input.mouseX, this.input.mouseY, menuBtn);
      const keyExit =
        this.input.pausePressed ||
        (isFinal && (this.input.wasPressed('Enter') || this.input.wasPressed('Space')));

      if (clickedMenu || keyExit) {
        this.onExitToMenu();
      }
      return;
    }

    if (this.dialogueQueue.length > 0) {
      const activeLine = this.dialogueQueue[0];
      const prevChars = Math.floor(this.dialogueCharIndex);
      this.dialogueCharIndex = Math.min(activeLine.textUk.length, this.dialogueCharIndex + dt * 52);
      if (
        Math.floor(this.dialogueCharIndex) > prevChars &&
        Math.floor(this.dialogueCharIndex) % 3 === 0
      ) {
        this.audio.playDialogueBlip();
      }

      const advance =
        this.input.wasPressed('Space') ||
        this.input.wasPressed('Enter') ||
        this.input.wasPressed('KeyJ') ||
        this.input.wasPressed('KeyK') ||
        this.input.pausePressed ||
        this.input.mouseLeftClicked;

      if (advance) {
        if (this.dialogueCharIndex < activeLine.textUk.length && !this.input.pausePressed) {
          this.dialogueCharIndex = activeLine.textUk.length;
        } else {
          this.dialogueQueue.shift();
          this.dialogueCharIndex = 0;
          if (this.dialogueQueue.length === 0 && this.onDialogueDone) {
            const cb = this.onDialogueDone;
            this.onDialogueDone = null;
            cb();
          }
        }
      }
      return;
    }

    if (this.shopOpen) {
      handleUpgradeModalInput(
        this.input,
        this.save,
        () => {
          this.syncPlayerUpgrades();
          this.audio.playSacredUnlock();
        },
        () => {
          this.shopOpen = false;
        }
      );
      return;
    }

    if (this.input.pausePressed) {
      this.paused = !this.paused;
      return;
    }
    if (this.paused) {
      if (this.input.mouseLeftClicked) {
        const actions = [
          () => (this.paused = false),
          () => this.initLevel(),
          () => this.onExitToMenu(),
        ];
        actions.forEach((act, idx) => {
          const r: Rect = { x: VIRTUAL_WIDTH * 0.5 - 170, y: 262 + idx * 66, w: 340, h: 50 };
          if (pointInRect(this.input.mouseX, this.input.mouseY, r)) {
            this.paused = false;
            act();
          }
        });
      } else if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
        this.paused = false;
      }
      return;
    }

    // Short celebratory delay after boss defeat so player lands naturally before victory dialogue
    if (this.bossDefeatDelay >= 0) {
      this.bossDefeatDelay -= dt;
      if (Math.random() < 0.45 && this.level.boss) {
        this.particles.emitRainbowBurst(
          this.level.boss.centerX + (Math.random() - 0.5) * 90,
          this.level.boss.centerY + (Math.random() - 0.5) * 90,
          6
        );
      }
      if (this.bossDefeatDelay < 0) {
        const finishGame = () => {
          this.audio.setMusicMood('victory');
          this.victoryState = 'gameWon';
        };
        if (this.level.blueprint.victoryDialogue && this.level.blueprint.victoryDialogue.length > 0) {
          this.enqueueDialogue(this.level.blueprint.victoryDialogue, finishGame);
        } else {
          finishGame();
        }
        return;
      }
    }

    this.elapsedSec += dt;

    const dynamicSolids: Rect[] = [
      ...this.iceBridges.map((b) => b.rect),
      ...this.level.enemies.filter((e) => e.isFrozen).map((e) => e.frozenPlatformRect),
    ];

    const worldMouse: Vec2 = {
      x: this.input.mouseX + this.camera.x,
      y: this.input.mouseY + this.camera.y,
    };

    const events = this.player.update(
      dt,
      this.input,
      this.level.tilemap,
      this.gatesOpen,
      dynamicSolids,
      this.audio,
      this.particles,
      worldMouse
    );

    if (events.spawnCryoOrb) {
      this.projectiles.push({
        x: events.spawnCryoOrb.x,
        y: events.spawnCryoOrb.y,
        vx: events.spawnCryoOrb.vx,
        vy: events.spawnCryoOrb.vy,
        radius: 10,
        fromPlayer: true,
        kind: 'cryo',
        life: 1.65,
        damage: Math.round(18 * this.player.hornPowerMultiplier),
      });
    }

    if (events.triggerCheeseShock) {
      const { x, y, radius, damage } = events.triggerCheeseShock;
      this.camera.shake(6, 0.18);

      for (const gen of this.level.generators) {
        if (!gen.powered && Math.hypot(gen.x - x, gen.y - y) <= radius + 40) {
          gen.powered = true;
          this.audio.playSacredUnlock();
          this.particles.addCombatText(gen.x, gen.y - 24, 'ВОРОТА ВІДКРИТО!', '#38b764');
          this.particles.emitElectricShockwave(gen.x, gen.y);
        }
      }

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        if (!p.fromPlayer && Math.hypot(p.x - x, p.y - y) <= radius + 20) {
          this.particles.emitRainbowBurst(p.x, p.y, 4);
          this.projectiles.splice(i, 1);
        }
      }

      for (const enemy of this.level.enemies) {
        if (enemy.alive && checkRectCircle(enemy.body, x, y, radius)) {
          const res = enemy.takeHit(damage, x, true, this.audio, this.particles);
          if (res !== 'blocked') this.player.tacoSystem.addFiestaCharge(res === 'killed' ? 24 : 12);
        }
      }

      if (
        this.level.boss &&
        this.level.boss.alive &&
        checkRectCircle(this.level.boss.rect, x, y, radius)
      ) {
        const res = this.level.boss.takeDamage(damage, true, this.audio, this.particles);
        this.handleBossResult(res);
      }
    }

    if (events.triggerRainbowPulse) {
      const { x, y, radius, damage } = events.triggerRainbowPulse;
      for (const enemy of this.level.enemies) {
        if (enemy.alive && checkRectCircle(enemy.body, x, y, radius)) {
          const res = enemy.takeHit(damage, x, false, this.audio, this.particles);
          enemy.body.vx = (enemy.body.x >= x ? 1 : -1) * 240;
          if (res !== 'blocked') this.player.tacoSystem.addFiestaCharge(15);
        }
      }
      if (
        this.level.boss &&
        this.level.boss.alive &&
        checkRectCircle(this.level.boss.rect, x, y, radius)
      ) {
        const res = this.level.boss.takeDamage(damage, false, this.audio, this.particles);
        this.handleBossResult(res);
      }
    }

    for (const enemy of this.level.enemies) {
      if (!enemy.alive) continue;

      if (events.meleeHitbox && rectsOverlap(events.meleeHitbox.rect, enemy.body)) {
        if (enemy.hurtFlash <= 0) {
          const res = enemy.takeHit(
            events.meleeHitbox.damage,
            this.player.centerX,
            false,
            this.audio,
            this.particles
          );
          if (res !== 'blocked') {
            this.hitstopTimer = 0.032;
            this.player.tacoSystem.addFiestaCharge(res === 'killed' ? 25 : 12);
          }
        }
      }

      if (events.chiliDashActive && rectsOverlap(events.chiliDashActive, enemy.body)) {
        if (enemy.hurtFlash <= 0) {
          const dashDmg = Math.round(34 * this.player.hornPowerMultiplier);
          const res = enemy.takeHit(dashDmg, this.player.centerX, true, this.audio, this.particles);
          this.hitstopTimer = 0.04;
          this.camera.shake(5, 0.14);
          if (res !== 'blocked') {
            this.player.tacoSystem.addFiestaCharge(22);
          }
        }
      }
    }

    if (this.level.boss && this.level.boss.alive) {
      if (events.meleeHitbox && rectsOverlap(events.meleeHitbox.rect, this.level.boss.rect)) {
        if (this.level.boss.hurtFlash <= 0) {
          const res = this.level.boss.takeDamage(
            events.meleeHitbox.damage,
            false,
            this.audio,
            this.particles
          );
          if (res === 'damaged') {
            this.hitstopTimer = 0.03;
            this.player.tacoSystem.addFiestaCharge(10);
          }
          this.handleBossResult(res);
        }
      }
      if (events.chiliDashActive && rectsOverlap(events.chiliDashActive, this.level.boss.rect)) {
        if (this.level.boss.hurtFlash <= 0) {
          const dashDmg = Math.round(36 * this.player.hornPowerMultiplier);
          const res = this.level.boss.takeDamage(dashDmg, true, this.audio, this.particles);
          this.hitstopTimer = 0.045;
          this.camera.shake(7, 0.16);
          this.player.tacoSystem.addFiestaCharge(16);
          this.handleBossResult(res);
        }
      }
    }

    for (const enemy of this.level.enemies) {
      const shot = enemy.update(dt, this.player.centerX, this.player.centerY, this.level.tilemap);
      if (shot) this.projectiles.push(shot);

      if (enemy.alive && !enemy.isFrozen && rectsOverlap(this.player.body, enemy.body)) {
        const dir = this.player.centerX < enemy.body.x + enemy.body.w * 0.5 ? -1 : 1;
        if (this.player.takeDamage(1, dir, this.audio, this.particles)) {
          this.camera.shake(7, 0.2);
        }
      }
    }

    if (this.level.boss && this.level.boss.alive) {
      const bossShots = this.level.boss.update(dt, this.player.centerX, this.player.centerY);
      this.projectiles.push(...bossShots);

      const bossContact = this.level.boss.contactHurtbox;
      if (bossContact && rectsOverlap(this.player.body, bossContact)) {
        const dir = this.player.centerX < this.level.boss.centerX ? -1 : 1;
        if (this.player.takeDamage(1, dir, this.audio, this.particles)) {
          this.camera.shake(8, 0.22);
        }
      }

      this.pepperRespawnTimer += dt;
      if (this.pepperRespawnTimer >= 10) {
        this.pepperRespawnTimer = 0;
        for (const item of this.level.collectibles) {
          if (item.kind === 'chiliPepper' && item.collected) {
            item.collected = false;
            this.particles.emitChiliFire(item.x, item.y, 1, 8);
          }
        }
      }
    }

    updateProjectiles(
      this.projectiles,
      this.iceBridges,
      this.level.tilemap,
      dt,
      this.particles,
      this.audio
    );

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.fromPlayer) {
        let consumed = false;
        for (const enemy of this.level.enemies) {
          if (enemy.alive && checkRectCircle(enemy.body, p.x, p.y, p.radius)) {
            enemy.freeze(4.8);
            enemy.takeHit(p.damage, p.x, true, this.audio, this.particles);
            this.audio.playFreeze();
            this.particles.emitCryoFrost(p.x, p.y, 12);
            this.player.tacoSystem.addFiestaCharge(15);
            consumed = true;
            break;
          }
        }
        if (
          !consumed &&
          this.level.boss &&
          this.level.boss.alive &&
          checkRectCircle(this.level.boss.rect, p.x, p.y, p.radius)
        ) {
          const res = this.level.boss.takeDamage(p.damage, false, this.audio, this.particles);
          this.particles.emitCryoFrost(p.x, p.y, 10);
          this.handleBossResult(res);
          consumed = true;
        }
        if (consumed) {
          this.projectiles.splice(i, 1);
        }
      } else {
        if (checkRectCircle(this.player.body, p.x, p.y, p.radius)) {
          const dir = p.vx >= 0 ? 1 : -1;
          if (this.player.takeDamage(p.damage, dir, this.audio, this.particles)) {
            this.camera.shake(6, 0.18);
          }
          this.projectiles.splice(i, 1);
        }
      }
    }

    for (const item of this.level.collectibles) {
      if (item.collected) continue;
      if (checkRectCircle(this.player.body, item.x, item.y, 20)) {
        item.collected = true;
        if (item.kind === 'goldenTaco') {
          this.save.collectGoldenTaco(item.id, 1);
          this.player.tacoSystem.addFiestaCharge(20);
          this.audio.playTacoCollect();
          this.particles.addCombatText(item.x, item.y - 10, '+1 ТАКО', '#f4b41b');
          this.particles.emitRainbowBurst(item.x, item.y, 12);
        } else {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
          this.player.tacoSystem.addFiestaCharge(40);
          this.audio.playTacoCollect();
          this.particles.addCombatText(item.x, item.y - 10, '+1 HP / ФІЄСТА', '#38b764');
          this.particles.emitChiliFire(item.x, item.y, 1, 10);
        }
      }
    }

    for (const altar of this.level.altars) {
      if (!altar.claimed && checkRectCircle(this.player.body, altar.x, altar.y, 32)) {
        altar.claimed = true;
        this.targetColorRestore = 1.0;
        this.save.unlockElement(altar.element);
        this.player.tacoSystem.setUnlocked(this.save.data.unlockedElements);
        this.player.tacoSystem.selectElement(altar.element);
        this.audio.playSacredUnlock();
        this.particles.emitRainbowBurst(altar.x, altar.y, 28);
        this.camera.shake(8, 0.25);

        if (this.level.blueprint.altarDialogue) {
          this.enqueueDialogue(this.level.blueprint.altarDialogue);
        }
      }
    }

    for (const truck of this.level.checkpoints) {
      const near =
        Math.abs(this.player.centerX - (truck.x + 36)) < 64 &&
        Math.abs(this.player.centerY - (truck.y + 24)) < 64;
      if (near) {
        if (!truck.activated) {
          truck.activated = true;
          this.respawnPoint = { x: truck.x + 8, y: truck.y - 4 };
          this.player.healFull();
          this.audio.playTacoCollect();
          this.particles.addCombatText(truck.x + 36, truck.y - 18, 'ЧЕКПОІНТ!', '#38b764');
        }
        if (this.input.interactPressed) {
          this.shopOpen = true;
        }
      }
    }

    if (this.level.exitPortal) {
      const dist = Math.hypot(
        this.player.centerX - this.level.exitPortal.x,
        this.player.centerY - (this.level.exitPortal.y - 28)
      );
      if (dist < 42) {
        this.save.completeLevel(this.levelId, this.elapsedSec);
        this.audio.setMusicMood('victory');
        this.audio.playSacredUnlock();
        this.victoryState = 'levelComplete';
      }
    }

    if (this.player.hp <= 0 || this.player.body.y > this.level.tilemap.rows * TILE_SIZE + 120) {
      this.respawnAtCheckpoint();
    }

    const worldW = this.level.tilemap.cols * TILE_SIZE;
    const worldH = this.level.tilemap.rows * TILE_SIZE;
    this.camera.follow(
      this.player.centerX,
      this.player.centerY,
      this.player.facing,
      worldW,
      worldH,
      dt,
      this.save.data.settings.screenShake
    );
  }

  private handleBossResult(res: 'shielded' | 'damaged' | 'defeated'): void {
    if (res === 'defeated' && this.bossDefeatDelay < 0 && this.victoryState === 'none') {
      this.hitstopTimer = 0;
      this.targetColorRestore = 1.0;
      this.camera.shake(12, 0.45);
      this.projectiles = [];
      this.save.completeLevel(4, this.elapsedSec);
      this.bossDefeatDelay = 0.7;
    }
  }

  private respawnAtCheckpoint(): void {
    // On the final Boss arena (no checkpoints), restart the boss duel cleanly without re-playing intro dialogue
    if (this.levelId === 4 && this.level.boss && this.level.boss.alive) {
      this.initLevel(true);
      this.particles.addCombatText(this.player.centerX, this.player.body.y - 12, 'НОВА СПРОБА!', '#f4b41b');
      return;
    }
    this.player.body.x = this.respawnPoint.x;
    this.player.body.y = this.respawnPoint.y;
    this.player.body.vx = 0;
    this.player.body.vy = 0;
    this.player.healFull();
    this.player.invulnTimer = 1.4;
    this.projectiles = this.projectiles.filter((p) => p.fromPlayer);
    this.particles.emitRainbowBurst(this.player.centerX, this.player.centerY, 16);
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const showHb = this.scenes.showHitboxes;

    // Never use ctx.filter in Canvas2D — it triggers slow CPU software fallback in Chromium!
    this.renderPixelParallax(ctx);

    this.camera.begin(ctx);
    this.renderTilemap(ctx, showHb);
    this.renderWorldObjects(ctx);

    for (const bridge of this.iceBridges) {
      const count = Math.max(1, Math.round(bridge.rect.w / TILE_SIZE));
      for (let i = 0; i < count; i++) {
        this.assets.drawRegion(
          ctx,
          'tileset',
          64,
          32,
          16,
          9,
          bridge.rect.x + i * TILE_SIZE,
          bridge.rect.y,
          TILE_SIZE,
          27
        );
      }
      if (showHb) {
        ctx.strokeStyle = '#29adff';
        ctx.strokeRect(bridge.rect.x, bridge.rect.y, bridge.rect.w, bridge.rect.h);
      }
    }

    for (const enemy of this.level.enemies) {
      enemy.render(ctx, this.assets, showHb);
    }
    if (this.level.boss) {
      this.level.boss.render(ctx, this.assets, showHb);
    }

    this.renderProjectiles(ctx);
    this.player.render(ctx, this.assets, showHb);
    this.particles.render(ctx);
    this.camera.end(ctx);

    // Lightweight GPU-friendly grey fog overlay before the Sacred Taco Altar restores biome colors
    if (this.colorRestore < 0.98) {
      const greyVeilAlpha = (1 - clamp(this.colorRestore, 0, 1)) * 0.42;
      ctx.fillStyle = `rgba(36, 40, 56, ${greyVeilAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    }

    const nearTruck = this.level.checkpoints.some(
      (t) =>
        Math.abs(this.player.centerX - (t.x + 36)) < 64 &&
        Math.abs(this.player.centerY - (t.y + 24)) < 64
    );

    renderGameplayHUD(
      ctx,
      this.assets,
      this.player,
      this.save,
      this.level.blueprint.titleUk,
      this.elapsedSec,
      this.level.boss,
      nearTruck && this.dialogueQueue.length === 0 && !this.shopOpen
    );

    if (this.dialogueQueue.length > 0) {
      renderDialogueBox(ctx, this.dialogueQueue[0], this.dialogueCharIndex, this.assets);
    } else if (this.shopOpen) {
      renderUpgradeModal(ctx, this.assets, this.input, this.save);
    } else if (this.paused) {
      this.renderPauseOverlay(ctx);
    } else if (this.victoryState !== 'none') {
      this.renderVictoryOverlay(ctx);
    } else if (this.player.tacoSystem.activeElement === 'guac') {
      this.renderCryoReticle(ctx);
    }
  }

  private renderCryoReticle(ctx: CanvasRenderingContext2D): void {
    const mx = Math.round(this.input.mouseX);
    const my = Math.round(this.input.mouseY);
    ctx.save();
    ctx.strokeStyle = '#29adff';
    ctx.lineWidth = 2;
    ctx.strokeRect(mx - 8, my - 8, 16, 16);
    ctx.fillStyle = '#c2f3ff';
    ctx.fillRect(mx - 2, my - 2, 4, 4);
    ctx.restore();
  }

  private renderPixelParallax(ctx: CanvasRenderingContext2D): void {
    const bp = this.level.blueprint;
    ctx.fillStyle = bp.skyTop;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT * 0.55);
    ctx.fillStyle = bp.skyBottom;
    ctx.fillRect(0, VIRTUAL_HEIGHT * 0.55, VIRTUAL_WIDTH, VIRTUAL_HEIGHT * 0.45);

    ctx.fillStyle = 'rgba(255, 241, 232, 0.35)';
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const sx = Math.round(((i * 193 - this.camera.x * 0.1) % VIRTUAL_WIDTH + VIRTUAL_WIDTH) % VIRTUAL_WIDTH);
      const sy = (i * 79) % 340;
      ctx.rect(sx, sy, 3, 3);
    }
    ctx.fill();

    if (this.colorRestore > 0.65 && bp.biomeIndex !== 1) {
      const bands = ['#e43b44', '#ff7700', '#f4b41b', '#38b764', '#29adff', '#9b5de5'];
      ctx.save();
      ctx.globalAlpha = (this.colorRestore - 0.65) * 0.5;
      ctx.lineWidth = 9;
      const rx = Math.round(VIRTUAL_WIDTH * 0.52 - this.camera.x * 0.06);
      bands.forEach((col, bi) => {
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.arc(rx, 460, 360 - bi * 9, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      });
      ctx.restore();
    }

    ctx.fillStyle = bp.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, VIRTUAL_HEIGHT);
    for (let x = 0; x <= VIRTUAL_WIDTH + 32; x += 32) {
      const wx = x + this.camera.x * 0.18;
      const h = 210 + Math.floor(Math.sin(wx * 0.0045) * 52);
      ctx.lineTo(x, VIRTUAL_HEIGHT - h);
    }
    ctx.lineTo(VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bp.mountainNear;
    ctx.beginPath();
    ctx.moveTo(0, VIRTUAL_HEIGHT);
    for (let x = 0; x <= VIRTUAL_WIDTH + 32; x += 32) {
      const wx = x + this.camera.x * 0.36;
      const h = 140 + Math.floor(Math.cos(wx * 0.0085) * 34);
      ctx.lineTo(x, VIRTUAL_HEIGHT - h);
    }
    ctx.lineTo(VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  private renderTilemap(ctx: CanvasRenderingContext2D, showHb: boolean): void {
    const { tiles, tileSize: ts, rows } = this.level.tilemap;
    const minCol = Math.max(0, Math.floor(this.camera.x / ts) - 1);
    const maxCol = Math.min(
      this.level.tilemap.cols - 1,
      Math.ceil((this.camera.x + VIRTUAL_WIDTH) / ts) + 1
    );
    const biomePairCol = this.level.blueprint.biomeIndex * 2;
    const animStep = Math.floor(this.worldTime * 4) % 2;

    // Background pixel props (y + 3 embeds base cleanly into top grass blades)
    for (const p of this.level.props) {
      if (p.x >= (minCol - 1) * ts && p.x <= (maxCol + 1) * ts) {
        this.assets.drawRegion(ctx, 'tileset', p.propCol * 16, 32, 16, 16, p.x, p.y + 3, ts, ts);
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const t = tiles[r][c];
        if (t === 0) continue;
        const x = c * ts;
        const y = r * ts;

        if (t === 1) {
          const above = tiles[r - 1]?.[c] ?? 0;
          const isTop = above === 0 || above === 2;
          const srcCol = isTop ? biomePairCol : biomePairCol + 1;
          this.assets.drawRegion(ctx, 'tileset', srcCol * 16, 0, 16, 16, x, y, ts, ts);
        } else if (t === 2) {
          this.assets.drawRegion(ctx, 'tileset', 0, 16, 16, 16, x, y, ts, ts);
        } else if (t === 3) {
          this.assets.drawRegion(ctx, 'tileset', (1 + animStep) * 16, 16, 16, 16, x, y, ts, ts);
        } else if (t === 4) {
          this.assets.drawRegion(ctx, 'tileset', 48, 16, 16, 16, x, y, ts, ts);
        } else if (t === 5) {
          this.assets.drawRegion(ctx, 'tileset', 64, 16, 16, 16, x, y, ts, ts);
        } else if (t === 6 || t === 7) {
          this.assets.drawRegion(
            ctx,
            'tileset',
            (5 + animStep) * 16,
            16,
            16,
            16,
            x,
            y,
            ts,
            ts,
            t === 6
          );
        } else if (t === 8 && !this.gatesOpen) {
          this.assets.drawRegion(ctx, 'tileset', 112, 16, 16, 16, x, y, ts, ts);
        }

        if (showHb && t !== 0 && !(t === 8 && this.gatesOpen)) {
          ctx.strokeStyle = t === 3 ? '#ff004d' : '#38b764';
          ctx.lineWidth = 1;
          if (t === 2) {
            ctx.strokeRect(x, y, ts, 12);
          } else if (t === 3) {
            ctx.strokeRect(x + 6, y + 12, ts - 12, ts - 12);
          } else {
            ctx.strokeRect(x, y, ts, ts);
          }
        }
      }
    }
  }

  private renderWorldObjects(ctx: CanvasRenderingContext2D): void {
    // Pixel Taco FoodTruck (48x24 sprite -> 96x48 on screen)
    for (const truck of this.level.checkpoints) {
      this.assets.drawRegion(ctx, 'entities', 0, 120, 48, 24, truck.x - 16, truck.y, 96, 48);
    }

    // Electric Generators
    for (const gen of this.level.generators) {
      const col = gen.powered ? 6 : 5;
      this.assets.drawRegion(
        ctx,
        'tileset',
        col * 16,
        32,
        16,
        16,
        gen.x - 24,
        gen.y - 24,
        48,
        48
      );
    }

    // Sacred Taco Altars
    for (const altar of this.level.altars) {
      this.assets.drawRegion(
        ctx,
        'tileset',
        7 * 16,
        32,
        16,
        16,
        altar.x - 24,
        altar.y - 24,
        48,
        48
      );
      if (!altar.claimed) {
        const bob = Math.round(Math.sin(this.worldTime * 4) * 5);
        const iconCol = TACO_SPECS[altar.element].iconCol;
        this.assets.drawRegion(
          ctx,
          'icons',
          iconCol * 16,
          0,
          16,
          16,
          altar.x - 18,
          altar.y - 42 + bob,
          36,
          36
        );
      }
    }

    // Collectibles (Golden Tacos & Chili Peppers from ui_icons.png)
    for (const item of this.level.collectibles) {
      if (item.collected) continue;
      const bob = Math.round(Math.sin(this.worldTime * 5 + item.x * 0.05) * 4);
      const col = item.kind === 'goldenTaco' ? 2 : 3;
      this.assets.drawRegion(
        ctx,
        'icons',
        col * 16,
        0,
        16,
        16,
        item.x - 16,
        item.y - 16 + bob,
        32,
        32
      );
    }

    // Pixel Exit Portal Archway
    if (this.level.exitPortal) {
      const frame = Math.floor(this.worldTime * 5) % 2;
      this.assets.drawRegion(
        ctx,
        'entities',
        (2 + frame) * 24,
        120,
        24,
        24,
        this.level.exitPortal.x - 36,
        this.level.exitPortal.y - 72,
        72,
        72
      );
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.projectiles) {
      const col = p.kind === 'cryo' ? 2 : p.kind === 'oatmeal' ? 3 : 4;
      this.assets.drawRegion(
        ctx,
        'icons',
        col * 16,
        16,
        16,
        16,
        p.x - 14,
        p.y - 14,
        28,
        28
      );
    }
  }

  private renderPauseOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = 'rgba(13, 10, 20, 0.8)';
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

    drawPixelPanel(ctx, VIRTUAL_WIDTH * 0.5 - 220, 170, 440, 340, '#181425', '#0d0a14', '#f4b41b');

    ctx.fillStyle = '#f4b41b';
    ctx.font = '700 34px "Tektur", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ПАУЗА', VIRTUAL_WIDTH * 0.5, 224);

    const btns: { label: string; accent: string }[] = [
      { label: 'Продовжити [Enter]', accent: '#38b764' },
      { label: 'Спочатку', accent: '#29adff' },
      { label: 'Головне меню', accent: '#e43b44' },
    ];

    btns.forEach((b, idx) => {
      const r: Rect = { x: VIRTUAL_WIDTH * 0.5 - 170, y: 262 + idx * 66, w: 340, h: 50 };
      const hov = pointInRect(this.input.mouseX, this.input.mouseY, r);
      drawPixelButton(ctx, r, b.label, hov, b.accent);
    });
    ctx.restore();
  }

  private renderVictoryOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = 'rgba(13, 10, 20, 0.85)';
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    this.particles.render(ctx);

    drawPixelPanel(ctx, 240, 140, 800, 410, '#181425', '#0d0a14', '#f4b41b');

    const isFinal = this.victoryState === 'gameWon';
    ctx.fillStyle = '#f4b41b';
    ctx.font = '700 36px "Tektur", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isFinal ? 'СВЯЩЕННЕ ТАКО ВІДНОВЛЕНО!' : 'РІВЕНЬ ПРОЙДЕНО!',
      VIRTUAL_WIDTH * 0.5,
      208
    );

    ctx.fillStyle = '#f4f1de';
    ctx.font = '500 18px "Rubik", sans-serif';
    ctx.fillText(
      isFinal
        ? 'Мега-Блендера переможено! Смак і кольори повернулися у долину.'
        : `${this.level.blueprint.titleUk} — час: ${this.elapsedSec.toFixed(1)} с`,
      VIRTUAL_WIDTH * 0.5,
      258
    );

    ctx.fillStyle = '#29adff';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(
      `Золоті Тако: ${this.save.data.totalGoldenTacosFound} | Стихії: ${this.save.data.unlockedElements.length}/4`,
      VIRTUAL_WIDTH * 0.5,
      302
    );

    if (!isFinal && this.levelId < 4) {
      const nextBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 180, y: 348, w: 360, h: 50 };
      const hov = pointInRect(this.input.mouseX, this.input.mouseY, nextBtn);
      drawPixelButton(ctx, nextBtn, `Наступний рівень (${this.levelId + 1}/4) [Enter]`, hov, '#38b764');
    }

    const menuBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 180, y: isFinal ? 366 : 416, w: 360, h: 50 };
    const menuHov = pointInRect(this.input.mouseX, this.input.mouseY, menuBtn);
    drawPixelButton(
      ctx,
      menuBtn,
      isFinal ? 'Головне меню [Enter / Esc]' : 'Головне меню [Esc]',
      menuHov,
      '#e43b44'
    );

    ctx.restore();
  }
}
