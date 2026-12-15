import { isNonEmptyString } from "@/lib/value-guards";

const quoteShellArgument = (value: string) =>
  `'${value.split("'").join("'\\''")}'`;

const buildResetConfigCommand = (configFilePath?: string) => {
  if (
    !isNonEmptyString(configFilePath) ||
    configFilePath === "~/.querylane/config.yaml"
  ) {
    return 'querylane server reset-config --yes --config "$HOME/.querylane/config.yaml"';
  }

  return `querylane server reset-config --yes --config ${quoteShellArgument(configFilePath)}`;
};

export { buildResetConfigCommand };
