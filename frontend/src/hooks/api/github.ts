import { useQuery } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/query/defaults";
import { isRecord } from "@/lib/value-guards";

const ONE_SECOND_IN_MILLISECONDS = 1000;
const ONE_MINUTE_IN_SECONDS = 60;
const SIXTY_MINUTES = 60;
const STAR_COUNT_THOUSAND = 1000;

const GITHUB_STARS_GC_TIME_MS =
  SIXTY_MINUTES * ONE_MINUTE_IN_SECONDS * ONE_SECOND_IN_MILLISECONDS;

export const formatGithubStarCount = (starCount: number) => {
  if (starCount >= STAR_COUNT_THOUSAND) {
    return `${Math.round(starCount / STAR_COUNT_THOUSAND)}k`;
  }

  return String(starCount);
};

export const fetchGithubRepoStars = async (
  repo: string,
  signal?: AbortSignal
) => {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${repo}`,
      signal === undefined ? undefined : { signal }
    );

    if (!response.ok) {
      return null;
    }

    const payload: unknown = await response.json();

    if (!isRecord(payload)) {
      return null;
    }

    const { stargazers_count: stars } = payload;

    if (typeof stars !== "number") {
      return null;
    }

    return formatGithubStarCount(stars);
  } catch {
    return null;
  }
};

export const useGithubRepoStarsQuery = (repo?: string) => {
  const normalizedRepo = repo?.trim() ?? "";

  return useQuery({
    enabled: normalizedRepo.length > 0,
    gcTime: GITHUB_STARS_GC_TIME_MS,
    queryFn: async ({ signal }) =>
      await fetchGithubRepoStars(normalizedRepo, signal),
    queryKey: ["github-repo-stars", normalizedRepo],
    retry: 1,
    staleTime: QUERY_STALE_TIME.static,
  });
};
