import React, { useEffect, useRef } from 'react';
import { RadarEntity, Team } from '../game/types';
import { RadarRect } from '../game/world/DesertMap';

interface RadarMinimapProps {
  rects: RadarRect[];
  entities: RadarEntity[];
  playerPos: { x: number; z: number; yaw: number };
  playerTeam: Team;
}

export const RadarMinimap: React.FC<RadarMinimapProps> = ({
  rects,
  entities,
  playerPos,
  playerTeam,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size * 0.5;
    const scale = 2.05; // pixels per meter

    ctx.clearRect(0, 0, size, size);

    // Circular clip
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Dark tactical slate background
    ctx.fillStyle = 'rgba(15, 21, 30, 0.9)';
    ctx.fillRect(0, 0, size, size);

    // Rotate map around player so player's forward (-Z when yaw=0) points UP
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(playerPos.yaw);
    ctx.translate(-playerPos.x * scale, -playerPos.z * scale);

    // Map arena border
    ctx.strokeStyle = 'rgba(212, 185, 138, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-38 * scale, -46 * scale, 76 * scale, 92 * scale);

    // Walls, platforms, crates
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r.kind === 'platform') ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      else if (r.kind === 'crate') ctx.fillStyle = 'rgba(180, 130, 75, 0.65)';
      else ctx.fillStyle = 'rgba(218, 198, 162, 0.52)';

      ctx.fillRect(
        (r.x - r.w * 0.5) * scale,
        (r.z - r.d * 0.5) * scale,
        r.w * scale,
        r.d * scale
      );
    }

    // Allies & Spotted Enemies
    for (const ent of entities) {
      if (ent.isPlayer) continue;
      const ex = ent.x * scale;
      const ey = ent.z * scale;
      const isAlly = ent.team === playerTeam;

      ctx.beginPath();
      ctx.arc(ex, ey, isAlly ? 4 : 4.3, 0, Math.PI * 2);
      ctx.fillStyle = isAlly ? '#38bdf8' : '#ef4444';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#0b0f14';
      ctx.stroke();
    }

    ctx.restore();

    // Player FOV cone (pointing UP)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(half, half);
    ctx.arc(half, half, 42, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    ctx.closePath();
    ctx.fill();

    // Player arrow at center
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.moveTo(half, half - 6);
    ctx.lineTo(half + 4.5, half + 5);
    ctx.lineTo(half, half + 2.5);
    ctx.lineTo(half - 4.5, half + 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Outer tactical ring
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }, [rects, entities, playerPos, playerTeam]);

  return (
    <div className="flex flex-col items-center gap-1">
      <canvas ref={canvasRef} width={156} height={156} className="block rounded-full shadow-lg" />
      <span className="text-[11px] font-medium tracking-wider text-slate-300 bg-slate-900/85 px-2 py-0.5 rounded border border-slate-700/70">
        沙尘竞技场 · 战术雷达
      </span>
    </div>
  );
};
