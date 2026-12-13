import { Search } from "lucide-react";
import type { PresentedExtension } from "@/components/console-pages/database/extensions/extension-presentation";
import type { ExtensionStatusFilter } from "@/components/console-pages/database/extensions/extension-status";
import { Input } from "@/components/querylane-ui/forms/input";
import { SelectItem } from "@/components/ui/forms/select/options";
import { SelectContent } from "@/components/ui/forms/select/popup";
import {
  Select,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/forms/select/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/layout/tabs";

function statusTabLabel(label: string, count: number) {
  return (
    <span className="flex items-center gap-1.5">
      {label}
      <span className="font-mono text-xs text-muted-foreground tabular-nums">
        {count}
      </span>
    </span>
  );
}

function LedgerToolbar({
  category,
  categoryOptions,
  extensions,
  filteredCount,
  onCategoryChange,
  onSearchChange,
  onStatusChange,
  search,
  status,
}: {
  category: string;
  categoryOptions: {
    label: string;
    value: string;
  }[];
  extensions: PresentedExtension[];
  filteredCount: number;
  onCategoryChange: (category: string) => void;
  onSearchChange: (search: string) => void;
  onStatusChange: (status: ExtensionStatusFilter) => void;
  search: string;
  status: ExtensionStatusFilter;
}) {
  const installedCount = extensions.filter(
    (extension) => extension.statusFilter === "installed"
  ).length;

  return (
    <div className="flex min-w-0 items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search extensions…"
            onValueChange={(value) => {
              onSearchChange(value);
            }}
            placeholder="Search extensions…"
            presentation="search"
            value={search}
          />
        </div>
        <Tabs
          onValueChange={(value: string | null) => {
            if (value === null) {
              return;
            }

            if (
              value === "All" ||
              value === "installed" ||
              value === "available"
            ) {
              onStatusChange(value);
            }
          }}
          value={status}
        >
          <TabsList className="min-h-9 max-w-full flex-wrap group-data-horizontal/tabs:h-auto">
            <TabsTrigger value="All">
              {statusTabLabel("All", extensions.length)}
            </TabsTrigger>
            <TabsTrigger value="installed">
              {statusTabLabel("Installed", installedCount)}
            </TabsTrigger>
            <TabsTrigger value="available">
              {statusTabLabel("Available", extensions.length - installedCount)}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {categoryOptions.length > 0 ? (
          <Select
            onValueChange={(value: string | null) => {
              onCategoryChange(value ?? "All");
            }}
            value={category}
          >
            <SelectTrigger aria-label="Category" className="w-44">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All categories</SelectItem>
              {categoryOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <span className="ms-auto text-xs text-muted-foreground">
          {filteredCount} of {extensions.length} extensions
        </span>
      </div>
    </div>
  );
}

export { LedgerToolbar };
