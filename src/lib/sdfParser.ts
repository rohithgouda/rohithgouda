import type { MoleculeAtom, MoleculeBond } from '../types/molecule.ts';

export interface ParsedSdfResult {
  atoms: MoleculeAtom[];
  bonds: MoleculeBond[];
  molContent: string;
}

const V2000_CHARGE_MAP: Record<number, number> = {
  0: 0,
  1: 3,
  2: 2,
  3: 1,
  4: 0, // doublet radical
  5: -1,
  6: -2,
  7: -3,
};

export function extractMolBlock(sdf: string): string {
  const normalized = sdf.replace(/\r\n/g, '\n');
  const endIdx = normalized.indexOf('M  END');
  if (endIdx !== -1) {
    return normalized.slice(0, endIdx + 'M  END'.length) + '\n';
  }
  const dollarIdx = normalized.indexOf('$$$$');
  if (dollarIdx !== -1) {
    return normalized.slice(0, dollarIdx).trimEnd() + '\n';
  }
  return normalized;
}

export function parseSdf(sdfText: string): ParsedSdfResult {
  const normalized = sdfText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const molContent = extractMolBlock(normalized);

  if (lines.length < 4) {
    return { atoms: [], bonds: [], molContent };
  }

  const countsLine = lines[3];
  const isV3000 = countsLine.includes('V3000');

  if (isV3000) {
    return { ...parseV3000(lines), molContent };
  }

  const atomCount = parseInt(countsLine.slice(0, 3).trim(), 10);
  const bondCount = parseInt(countsLine.slice(3, 6).trim(), 10);

  if (Number.isNaN(atomCount) || Number.isNaN(bondCount) || atomCount < 0 || bondCount < 0) {
    return { atoms: [], bonds: [], molContent };
  }

  const atoms: MoleculeAtom[] = [];
  const bonds: MoleculeBond[] = [];

  for (let i = 0; i < atomCount; i++) {
    const line = lines[4 + i];
    if (!line) break;
    const x = parseFloat(line.slice(0, 10).trim());
    const y = parseFloat(line.slice(10, 20).trim());
    const z = parseFloat(line.slice(20, 30).trim());
    const element = line.slice(31, 34).trim() || 'C';
    const chargeCode = parseInt(line.slice(36, 39).trim(), 10);
    const charge = !Number.isNaN(chargeCode) ? (V2000_CHARGE_MAP[chargeCode] ?? 0) : 0;

    atoms.push({
      index: i,
      element,
      x: Number.isNaN(x) ? 0 : x,
      y: Number.isNaN(y) ? 0 : y,
      z: Number.isNaN(z) ? 0 : z,
      charge,
    });
  }

  const bondStartLine = 4 + atomCount;
  for (let i = 0; i < bondCount; i++) {
    const line = lines[bondStartLine + i];
    if (!line) break;
    const a1 = parseInt(line.slice(0, 3).trim(), 10);
    const a2 = parseInt(line.slice(3, 6).trim(), 10);
    const order = parseInt(line.slice(6, 9).trim(), 10) || 1;
    const stereo = parseInt(line.slice(9, 12).trim(), 10) || 0;

    if (!Number.isNaN(a1) && !Number.isNaN(a2) && a1 >= 1 && a2 >= 1 && a1 <= atoms.length && a2 <= atoms.length) {
      bonds.push({
        from: a1 - 1,
        to: a2 - 1,
        order,
        stereo,
      });
    }
  }

  // Parse M  CHG lines for accurate formal charges
  for (let i = bondStartLine + bondCount; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.startsWith('M  END') || line.startsWith('$$$$')) break;
    if (line.startsWith('M  CHG')) {
      const count = parseInt(line.slice(6, 9).trim(), 10);
      if (!Number.isNaN(count)) {
        for (let k = 0; k < count; k++) {
          const offset = 10 + k * 8;
          const idx = parseInt(line.slice(offset, offset + 3).trim(), 10);
          const chg = parseInt(line.slice(offset + 4, offset + 7).trim(), 10);
          if (!Number.isNaN(idx) && !Number.isNaN(chg) && atoms[idx - 1]) {
            atoms[idx - 1].charge = chg;
          }
        }
      }
    }
  }

  return { atoms, bonds, molContent };
}

function parseV3000(lines: string[]): { atoms: MoleculeAtom[]; bonds: MoleculeBond[] } {
  const atoms: MoleculeAtom[] = [];
  const bonds: MoleculeBond[] = [];
  const atomIdToIdx = new Map<number, number>();

  let mode: 'none' | 'atom' | 'bond' = 'none';
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('M  V30 BEGIN ATOM')) {
      mode = 'atom';
      continue;
    }
    if (line.startsWith('M  V30 END ATOM')) {
      mode = 'none';
      continue;
    }
    if (line.startsWith('M  V30 BEGIN BOND')) {
      mode = 'bond';
      continue;
    }
    if (line.startsWith('M  V30 END BOND')) {
      mode = 'none';
      continue;
    }
    if (!line.startsWith('M  V30 ')) continue;

    const payload = line.slice(7).trim();
    const tokens = payload.split(/\s+/);

    if (mode === 'atom' && tokens.length >= 5) {
      const id = parseInt(tokens[0], 10);
      const element = tokens[1];
      const x = parseFloat(tokens[2]);
      const y = parseFloat(tokens[3]);
      const z = parseFloat(tokens[4]);
      let charge = 0;
      for (const tok of tokens.slice(5)) {
        if (tok.startsWith('CHG=')) {
          charge = parseInt(tok.slice(4), 10) || 0;
        }
      }
      const idx = atoms.length;
      atomIdToIdx.set(id, idx);
      atoms.push({
        index: idx,
        element,
        x: Number.isNaN(x) ? 0 : x,
        y: Number.isNaN(y) ? 0 : y,
        z: Number.isNaN(z) ? 0 : z,
        charge,
      });
    } else if (mode === 'bond' && tokens.length >= 4) {
      const order = parseInt(tokens[1], 10) || 1;
      const a1 = parseInt(tokens[2], 10);
      const a2 = parseInt(tokens[3], 10);
      const from = atomIdToIdx.get(a1);
      const to = atomIdToIdx.get(a2);
      if (from !== undefined && to !== undefined) {
        bonds.push({ from, to, order });
      }
    }
  }

  return { atoms, bonds };
}
