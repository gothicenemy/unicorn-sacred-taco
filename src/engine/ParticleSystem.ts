export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
}

export interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

const FIESTA_PALETTE = ['#e43b44', '#f4b41b', '#38b764', '#29adff', '#9b5de5'];

// Pixel-aligned particle & combat floating text manager
export class ParticleSystem {
  private particles: PixelParticle[] = [];
  private texts: FloatingText[] = [];

  public get count(): number {
    return this.particles.length + this.texts.length;
  }

  public clear(): void {
    this.particles.length = 0;
    this.texts.length = 0;
  }

  public spawn(p: Partial<PixelParticle> & { x: number; y: number; color: string }): void {
    if (this.particles.length > 450) {
      this.particles.shift();
    }
    const maxLife = p.maxLife ?? 0.38;
    this.particles.push({
      x: p.x,
      y: p.y,
      vx: p.vx ?? 0,
      vy: p.vy ?? 0,
      size: p.size ?? 5,
      life: maxLife,
      maxLife,
      color: p.color,
      gravity: p.gravity ?? 0,
    });
  }

  public addCombatText(x: number, y: number, text: string, color = '#fff1e8'): void {
    this.texts.push({
      x,
      y,
      vy: -62,
      text,
      color,
      life: 0.65,
    });
  }

  public emitDust(x: number, y: number, count = 6): void {
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 16,
        y,
        vx: (Math.random() - 0.5) * 90,
        vy: -25 - Math.random() * 45,
        size: 4,
        maxLife: 0.25 + Math.random() * 0.12,
        color: '#c2c3c7',
        gravity: 160,
      });
    }
  }

  public emitRainbowBurst(x: number, y: number, count = 12): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.25;
      const spd = 65 + Math.random() * 145;
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: 5,
        maxLife: 0.32 + Math.random() * 0.2,
        color: FIESTA_PALETTE[i % FIESTA_PALETTE.length],
        gravity: 260,
      });
    }
  }

  public emitChiliFire(x: number, y: number, dirX: number, count = 12): void {
    const cols = ['#e43b44', '#ff7700', '#f4b41b', '#fff1e8'];
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 20,
        vx: -dirX * (80 + Math.random() * 170),
        vy: (Math.random() - 0.5) * 90 - 15,
        size: 6,
        maxLife: 0.22 + Math.random() * 0.16,
        color: cols[Math.floor(Math.random() * cols.length)],
        gravity: -80,
      });
    }
  }

  public emitCryoFrost(x: number, y: number, count = 14): void {
    const cols = ['#29adff', '#c2f3ff', '#38b764'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 130;
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 5,
        maxLife: 0.34 + Math.random() * 0.2,
        color: cols[i % cols.length],
        gravity: 110,
      });
    }
  }

  public emitElectricShockwave(x: number, y: number): void {
    for (let i = 0; i < 20; i++) {
      const a = (Math.PI * 2 * i) / 20;
      const spd = 190 + (i % 2) * 55;
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 5,
        maxLife: 0.28,
        color: i % 2 === 0 ? '#f4b41b' : '#9b5de5',
        gravity: 0,
      });
    }
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= 0.92;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Crisp square pixel particles (no blurry circles!)
    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      const sz = Math.max(2, Math.round(p.size * ratio));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - sz * 0.5), Math.round(p.y - sz * 0.5), sz, sz);
    }

    ctx.save();
    ctx.font = '700 14px "Pixelify Sans", monospace';
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      const rx = Math.round(t.x);
      const ry = Math.round(t.y);
      ctx.fillStyle = '#181425';
      ctx.fillText(t.text, rx + 2, ry + 2);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, rx, ry);
    }
    ctx.restore();
  }
}
