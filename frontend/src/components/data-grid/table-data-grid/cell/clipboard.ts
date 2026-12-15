import { toast } from "@ui-sdk/react/toast";
import { observeTask } from "@/lib/background-task";

const writeClipboard = (value: string) => {
  if (navigator.clipboard === undefined) {
    toast.error("Clipboard isn't available in this browser");

    return;
  }

  const copy = async () => {
    await navigator.clipboard.writeText(value);

    toast.success("Copied", { duration: 1500 });
  };

  observeTask(copy(), () => {
    toast.error("Couldn't copy to clipboard");
  });
};

const writeClipboardDeferred = (getText: () => Promise<string>) => {
  if (navigator.clipboard === undefined) {
    toast.error("Clipboard isn't available in this browser");

    return;
  }

  const textBlob = async () =>
    new Blob([await getText()], { type: "text/plain" });

  const copy = async () => {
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
  };

  observeTask(copy(), () => {
    toast.error("Couldn't copy the full value");
  });
};

export { writeClipboard, writeClipboardDeferred };
