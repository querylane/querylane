import type { UseMutationOptions } from "@connectrpc/connect-query";
import { useMutation } from "@connectrpc/connect-query";
import { readCellValue } from "@/protogen/querylane/console/v1alpha1/table_data-TableDataService_connectquery";

export const useReadCellValueMutation = (
  options?: UseMutationOptions<
    (typeof readCellValue)["input"],
    (typeof readCellValue)["output"]
  >
) => useMutation(readCellValue, options);
