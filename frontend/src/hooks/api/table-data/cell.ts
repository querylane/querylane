import {
  type UseMutationOptions,
  useMutation,
} from "@connectrpc/connect-query";
import { readCellValue } from "@/protogen/querylane/console/v1alpha1/table_data-TableDataService_connectquery";

export function useReadCellValueMutation(
  options?: UseMutationOptions<
    (typeof readCellValue)["input"],
    (typeof readCellValue)["output"]
  >
) {
  return useMutation(readCellValue, options);
}
