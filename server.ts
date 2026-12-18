import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { parseSdf } from './src/lib/sdfParser.ts';
import { detectFunctionalGroups } from './src/lib/functionalGroups.ts';
import type { MoleculeData, PropertyValue } from './src/types/molecule.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PUBCHEM_BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const moleculeCache = new Map<string, MoleculeData>();
const CACHE_LIMIT = 100;

function setCache(key: string, value: MoleculeData) {
  if (moleculeCache.size >= CACHE_LIMIT) {
    const firstKey = moleculeCache.keys().next().value;
    if (firstKey) moleculeCache.delete(firstKey);
  }
  moleculeCache.set(key, value);
}

const COMMON_FORMULA_MAP: Record<string, string> = {
  H2O: 'Water',
  CO2: 'Carbon dioxide',
  CO: 'Carbon monoxide',
  CH4: 'Methane',
  NH3: 'Ammonia',
  N2O: 'Nitrous oxide',
  O2: 'Oxygen',
  N2: 'Nitrogen',
  H2: 'Hydrogen',
  HCL: 'Hydrochloric acid',
  H2SO4: 'Sulfuric acid',
  HNO3: 'Nitric acid',
  NAOH: 'Sodium hydroxide',
  NACL: 'Sodium chloride',
  C2H5OH: 'Ethanol',
  C2H6O: 'Ethanol',
  CH3OH: 'Methanol',
  CH3COOH: 'Acetic acid',
  C2H4O2: 'Acetic acid',
  C6H6: 'Benzene',
  C6H12O6: 'Glucose',
  C12H22O11: 'Sucrose',
  C8H10N4O2: 'Caffeine',
  C9H8O4: 'Aspirin',
  C8H9NO2: 'Acetaminophen',
  C13H18O2: 'Ibuprofen',
  C6H8O6: 'Ascorbic acid',
  C3H6O: 'Acetone',
  C6H5OH: 'Phenol',
};

async function fetchTextWithTimeout(url: string, timeoutMs = 12000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'MolecularStructureExplorer/1.0',
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 12000): Promise<T | null> {
  const text = await fetchTextWithTimeout(url, timeoutMs);
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function lookupCidByName(name: string): Promise<number | null> {
  const data = await fetchJsonWithTimeout<{ IdentifierList?: { CID?: number[] } }>(
    `${PUBCHEM_BASE}/pug/compound/name/${encodeURIComponent(name)}/cids/JSON`,
    9000,
  );
  const cid = data?.IdentifierList?.CID?.[0];
  return typeof cid === 'number' && cid > 0 ? cid : null;
}

async function lookupCidByFormula(formula: string): Promise<number | null> {
  const cleaned = formula.replace(/\s+/g, '');
  const data = await fetchJsonWithTimeout<{ IdentifierList?: { CID?: number[] } }>(
    `${PUBCHEM_BASE}/pug/compound/fastformula/${encodeURIComponent(cleaned)}/cids/JSON`,
    9000,
  );
  const cids = data?.IdentifierList?.CID;
  if (!cids || cids.length === 0) return null;
  return Math.min(...cids.slice(0, 25));
}

async function resolveQueryWithGemini(
  query: string,
): Promise<{ canonicalName: string | null; isChemical: boolean }> {
  if (!ai) {
    return { canonicalName: null, isChemical: false };
  }
  try {
    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), 15000),
    );
    const apiPromise = ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You are a chemical nomenclature resolver. Given a user search input (common name, brand name, misspelled chemical name, or chemical formula), return the single most standard English chemical name or IUPAC name that resolves cleanly in PubChem. If the input is not a real chemical substance or molecule, set isChemical to false.',
      input: `Identify the chemical compound for: "${query}"`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isChemical: { type: 'boolean' },
            canonicalName: { type: 'string' },
          },
          required: ['isChemical'],
        },
      },
    });
    const interaction = await Promise.race([apiPromise, timeoutPromise]);
    if (!interaction) return { canonicalName: null, isChemical: false };
    const text = interaction.output_text?.trim();
    if (!text) return { canonicalName: null, isChemical: false };
    const parsed = JSON.parse(text) as { isChemical?: boolean; canonicalName?: string };
    if (!parsed.isChemical || !parsed.canonicalName) {
      return { canonicalName: null, isChemical: false };
    }
    return { canonicalName: parsed.canonicalName.trim(), isChemical: true };
  } catch (err) {
    console.warn('Gemini query resolution skipped:', err instanceof Error ? err.message : err);
    return { canonicalName: null, isChemical: false };
  }
}

