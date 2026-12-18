import type { FunctionalGroupMatch, MoleculeAtom, MoleculeBond } from '../types/molecule.ts';

interface Neighbor {
  atomIdx: number;
  order: number;
}

/**
 * Deterministic chemical-graph functional group detector operating directly on
 * verified PubChem atom/bond connectivity.
 */
export function detectFunctionalGroups(
  atoms: MoleculeAtom[],
  bonds: MoleculeBond[],
): FunctionalGroupMatch[] {
  if (atoms.length === 0) return [];

  const adj: Neighbor[][] = Array.from({ length: atoms.length }, () => []);
  for (const b of bonds) {
    if (b.from < atoms.length && b.to < atoms.length) {
      adj[b.from].push({ atomIdx: b.to, order: b.order });
      adj[b.to].push({ atomIdx: b.from, order: b.order });
    }
  }

  const aromaticAtoms = findAromaticRingAtoms(atoms, adj);

  const counts = new Map<string, { pattern: string; count: number; description: string }>();
  const addGroup = (name: string, pattern: string, description: string) => {
    const existing = counts.get(name);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(name, { pattern, count: 1, description });
    }
  };

  // Track carbon atoms already classified as carboxylic acid / ester / amide / aldehyde / ketone
  const classifiedCarbonyls = new Set<number>();
  const classifiedOxygens = new Set<number>();
  const classifiedNitrogens = new Set<number>();

  // 1. Detect Carboxylic Acids, Esters, Amides, Aldehydes, Ketones, Carbonyls
  for (let i = 0; i < atoms.length; i++) {
    const atom = atoms[i];
    if (atom.element !== 'C') continue;

    const neighbors = adj[i];
    const doubleBondedO = neighbors.find(
      (n) => atoms[n.atomIdx].element === 'O' && n.order === 2,
    );

    if (doubleBondedO) {
      const otherNeighbors = neighbors.filter((n) => n.atomIdx !== doubleBondedO.atomIdx);
      const singleO = otherNeighbors.find(
        (n) => atoms[n.atomIdx].element === 'O' && n.order === 1,
      );
      const singleN = otherNeighbors.find(
        (n) => atoms[n.atomIdx].element === 'N' && n.order === 1,
      );
      const carbonNeighbors = otherNeighbors.filter((n) => atoms[n.atomIdx].element === 'C');
      const hydrogenNeighbors = otherNeighbors.filter((n) => atoms[n.atomIdx].element === 'H');

      if (singleO) {
        const oNeighbors = adj[singleO.atomIdx].filter((n) => n.atomIdx !== i);
        const oHasH = oNeighbors.some((n) => atoms[n.atomIdx].element === 'H');
        const oHasC = oNeighbors.some((n) => atoms[n.atomIdx].element === 'C');

        // Check implicit H on singleO if explicit Hs are absent (valence 1)
        const hasExplicitHs = atoms.some((a) => a.element === 'H');
        if (oHasH || (!hasExplicitHs && oNeighbors.length === 0)) {
          addGroup(
            'Carboxylic Acid',
            '-COOH',
            'Acidic carbonyl hydroxyl moiety capable of hydrogen bonding and proton donation.',
          );
          classifiedCarbonyls.add(i);
          classifiedOxygens.add(doubleBondedO.atomIdx);
          classifiedOxygens.add(singleO.atomIdx);
          continue;
        }
        if (oHasC) {
          addGroup(
            'Ester',
            '-COO-R',
            'Acyl group bonded to an alkoxy oxygen; common in fragrances, lipids, and prodrugs.',
          );
          classifiedCarbonyls.add(i);
          classifiedOxygens.add(doubleBondedO.atomIdx);
          classifiedOxygens.add(singleO.atomIdx);
          continue;
        }
      }

      if (singleN) {
        addGroup(
          'Amide',
          '-C(=O)N-',
          'Resonance-stabilized carbonyl-nitrogen linkage central to peptides and pharmaceuticals.',
        );
        classifiedCarbonyls.add(i);
        classifiedOxygens.add(doubleBondedO.atomIdx);
        classifiedNitrogens.add(singleN.atomIdx);
        continue;
      }

      if (carbonNeighbors.length >= 2) {
        addGroup(
          'Ketone',
          'R-C(=O)-R\'',
          'Internal carbonyl carbon bonded to two carbon groups.',
        );
        classifiedCarbonyls.add(i);
        classifiedOxygens.add(doubleBondedO.atomIdx);
        continue;
      }

      const hasExplicitHs = atoms.some((a) => a.element === 'H');
      if (
        hydrogenNeighbors.length >= 1 ||
        (!hasExplicitHs && otherNeighbors.length === 1 && carbonNeighbors.length === 1)
      ) {
        addGroup(
          'Aldehyde',
          '-CHO',
          'Terminal carbonyl group bonded to at least one hydrogen atom.',
        );
        classifiedCarbonyls.add(i);
        classifiedOxygens.add(doubleBondedO.atomIdx);
        continue;
      }

      addGroup(
        'Carbonyl',
        'C=O',
        'Polar carbon-oxygen double bond acting as a hydrogen-bond acceptor.',
      );
      classifiedCarbonyls.add(i);
      classifiedOxygens.add(doubleBondedO.atomIdx);
    }
  }

  // 2. Nitro groups (-NO2) & Sulfonyl/Phosphate groups
  for (let i = 0; i < atoms.length; i++) {
    const atom = atoms[i];
    const neighbors = adj[i];

    if (atom.element === 'N') {
      const oNeighbors = neighbors.filter((n) => atoms[n.atomIdx].element === 'O');
      if (oNeighbors.length >= 2) {
        addGroup(
          'Nitro Group',
          '-NO₂',
          'Strongly electron-withdrawing nitrogen-oxygen functional group.',
        );
        classifiedNitrogens.add(i);
        oNeighbors.forEach((o) => classifiedOxygens.add(o.atomIdx));
      }
    }

    if (atom.element === 'P') {
      const oNeighbors = neighbors.filter((n) => atoms[n.atomIdx].element === 'O');
      if (oNeighbors.length >= 3) {
        addGroup(
          'Phosphate / Phosphoryl',
          '-PO₄',
          'Tetrahedral phosphorus-oxygen group important in biochemistry and energy transfer.',
        );
        oNeighbors.forEach((o) => classifiedOxygens.add(o.atomIdx));
      }
    }

    if (atom.element === 'S') {
      const doubleOs = neighbors.filter(
        (n) => atoms[n.atomIdx].element === 'O' && n.order === 2,
      );
      const singleN = neighbors.find((n) => atoms[n.atomIdx].element === 'N');
      if (doubleOs.length === 2 && singleN) {
        addGroup(
          'Sulfonamide',
          '-SO₂N-',
          'Sulfonyl group bonded to nitrogen; common pharmacophore in medicinal chemistry.',
        );
        doubleOs.forEach((o) => classifiedOxygens.add(o.atomIdx));
        classifiedNitrogens.add(singleN.atomIdx);
      } else if (doubleOs.length === 2) {
        addGroup(
          'Sulfonyl / Sulfonate',
          '-SO₂-',
          'Hexavalent sulfur bonded to two oxygen atoms via double bonds.',
        );
        doubleOs.forEach((o) => classifiedOxygens.add(o.atomIdx));
      } else if (neighbors.every((n) => atoms[n.atomIdx].element === 'C' || atoms[n.atomIdx].element === 'H')) {
        const hasH = neighbors.some((n) => atoms[n.atomIdx].element === 'H');
        if (hasH) {
          addGroup('Thiol', '-SH', 'Sulfur analog of an alcohol capable of redox and metal coordination.');
        } else if (neighbors.length === 2) {
          addGroup('Thioether / Sulfide', 'R-S-R\'', 'Divalent sulfur atom linking two carbon groups.');
        }
      }
    }
  }

  // 3. Hydroxyl / Alcohol / Phenol & Ethers
  const hasExplicitHs = atoms.some((a) => a.element === 'H');
  for (let i = 0; i < atoms.length; i++) {
    if (atoms[i].element !== 'O' || classifiedOxygens.has(i)) continue;
    const neighbors = adj[i];
    const cNeighbors = neighbors.filter((n) => atoms[n.atomIdx].element === 'C');
    const hNeighbors = neighbors.filter((n) => atoms[n.atomIdx].element === 'H');

    const isHydroxyl =
      (cNeighbors.length === 1 && hNeighbors.length === 1) ||
      (!hasExplicitHs && cNeighbors.length === 1 && neighbors.length === 1);

    if (isHydroxyl) {
      const attachedC = cNeighbors[0].atomIdx;
      if (aromaticAtoms.has(attachedC)) {
        addGroup(
          'Phenol',
          'Ar-OH',
          'Hydroxyl group directly attached to an aromatic ring with enhanced acidity.',
        );
      } else {
        addGroup(
          'Hydroxyl (Alcohol)',
          '-OH',
          'Polar oxygen-hydrogen group enabling hydrogen bonding and water solubility.',
        );
      }
      continue;
    }

    if (cNeighbors.length === 2 && neighbors.length === 2) {
      addGroup(
        'Ether',
        'R-O-R\'',
        'Oxygen atom bridging two carbon frameworks.',
      );
    }
  }

  // 4. Nitriles and Amines
  for (let i = 0; i < atoms.length; i++) {
    if (atoms[i].element !== 'N' || classifiedNitrogens.has(i)) continue;
    const neighbors = adj[i];
    const tripleC = neighbors.find((n) => atoms[n.atomIdx].element === 'C' && n.order === 3);
    if (tripleC) {
      addGroup(
        'Nitrile (Cyano)',
        '-C≡N',
        'Linear carbon-nitrogen triple bond with a strong dipole moment.',
      );
      continue;
    }

    if (!aromaticAtoms.has(i)) {
      const cNeighbors = neighbors.filter((n) => atoms[n.atomIdx].element === 'C');
      const hNeighbors = neighbors.filter((n) => atoms[n.atomIdx].element === 'H');
      if (cNeighbors.length >= 1 && neighbors.every((n) => n.order === 1)) {
        if (cNeighbors.length === 1) {
          addGroup('Primary Amine', '-NH₂', 'Basic nitrogen substituent with two hydrogens.');
        } else if (cNeighbors.length === 2 && (hNeighbors.length === 1 || !hasExplicitHs)) {
          addGroup('Secondary Amine', 'R-NH-R\'', 'Nitrogen atom bonded to two carbons and one hydrogen.');
        } else if (cNeighbors.length === 3) {
          addGroup('Tertiary Amine', 'R₃N', 'Basic nitrogen bonded to three carbon groups.');
        }
      }
    }
  }

  // 5. Aromatic Rings (count cycles in aromaticAtoms)
  const aromaticRingCount = countAromaticRings(atoms, adj, aromaticAtoms);
  if (aromaticRingCount > 0) {
    const hasHeteroInAromatic = Array.from(aromaticAtoms).some(
      (idx) => atoms[idx].element !== 'C',
    );
    if (hasHeteroInAromatic) {
      for (let r = 0; r < aromaticRingCount; r++) {
        addGroup(
          'Aromatic / Heteroaromatic Ring',
          'Ar / Het',
          'Conjugated planar ring system exhibiting π-electron delocalization.',
        );
      }
    } else {
      for (let r = 0; r < aromaticRingCount; r++) {
        addGroup(
          'Aromatic Ring (Phenyl / Benzene)',
          'C₆ Ring',
          'Planar 6-membered conjugated π-ring with high resonance stability.',
        );
      }
    }
  }

  // 6. Non-aromatic Alkenes & Alkynes & Halides
  for (const b of bonds) {
    const e1 = atoms[b.from]?.element;
    const e2 = atoms[b.to]?.element;
    if (e1 === 'C' && e2 === 'C') {
      if (b.order === 2 && !aromaticAtoms.has(b.from) && !aromaticAtoms.has(b.to)) {
        addGroup(
          'Alkene',
          'C=C',
          'Carbon-carbon double bond introducing planar geometry and π-reactivity.',
        );
      } else if (b.order === 3) {
        addGroup(
          'Alkyne',
          'C≡C',
          'Linear carbon-carbon triple bond.',
        );
      }
    }
  }

  for (let i = 0; i < atoms.length; i++) {
    const el = atoms[i].element;
    if (el === 'F' || el === 'Cl' || el === 'Br' || el === 'I') {
      const hasCarbon = adj[i].some((n) => atoms[n.atomIdx].element === 'C');
      if (hasCarbon) {
        const names: Record<string, string> = {
          F: 'Organofluoride',
          Cl: 'Organochloride',
          Br: 'Organobromide',
          I: 'Organoiodide',
        };
        addGroup(
          names[el],
          `-${el}`,
          'Carbon-halogen substituent influencing polarity, lipophilicity, and reactivity.',
        );
      }
    }
  }

  return Array.from(counts.entries()).map(([name, info]) => ({
    name,
    pattern: info.pattern,
    count: info.count,
    description: info.description,
  }));
}

