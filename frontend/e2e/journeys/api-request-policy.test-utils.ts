interface ApiRequest {
  apiOrigin: string;
  headers: Readonly<Record<string, string | undefined>>;
  method: string;
  url: URL;
}

const shouldGuardApiRequest = ({
  apiOrigin,
  headers,
  method,
  url,
}: ApiRequest) => {
  const contentType = headers["content-type"] ?? "";

  if (
    headers["connect-protocol-version"] !== undefined ||
    contentType.startsWith("application/connect+") ||
    url.searchParams.get("connect") === "v1" ||
    url.pathname.includes("/querylane.console.")
  ) {
    return true;
  }

  return (
    method === "POST" &&
    contentType.includes("json") &&
    (url.origin === apiOrigin ||
      (url.hostname === "localhost" && url.port === "8080"))
  );
};

export { shouldGuardApiRequest };
