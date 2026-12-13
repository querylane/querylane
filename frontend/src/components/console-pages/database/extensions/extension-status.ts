import type { Extension } from "@/protogen/querylane/console/v1alpha1/extension_pb";

type ExtensionStatusFilter = "All" | "available" | "installed";

interface ExtensionFilterOption<Value extends string> {
  label: string;
  value: Value;
}

function extensionStatusFilterValue(extension: Extension) {
  return extension.installed ? "installed" : "available";
}

export type { ExtensionFilterOption, ExtensionStatusFilter };

export { extensionStatusFilterValue };
