import type {
  ConfigMethod,
  WizardPhase,
} from "@/components/onboarding-wizard/types";

export const getMethodLabel = (method: ConfigMethod) => {
  if (method === "ui_configured") {
    return "Configure via UI";
  }

  if (method === "manual_yaml") {
    return "Configure YAML manually";
  }

  return "Use embedded database";
};

export const shouldAutoRunSetup = (
  phase: WizardPhase,
  selectedMethod: ConfigMethod | null
): selectedMethod is "embedded" | "ui_configured" =>
  phase === "progress_running" &&
  selectedMethod !== null &&
  selectedMethod !== "manual_yaml";
