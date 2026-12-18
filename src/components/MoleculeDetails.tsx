import { useState } from 'react';
import {
  AlertTriangle,
  Atom,
  Beaker,
  Check,
  Copy,
  ExternalLink,
  FileCode2,
  FlaskConical,
  Layers,
  ShieldCheck,
  Thermometer,
} from 'lucide-react';
import { getElementInfo } from '../lib/cpkColors.ts';
import type { MoleculeData, PropertyValue } from '../types/molecule.ts';
import { FormulaDisplay } from './FormulaDisplay.tsx';
import { Structure2DSvg } from './Structure2DSvg.tsx';

interface MoleculeDetailsProps {
  molecule: MoleculeData;
}

function UnavailableValue({ label = 'Unavailable in PubChem' }: { label?: string }) {
  return <span className="text-sm text-slate-400 italic">{label}</span>;
}

function CopyableCodeBlock({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {value && (
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-sky-700 bg-white border border-sky-200 hover:bg-sky-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        )}
      </div>
      {value ? (
        <p className="font-mono text-xs text-slate-800 break-all leading-relaxed select-all">
          {value}
        </p>
      ) : (
        <UnavailableValue />
      )}
    </div>
  );
}

function PhysicalPropertyRow({
  label,
  prop,
}: {
  label: string;
  prop: PropertyValue | null;
}) {
  return (
    <div className="py-3.5 border-b border-slate-100 last:border-b-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-6">
      <dt className="text-sm font-medium text-slate-600 shrink-0 sm:w-44">{label}</dt>
      <dd className="text-sm text-slate-900 sm:text-right">
        {prop ? (
          <div>
            <span className="font-mono tabular-nums text-slate-900">{prop.value}</span>
            {prop.source && (
              <span className="block text-[11px] text-slate-400 mt-0.5">
                Source: {prop.source}
              </span>
            )}
          </div>
        ) : (
          <UnavailableValue />
        )}
      </dd>
    </div>
  );
}

