import { ConnectError } from "@connectrpc/connect";

/**
 * Detection of non-Connect API responses. When Querylane runs behind a
 * reverse proxy (an auth gateway serving a sign-in page after session expiry,
 * or an HTML gateway error page while the backend is down), RPCs receive HTML
 * instead of a Connect response and connect-web surfaces an opaque parse
 * failure. The fetch wrapper here intercepts those responses before connect
 * parses them and throws a typed error that normalizeAppUiError turns into
 * friendly copy, keeping the raw body out of the visible message.
 */
type UnexpectedResponseKind = "auth" | "redirect" | "server" | "unexpected";

interface UnexpectedResponseInfo {
  bodySnippet: string | null;
  contentType: string | null;
  kind: UnexpectedResponseKind;
  /** HTTP status; 0 for an opaqueredirect response. */
  status: number;
  url: string;
}

interface UnexpectedResponsePresentation {
  retryGuidance: string;
  summary: string;
  title: string;
}

const UNEXPECTED_RESPONSE_TITLE = "Unexpected server response";

const RELOAD_SIGN_IN_GUIDANCE =
  "Reload the page — you may need to sign in again.";

const BODY_SNIPPET_MAX_LENGTH = 2048;

const HTTP_STATUS_OK = 200;

const HTTP_STATUS_UNAUTHORIZED = 401;

const HTTP_STATUS_FORBIDDEN = 403;

const REDIRECT_STATUS_MIN = 300;

const REDIRECT_STATUS_LIMIT = 400;

const SERVER_ERROR_STATUS_MIN = 500;

const CONNECT_CONTENT_TYPE_PATTERN =
  /^application\/(?:connect\+)?(?:json|proto)\b/iu;

const UNARY_JSON_CONTENT_TYPE_PATTERN = /^application\/json\b/iu;

const describeUnexpectedResponse = (info: UnexpectedResponseInfo) => {
  switch (info.kind) {
    case "redirect": {
      return {
        retryGuidance: RELOAD_SIGN_IN_GUIDANCE,
        summary:
          "The request was redirected instead of reaching the Querylane API. A sign-in page or proxy may have intercepted it.",
        title: UNEXPECTED_RESPONSE_TITLE,
      } satisfies UnexpectedResponsePresentation;
    }
    case "auth": {
      return {
        retryGuidance: RELOAD_SIGN_IN_GUIDANCE,
        summary: `The server returned an access error page (HTTP ${info.status}) instead of an API response. Your session may have expired.`,
        title: UNEXPECTED_RESPONSE_TITLE,
      } satisfies UnexpectedResponsePresentation;
    }
    case "server": {
      return {
        retryGuidance:
          "Retry in a moment. If the problem persists, check that the Querylane server is running.",
        summary: `The server returned a gateway error page (HTTP ${info.status}) instead of an API response. The Querylane server may be down or restarting.`,
        title: UNEXPECTED_RESPONSE_TITLE,
      } satisfies UnexpectedResponsePresentation;
    }

    case "unexpected": {
      return {
        retryGuidance: "Reload the page and try again.",
        summary: `The server returned an unexpected ${info.contentType ?? "unknown"} response (HTTP ${info.status}) instead of an API response. A proxy in front of Querylane may have intercepted the request.`,
        title: UNEXPECTED_RESPONSE_TITLE,
      } satisfies UnexpectedResponsePresentation;
    }
    default: {
      throw new TypeError(
        `Unexpected response category: ${String(info.kind satisfies never)}`
      );
    }
  }
};

class UnexpectedResponseError extends Error {
  readonly info: UnexpectedResponseInfo;

  constructor(info: UnexpectedResponseInfo) {
    super(describeUnexpectedResponse(info).summary);

    this.name = "UnexpectedResponseError";
    this.info = info;
  }
}

const isConnectContentType = (contentType: string | null) =>
  contentType !== null && CONNECT_CONTENT_TYPE_PATTERN.test(contentType);

const isRedirectStatus = (status: number) =>
  status >= REDIRECT_STATUS_MIN && status < REDIRECT_STATUS_LIMIT;

const classifyUnexpectedResponseKind = (status: number) => {
  if (status === 0 || isRedirectStatus(status)) {
    return "redirect";
  }

  if (status === HTTP_STATUS_UNAUTHORIZED || status === HTTP_STATUS_FORBIDDEN) {
    return "auth";
  }

  if (status >= SERVER_ERROR_STATUS_MIN) {
    return "server";
  }

  return "unexpected";
};

const isRedirectResponse = (response: Pick<Response, "status" | "type">) =>
  response.type === "opaqueredirect" || isRedirectStatus(response.status);

const sanitizeBodySnippet = (text: string) => {
  const compact = text.replaceAll(/\s+/gu, " ").trim();

  if (!compact) {
    return null;
  }

  return compact.slice(0, BODY_SNIPPET_MAX_LENGTH);
};

const readBodySnippet = async (response: Response) => {
  try {
    return sanitizeBodySnippet(await response.text());
  } catch {
    return null;
  }
};

const buildUnexpectedResponseError = (
  response: Response,
  bodySnippet: string | null
) =>
  new UnexpectedResponseError({
    bodySnippet,
    contentType: response.headers.get("content-type"),
    kind: classifyUnexpectedResponseKind(response.status),
    status: response.status,
    url: response.url,
  });

const looksLikeJsonObject = (text: string) => text.trimStart().startsWith("{");

const sniffUnaryErrorBody = async (response: Response) => {
  let bodyText: string;

  try {
    bodyText = await response.clone().text();
  } catch {
    return response;
  }

  if (looksLikeJsonObject(bodyText)) {
    return response;
  }

  throw buildUnexpectedResponseError(response, sanitizeBodySnippet(bodyText));
};

const ensureConnectResponse = async (response: Response) => {
  if (isRedirectResponse(response)) {
    throw buildUnexpectedResponseError(response, null);
  }

  const contentType = response.headers.get("content-type");

  if (!isConnectContentType(contentType)) {
    throw buildUnexpectedResponseError(
      response,
      await readBodySnippet(response)
    );
  }

  if (
    response.status !== HTTP_STATUS_OK &&
    contentType !== null &&
    UNARY_JSON_CONTENT_TYPE_PATTERN.test(contentType)
  ) {
    return await sniffUnaryErrorBody(response);
  }

  return response;
};

const defaultBaseFetch = async (input: RequestInfo | URL, init?: RequestInit) =>
  await globalThis.fetch(input, init);

/**
 * Wraps fetch for the Connect transports. Overrides connect-web's
 * redirect: "error" with "manual" so a proxy redirect is observable (a
 * Connect server never redirects) instead of surfacing as a generic network
 * failure. Genuine fetch rejections (network down, aborts) pass through
 * untouched.
 */
const createUnexpectedResponseFetch = (
  baseFetch: typeof globalThis.fetch = defaultBaseFetch
) =>
  (async (input, init) => {
    const response = await baseFetch(input, { ...init, redirect: "manual" });

    return await ensureConnectResponse(response);
  }) satisfies typeof globalThis.fetch;

const findUnexpectedResponse = (error: unknown) => {
  if (error instanceof UnexpectedResponseError) {
    return error.info;
  }

  if (
    error instanceof ConnectError &&
    error.cause instanceof UnexpectedResponseError
  ) {
    return error.cause.info;
  }

  return null;
};

export type { UnexpectedResponseInfo };

export {
  createUnexpectedResponseFetch,
  describeUnexpectedResponse,
  findUnexpectedResponse,
  UnexpectedResponseError,
};
