import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Item as BaseItem,
  ItemGroup as BaseItemGroup,
  ItemMedia as BaseItemMedia,
  ItemSeparator as BaseItemSeparator,
} from "@/components/ui/content/item/item";

const itemPresentations = cva("", {
  variants: {
    presentation: {
      interactive: "hover:bg-muted/50",
    },
  },
});

const Item = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseItem> &
  VariantProps<typeof itemPresentations>) => (
  <BaseItem
    className={cn(itemPresentations({ presentation }), className)}
    {...props}
  />
);

const ItemGroup = (props: ComponentProps<typeof BaseItemGroup>) => (
  <BaseItemGroup {...props} />
);

const ItemMedia = (props: ComponentProps<typeof BaseItemMedia>) => (
  <BaseItemMedia {...props} />
);

const ItemSeparator = (props: ComponentProps<typeof BaseItemSeparator>) => (
  <BaseItemSeparator {...props} />
);

export { Item, ItemGroup, ItemMedia, ItemSeparator };
