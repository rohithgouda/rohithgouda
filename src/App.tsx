import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileDown,
  FileText,
  Image as ImageIcon,
  Loader2,
  Search,
} from 'lucide-react';
import { MoleculeDetails } from './components/MoleculeDetails.tsx';
import {
  MoleculeViewer3D,
  type MoleculeViewer3DHandle,
} from './components/MoleculeViewer3D.tsx';
import {
  downloadMolFile,
  downloadMolecularPdfReport,
  downloadSdfFile,
} from './lib/exportUtils.ts';
import type {
  MoleculeData,
  SearchErrorResponse,
  VisualizationMode,
} from './types/molecule.ts';

const SAMPLE_MOLECULES = [
  'Caffeine',
  'Water',
  'Glucose',
  'Aspirin',
  'Ethanol',
  'Benzene',
];

export default function App() {
  const [query, setQuery] = useState('Caffeine');
  const [molecule, setMolecule] = useState<MoleculeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<SearchErrorResponse | null>(null);
  const [mode, setMode] = useState<VisualizationMode>('ball-and-stick');
  const [copiedSmiles, setCopiedSmiles] = useState(false);

  const viewerRef = useRef<MoleculeViewer3DHandle | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const searchMolecule = useCallback(async (searchTerm: string) => {
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      setError({ error: 'Please enter a molecule name or chemical formula.' });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/molecule/search?q=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal },
      );
      const payload = (await res.json()) as MoleculeData & SearchErrorResponse;

      if (!res.ok) {
        setError({
          error: payload.error || `Could not find "${trimmed}".`,
          suggestion: payload.suggestion,
        });
        setLoading(false);
        return;
      }

      setMolecule(payload);
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError({
        error: 'Network error while retrieving molecular data. Please try again.',
      });
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    searchMolecule('Caffeine');
    return () => abortRef.current?.abort();
  }, [searchMolecule]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    searchMolecule(query);
  };

  const handleSelectSample = (name: string) => {
    setQuery(name);
    searchMolecule(name);
  };

  const handleCopySmiles = async () => {
    if (!molecule?.smiles) return;
    try {
      await navigator.clipboard.writeText(molecule.smiles);
      setCopiedSmiles(true);
      setTimeout(() => setCopiedSmiles(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleExportPdf = () => {
    if (!molecule) return;
    const snapshot = molecule.has3D ? viewerRef.current?.captureDataUrl() ?? null : null;
    downloadMolecularPdfReport(molecule, snapshot);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-sky-200/80 bg-white/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8 h-16">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            3D Molecular Structure Generator
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            aria-label="Molecular sections"
          >
            <a
              href="#section-3d"
              className="hover:text-sky-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              3D Structure
            </a>
            <a
              href="#section-overview"
              className="hover:text-sky-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#section-chemical"
              className="hover:text-sky-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Properties
            </a>
            <a
              href="#section-functional-groups"
              className="hover:text-sky-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Groups
            </a>
            <a
              href="#section-safety"
              className="hover:text-sky-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Safety
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!molecule || loading}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileText className="h-4 w-4" />
              Export PDF
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Search Bar Strip */}
        <section className="border-b border-sky-200/70 bg-gradient-to-b from-sky-50/80 to-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-7">
            <div className="max-w-3xl">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                Explore Verified 3D Molecular Structures &amp; Chemical Data
              </h1>
              <p className="mt-1.5 text-sm sm:text-[15px] text-slate-600">
                Enter any common name, IUPAC name, or molecular formula to retrieve
                PubChem 3D coordinates, physicochemical properties, functional groups,
                and safety records.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-3xl"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter Molecule Name"
                  aria-label="Enter Molecule Name"
                  className="w-full rounded-lg border border-sky-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating…
                  </>
                ) : (
                  'Generate'
                )}
              </button>
            </form>

            {/* Quick Example Compounds */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 mr-1">
                Examples:
              </span>
              {SAMPLE_MOLECULES.map((sample) => {
                const isActive =
                  molecule?.name.toLowerCase() === sample.toLowerCase() ||
                  molecule?.query.toLowerCase() === sample.toLowerCase();
                return (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => handleSelectSample(sample)}
                    disabled={loading}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-sky-100 text-sky-800 border border-sky-300'
                        : 'bg-white text-slate-600 border border-slate-200 hover:border-sky-300 hover:text-sky-700'
                    }`}
                  >
                    {sample}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Main Content Area */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50/70 p-5 flex items-start gap-3.5"
            >
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-rose-900">{error.error}</h2>
                {error.suggestion && (
                  <p className="mt-1 text-sm text-rose-700">{error.suggestion}</p>
                )}
              </div>
            </div>
          )}

          {/* Loading State */}
          {loading && !molecule && (
            <div className="rounded-xl border border-sky-200 bg-white p-14 flex flex-col items-center justify-center text-center">
              <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
              <p className="mt-4 text-sm font-medium text-slate-900">
                Retrieving molecular structure and PubChem records…
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Fetching 3D atomic coordinates, properties, and hazard classifications
              </p>
            </div>
          )}

          {/* Loaded Molecule Workspace */}
          {molecule && (
            <div
              className={`space-y-8 transition-opacity duration-200 ${
                loading ? 'opacity-60 pointer-events-none' : 'opacity-100'
              }`}
            >
              {/* 3D Structure Section */}
              <section id="section-3d" className="scroll-mt-20 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      3D Molecular Structure
                    </h2>
                    <p className="text-xs text-slate-500">
                      Interactive WebGL CPK model · {molecule.atomCount} atoms ·{' '}
                      {molecule.bondCount} bonds
                    </p>
                  </div>

                  {/* Download & Export Toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadSdfFile(molecule)}
                      disabled={!molecule.sdf3D && !molecule.sdf2D}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download SDF
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadMolFile(molecule)}
                      disabled={!molecule.molContent}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Download MOL
                    </button>
                    <button
                      type="button"
                      onClick={() => viewerRef.current?.exportPng()}
                      disabled={!molecule.has3D}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      Export PNG
                    </button>
                    <button
                      type="button"
                      onClick={handleCopySmiles}
                      disabled={!molecule.smiles}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedSmiles ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied SMILES
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy SMILES
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPdf}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      PDF Report
                    </button>
                  </div>
                </div>

                <MoleculeViewer3D
                  ref={viewerRef}
                  moleculeName={molecule.name}
                  formula={molecule.molecularFormula}
                  atoms={molecule.atoms3D}
                  bonds={molecule.bonds3D}
                  has3D={molecule.has3D}
                  unavailable3DReason={molecule.unavailable3DReason}
                  mode={mode}
                  onModeChange={setMode}
                />
              </section>

              {/* Complete Molecular Details Sections */}
              <MoleculeDetails molecule={molecule} />
            </div>
          )}
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 mt-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>3D Molecular Structure Generator</span>
          <span>
            Chemical properties, safety records, and 3D coordinates sourced from
            PubChem (NIH).
          </span>
        </div>
      </footer>
    </div>
  );
}
