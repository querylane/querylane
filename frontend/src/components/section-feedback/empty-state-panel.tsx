import { cn } from "cn";
import type { ComponentType, ReactNode, SVGProps } from "react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/querylane/content/empty";

type EmptyStateHeadingLevel = "div" | "h2" | "h3" | "h4";

interface EmptyStatePanelProps
  extends Omit<React.ComponentProps<"div">, "title"> {
  children?: ReactNode;
  contentWidth?: "default" | "wide";
  description?: ReactNode;
  headingLevel?: EmptyStateHeadingLevel;
  icon?: ComponentType<SVGProps<SVGSVGElement>> | undefined;
  presentation?: "panel" | "panel-compact" | "panel-dashed";
  title?: ReactNode;
}

const EmptyStatePanel = ({
  children,
  className,
  contentWidth = "default",
  presentation = "panel",
  description,
  headingLevel = "div",
  icon: Icon,
  title,
  ...props
}: EmptyStatePanelProps) => {
  const hasTitle = Boolean(title);
  const hasDescription = Boolean(description);
  const hasActions = Boolean(children);
  const hasStructuredContent = title !== undefined || description !== undefined;
  const TitleComponent = headingLevel;

  const icon = Icon ? (
    <span
      className="mb-1 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground"
      data-testid="empty-state-icon"
    >
      <Icon aria-hidden={true} className="size-5" />
    </span>
  ) : null;

  const renderedTitle = (() => {
    if (!hasTitle) {
      return null;
    }

    if (headingLevel === "div") {
      return <EmptyTitle>{title}</EmptyTitle>;
    }

    return (
      <TitleComponent className="text-sm font-semibold text-foreground">
        {title}
      </TitleComponent>
    );
  })();

  return (
    <Empty
      className={cn("min-h-44", className)}
      data-querylane-slot="empty-state-panel"
      presentation={presentation}
      {...props}
    >
      {hasStructuredContent ? (
        <>
          <EmptyHeader width={contentWidth}>
            {icon}
            {renderedTitle}
            {hasDescription ? (
              <EmptyDescription>{description}</EmptyDescription>
            ) : null}
          </EmptyHeader>
          {hasActions ? (
            <EmptyContent width={contentWidth}>{children}</EmptyContent>
          ) : null}
        </>
      ) : (
        <EmptyHeader>
          {icon}
          <EmptyDescription>{children}</EmptyDescription>
        </EmptyHeader>
      )}
    </Empty>
  );
};

export { EmptyStatePanel };
