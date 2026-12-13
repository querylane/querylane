import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import {
  Item as BaseItem,
  ItemGroup as BaseItemGroup,
  ItemMedia as BaseItemMedia,
  ItemSeparator as BaseItemSeparator,
} from "@/components/ui/content/item/item";
import { cn } from "@/lib/utils";

const itemPresentations = cva("", {
  variants: {
    presentation: {
      interactive: "hover:bg-muted/50",
    },
  },
});

function Item({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseItem> & VariantProps<typeof itemPresentations>) {
  return (
    <BaseItem
      className={cn(itemPresentations({ presentation }), className)}
      {...props}
    />
  );
}

function ItemGroup(props: ComponentProps<typeof BaseItemGroup>) {
  return <BaseItemGroup {...props} />;
}

function ItemMedia(props: ComponentProps<typeof BaseItemMedia>) {
  return <BaseItemMedia {...props} />;
}

function ItemSeparator(props: ComponentProps<typeof BaseItemSeparator>) {
  return <BaseItemSeparator {...props} />;
}

export { Item, ItemGroup, ItemMedia, ItemSeparator };
