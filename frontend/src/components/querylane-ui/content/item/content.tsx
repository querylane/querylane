import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  ItemActions as BaseItemActions,
  ItemContent as BaseItemContent,
  ItemDescription as BaseItemDescription,
  ItemFooter as BaseItemFooter,
  ItemHeader as BaseItemHeader,
  ItemTitle as BaseItemTitle,
} from "@/components/ui/content/item/content";
import { cn } from "@/lib/utils";

const itemTitlePresentations = cva("", {
  variants: {
    presentation: {
      identifier: "font-mono",
    },
  },
});

function ItemTitle({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseItemTitle> &
  VariantProps<typeof itemTitlePresentations>) {
  return (
    <BaseItemTitle
      className={cn(itemTitlePresentations({ presentation }), className)}
      {...props}
    />
  );
}

function ItemActions(props: ComponentProps<typeof BaseItemActions>) {
  return <BaseItemActions {...props} />;
}

function ItemContent(props: ComponentProps<typeof BaseItemContent>) {
  return <BaseItemContent {...props} />;
}

function ItemDescription(props: ComponentProps<typeof BaseItemDescription>) {
  return <BaseItemDescription {...props} />;
}

function ItemFooter(props: ComponentProps<typeof BaseItemFooter>) {
  return <BaseItemFooter {...props} />;
}

function ItemHeader(props: ComponentProps<typeof BaseItemHeader>) {
  return <BaseItemHeader {...props} />;
}

export {
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemHeader,
  ItemTitle,
};
