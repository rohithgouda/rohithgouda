import { jsPDF } from 'jspdf';
import type { MoleculeData } from '../types/molecule.ts';

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'molecule'
  );
}

export function downloadTextFile(content: string, filename: string, mimeType = 'text/plain') {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSdfFile(molecule: MoleculeData) {
  const sdf = molecule.sdf3D || molecule.sdf2D;
  if (!sdf) return;
  const suffix = molecule.has3D ? '3d' : '2d';
  downloadTextFile(sdf, `${slugify(molecule.name)}-${suffix}.sdf`, 'chemical/x-mdl-sdfile');
}

export function downloadMolFile(molecule: MoleculeData) {
  if (!molecule.molContent) return;
  downloadTextFile(
    molecule.molContent,
    `${slugify(molecule.name)}.mol`,
    'chemical/x-mdl-molfile',
  );
}

export function downloadMolecularPdfReport(
  molecule: MoleculeData,
  snapshotDataUrl: string | null,
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const addSectionHeading = (title: string) => {
    ensureSpace(34);
    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(3, 105, 161); // sky-700
    doc.text(title, margin, y);
    y += 6;
    doc.setDrawColor(186, 230, 253); // sky-200
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;
  };

  const addKeyValue = (label: string, value: string | null | undefined) => {
    const display = value && value.trim() ? value.trim() : 'Unavailable in PubChem';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const labelText = `${label}: `;
    const labelWidth = doc.getTextWidth(labelText);
    const lines = doc.splitTextToSize(display, maxWidth - labelWidth);
    ensureSpace(lines.length * 13 + 4);
    doc.text(labelText, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(lines, margin + labelWidth, y);
    y += lines.length * 13 + 4;
  };

  // Header Banner
  doc.setFillColor(240, 249, 255); // sky-50
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(molecule.name, margin, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const subParts = [
    molecule.molecularFormula ? `Formula: ${molecule.molecularFormula}` : null,
    molecule.molecularWeight ? `MW: ${molecule.molecularWeight} g/mol` : null,
    `PubChem CID: ${molecule.cid}`,
  ].filter(Boolean);
  doc.text(subParts.join('   |   '), margin, 62);
  y = 112;

  // 3D Snapshot Image if available
  if (snapshotDataUrl) {
    try {
      const imgW = 280;
      const imgH = 180;
      ensureSpace(imgH + 20);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, imgW, imgH);
      doc.addImage(snapshotDataUrl, 'PNG', margin + 1, y + 1, imgW - 2, imgH - 2);

      // Place quick structural stats next to image
      const sideX = margin + imgW + 20;
      let sy = y + 18;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text('Structural Summary', sideX, sy);
      sy += 18;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const stats = [
        `Atoms: ${molecule.atomCount}`,
        `Bonds: ${molecule.bondCount}`,
        `Heavy Atoms: ${molecule.heavyAtomCount ?? 'Unavailable'}`,
        `CAS Number: ${molecule.casNumber ?? 'Unavailable'}`,
        `3D Coordinates: ${molecule.has3D ? 'Verified PubChem 3D' : 'Unavailable (2D only)'}`,
      ];
      for (const s of stats) {
        doc.text(s, sideX, sy);
        sy += 16;
      }
      y += imgH + 18;
    } catch {
      // Skip image embedding if canvas capture fails
    }
  }

  // Overview
  if (molecule.overviewSummary) {
    addSectionHeading('Overview');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(molecule.overviewSummary, maxWidth);
    ensureSpace(lines.length * 13 + 8);
    doc.text(lines, margin, y);
    y += lines.length * 13 + 8;
  }

  // Identifiers
  addSectionHeading('Molecular Identifiers');
  addKeyValue('IUPAC Name', molecule.iupacName);
  addKeyValue('Molecular Formula', molecule.molecularFormula);
  addKeyValue('Molecular Weight', molecule.molecularWeight ? `${molecule.molecularWeight} g/mol` : null);
  addKeyValue('CAS Number', molecule.casNumber);
  addKeyValue('SMILES', molecule.smiles);
  addKeyValue('InChI', molecule.inchi);
  addKeyValue('InChIKey', molecule.inchiKey);

  // Chemical Properties
  addSectionHeading('Chemical Properties');
  addKeyValue('Atom Count', String(molecule.atomCount));
  addKeyValue('Bond Count', String(molecule.bondCount));
  addKeyValue('XLogP3', molecule.chemicalProperties.xLogP);
  addKeyValue('TPSA', molecule.chemicalProperties.tpsa ? `${molecule.chemicalProperties.tpsa} A^2` : null);
  addKeyValue('Complexity', molecule.chemicalProperties.complexity);
  addKeyValue(
    'H-Bond Donors / Acceptors',
    `${molecule.chemicalProperties.hBondDonorCount ?? 'N/A'} / ${molecule.chemicalProperties.hBondAcceptorCount ?? 'N/A'}`,
  );
  addKeyValue(
    'Rotatable Bonds',
    molecule.chemicalProperties.rotatableBondCount !== null
      ? String(molecule.chemicalProperties.rotatableBondCount)
      : null,
  );

  // Physical Properties
  addSectionHeading('Physical Properties');
  addKeyValue('Physical Description', molecule.physicalProperties.physicalDescription?.value);
  addKeyValue('Melting Point', molecule.physicalProperties.meltingPoint?.value);
  addKeyValue('Boiling Point', molecule.physicalProperties.boilingPoint?.value);
  addKeyValue('Density', molecule.physicalProperties.density?.value);
  addKeyValue('Solubility', molecule.physicalProperties.solubility?.value);
  addKeyValue('Vapor Pressure', molecule.physicalProperties.vaporPressure?.value);
  addKeyValue('Flash Point', molecule.physicalProperties.flashPoint?.value);

  // Functional Groups
  addSectionHeading('Functional Groups');
  if (molecule.functionalGroups.length === 0) {
    addKeyValue('Detected Groups', 'No distinct organic functional groups detected');
  } else {
    for (const fg of molecule.functionalGroups) {
      addKeyValue(`${fg.name} (${fg.pattern}) x${fg.count}`, fg.description);
    }
  }

  // Applications
  addSectionHeading('Common Applications & Uses');
  if (molecule.applications.length === 0) {
    addKeyValue('Applications', 'Unavailable in PubChem');
  } else {
    for (const app of molecule.applications) {
      const lines = doc.splitTextToSize(`• ${app}`, maxWidth);
      ensureSpace(lines.length * 13 + 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(lines, margin, y);
      y += lines.length * 13 + 4;
    }
  }

  // Safety Information
  addSectionHeading('Safety Information & Hazards');
  addKeyValue('GHS Signal Word', molecule.safety.signalWord);
  addKeyValue(
    'Hazard Pictograms',
    molecule.safety.ghsPictograms.length > 0 ? molecule.safety.ghsPictograms.join(', ') : null,
  );
  if (molecule.safety.hazardStatements.length > 0) {
    for (const hs of molecule.safety.hazardStatements) {
      const lines = doc.splitTextToSize(`• ${hs}`, maxWidth);
      ensureSpace(lines.length * 13 + 3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(lines, margin, y);
      y += lines.length * 13 + 3;
    }
  } else {
    addKeyValue('GHS Hazard Statements', 'No GHS hazard statements listed in PubChem');
  }
  if (molecule.safety.toxicitySummary) {
    addKeyValue('Toxicity Summary', molecule.safety.toxicitySummary);
  }

  // Footer
  ensureSpace(24);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Verified source: ${molecule.pubchemUrl}`, margin, pageHeight - 24);

  doc.save(`${slugify(molecule.name)}-molecular-report.pdf`);
}