interface PugViewNode {
  TOCHeading?: string;
  Information?: Array<{
    Name?: string;
    ReferenceNumber?: number;
    Value?: {
      StringWithMarkup?: Array<{
        String?: string;
        Markup?: Array<{ Extra?: string; Type?: string }>;
      }>;
      Number?: number[];
      Unit?: string;
    };
  }>;
  Section?: PugViewNode[];
}

interface PugViewReference {
  ReferenceNumber?: number;
  SourceName?: string;
}

function findSections(root: PugViewNode | undefined, heading: string): PugViewNode[] {
  const matches: PugViewNode[] = [];
  if (!root) return matches;
  const target = heading.toLowerCase();

  function walk(node: PugViewNode) {
    if (node.TOCHeading?.toLowerCase() === target) {
      matches.push(node);
    }
    if (node.Section) {
      for (const child of node.Section) {
        walk(child);
      }
    }
  }
  walk(root);
  return matches;
}

function extractInformationStrings(
  nodes: PugViewNode[],
  refMap: Map<number, string>,
  maxItems = 8,
): Array<{ text: string; source?: string; markups: string[] }> {
  const results: Array<{ text: string; source?: string; markups: string[] }> = [];
  const seen = new Set<string>();

  for (const node of nodes) {
    for (const info of node.Information ?? []) {
      const source =
        info.ReferenceNumber !== undefined ? refMap.get(info.ReferenceNumber) : undefined;
      const val = info.Value;
      if (!val) continue;

      if (val.StringWithMarkup && val.StringWithMarkup.length > 0) {
        for (const swm of val.StringWithMarkup) {
          const str = swm.String?.trim();
          if (str && !seen.has(str)) {
            seen.add(str);
            const markups = (swm.Markup ?? [])
              .map((m) => m.Extra?.trim())
              .filter((m): m is string => Boolean(m));
            results.push({ text: str, source, markups });
            if (results.length >= maxItems) return results;
          }
        }
      } else if (val.Number && val.Number.length > 0) {
        const str = `${val.Number.join(', ')}${val.Unit ? ' ' + val.Unit : ''}`;
        if (!seen.has(str)) {
          seen.add(str);
          results.push({ text: str, source, markups: [] });
          if (results.length >= maxItems) return results;
        }
      }
    }
  }

  return results;
}

function pickBestPhysicalProperty(
  root: PugViewNode | undefined,
  refMap: Map<number, string>,
  heading: string,
): PropertyValue | null {
  const sections = findSections(root, heading);
  const items = extractInformationStrings(sections, refMap, 8);
  if (items.length === 0) return null;
  const cleanItems = items.filter(
    (it) => !/^(less|greater|more) than\b/i.test(it.text),
  );
  const pool = cleanItems.length > 0 ? cleanItems : items;
  const preferred =
    pool.find((it) => /°C|g\/cm|g\/mL|mg\/mL/i.test(it.text) && it.text.length < 120) ??
    pool.find((it) => /\d/.test(it.text) && it.text.length < 120) ??
    pool[0];
  return {
    value: preferred.text,
    source: preferred.source,
  };
}

function extractCasNumber(
  root: PugViewNode | undefined,
  refMap: Map<number, string>,
  synonyms: string[],
): string | null {
  const casSections = findSections(root, 'CAS');
  const casItems = extractInformationStrings(casSections, refMap, 5);
  for (const item of casItems) {
    if (/^\d{2,7}-\d{2}-\d$/.test(item.text)) {
      return item.text;
    }
  }
  const casRegex = /^\d{2,7}-\d{2}-\d$/;
  for (const syn of synonyms) {
    const trimmed = syn.trim();
    if (casRegex.test(trimmed)) {
      return trimmed;
    }
  }
  return null;
}

