import { anyUnpack } from "@bufbuild/protobuf/wkt";
import { ErrorInfoSchema } from "@/protogen/google/rpc/error_details_pb";
import type { Status } from "@/protogen/google/rpc/status_pb";

const partialErrorMetadata = (detail: Status["details"][number]) => {
  try {
    return anyUnpack(detail, ErrorInfoSchema)?.metadata ?? {};
  } catch {
    return {};
  }
};

export { partialErrorMetadata };
