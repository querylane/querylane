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
