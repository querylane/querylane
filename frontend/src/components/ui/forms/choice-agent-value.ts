import { useState } from "react";

interface ChoiceAgentValue {
  multiple: boolean;
  readOnly: boolean;
  value: unknown;
}

interface ChoiceAgentProps {
  defaultValue?: unknown;
  multiple?: boolean | undefined;
  readOnly?: boolean | undefined;
  value?: unknown;
}

const INITIAL_CHOICE_AGENT_VALUE: ChoiceAgentValue = {
  value: null,
  readOnly: false,
  multiple: false,
};

const useChoiceAgentValue = ({
  defaultValue,
  value,
  readOnly,
  multiple,
}: ChoiceAgentProps) => {
  const [observedValue, setObservedValue] = useState<unknown>(
    defaultValue ?? null
  );

  const agentValue: ChoiceAgentValue = {
    value: value === undefined ? observedValue : value,
    readOnly: readOnly === true,
    multiple: multiple === true,
  };

  return { agentValue, setObservedValue };
};

export { INITIAL_CHOICE_AGENT_VALUE, useChoiceAgentValue };
