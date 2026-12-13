import { toast } from "@ui-sdk/react/toast";

const notifyCopied = () => toast.success("Copied", { duration: 1500 });

const notifyFullValueFailure = () =>
  toast.error("Couldn't copy the full value");

function writeClipboard(value: string) {
  if (!Boolean(navigator.clipboard)) {
    toast.error("Clipboard isn't available in this browser");

    return;
  }

  navigator.clipboard
    .writeText(value)
    .then(notifyCopied)
    .catch(() => {
      toast.error("Couldn't copy to clipboard");
    });
}

function writeClipboardDeferred(getText: () => Promise<string>) {
  if (!Boolean(navigator.clipboard)) {
    toast.error("Clipboard isn't available in this browser");

    return;
  }

  if (
    typeof ClipboardItem === "undefined" ||
    typeof navigator.clipboard.write !== "function"
  ) {
    getText()
      .then((text) => navigator.clipboard.writeText(text))
      .then(notifyCopied)
      .catch(notifyFullValueFailure);

    return;
  }

  const item = new ClipboardItem({
    "text/plain": getText().then(
      (text) => new Blob([text], { type: "text/plain" })
    ),
  });

  navigator.clipboard
    .write([item])
    .then(notifyCopied)
    .catch(notifyFullValueFailure);
}

export { writeClipboard, writeClipboardDeferred };
