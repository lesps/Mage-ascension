import { View } from './Viewport';

export const GAME_NAME = 'Mage Ascension';

export const COLORS = {
  sky: '#14102a',
  ink: '#f2e6c9',
  faint: 'rgba(242, 230, 201, 0.45)',
  ring: 'rgba(201, 168, 255, 0.35)',
};

/** The empty stage: night sky, a faint casting circle and the game's name. Draws in logical units. */
export function drawHome(ctx: CanvasRenderingContext2D, v: View, version: string): void {
  ctx.fillStyle = COLORS.sky;
  ctx.fillRect(0, 0, v.width, v.height);

  const cx = v.width / 2;
  const cy = v.height / 2;
  ctx.strokeStyle = COLORS.ring;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.ink;
  ctx.font = '600 32px Georgia, "Times New Roman", serif';
  ctx.fillText(GAME_NAME, cx, cy);

  ctx.fillStyle = COLORS.faint;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`v${version}`, cx, v.height - 16);
}