function extractSafetyData(
  root: PugViewNode | undefined,
  refMap: Map<number, string>,
) {
  const ghsSections = findSections(root, 'GHS Classification');
  const signalWordItems = ghsSections
    .flatMap((s) => s.Information ?? [])
    .filter((i) => i.Name?.toLowerCase().includes('signal'));
  let signalWord: string | null = null;
  for (const item of signalWordItems) {
    const str = item.Value?.StringWithMarkup?.[0]?.String?.trim();
    if (str) {
      signalWord = str;
      break;
    }
  }

  const pictogramSet = new Set<string>();
  const pictogramItems = ghsSections
    .flatMap((s) => s.Information ?? [])
    .filter((i) => i.Name?.toLowerCase().includes('pictogram'));
  for (const item of pictogramItems) {
    for (const swm of item.Value?.StringWithMarkup ?? []) {
      for (const m of swm.Markup ?? []) {
        if (m.Extra) pictogramSet.add(m.Extra.trim());
      }
    }
  }

  const hazardStatements: string[] = [];
  const hazardSet = new Set<string>();
  const hazardItems = ghsSections
    .flatMap((s) => s.Information ?? [])
    .filter((i) => i.Name?.toLowerCase().includes('hazard statement'));
  for (const item of hazardItems) {
    for (const swm of item.Value?.StringWithMarkup ?? []) {
      const s = swm.String?.trim();
      if (s && !hazardSet.has(s) && hazardStatements.length < 10) {
        hazardSet.add(s);
        hazardStatements.push(s);
      }
    }
  }

  const precautionaryNotes: string[] = [];
  const precItems = ghsSections
    .flatMap((s) => s.Information ?? [])
    .filter((i) => i.Name?.toLowerCase().includes('precautionary'));
  for (const item of precItems) {
    for (const swm of item.Value?.StringWithMarkup ?? []) {
      const s = swm.String?.trim();
      if (s && !precautionaryNotes.includes(s) && precautionaryNotes.length < 5) {
        precautionaryNotes.push(s);
      }
    }
  }

  const toxSections = [
    ...findSections(root, 'Toxicity Summary'),
    ...findSections(root, 'Toxicity'),
  ];
  const toxItems = extractInformationStrings(toxSections, refMap, 2);
  const toxicitySummary = toxItems[0]?.text ?? null;

  const isHazardous =
    Boolean(signalWord && signalWord.toLowerCase() !== 'none') ||
    hazardStatements.length > 0 ||
    pictogramSet.size > 0;

  return {
    signalWord,
    ghsPictograms: Array.from(pictogramSet),
    hazardStatements,
    precautionaryNotes,
    toxicitySummary,
    isHazardous,
  };
}

function extractApplications(root: PugViewNode | undefined, refMap: Map<number, string>): string[] {
  const useNodes = [
    ...findSections(root, 'Uses'),
    ...findSections(root, 'Use and Manufacturing'),
    ...findSections(root, 'Drug Indication'),
    ...findSections(root, 'Pharmacology'),
    ...findSections(root, 'MeSH Pharmacological Classification'),
  ];
  const raw = extractInformationStrings(useNodes, refMap, 8);
  const clean: string[] = [];
  for (const r of raw) {
    if (r.text.length > 10 && r.text.length < 480) {
      clean.push(r.text);
    }
    if (clean.length >= 6) break;
  }
  return clean;
}

