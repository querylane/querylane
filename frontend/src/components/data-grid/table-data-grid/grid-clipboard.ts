import { toast } from "@ui-sdk/react/toast";
import { observeTask } from "@/lib/background-task";

function writeClipboard(value: string) {
  if (!Boolean(navigator.clipboard)) {
    toast.error("Clipboard isn't available in this browser");
    return;
  }
  observeTask(copy(), () => {
    toast.error("Couldn't copy to clipboard");
  });
  async function copy() {
    await navigator.clipboard.writeText(value);
    toast.success("Copied", { duration: 1500 });
  }
}

// writeClipboardDeferred copies text that still has to be produced
// asynchronously (e.g. fetching a truncated cell's full value first).
// A promise-valued ClipboardItem keeps the user-gesture activation alive
// across the async gap — Safari rejects a plain writeText issued after
// an await. Browsers without ClipboardItem fall back to writeText and
// rely on the transient-activation window outlasting the fetch.
function writeClipboardDeferred(getText: () => Promise<string>) {
  if (!Boolean(navigator.clipboard)) {
    toast.error("Clipboard isn't available in this browser");
    return;
  }
  observeTask(copy(), () => {
    toast.error("Couldn't copy the full value");
  });
  async function textBlob() {
    return new Blob([await getText()], { type: "text/plain" });
  }
  async function copy() {
    if (
      typeof ClipboardItem === "undefined" ||
      typeof navigator.clipboard.write !== "function"
    ) {
      await navigator.clipboard.writeText(await getText());
    } else {
      const item = new ClipboardItem({ "text/plain": textBlob() });
      await navigator.clipboard.write([item]);
    }
    toast.success("Copied", { duration: 1500 });
  }
}

export { writeClipboard, writeClipboardDeferred };
