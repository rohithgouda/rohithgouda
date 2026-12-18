export interface MoleculeAtom {
  index: number;
  element: string;
  x: number;
  y: number;
  z: number;
  charge: number;
}

export interface MoleculeBond {
  from: number; // 0-based atom index
  to: number; // 0-based atom index
  order: number; // 1 = single, 2 = double, 3 = triple, 4 = aromatic
  stereo?: number;
}

export interface FunctionalGroupMatch {
  name: string;
  pattern: string;
  count: number;
  description: string;
}

export interface PropertyValue {
  value: string;
  source?: string;
}

export interface MoleculeData {
  cid: number;
  query: string;
  resolvedByAi: boolean;
  resolvedName: string;
  name: string;
  iupacName: string | null;
  molecularFormula: string | null;
  molecularWeight: string | null;
  exactMass: string | null;
  smiles: string | null;
  isomericSmiles: string | null;
  inchi: string | null;
  inchiKey: string | null;
  casNumber: string | null;
  synonyms: string[];
  atomCount: number;
  bondCount: number;
  heavyAtomCount: number | null;
  charge: number | null;
  has3D: boolean;
  unavailable3DReason: string | null;
  atoms3D: MoleculeAtom[];
  bonds3D: MoleculeBond[];
  atoms2D: MoleculeAtom[];
  bonds2D: MoleculeBond[];
  sdf3D: string | null;
  sdf2D: string | null;
  molContent: string | null;
  functionalGroups: FunctionalGroupMatch[];
  chemicalProperties: {
    xLogP: string | null;
    tpsa: string | null;
    complexity: string | null;
    hBondDonorCount: number | null;
    hBondAcceptorCount: number | null;
    rotatableBondCount: number | null;
    formalCharge: number | null;
  };
  physicalProperties: {
    physicalDescription: PropertyValue | null;
    meltingPoint: PropertyValue | null;
    boilingPoint: PropertyValue | null;
    density: PropertyValue | null;
    solubility: PropertyValue | null;
    vaporPressure: PropertyValue | null;
    flashPoint: PropertyValue | null;
    pka: PropertyValue | null;
  };
  overviewSummary: string | null;
  applications: string[];
  safety: {
    signalWord: string | null;
    ghsPictograms: string[];
    hazardStatements: string[];
    precautionaryNotes: string[];
    toxicitySummary: string | null;
    isHazardous: boolean;
  };
  pubchemUrl: string;
}

export type VisualizationMode = 'ball-and-stick' | 'space-filling' | 'stick';

export interface SearchErrorResponse {
  error: string;
  suggestion?: string;
}