async function fetchFullMoleculeData(
  cid: number,
  originalQuery: string,
  resolvedName: string,
  resolvedByAi: boolean,
): Promise<MoleculeData> {
  const propsList = [
    'IUPACName',
    'MolecularFormula',
    'MolecularWeight',
    'ExactMass',
    'CanonicalSMILES',
    'IsomericSMILES',
    'InChI',
    'InChIKey',
    'XLogP',
    'TPSA',
    'Complexity',
    'Charge',
    'HBondDonorCount',
    'HBondAcceptorCount',
    'RotatableBondCount',
    'HeavyAtomCount',
  ].join(',');

  const [propJson, sdf3DText, sdf2DText, synJson, pvJson] = await Promise.all([
    fetchJsonWithTimeout<{ PropertyTable?: { Properties?: Array<Record<string, unknown>> } }>(
      `${PUBCHEM_BASE}/pug/compound/cid/${cid}/property/${propsList}/JSON`,
      12000,
    ),
    fetchTextWithTimeout(`${PUBCHEM_BASE}/pug/compound/cid/${cid}/SDF?record_type=3d`, 12000),
    fetchTextWithTimeout(`${PUBCHEM_BASE}/pug/compound/cid/${cid}/SDF?record_type=2d`, 12000),
    fetchJsonWithTimeout<{ InformationList?: { Information?: Array<{ Synonym?: string[] }> } }>(
      `${PUBCHEM_BASE}/pug/compound/cid/${cid}/synonyms/JSON`,
      10000,
    ),
    fetchJsonWithTimeout<{
      Record?: {
        RecordTitle?: string;
        Section?: PugViewNode[];
        Reference?: PugViewReference[];
      };
    }>(`${PUBCHEM_BASE}/pug_view/data/compound/${cid}/JSON`, 16000),
  ]);

  const props = propJson?.PropertyTable?.Properties?.[0];
  if (!props) {
    throw new Error(`PubChem properties unavailable for CID ${cid}`);
  }

  const parsed3D = sdf3DText ? parseSdf(sdf3DText) : null;
  const parsed2D = sdf2DText ? parseSdf(sdf2DText) : null;

  const has3D = Boolean(parsed3D && parsed3D.atoms.length > 0);
  const unavailable3DReason = has3D
    ? null
    : 'PubChem does not provide a calculated 3D conformer for this compound (commonly due to ionic crystal lattice bonding, disconnected multi-component salts, or conformer generation limits). A verified 2D structural diagram and chemical data are shown instead.';

  const synonyms =
    synJson?.InformationList?.Information?.[0]?.Synonym?.slice(0, 20) ?? [];

  const recordTitle = pvJson?.Record?.RecordTitle?.trim() || null;
  const pugViewRoot: PugViewNode | undefined = pvJson?.Record?.Section
    ? { Section: pvJson.Record.Section }
    : undefined;
  const refMap = new Map<number, string>();
  for (const ref of pvJson?.Record?.Reference ?? []) {
    if (ref.ReferenceNumber !== undefined && ref.SourceName) {
      refMap.set(ref.ReferenceNumber, ref.SourceName);
    }
  }

  const displayName =
    recordTitle ||
    synonyms[0] ||
    (typeof props.IUPACName === 'string' ? props.IUPACName : resolvedName);

  const primaryParsed = has3D ? parsed3D! : parsed2D;
  const atomsForAnalysis = primaryParsed?.atoms ?? [];
  const bondsForAnalysis = primaryParsed?.bonds ?? [];
  const functionalGroups = detectFunctionalGroups(atomsForAnalysis, bondsForAnalysis);

  const casNumber = extractCasNumber(pugViewRoot, refMap, synonyms);

  const physicalProperties = {
    physicalDescription: pickBestPhysicalProperty(pugViewRoot, refMap, 'Physical Description'),
    meltingPoint: pickBestPhysicalProperty(pugViewRoot, refMap, 'Melting Point'),
    boilingPoint: pickBestPhysicalProperty(pugViewRoot, refMap, 'Boiling Point'),
    density: pickBestPhysicalProperty(pugViewRoot, refMap, 'Density'),
    solubility: pickBestPhysicalProperty(pugViewRoot, refMap, 'Solubility'),
    vaporPressure: pickBestPhysicalProperty(pugViewRoot, refMap, 'Vapor Pressure'),
    flashPoint: pickBestPhysicalProperty(pugViewRoot, refMap, 'Flash Point'),
    pka: pickBestPhysicalProperty(pugViewRoot, refMap, 'Dissociation Constants'),
  };

  const safety = extractSafetyData(pugViewRoot, refMap);
  const applications = extractApplications(pugViewRoot, refMap);

  const descSections = [
    ...findSections(pugViewRoot, 'Record Description'),
    ...findSections(pugViewRoot, 'ChEBI Description'),
    ...findSections(pugViewRoot, 'MeSH Pharmacological Classification'),
  ];
  const descExcerpt = extractInformationStrings(descSections, refMap, 1)[0]?.text ?? null;

  const smilesVal =
    (typeof props.CanonicalSMILES === 'string' && props.CanonicalSMILES) ||
    (typeof props.ConnectivitySMILES === 'string' && props.ConnectivitySMILES) ||
    (typeof props.IsomericSMILES === 'string' && props.IsomericSMILES) ||
    null;

  return {
    cid,
    query: originalQuery,
    resolvedByAi,
    resolvedName,
    name: displayName,
    iupacName: typeof props.IUPACName === 'string' ? props.IUPACName : null,
    molecularFormula: typeof props.MolecularFormula === 'string' ? props.MolecularFormula : null,
    molecularWeight:
      props.MolecularWeight !== undefined ? String(props.MolecularWeight) : null,
    exactMass: props.ExactMass !== undefined ? String(props.ExactMass) : null,
    smiles: smilesVal,
    isomericSmiles:
      typeof props.IsomericSMILES === 'string' ? props.IsomericSMILES : smilesVal,
    inchi: typeof props.InChI === 'string' ? props.InChI : null,
    inchiKey: typeof props.InChIKey === 'string' ? props.InChIKey : null,
    casNumber,
    synonyms: synonyms.slice(0, 8),
    atomCount: atomsForAnalysis.length,
    bondCount: bondsForAnalysis.length,
    heavyAtomCount:
      typeof props.HeavyAtomCount === 'number' ? props.HeavyAtomCount : null,
    charge: typeof props.Charge === 'number' ? props.Charge : null,
    has3D,
    unavailable3DReason,
    atoms3D: parsed3D?.atoms ?? [],
    bonds3D: parsed3D?.bonds ?? [],
    atoms2D: parsed2D?.atoms ?? [],
    bonds2D: parsed2D?.bonds ?? [],
    sdf3D: sdf3DText,
    sdf2D: sdf2DText,
    molContent: parsed3D?.molContent ?? parsed2D?.molContent ?? null,
    functionalGroups,
    chemicalProperties: {
      xLogP: props.XLogP !== undefined ? String(props.XLogP) : null,
      tpsa: props.TPSA !== undefined ? String(props.TPSA) : null,
      complexity: props.Complexity !== undefined ? String(props.Complexity) : null,
      hBondDonorCount:
        typeof props.HBondDonorCount === 'number' ? props.HBondDonorCount : null,
      hBondAcceptorCount:
        typeof props.HBondAcceptorCount === 'number' ? props.HBondAcceptorCount : null,
      rotatableBondCount:
        typeof props.RotatableBondCount === 'number' ? props.RotatableBondCount : null,
      formalCharge: typeof props.Charge === 'number' ? props.Charge : null,
    },
    physicalProperties,
    overviewSummary: descExcerpt,
    applications,
    safety,
    pubchemUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
  };
}

