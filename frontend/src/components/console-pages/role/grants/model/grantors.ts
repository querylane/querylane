import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";

const grantorSummary = (grantors: string[]) => {
  if (grantors.length === 0) {
    return null;
  }

  if (grantors.length === 1) {
    return { text: grantors[0] ?? "", title: undefined } satisfies {
      text: string;
      title: string | undefined;
    } | null;
  }

  return {
    text: `${grantors.length} roles`,
    title: grantors.join(", "),
  } satisfies { text: string; title: string | undefined } | null;
};

const dominantGrantor = (objects: GrantedObject[]) => {
  const counts = new Map<string, number>();

  for (const object of objects) {
    for (const grantor of object.grantors) {
      counts.set(grantor, (counts.get(grantor) ?? 0) + 1);
    }
  }

  if (counts.size === 0) {
    return null;
  }

  const sorted = [...counts.entries()].toSorted((a, b) => b[1] - a[1]);
  const top = sorted[0]?.[0] ?? "";

  return sorted.length > 1 ? `${top} +${sorted.length - 1}` : top;
};

export { dominantGrantor, grantorSummary };
