import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  ItemActions as BaseItemActions,
  ItemContent as BaseItemContent,
  ItemDescription as BaseItemDescription,
  ItemFooter as BaseItemFooter,
  ItemHeader as BaseItemHeader,
  ItemTitle as BaseItemTitle,
} from "@/components/ui/content/item/content";

const itemTitlePresentations = cva("", {
  variants: {
    presentation: {
      identifier: "font-mono",
    },
  },
});

const ItemTitle = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseItemTitle> &
  VariantProps<typeof itemTitlePresentations>) => (
  <BaseItemTitle
    className={cn(itemTitlePresentations({ presentation }), className)}
    {...props}
  />
);

const ItemActions = (props: ComponentProps<typeof BaseItemActions>) => (
  <BaseItemActions {...props} />
);

const ItemContent = (props: ComponentProps<typeof BaseItemContent>) => (
  <BaseItemContent {...props} />
);

const ItemDescription = (props: ComponentProps<typeof BaseItemDescription>) => (
  <BaseItemDescription {...props} />
);

const ItemFooter = (props: ComponentProps<typeof BaseItemFooter>) => (
  <BaseItemFooter {...props} />
);

const ItemHeader = (props: ComponentProps<typeof BaseItemHeader>) => (
  <BaseItemHeader {...props} />
);

export {
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemHeader,
  ItemTitle,
};
