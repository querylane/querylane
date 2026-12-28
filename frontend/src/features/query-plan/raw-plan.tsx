const formatRawPlan = (rawPlan: string) => {
  try {
    return JSON.stringify(JSON.parse(rawPlan), null, 2);
  } catch {
    return rawPlan;
  }
};

const RawPlan = ({ rawPlan }: { rawPlan: string }) => (
  <pre className="px-4 py-3 font-mono text-xs leading-relaxed">
    {formatRawPlan(rawPlan)}
  </pre>
);

export { RawPlan };
