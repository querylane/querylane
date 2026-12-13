const TIME_FORMATTER = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});

function getLastRefreshedLabel(lastRefreshedAt: number) {
  return lastRefreshedAt > 0
    ? `Last refreshed ${TIME_FORMATTER.format(new Date(lastRefreshedAt))}`
    : null;
}

export { getLastRefreshedLabel };
