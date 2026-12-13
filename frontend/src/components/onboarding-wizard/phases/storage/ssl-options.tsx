import { ChevronRight } from "lucide-react";
import {
  SslModeSelectItems,
  SslModeSelectValue,
} from "@/components/instance-connection/ssl-mode-select";
import {
  SslNegotiationSelectItems,
  SslNegotiationSelectValue,
} from "@/components/instance-connection/ssl-negotiation-select";
import { SelectContent } from "@/components/querylane-ui/forms/select/popup";
import { SelectTrigger } from "@/components/querylane-ui/forms/select/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/querylane-ui/layout/collapsible";
import { Select } from "@/components/ui/forms/select/select";
import { isNonEmptyString } from "@/lib/value-guards";

export function InternalStorageSslOptions({
  contentId,
  modeId,
  onOpenChange,
  onSslModeChange,
  onSslNegotiationChange,
  open,
  sslModeValue,
  sslNegotiationId,
  sslNegotiationValue,
}: {
  contentId: string;
  modeId: string;
  onOpenChange: (open: boolean) => void;
  onSslModeChange: (value: string) => void;
  onSslNegotiationChange: (value: string) => void;
  open: boolean;
  sslModeValue: string;
  sslNegotiationId: string;
  sslNegotiationValue: string;
}) {
  return (
    <Collapsible onOpenChange={onOpenChange} open={open}>
      <div className="relative space-y-3 rounded-xl border border-white/10 bg-white/3 px-5 py-4">
        <label className="text-sm font-medium text-white" htmlFor={modeId}>
          SSL mode
        </label>
        <CollapsibleTrigger
          aria-controls={contentId}
          aria-label="Advanced connection options"
          className="group/advanced-connection absolute top-4 right-5 inline-flex items-center"
          presentation="onboarding"
        >
          Advanced
          <ChevronRight className="size-3.5 shrink-0 transition-transform group-aria-expanded/advanced-connection:rotate-90" />
        </CollapsibleTrigger>
        <Select
          onValueChange={(nextValue) => {
            if (!isNonEmptyString(nextValue)) {
              return;
            }

            onSslModeChange(nextValue);
          }}
          value={sslModeValue}
        >
          <SelectTrigger
            className="w-full [&_svg]:size-4"
            id={modeId}
            presentation="onboarding"
          >
            <SslModeSelectValue iconTone="onboarding" value={sslModeValue} />
          </SelectTrigger>
          <SelectContent className="min-w-[24rem]" presentation="onboarding">
            <SslModeSelectItems
              descriptionClassName="mt-1 text-sm text-white/58"
              iconContainerClassName="bg-white/6 text-white/68"
              iconTone="onboarding"
              presentation="onboarding"
            />
          </SelectContent>
        </Select>
        <p className="text-sm leading-6 text-white/56">
          Choose how Querylane negotiates TLS for its internal storage database.
        </p>
        {open ? (
          <CollapsibleContent presentation="spaced">
            <section aria-label="Advanced connection options" id={contentId}>
              <div className="space-y-3">
                <label
                  className="text-sm font-medium text-white"
                  htmlFor={sslNegotiationId}
                >
                  SSL negotiation
                </label>
                <Select
                  onValueChange={(nextValue) => {
                    if (!isNonEmptyString(nextValue)) {
                      return;
                    }

                    onSslNegotiationChange(nextValue);
                  }}
                  value={sslNegotiationValue}
                >
                  <SelectTrigger
                    className="w-full [&_svg]:size-4"
                    id={sslNegotiationId}
                    presentation="onboarding"
                  >
                    <SslNegotiationSelectValue value={sslNegotiationValue} />
                  </SelectTrigger>
                  <SelectContent
                    className="min-w-[24rem]"
                    presentation="onboarding"
                  >
                    <SslNegotiationSelectItems />
                  </SelectContent>
                </Select>
                <p className="text-sm text-white/56">
                  Use direct only when the server expects TLS immediately.
                </p>
              </div>
            </section>
          </CollapsibleContent>
        ) : null}
      </div>
    </Collapsible>
  );
}