export function MoleculeDetails({ molecule }: MoleculeDetailsProps) {
  // Compute element composition from verified atoms
  const atomsForLegend = molecule.atoms3D.length > 0 ? molecule.atoms3D : molecule.atoms2D;
  const elementCounts = new Map<string, number>();
  for (const a of atomsForLegend) {
    elementCounts.set(a.element, (elementCounts.get(a.element) ?? 0) + 1);
  }
  const elements = Array.from(elementCounts.entries()).map(([symbol, count]) => ({
    ...getElementInfo(symbol),
    count,
  }));

  return (
    <div className="space-y-8">
      {/* 1. Overview Section */}
      <section
        id="section-overview"
        className="scroll-mt-24 rounded-xl border border-sky-200/80 bg-white p-6 md:p-8"
      >
        <div className="flex flex-col lg:flex-row lg:items-start gap-8">
          <div className="flex-1 space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>PubChem CID {molecule.cid}</span>
                {molecule.casNumber && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">CAS {molecule.casNumber}</span>
                  </>
                )}
                {molecule.resolvedByAi && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-sky-700 font-medium">
                      Matched from &ldquo;{molecule.query}&rdquo;
                    </span>
                  </>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-4">
                <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                  {molecule.name}
                </h2>
                <a
                  href={molecule.pubchemUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-800 hover:underline whitespace-nowrap shrink-0"
                >
                  PubChem Record
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {molecule.overviewSummary ? (
              <p className="text-[15px] leading-relaxed text-slate-600 max-w-3xl">
                {molecule.overviewSummary}
              </p>
            ) : (
              <p className="text-sm text-slate-500 italic">
                Verified structural and physicochemical records retrieved from PubChem.
              </p>
            )}

            {/* Key Identifiers Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Molecular Formula</div>
                <div className="mt-1 text-lg font-semibold text-slate-900">
                  <FormulaDisplay formula={molecule.molecularFormula} />
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Molecular Weight</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                  {molecule.molecularWeight ? (
                    <>
                      {molecule.molecularWeight}
                      <span className="text-xs font-normal text-slate-400 ml-1">g/mol</span>
                    </>
                  ) : (
                    <UnavailableValue label="N/A" />
                  )}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Atoms / Bonds</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                  {molecule.atomCount}
                  <span className="text-slate-400 font-normal mx-1">/</span>
                  {molecule.bondCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">CAS Registry</div>
                <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                  {molecule.casNumber ?? <UnavailableValue label="Unavailable" />}
                </div>
              </div>
            </div>

            {/* IUPAC & Synonyms */}
            <div className="space-y-3 pt-2">
              <div>
                <div className="text-xs font-medium text-slate-500">IUPAC Name</div>
                <div className="mt-0.5 text-sm font-mono text-slate-800 break-words">
                  {molecule.iupacName ?? <UnavailableValue />}
                </div>
              </div>
              {molecule.synonyms.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-slate-500">Common Synonyms</div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                    {molecule.synonyms.slice(0, 6).map((syn, idx) => (
                      <span key={syn} className="inline-flex items-center gap-2">
                        {idx > 0 && (
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <span>{syn}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* CPK Element Breakdown */}
            {elements.length > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-medium text-slate-500 mb-2">
                  CPK Element Composition
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-700">
                  {elements.map((el) => (
                    <div key={el.symbol} className="inline-flex items-center gap-2">
                      <span
                        className="inline-block w-3 h-3 rounded-full border border-slate-300 shrink-0"
                        style={{ backgroundColor: el.cpkColor }}
                      />
                      <span className="font-medium text-slate-900">{el.name}</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {el.symbol} ({el.count})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2D Chemical Structure Card */}
          <div className="w-full lg:w-80 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                2D Chemical Structure
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                PubChem 2D Conformer
              </span>
            </div>
            <Structure2DSvg
              atoms={molecule.atoms2D}
              bonds={molecule.bonds2D}
              name={molecule.name}
            />
          </div>
        </div>

        {/* Standard Machine-Readable Identifiers */}
        <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
          <CopyableCodeBlock label="SMILES Notation" value={molecule.smiles} />
          <CopyableCodeBlock label="InChI Notation" value={molecule.inchi} />
        </div>
      </section>

      {/* 2. Chemical & Physical Properties Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Chemical Properties */}
        <section
          id="section-chemical"
          className="scroll-mt-24 rounded-xl border border-sky-200/80 bg-white p-6 flex flex-col"
        >
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <Atom className="h-5 w-5 text-sky-600 shrink-0" />
            <h3 className="text-lg font-semibold text-slate-900">
              Chemical Properties
            </h3>
          </div>

          <dl className="mt-2 divide-y divide-slate-100 flex-1">
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">Number of Atoms</dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.atomCount}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">Number of Bonds</dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.bondCount}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">Heavy Atom Count</dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.heavyAtomCount ?? <UnavailableValue />}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">Exact Mass</dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.exactMass ? `${molecule.exactMass} Da` : <UnavailableValue />}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">XLogP3 (Lipophilicity)</dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.chemicalProperties.xLogP ?? <UnavailableValue />}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">
                Topological Polar Surface Area (TPSA)
              </dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.chemicalProperties.tpsa ? (
                  `${molecule.chemicalProperties.tpsa} Å²`
                ) : (
                  <UnavailableValue />
                )}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">
                H-Bond Donors / Acceptors
              </dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.chemicalProperties.hBondDonorCount ?? 'N/A'} /{' '}
                {molecule.chemicalProperties.hBondAcceptorCount ?? 'N/A'}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">Rotatable Bonds</dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.chemicalProperties.rotatableBondCount ?? <UnavailableValue />}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">Formal Charge</dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.chemicalProperties.formalCharge !== null
                  ? molecule.chemicalProperties.formalCharge
                  : <UnavailableValue />}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-sm font-medium text-slate-600">Molecular Complexity</dt>
              <dd className="text-sm font-mono tabular-nums text-slate-900">
                {molecule.chemicalProperties.complexity ?? <UnavailableValue />}
              </dd>
            </div>
          </dl>
        </section>

        {/* Physical Properties */}
        <section
          id="section-physical"
          className="scroll-mt-24 rounded-xl border border-sky-200/80 bg-white p-6 flex flex-col"
        >
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <Thermometer className="h-5 w-5 text-sky-600 shrink-0" />
            <h3 className="text-lg font-semibold text-slate-900">
              Physical Properties
            </h3>
          </div>

          <dl className="mt-1 flex-1">
            <PhysicalPropertyRow
              label="Physical State / Appearance"
              prop={molecule.physicalProperties.physicalDescription}
            />
            <PhysicalPropertyRow
              label="Melting Point"
              prop={molecule.physicalProperties.meltingPoint}
            />
            <PhysicalPropertyRow
              label="Boiling Point"
              prop={molecule.physicalProperties.boilingPoint}
            />
            <PhysicalPropertyRow
              label="Density"
              prop={molecule.physicalProperties.density}
            />
            <PhysicalPropertyRow
              label="Solubility"
              prop={molecule.physicalProperties.solubility}
            />
            <PhysicalPropertyRow
              label="Vapor Pressure"
              prop={molecule.physicalProperties.vaporPressure}
            />
            <PhysicalPropertyRow
              label="Flash Point"
              prop={molecule.physicalProperties.flashPoint}
            />
            <PhysicalPropertyRow
              label="Dissociation Constant (pKa)"
              prop={molecule.physicalProperties.pka}
            />
          </dl>
        </section>
      </div>

      {/* 3. Functional Groups Section */}
      <section
        id="section-functional-groups"
        className="scroll-mt-24 rounded-xl border border-sky-200/80 bg-white p-6"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-sky-600 shrink-0" />
            <h3 className="text-lg font-semibold text-slate-900">
              Functional Groups
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {molecule.functionalGroups.length} detected
          </span>
        </div>

        {molecule.functionalGroups.length > 0 ? (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {molecule.functionalGroups.map((fg) => (
              <div
                key={fg.name}
                className="rounded-lg border border-slate-200 bg-sky-50/40 p-4"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">{fg.name}</h4>
                  <span className="text-xs font-mono tabular-nums text-sky-700 shrink-0">
                    {fg.pattern} · ×{fg.count}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {fg.description}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            <FileCode2 className="h-4 w-4 text-slate-400 shrink-0" />
            <span>
              No characteristic organic functional groups detected in this structure (for
              example, simple inorganic, elemental, or saturated hydrocarbon skeleton).
            </span>
          </div>
        )}
      </section>

      {/* 4. Applications & Safety Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Applications */}
        <section
          id="section-applications"
          className="scroll-mt-24 rounded-xl border border-sky-200/80 bg-white p-6 flex flex-col"
        >
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <Beaker className="h-5 w-5 text-sky-600 shrink-0" />
            <h3 className="text-lg font-semibold text-slate-900">
              Common Applications &amp; Uses
            </h3>
          </div>

          {molecule.applications.length > 0 ? (
            <ul className="mt-4 space-y-3 flex-1">
              {molecule.applications.map((app, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                  <span className="mt-2 h-1.5 w-1.5 rounded-full bg-sky-500 shrink-0" />
                  <span>{app}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
              <FlaskConical className="h-4 w-4 text-slate-400 shrink-0" />
              <span>Verified application summaries unavailable in PubChem for this record.</span>
            </div>
          )}
        </section>

        {/* Safety Information */}
        <section
          id="section-safety"
          className="scroll-mt-24 rounded-xl border border-sky-200/80 bg-white p-6 flex flex-col"
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              {molecule.safety.isHazardous ? (
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              ) : (
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
              )}
              <h3 className="text-lg font-semibold text-slate-900">
                Safety Information &amp; Hazards
              </h3>
            </div>
            {molecule.safety.signalWord && (
              <span
                className={`text-xs font-semibold uppercase tracking-wide ${
                  molecule.safety.signalWord.toLowerCase() === 'danger'
                    ? 'text-rose-700'
                    : molecule.safety.signalWord.toLowerCase() === 'warning'
                      ? 'text-amber-700'
                      : 'text-slate-600'
                }`}
              >
                GHS Signal: {molecule.safety.signalWord}
              </span>
            )}
          </div>

          <div className="mt-4 space-y-4 flex-1">
            {molecule.safety.ghsPictograms.length > 0 && (
              <div>
                <div className="text-xs font-medium text-slate-500">
                  GHS Hazard Classifications
                </div>
                <div className="mt-1 text-sm font-medium text-slate-800">
                  {molecule.safety.ghsPictograms.join(' · ')}
                </div>
              </div>
            )}

            {molecule.safety.hazardStatements.length > 0 ? (
              <div>
                <div className="text-xs font-medium text-slate-500 mb-2">
                  GHS Hazard Statements
                </div>
                <ul className="space-y-2">
                  {molecule.safety.hazardStatements.map((stmt, i) => (
                    <li
                      key={i}
                      className="text-sm text-slate-700 leading-relaxed flex items-start gap-2.5"
                    >
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                      <span>{stmt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                No GHS hazard statements reported for this compound in PubChem. Always
                follow standard laboratory safety practices.
              </div>
            )}

            {molecule.safety.toxicitySummary && (
              <div className="pt-3 border-t border-slate-100">
                <div className="text-xs font-medium text-slate-500 mb-1">
                  Toxicity Summary
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {molecule.safety.toxicitySummary}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
