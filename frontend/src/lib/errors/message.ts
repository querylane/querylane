const errorMessageOf = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  if (error === null || error === undefined) {
    return "Unknown error";
  }

  try {
    const encoded: unknown = JSON.stringify(error);

    return typeof encoded === "string" ? encoded : "Unknown error";
  } catch {
    return "Unknown error";
  }
};

export { errorMessageOf };
