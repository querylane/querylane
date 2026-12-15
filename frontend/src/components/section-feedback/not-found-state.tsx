import { useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { CircleOff } from "lucide-react";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { Button } from "@/components/ui/buttons/button";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";

interface NotFoundStateProps {
  containerClassName?: string;
}

export const NotFoundState = ({ containerClassName }: NotFoundStateProps) => {
  const navigate = useNavigate({ from: "/" });

  const handleGoBack = () => {
    if ("window" in globalThis && globalThis.window.history.length > 1) {
      globalThis.window.history.back();

      return;
    }

    handleNavigationResult(
      navigate({
        to: "/",
      }),
      { area: "not-found.back-home" }
    );
  };

  const handleGoHome = () => {
    handleNavigationResult(
      navigate({
        to: "/",
      }),
      { area: "not-found.home" }
    );
  };

  return (
    <div
      className={cn("flex items-center justify-center p-4", containerClassName)}
    >
      <div className="w-full max-w-lg">
        <EmptyState
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={handleGoHome}>Go to home</Button>
              <Button onClick={handleGoBack} variant="outline">
                Go back
              </Button>
            </div>
          }
          description="The page you tried to open does not exist. Check the URL or return to the home page."
          icon={CircleOff}
          title="Page not found"
        />
      </div>
    </div>
  );
};
