import { getElementInfo } from '../lib/cpkColors.ts';
import type { MoleculeAtom, MoleculeBond } from '../types/molecule.ts';

interface Structure2DSvgProps {
  atoms: MoleculeAtom[];
  bonds: MoleculeBond[];
  name: string;
}

export function Structure2DSvg({ atoms, bonds, name }: Structure2DSvgProps) {
  if (atoms.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-500">
        2D structural coordinates unavailable
      </div>
    );
  }

  // PubChem 2D SDF uses Y pointing up; invert Y for SVG screen space
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const pts = atoms.map((a) => {
    const x = a.x;
    const y = -a.y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    return { ...a, sx: x, sy: y };
  });

  const width = Math.max(maxX - minX, 1.5);
  const height = Math.max(maxY - minY, 1.5);
  const pad = Math.max(width, height) * 0.22 + 0.6;
  const vbX = minX - pad;
  const vbY = minY - pad;
  const vbW = width + pad * 2;
  const vbH = height + pad * 2;

  const scaleFactor = Math.max(vbW, vbH);
  const strokeW = scaleFactor * 0.012;
  const fontSize = scaleFactor * 0.055;
  const offsetDist = scaleFactor * 0.018;

  const isSmallMolecule = atoms.length <= 8;

  const getLabelColor = (el: string) => {
    if (el === 'C') return '#1E293B';
    if (el === 'H') return '#475569';
    const info = getElementInfo(el);
    return info.cpkColor === '#F8FAFC' ? '#475569' : info.cpkColor;
  };

  return (
    <svg
      viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
      className="w-full h-52 rounded-lg border border-slate-200 bg-white p-2"
      role="img"
      aria-label={`2D chemical structure diagram of ${name}`}
    >
      {/* Bonds */}
      {bonds.map((b, idx) => {
        const a1 = pts[b.from];
        const a2 = pts[b.to];
        if (!a1 || !a2) return null;

        const dx = a2.sx - a1.sx;
        const dy = a2.sy - a1.sy;
        const len = Math.hypot(dx, dy);
        if (len < 1e-4) return null;

        const nx = -dy / len;
        const ny = dx / len;

        // Shorten slightly if either endpoint has a visible label
        const showA1 = a1.element !== 'C' || isSmallMolecule || a1.charge !== 0;
        const showA2 = a2.element !== 'C' || isSmallMolecule || a2.charge !== 0;
        const trim = fontSize * 0.65;
        const t1 = showA1 ? Math.min(0.28, trim / len) : 0;
        const t2 = showA2 ? Math.min(0.28, trim / len) : 0;

        const x1 = a1.sx + dx * t1;
        const y1 = a1.sy + dy * t1;
        const x2 = a2.sx - dx * t2;
        const y2 = a2.sy - dy * t2;

        if (b.order === 2) {
          return (
            <g key={idx}>
              <line
                x1={x1 + nx * offsetDist}
                y1={y1 + ny * offsetDist}
                x2={x2 + nx * offsetDist}
                y2={y2 + ny * offsetDist}
                stroke="#334155"
                strokeWidth={strokeW}
                strokeLinecap="round"
              />
              <line
                x1={x1 - nx * offsetDist}
                y1={y1 - ny * offsetDist}
                x2={x2 - nx * offsetDist}
                y2={y2 - ny * offsetDist}
                stroke="#334155"
                strokeWidth={strokeW}
                strokeLinecap="round"
              />
            </g>
          );
        }

        if (b.order === 3) {
          return (
            <g key={idx}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#334155"
                strokeWidth={strokeW * 0.9}
                strokeLinecap="round"
              />
              <line
                x1={x1 + nx * offsetDist * 1.4}
                y1={y1 + ny * offsetDist * 1.4}
                x2={x2 + nx * offsetDist * 1.4}
                y2={y2 + ny * offsetDist * 1.4}
                stroke="#334155"
                strokeWidth={strokeW * 0.9}
                strokeLinecap="round"
              />
              <line
                x1={x1 - nx * offsetDist * 1.4}
                y1={y1 - ny * offsetDist * 1.4}
                x2={x2 - nx * offsetDist * 1.4}
                y2={y2 - ny * offsetDist * 1.4}
                stroke="#334155"
                strokeWidth={strokeW * 0.9}
                strokeLinecap="round"
              />
            </g>
          );
        }

        if (b.order === 4) {
          return (
            <g key={idx}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#334155"
                strokeWidth={strokeW}
                strokeLinecap="round"
              />
              <line
                x1={x1 + nx * offsetDist * 1.1}
                y1={y1 + ny * offsetDist * 1.1}
                x2={x2 + nx * offsetDist * 1.1}
                y2={y2 + ny * offsetDist * 1.1}
                stroke="#0284C7"
                strokeWidth={strokeW * 0.75}
                strokeDasharray={`${strokeW * 2} ${strokeW * 2}`}
                strokeLinecap="round"
              />
            </g>
          );
        }

        // Solid wedge (stereo === 1)
        if (b.stereo === 1) {
          const hw = strokeW * 2.2;
          return (
            <polygon
              key={idx}
              points={`${x1},${y1} ${x2 + nx * hw},${y2 + ny * hw} ${x2 - nx * hw},${y2 - ny * hw}`}
              fill="#334155"
            />
          );
        }

        // Hashed wedge (stereo === 6)
        if (b.stereo === 6) {
          return (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#334155"
              strokeWidth={strokeW * 1.4}
              strokeDasharray={`${strokeW * 1.3} ${strokeW * 1.6}`}
            />
          );
        }

        return (
          <line
            key={idx}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#334155"
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
        );
      })}

      {/* Atom Labels */}
      {pts.map((a) => {
        const showLabel = a.element !== 'C' || isSmallMolecule || a.charge !== 0;
        if (!showLabel) return null;
        const chargeStr =
          a.charge === 0 ? '' : a.charge > 0 ? (a.charge === 1 ? '+' : `${a.charge}+`) : a.charge === -1 ? '−' : `${Math.abs(a.charge)}−`;
        return (
          <g key={a.index}>
            <circle
              cx={a.sx}
              cy={a.sy}
              r={fontSize * 0.56}
              fill="#FFFFFF"
            />
            <text
              x={a.sx}
              y={a.sy}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={fontSize}
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
              fill={getLabelColor(a.element)}
            >
              {a.element}
              {chargeStr && (
                <tspan dy={-fontSize * 0.35} fontSize={fontSize * 0.65}>
                  {chargeStr}
                </tspan>
              )}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
