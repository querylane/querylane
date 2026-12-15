import { Skeleton } from "@/components/ui/feedback/skeleton";

const LOADING_ROW_KEYS = ["first", "second", "third", "fourth"] as const;

const CardLoadingRows = ({ label }: { label: string }) => (
  <div className="flex flex-col gap-2">
    <output aria-label={label} className="sr-only">
      {label}
    </output>
    {LOADING_ROW_KEYS.map((key) => (
      <Skeleton aria-hidden="true" className="h-7 w-full" key={key} />
    ))}
  </div>
);

export { CardLoadingRows };
