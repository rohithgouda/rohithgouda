interface FormulaDisplayProps {
  formula: string | null;
  className?: string;
}

export function FormulaDisplay({ formula, className = '' }: FormulaDisplayProps) {
  if (!formula) {
    return <span className={`text-slate-400 ${className}`}>Unavailable</span>;
  }

  // Split digits after element symbols or closing parens for clean subscripts
  const parts = formula.split(/(\d+)/);
  return (
    <span className={`font-mono tracking-tight ${className}`}>
      {parts.map((part, idx) => {
        if (/^\d+$/.test(part) && idx > 0) {
          return (
            <sub key={idx} className="text-[0.72em] leading-none">
              {part}
            </sub>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </span>
  );
}
