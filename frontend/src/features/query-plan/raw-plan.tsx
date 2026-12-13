function formatRawPlan(rawPlan: string) {
  try {
    return JSON.stringify(JSON.parse(rawPlan), null, 2);
  } catch {
    return rawPlan;
  }
}

function RawPlan({ rawPlan }: { rawPlan: string }) {
  return (
    <pre className="px-4 py-3 font-mono text-xs leading-relaxed">
      {formatRawPlan(rawPlan)}
    </pre>
  );
}

export { RawPlan };
