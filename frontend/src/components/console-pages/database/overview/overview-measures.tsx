import { Skeleton } from "@/components/ui/feedback/skeleton";

const LOADING_ROW_KEYS = ["first", "second", "third", "fourth"] as const;

function CardLoadingRows({ label }: { label: string }) {
  return (
    <div aria-label={label} className="flex flex-col gap-2" role="status">
      <span className="sr-only">{label}</span>
      {LOADING_ROW_KEYS.map((key) => (
        <Skeleton aria-hidden="true" className="h-7 w-full" key={key} />
      ))}
    </div>
  );
}

export { CardLoadingRows };
