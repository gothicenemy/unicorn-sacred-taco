export type SheetKey = 'tileset' | 'entities' | 'boss' | 'icons' | 'portraits';
export type PortraitId = 0 | 1 | 2; // 0 = Iskrorih, 1 = Jalapeno, 2 = Blender

const SHEET_PATHS: Record<SheetKey, string> = {
  tileset: './assets/sprites/tileset.png',
  entities: './assets/sprites/entities.png',
  boss: './assets/sprites/boss_blender.png',
  icons: './assets/sprites/ui_icons.png',
  portraits: './assets/sprites/portraits.png',
};

export class AssetLoader {
  private sheets = new Map<SheetKey, HTMLImageElement>();

  public preloadAll(): Promise<void> {
    if (typeof Image === 'undefined') {
      return Promise.resolve();
    }
    const tasks = (Object.entries(SHEET_PATHS) as [SheetKey, string][]).map(
      ([key, src]) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            this.sheets.set(key, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = src;
        })
    );
    return Promise.all(tasks).then(() => undefined);
  }

  public get(key: SheetKey): HTMLImageElement | undefined {
    const img = this.sheets.get(key);
    return img && img.complete && img.naturalWidth > 0 ? img : undefined;
  }

  public drawRegion(
    ctx: CanvasRenderingContext2D,
    sheet: SheetKey,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    flipX = false
  ): boolean {
    const img = this.get(sheet);
    if (!img) return false;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const rx = Math.round(dx);
    const ry = Math.round(dy);

    if (flipX) {
      ctx.translate(rx + dw, ry);
      ctx.scale(-1, 1);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
    } else {
      ctx.drawImage(img, sx, sy, sw, sh, rx, ry, dw, dh);
    }
    ctx.restore();
    return true;
  }
}
