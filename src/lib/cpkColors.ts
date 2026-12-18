export interface ElementInfo {
  symbol: string;
  name: string;
  atomicNumber: number;
  cpkColor: string;
  covalentRadius: number;
  vdwRadius: number;
}

export const ELEMENT_DATA: Record<string, ElementInfo> = {
  H: { symbol: 'H', name: 'Hydrogen', atomicNumber: 1, cpkColor: '#F8FAFC', covalentRadius: 0.31, vdwRadius: 1.20 },
  He: { symbol: 'He', name: 'Helium', atomicNumber: 2, cpkColor: '#D9FFFF', covalentRadius: 0.28, vdwRadius: 1.40 },
  Li: { symbol: 'Li', name: 'Lithium', atomicNumber: 3, cpkColor: '#CC80FF', covalentRadius: 1.28, vdwRadius: 1.82 },
  Be: { symbol: 'Be', name: 'Beryllium', atomicNumber: 4, cpkColor: '#C2FF00', covalentRadius: 0.96, vdwRadius: 1.53 },
  B: { symbol: 'B', name: 'Boron', atomicNumber: 5, cpkColor: '#FFB5B5', covalentRadius: 0.84, vdwRadius: 1.92 },
  C: { symbol: 'C', name: 'Carbon', atomicNumber: 6, cpkColor: '#334155', covalentRadius: 0.76, vdwRadius: 1.70 },
  N: { symbol: 'N', name: 'Nitrogen', atomicNumber: 7, cpkColor: '#2563EB', covalentRadius: 0.71, vdwRadius: 1.55 },
  O: { symbol: 'O', name: 'Oxygen', atomicNumber: 8, cpkColor: '#EF4444', covalentRadius: 0.66, vdwRadius: 1.52 },
  F: { symbol: 'F', name: 'Fluorine', atomicNumber: 9, cpkColor: '#84CC16', covalentRadius: 0.57, vdwRadius: 1.47 },
  Ne: { symbol: 'Ne', name: 'Neon', atomicNumber: 10, cpkColor: '#B3E3F5', covalentRadius: 0.58, vdwRadius: 1.54 },
  Na: { symbol: 'Na', name: 'Sodium', atomicNumber: 11, cpkColor: '#AB5CF2', covalentRadius: 1.66, vdwRadius: 2.27 },
  Mg: { symbol: 'Mg', name: 'Magnesium', atomicNumber: 12, cpkColor: '#8AFF00', covalentRadius: 1.41, vdwRadius: 1.73 },
  Al: { symbol: 'Al', name: 'Aluminum', atomicNumber: 13, cpkColor: '#BFA6A6', covalentRadius: 1.21, vdwRadius: 1.84 },
  Si: { symbol: 'Si', name: 'Silicon', atomicNumber: 14, cpkColor: '#F0C8A0', covalentRadius: 1.11, vdwRadius: 2.10 },
  P: { symbol: 'P', name: 'Phosphorus', atomicNumber: 15, cpkColor: '#F97316', covalentRadius: 1.07, vdwRadius: 1.80 },
  S: { symbol: 'S', name: 'Sulfur', atomicNumber: 16, cpkColor: '#EAB308', covalentRadius: 1.05, vdwRadius: 1.80 },
  Cl: { symbol: 'Cl', name: 'Chlorine', atomicNumber: 17, cpkColor: '#22C55E', covalentRadius: 1.02, vdwRadius: 1.75 },
  Ar: { symbol: 'Ar', name: 'Argon', atomicNumber: 18, cpkColor: '#80D1E3', covalentRadius: 1.06, vdwRadius: 1.88 },
  K: { symbol: 'K', name: 'Potassium', atomicNumber: 19, cpkColor: '#8F40D4', covalentRadius: 2.03, vdwRadius: 2.75 },
  Ca: { symbol: 'Ca', name: 'Calcium', atomicNumber: 20, cpkColor: '#3DFF00', covalentRadius: 1.76, vdwRadius: 2.31 },
  Ti: { symbol: 'Ti', name: 'Titanium', atomicNumber: 22, cpkColor: '#BFC2C7', covalentRadius: 1.60, vdwRadius: 2.00 },
  Cr: { symbol: 'Cr', name: 'Chromium', atomicNumber: 24, cpkColor: '#8A99C7', covalentRadius: 1.39, vdwRadius: 2.00 },
  Mn: { symbol: 'Mn', name: 'Manganese', atomicNumber: 25, cpkColor: '#9C7AC7', covalentRadius: 1.39, vdwRadius: 2.00 },
  Fe: { symbol: 'Fe', name: 'Iron', atomicNumber: 26, cpkColor: '#E06633', covalentRadius: 1.32, vdwRadius: 2.00 },
  Co: { symbol: 'Co', name: 'Cobalt', atomicNumber: 27, cpkColor: '#F090A0', covalentRadius: 1.26, vdwRadius: 2.00 },
  Ni: { symbol: 'Ni', name: 'Nickel', atomicNumber: 28, cpkColor: '#50D050', covalentRadius: 1.24, vdwRadius: 1.63 },
  Cu: { symbol: 'Cu', name: 'Copper', atomicNumber: 29, cpkColor: '#C88033', covalentRadius: 1.32, vdwRadius: 1.40 },
  Zn: { symbol: 'Zn', name: 'Zinc', atomicNumber: 30, cpkColor: '#7D80B0', covalentRadius: 1.22, vdwRadius: 1.39 },
  As: { symbol: 'As', name: 'Arsenic', atomicNumber: 33, cpkColor: '#BD80E3', covalentRadius: 1.19, vdwRadius: 1.85 },
  Se: { symbol: 'Se', name: 'Selenium', atomicNumber: 34, cpkColor: '#FFA100', covalentRadius: 1.20, vdwRadius: 1.90 },
  Br: { symbol: 'Br', name: 'Bromine', atomicNumber: 35, cpkColor: '#A62929', covalentRadius: 1.20, vdwRadius: 1.85 },
  Ag: { symbol: 'Ag', name: 'Silver', atomicNumber: 47, cpkColor: '#C0C0C0', covalentRadius: 1.45, vdwRadius: 1.72 },
  I: { symbol: 'I', name: 'Iodine', atomicNumber: 53, cpkColor: '#9333EA', covalentRadius: 1.39, vdwRadius: 1.98 },
  Pt: { symbol: 'Pt', name: 'Platinum', atomicNumber: 78, cpkColor: '#D0D0E0', covalentRadius: 1.36, vdwRadius: 1.75 },
  Au: { symbol: 'Au', name: 'Gold', atomicNumber: 79, cpkColor: '#FFD123', covalentRadius: 1.36, vdwRadius: 1.66 },
  Hg: { symbol: 'Hg', name: 'Mercury', atomicNumber: 80, cpkColor: '#B8B8D0', covalentRadius: 1.32, vdwRadius: 1.55 },
};

export function getElementInfo(symbol: string): ElementInfo {
  const normalized = symbol.trim();
  const key =
    normalized.length > 1
      ? normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase()
      : normalized.toUpperCase();

  return (
    ELEMENT_DATA[key] ?? {
      symbol: key || 'X',
      name: key || 'Unknown Element',
      atomicNumber: 0,
      cpkColor: '#94A3B8',
      covalentRadius: 0.9,
      vdwRadius: 1.7,
    }
  );
}
