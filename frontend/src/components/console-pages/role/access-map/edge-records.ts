type RolesAccessMapEdgeTone =
  | "default"
  | "direct"
  | "member"
  | "owner"
  | "public";

interface RolesAccessMapEdge {
  id: string;
  privileges: string[];
  source: string;
  target: string;
  tone: RolesAccessMapEdgeTone;
}

const mergeEdge = (input: {
  edgesById: Map<string, RolesAccessMapEdge>;
  privilege: string;
  source: string;
  target: string;
  tone: RolesAccessMapEdgeTone;
}) => {
  const id = `${input.source}->${input.target}:${input.tone}`;
  const existing = input.edgesById.get(id);

  if (existing) {
    if (!existing.privileges.includes(input.privilege)) {
      existing.privileges.push(input.privilege);
    }

    return;
  }

  input.edgesById.set(id, {
    id,
    privileges: [input.privilege],
    source: input.source,
    target: input.target,
    tone: input.tone,
  });
};

export type { RolesAccessMapEdge, RolesAccessMapEdgeTone };

export { mergeEdge };
