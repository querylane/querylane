import { OnboardingWizardControllerContext } from "@/components/onboarding-wizard/controller-context";
import type { OnboardingWizardController } from "@/components/onboarding-wizard/hooks/use-onboarding-wizard-controller";

const OnboardingWizardControllerProvider = ({
  children,
  controller,
}: {
  children: React.ReactNode;
  controller: OnboardingWizardController;
}) => (
  <OnboardingWizardControllerContext.Provider value={controller}>
    {children}
  </OnboardingWizardControllerContext.Provider>
);

export { OnboardingWizardControllerProvider };
