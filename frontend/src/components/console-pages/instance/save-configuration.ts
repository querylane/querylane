import { toast } from "@ui-sdk/react/toast";
import type { Dispatch, SetStateAction } from "react";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import type {
  FormNotice,
  RefetchableQuery,
} from "@/components/console-pages/instance/page-types";
import type { useUpdateInstanceMutation } from "@/hooks/api/instance/mutations";
import { handleAsyncAction } from "@/lib/ui-action";
import type { Instance } from "@/protogen/querylane/console/v1alpha1/instance_pb";

const saveInstanceConfiguration = async (
  editedInstance: Instance,
  updatePaths: string[],
  {
    instance,
    instanceQuery,
    isConfigManaged,
    overviewQuery,
    setConfigFormResetKey,
    setFormNotice,
    updateInstanceMutation,
  }: {
    instance: InstanceRecord | undefined;
    instanceQuery: RefetchableQuery;
    isConfigManaged: boolean;
    overviewQuery: RefetchableQuery;
    setConfigFormResetKey: Dispatch<SetStateAction<number>>;
    setFormNotice: Dispatch<SetStateAction<FormNotice>>;
    updateInstanceMutation: ReturnType<typeof useUpdateInstanceMutation>;
  }
) => {
  let saveError: unknown;

  if (instance && !isConfigManaged) {
    setFormNotice(null);

    try {
      await updateInstanceMutation.mutateAsync({
        instance: editedInstance,
        updateMask: { paths: updatePaths },
      });

      setFormNotice({
        message: "Instance configuration saved.",
        variant: "success",
      });

      toast.success("Instance configuration saved");

      await instanceQuery.refetch();

      setConfigFormResetKey((key) => key + 1);

      if (overviewQuery.isEnabled) {
        handleAsyncAction(async () => {
          await overviewQuery.refetch();
        })();
      }
    } catch (error) {
      saveError = error;
    }
  }

  return saveError;
};

export { saveInstanceConfiguration };
