import type { PresentedExtension } from "@/components/console-pages/database/extensions/extension-presentation";
import type { ExtensionStatusFilter } from "@/components/console-pages/database/extensions/extension-status";
import { isNonEmptyString } from "@/lib/value-guards";

type ExtensionCategoryFilter = string;

interface ExtensionFilters {
  category: ExtensionCategoryFilter;
  search: string;
  status: ExtensionStatusFilter;
}

function matchesStatus(
  extension: PresentedExtension,
  status: ExtensionStatusFilter
) {
  return status === "All" || extension.statusFilter === status;
}

function matchesCategory(
  extension: PresentedExtension,
  category: ExtensionCategoryFilter
) {
  return category === "All" || extension.category === category;
}

function filterPresentedExtensions(
  extensions: PresentedExtension[],
  filters: ExtensionFilters
) {
  const search = filters.search.trim().toLowerCase();

  return extensions.filter(
    (extension) =>
      matchesStatus(extension, filters.status) &&
      matchesCategory(extension, filters.category) &&
      (search === "" || extension.searchText.includes(search))
  );
}

function extensionInventorySummary(extensions: PresentedExtension[]) {
  const installed = extensions.filter(
    (extension) => extension.statusFilter === "installed"
  ).length;

  const available = extensions.length - installed;

  return `${installed} installed \u00B7 ${available} available on this server`;
}

function extensionCategoryOptions(extensions: PresentedExtension[]) {
  const categories = new Set<string>();

  for (const extension of extensions) {
    if (isNonEmptyString(extension.category)) {
      categories.add(extension.category);
    }
  }

  return [...categories]
    .toSorted((left, right) => left.localeCompare(right))
    .map((category) => ({ label: category, value: category }));
}

export type { ExtensionCategoryFilter };

export {
  extensionCategoryOptions,
  extensionInventorySummary,
  filterPresentedExtensions,
};
