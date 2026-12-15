import type { DescMessage } from "@bufbuild/protobuf";
import { protoPathToFormPath as mapProtoPathToFormPath } from "../../lib/protobuf-provider/proto-error-path.js";

export const protoPathToFormPath = (schema: DescMessage, serverPath: string) =>
  mapProtoPathToFormPath(schema, serverPath);
