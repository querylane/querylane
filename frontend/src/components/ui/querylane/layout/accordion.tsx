import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import {
  Accordion as BaseAccordion,
  AccordionContent as BaseAccordionContent,
  AccordionItem as BaseAccordionItem,
  AccordionTrigger as BaseAccordionTrigger,
} from "@/components/ui/layout/accordion";

const accordionPresentations = cva("", {
  variants: {
    presentation: {
      separated: "border-t",
    },
  },
});

const Accordion = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseAccordion> &
  VariantProps<typeof accordionPresentations>) => (
  <BaseAccordion
    className={cn(accordionPresentations({ presentation }), className)}
    {...props}
  />
);

const accordionTriggerPresentations = cva("", {
  variants: {
    presentation: {
      spacious: "py-4",
      compact: "text-sm",
    },
  },
});

const AccordionTrigger = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseAccordionTrigger> &
  VariantProps<typeof accordionTriggerPresentations>) => (
  <BaseAccordionTrigger
    className={cn(accordionTriggerPresentations({ presentation }), className)}
    {...props}
  />
);

const accordionContentPresentations = cva("", {
  variants: {
    presentation: {
      stacked: "space-y-4",
    },
  },
});

const AccordionContent = ({
  className,
  presentation,
  ...props
}: ComponentProps<typeof BaseAccordionContent> &
  VariantProps<typeof accordionContentPresentations>) => (
  <BaseAccordionContent
    className={cn(accordionContentPresentations({ presentation }), className)}
    {...props}
  />
);

const AccordionItem = (props: ComponentProps<typeof BaseAccordionItem>) => (
  <BaseAccordionItem {...props} />
);

export { Accordion, AccordionContent, AccordionItem, AccordionTrigger };
