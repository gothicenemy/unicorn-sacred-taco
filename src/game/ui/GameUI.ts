import { AssetLoader } from '../../engine/AssetLoader';
import { InputManager, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../../engine/InputManager';
import { SaveManager, UpgradeState } from '../../engine/SaveManager';
import { Rect } from '../../engine/Types';
import { MegaBlenderBoss } from '../entities/MegaBlenderBoss';
import { UnicornPlayer } from '../entities/UnicornPlayer';
import { DialogueLine } from '../levels/LevelsData';
import { ELEMENT_ORDER, TACO_SPECS } from '../mechanics/TacoMechanics';

export function pointInRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

// Crisp 16-bit double-bordered pixel panel (no blurry glow or roundRect)
export function drawPixelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg = '#181425',
  borderOuter = '#100d19',
  borderInner = '#5a6988'
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, w, h);

  ctx.strokeStyle = borderOuter;
  ctx.lineWidth = 3;
  ctx.strokeRect(rx + 1.5, ry + 1.5, w - 3, h - 3);

  ctx.strokeStyle = borderInner;
  ctx.lineWidth = 2;
  ctx.strokeRect(rx + 4, ry + 4, w - 8, h - 8);
}

export function drawPixelButton(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  label: string,
  selected: boolean,
  accent = '#f4b41b',
  disabled = false
): void {
  const bg = disabled ? '#1c2030' : selected ? '#2a3352' : '#181425';
  const border = disabled ? '#3a4466' : selected ? accent : '#5a6988';
  drawPixelPanel(ctx, rect.x, rect.y, rect.w, rect.h, bg, '#0d0a14', border);

  ctx.save();
  ctx.fillStyle = disabled ? '#5a6988' : selected ? '#f4b41b' : '#f4f1de';
  ctx.font = '700 17px "Tektur", "Rubik", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = selected && !disabled ? `> ${label} <` : label;
  ctx.fillText(text, Math.round(rect.x + rect.w * 0.5), Math.round(rect.y + rect.h * 0.5 + 1));
  ctx.restore();
}