function findAromaticRingAtoms(atoms: MoleculeAtom[], adj: Neighbor[][]): Set<number> {
  const aromatic = new Set<number>();

  // First include any atoms touching explicit order-4 aromatic bonds
  for (let i = 0; i < atoms.length; i++) {
    for (const n of adj[i]) {
      if (n.order === 4) {
        aromatic.add(i);
        aromatic.add(n.atomIdx);
      }
    }
  }

  // Detect 5- and 6-membered conjugated cycles (alternating double/single bonds or heteroaromatic)
  const visitedCycleKeys = new Set<string>();
  const path: number[] = [];

  const dfs = (start: number, current: number, depth: number) => {
    if (depth > 6) return;
    for (const neighbor of adj[current]) {
      const next = neighbor.atomIdx;
      const el = atoms[next].element;
      if (el !== 'C' && el !== 'N' && el !== 'O' && el !== 'S') continue;

      if (next === start && (depth === 5 || depth === 6)) {
        const cycle = [...path];
        const key = [...cycle].sort((a, b) => a - b).join(',');
        if (!visitedCycleKeys.has(key)) {
          visitedCycleKeys.add(key);
          if (isConjugatedRing(cycle, atoms, adj)) {
            cycle.forEach((idx) => aromatic.add(idx));
          }
        }
        continue;
      }

      if (next > start && !path.includes(next) && depth < 6) {
        path.push(next);
        dfs(start, next, depth + 1);
        path.pop();
      }
    }
  };

  for (let i = 0; i < atoms.length; i++) {
    const el = atoms[i].element;
    if (el !== 'C' && el !== 'N' && el !== 'O' && el !== 'S') continue;
    path.push(i);
    dfs(i, i, 1);
    path.pop();
  }

  return aromatic;
}

