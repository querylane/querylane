import { useReducer } from "react";

const useMountResource = <T extends object>(create: () => T) => {
  const [resource] = useReducer(create, null, create);

  return resource;
};

export { useMountResource };