export function renderGameplayHUD(
  ctx: CanvasRenderingContext2D,
  assets: AssetLoader,
  player: UnicornPlayer,
  save: SaveManager,
  levelTitle: string,
  elapsedSec: number,
  boss: MegaBlenderBoss | null,
  nearTruckPrompt: boolean
): void {
  ctx.save();

  // Top-left status panel
  drawPixelPanel(ctx, 14, 12, 326, 82, 'rgba(24, 20, 37, 0.92)', '#0d0a14', '#3a4466');

  // Pixel hearts from ui_icons.png
  for (let i = 0; i < player.maxHp; i++) {
    const filled = i < player.hp;
    assets.drawRegion(
      ctx,
      'icons',
      filled ? 0 : 16,
      0,
      16,
      16,
      26 + i * 28,
      22,
      24,
      24
    );
  }

  // Golden Taco counter with pixel taco sprite
  assets.drawRegion(ctx, 'icons', 32, 0, 16, 16, 252, 20, 26, 26);
  ctx.fillStyle = '#f4b41b';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`x${save.data.goldenTacos}`, 282, 39);

  // Fiesta meter bar
  const fiestaPct = player.tacoSystem.fiestaActive
    ? player.tacoSystem.fiestaTimer / (6 + player.fiestaDurationBonus * 1.5)
    : player.tacoSystem.fiestaMeter / 100;

  ctx.fillStyle = '#0d0a14';
  ctx.fillRect(26, 56, 204, 22);
  ctx.fillStyle = player.tacoSystem.fiestaActive ? '#f4b41b' : '#e43b44';
  ctx.fillRect(28, 58, Math.round(200 * Math.min(1, Math.max(0, fiestaPct))), 18);

  ctx.fillStyle = '#fff1e8';
  ctx.font = '700 11.5px "JetBrains Mono", monospace';
  const fiestaTxt = player.tacoSystem.fiestaActive
    ? `ФІЄСТА ${player.tacoSystem.fiestaTimer.toFixed(1)}c`
    : player.tacoSystem.fiestaMeter >= 100
      ? '[F] СУПЕР-ФІЄСТА!'
      : `ФІЄСТА ${Math.floor(player.tacoSystem.fiestaMeter)}%`;
  ctx.fillText(fiestaTxt, 34, 71);

  ctx.fillStyle = '#8b9bb4';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${elapsedSec.toFixed(1)}s`, 326, 71);

  // Top-center Taco Element slots [1..4]
  const unlocked = player.tacoSystem.getUnlocked();
  const slotW = 108;
  const startX = Math.round(VIRTUAL_WIDTH * 0.5 - (ELEMENT_ORDER.length * (slotW + 6)) * 0.5);

  ELEMENT_ORDER.forEach((el, idx) => {
    const spec = TACO_SPECS[el];
    const isUnlocked = unlocked.includes(el);
    const isActive = player.tacoSystem.activeElement === el;
    const sx = startX + idx * (slotW + 6);
    const sy = 12;

    drawPixelPanel(
      ctx,
      sx,
      sy,
      slotW,
      58,
      isActive ? '#262b44' : '#181425',
      '#0d0a14',
      !isUnlocked ? '#2b3248' : isActive ? spec.primaryColor : '#5a6988'
    );

    const cd = player.tacoSystem.cooldowns[el];
    if (isUnlocked && cd > 0) {
      const ratio = Math.min(1, cd / spec.cooldownSec);
      ctx.fillStyle = 'rgba(13, 10, 20, 0.68)';
      ctx.fillRect(sx + 4, sy + 4 + Math.round(50 * (1 - ratio)), slotW - 8, Math.round(50 * ratio));
    }

    ctx.fillStyle = isUnlocked ? '#f4b41b' : '#5a6988';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`[${spec.hotkey}]`, sx + 8, sy + 18);

    if (isUnlocked) {
      assets.drawRegion(ctx, 'icons', spec.iconCol * 16, 0, 16, 16, sx + 38, sy + 5, 32, 32);
    } else {
      assets.drawRegion(ctx, 'icons', 0, 16, 16, 16, sx + 38, sy + 5, 32, 32);
    }

    ctx.fillStyle = isUnlocked ? '#f4f1de' : '#5a6988';
    ctx.font = '600 11.5px "Rubik", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isUnlocked ? spec.shortUk : 'Закрито', sx + slotW * 0.5, sy + 49);
  });

  // Top-right stage badge
  if (!save.data.settings.showProfiler) {
    drawPixelPanel(ctx, VIRTUAL_WIDTH - 284, 12, 270, 46, 'rgba(24, 20, 37, 0.88)', '#0d0a14', '#3a4466');
    ctx.fillStyle = '#f4f1de';
    ctx.font = '700 13px "Rubik", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(levelTitle, VIRTUAL_WIDTH - 24, 32);
    ctx.fillStyle = '#8b9bb4';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText('[Esc] Пауза', VIRTUAL_WIDTH - 24, 48);
  }

  // Boss health bar
  if (boss && boss.alive) {
    const bw = 520;
    const bx = Math.round((VIRTUAL_WIDTH - bw) * 0.5);
    const by = 80;
    drawPixelPanel(ctx, bx, by, bw, 36, '#181425', '#0d0a14', boss.shieldActive ? '#29adff' : '#e43b44');

    const hpRatio = Math.max(0, boss.hp / boss.maxHp);
    ctx.fillStyle = boss.shieldActive ? '#1d6f96' : '#c42c36';
    ctx.fillRect(bx + 6, by + 6, Math.round((bw - 12) * hpRatio), 24);

    ctx.fillStyle = '#fff1e8';
    ctx.font = '700 12.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    const shieldNote = boss.shieldActive ? ' [ЩИТ: ЧИЛІ АБО СИР]' : '';
    ctx.fillText(`ДИРЕКТОР МЕГА-БЛЕНДЕР (ФАЗА ${boss.phase}/3)${shieldNote}`, VIRTUAL_WIDTH * 0.5, by + 23);
  }

  if (nearTruckPrompt) {
    const pw = 420;
    const px = Math.round((VIRTUAL_WIDTH - pw) * 0.5);
    drawPixelPanel(ctx, px, VIRTUAL_HEIGHT - 64, pw, 42, '#181425', '#0d0a14', '#f4b41b');
    ctx.fillStyle = '#f4b41b';
    ctx.font = '700 14px "Rubik", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Тако-Фудтрак: натисни [U] або [Enter] для покращень', VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT - 38);
  }

  ctx.restore();
}

export function renderDialogueBox(
  ctx: CanvasRenderingContext2D,
  line: DialogueLine,
  visibleChars: number,
  assets: AssetLoader
): void {
  const boxW = 880;
  const boxH = 160;
  const bx = Math.round((VIRTUAL_WIDTH - boxW) * 0.5);
  const by = VIRTUAL_HEIGHT - boxH - 24;

  ctx.save();
  drawPixelPanel(ctx, bx, by, boxW, boxH, '#181425', '#0d0a14', line.accentColor);

  // Exact 4x integer scale (32 -> 128)
  const px = bx + 16;
  const py = by + 16;
  ctx.fillStyle = '#0d0a14';
  ctx.fillRect(px - 2, py - 2, 132, 132);
  assets.drawRegion(ctx, 'portraits', line.portrait * 32, 0, 32, 32, px, py, 128, 128);

  ctx.fillStyle = line.accentColor;
  ctx.font = '700 20px "Tektur", "Rubik", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(line.speakerUk, px + 148, by + 40);

  const slice = line.textUk.slice(0, Math.floor(visibleChars));
  ctx.fillStyle = '#f4f1de';
  ctx.font = '500 17px "Rubik", sans-serif';
  wrapText(ctx, slice, px + 148, by + 72, boxW - 190, 25);

  ctx.fillStyle = '#b0bdd0';
  ctx.font = '600 12.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('[Space / Enter / Клік] Далі >>', bx + boxW - 20, by + boxH - 16);
  ctx.restore();
}

export const UPGRADE_KEYS: (keyof UpgradeState)[] = [
  'maxHpBonus',
  'hornPowerBonus',
  'fiestaDurationBonus',
];

export function handleUpgradeModalInput(
  input: InputManager,
  save: SaveManager,
  onUpgradeBought: () => void,
  onClose: () => void
): void {
  const mw = 660;
  const mh = 430;
  const mx = Math.round((VIRTUAL_WIDTH - mw) * 0.5);
  const my = Math.round((VIRTUAL_HEIGHT - mh) * 0.5);

  if (input.pausePressed || input.wasPressed('KeyU')) {
    onClose();
    return;
  }

  if (input.mouseLeftClicked) {
    UPGRADE_KEYS.forEach((key, i) => {
      const ry = my + 98 + i * 82;
      const btnRect: Rect = { x: mx + mw - 180, y: ry + 13, w: 140, h: 44 };
      const lvl = save.data.upgrades[key];
      const cost = save.getUpgradeCost(key);
      if (lvl < 3 && save.data.goldenTacos >= cost && pointInRect(input.mouseX, input.mouseY, btnRect)) {
        if (save.buyUpgrade(key)) {
          onUpgradeBought();
        }
      }
    });

    const closeBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 120, y: my + mh - 64, w: 240, h: 44 };
    if (pointInRect(input.mouseX, input.mouseY, closeBtn)) {
      onClose();
    }
  }
}

export function renderUpgradeModal(
  ctx: CanvasRenderingContext2D,
  assets: AssetLoader,
  input: InputManager,
  save: SaveManager
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(13, 10, 20, 0.8)';
  ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

  const mw = 660;
  const mh = 430;
  const mx = Math.round((VIRTUAL_WIDTH - mw) * 0.5);
  const my = Math.round((VIRTUAL_HEIGHT - mh) * 0.5);

  drawPixelPanel(ctx, mx, my, mw, mh, '#181425', '#0d0a14', '#f4b41b');

  ctx.fillStyle = '#f4b41b';
  ctx.font = '700 25px "Tektur", "Rubik", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('МАГАЗИН ШЕФА ХАЛАПЕНЬЙО', VIRTUAL_WIDTH * 0.5, my + 44);

  assets.drawRegion(ctx, 'icons', 32, 0, 16, 16, VIRTUAL_WIDTH * 0.5 - 92, my + 56, 24, 24);
  ctx.fillStyle = '#f4f1de';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`Золоті Тако: ${save.data.goldenTacos}`, VIRTUAL_WIDTH * 0.5 - 60, my + 74);

  const items: { key: keyof UpgradeState; title: string; desc: string }[] = [
    {
      key: 'maxHpBonus',
      title: 'Додаткове серце (+1 макс. HP)',
      desc: 'Збільшує запас витривалості Іскророга.',
    },
    {
      key: 'hornPowerBonus',
      title: 'Гострота рогу (+25% шкоди)',
      desc: 'Посилює ближній бій, вогняний ривок та електро-розряд.',
    },
    {
      key: 'fiestaDurationBonus',
      title: 'Спеції Фієсти (+1.5с тривалості)',
      desc: 'Подовжує дію режиму Супер-Фієсти.',
    },
  ];

  items.forEach((item, i) => {
    const ry = my + 98 + i * 82;
    const lvl = save.data.upgrades[item.key];
    const cost = save.getUpgradeCost(item.key);
    const maxed = lvl >= 3;
    const canBuy = !maxed && save.data.goldenTacos >= cost;

    drawPixelPanel(ctx, mx + 24, ry, mw - 48, 70, '#201b30', '#0d0a14', '#3a4466');

    ctx.fillStyle = '#f4f1de';
    ctx.font = '700 15.5px "Rubik", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${item.title} [${lvl}/3]`, mx + 40, ry + 27);

    ctx.fillStyle = '#8b9bb4';
    ctx.font = '400 13px "Rubik", sans-serif';
    ctx.fillText(item.desc, mx + 40, ry + 49);

    const btnRect: Rect = { x: mx + mw - 180, y: ry + 13, w: 140, h: 44 };
    const hovered = pointInRect(input.mouseX, input.mouseY, btnRect);
    drawPixelButton(
      ctx,
      btnRect,
      maxed ? 'МАКС' : `Купити (${cost})`,
      hovered,
      '#38b764',
      !canBuy
    );
  });

  const closeBtn: Rect = { x: VIRTUAL_WIDTH * 0.5 - 120, y: my + mh - 64, w: 240, h: 44 };
  const closeHover = pointInRect(input.mouseX, input.mouseY, closeBtn);
  drawPixelButton(ctx, closeBtn, 'Закрити [Esc]', closeHover, '#e43b44');

  ctx.restore();
}

export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = w;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, cy);
  }
}