function isConjugatedRing(cycle: number[], atoms: MoleculeAtom[], adj: Neighbor[][]): boolean {
  let doubleBondCount = 0;
  let heteroCount = 0;
  for (let i = 0; i < cycle.length; i++) {
    const a = cycle[i];
    const b = cycle[(i + 1) % cycle.length];
    const edge = adj[a].find((n) => n.atomIdx === b);
    if (!edge) return false;
    if (edge.order === 4) return true;
    if (edge.order === 2) doubleBondCount++;
    if (atoms[a].element === 'N' || atoms[a].element === 'O' || atoms[a].element === 'S') {
      heteroCount++;
    }
  }
  if (cycle.length === 6 && doubleBondCount === 3) return true;
  if (cycle.length === 5 && doubleBondCount === 2 && heteroCount >= 1) return true;
  return false;
}

function countAromaticRings(
  atoms: MoleculeAtom[],
  adj: Neighbor[][],
  aromaticAtoms: Set<number>,
): number {
  if (aromaticAtoms.size === 0) return 0;
  const rings = new Set<string>();
  const path: number[] = [];

  const dfs = (start: number, current: number, depth: number) => {
    if (depth > 6) return;
    for (const neighbor of adj[current]) {
      const next = neighbor.atomIdx;
      if (!aromaticAtoms.has(next)) continue;
      if (next === start && (depth === 5 || depth === 6)) {
        const key = [...path].sort((a, b) => a - b).join(',');
        rings.add(key);
        continue;
      }
      if (next > start && !path.includes(next) && depth < 6) {
        path.push(next);
        dfs(start, next, depth + 1);
        path.pop();
      }
    }
  };

  for (const idx of aromaticAtoms) {
    if (atoms[idx]) {
      path.push(idx);
      dfs(idx, idx, 1);
      path.pop();
    }
  }

  return rings.size;
}
