interface PaginatedResponse {
  nextPageToken?: string;
}

const collectPages = async <Response extends PaginatedResponse, Item>(
  loadPage: (pageToken?: string) => Promise<Response>,
  selectItems: (response: Response) => readonly Item[],
  maxRows = Number.POSITIVE_INFINITY
) => {
  const items: Item[] = [];
  const seenPageTokens = new Set<string>();

  const collectPage = async (pageToken?: string) => {
    const response = await loadPage(pageToken);

    const pageItems = selectItems(response);

    const remaining = maxRows - items.length;

    const overflow = pageItems.length > remaining;

    items.push(...(overflow ? pageItems.slice(0, remaining) : pageItems));

    const { nextPageToken } = response;
    const hasMore = nextPageToken !== undefined && nextPageToken !== "";

    if (!hasMore || items.length === maxRows) {
      return { items, lastResponse: response, truncated: hasMore || overflow };
    }

    if (seenPageTokens.has(nextPageToken)) {
      throw new Error("pagination returned a repeated next page token");
    }

    seenPageTokens.add(nextPageToken);

    return await collectPage(nextPageToken);
  };

  return await collectPage();
};

export const paginateAll = async <Response extends PaginatedResponse, Item>(
  loadPage: (pageToken?: string) => Promise<Response>,
  selectItems: (response: Response) => readonly Item[]
) => {
  const { items } = await collectPages(loadPage, selectItems);

  return items;
};

export const paginateUpTo = async <Response extends PaginatedResponse, Item>(
  maxRows: number,
  loadPage: (pageToken?: string) => Promise<Response>,
  selectItems: (response: Response) => readonly Item[]
) => {
  if (!Number.isInteger(maxRows) || maxRows <= 0) {
    throw new RangeError("pagination row cap must be a positive integer");
  }

  return await collectPages(loadPage, selectItems, maxRows);
};
