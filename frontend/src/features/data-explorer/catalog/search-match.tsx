"use client";

export const matchesQuery = (name: string, query: string) => {
  if (!query) {
    return true;
  }

  return name.toLowerCase().includes(query.toLowerCase());
};

export const highlightMatch = (text: string, query: string) => {
  if (!query) {
    return text;
  }

  const idx = text.toLowerCase().indexOf(query.toLowerCase());

  if (idx === -1) {
    return text;
  }

  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-warning-200/40 px-0.5 text-foreground">
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
};