function looksLikeFormula(input: string): boolean {
  const cleaned = input.trim();
  return (
    /^[A-Z][a-z]?\d*([A-Z][a-z]?\d*)+$/.test(cleaned) ||
    /^H2O$|^CO2$|^NH3$|^CH4$/i.test(cleaned)
  );
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/molecule/search', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery) {
      res.status(400).json({ error: 'Please enter a molecule name or formula.' });
      return;
    }
    if (rawQuery.length > 140) {
      res.status(400).json({ error: 'Search query is too long.' });
      return;
    }

    const cacheKey = rawQuery.toLowerCase();
    const cached = moleculeCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      let cid: number | null = null;
      let resolvedName = rawQuery;
      let resolvedByAi = false;

      // Step 1: Canonical formula map for instant, unambiguous formula lookup (e.g. H2O -> Water)
      const formulaKey = rawQuery.replace(/\s+/g, '').toUpperCase();
      if (COMMON_FORMULA_MAP[formulaKey]) {
        resolvedName = COMMON_FORMULA_MAP[formulaKey];
        cid = await lookupCidByName(resolvedName);
      }

      // Step 2: Direct PubChem name lookup
      if (!cid && !looksLikeFormula(rawQuery)) {
        cid = await lookupCidByName(rawQuery);
      }

      // Step 3: PubChem formula lookup if it looks like a formula
      if (!cid && looksLikeFormula(rawQuery)) {
        cid = await lookupCidByFormula(rawQuery);
      }

      // Step 4: Gemini AI resolution for typos, brand names, colloquial names, or ambiguous queries
      if (!cid) {
        const aiResult = await resolveQueryWithGemini(rawQuery);
        if (aiResult.isChemical && aiResult.canonicalName) {
          cid = await lookupCidByName(aiResult.canonicalName);
          if (cid) {
            resolvedName = aiResult.canonicalName;
            resolvedByAi = aiResult.canonicalName.toLowerCase() !== rawQuery.toLowerCase();
          }
        }
      }

      if (!cid) {
        res.status(404).json({
          error: `No verified chemical compound found for "${rawQuery}" in PubChem.`,
          suggestion:
            'Check the spelling or try a common chemical name such as Water, Caffeine, Aspirin, Glucose, Ethanol, or Benzene.',
        });
        return;
      }

      const data = await fetchFullMoleculeData(cid, rawQuery, resolvedName, resolvedByAi);
      setCache(cacheKey, data);
      res.json(data);
    } catch (err) {
      console.error('Molecule search error:', err);
      res.status(502).json({
        error: 'Unable to retrieve molecular data from PubChem right now. Please try again.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`3D Molecular Structure Generator running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
