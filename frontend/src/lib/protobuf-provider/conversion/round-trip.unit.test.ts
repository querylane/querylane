import type { DescMessage, MessageShape } from "@bufbuild/protobuf";
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import {
  AnySchema,
  ListValueSchema,
  StringValueSchema,
  TimestampSchema,
  ValueSchema,
} from "@bufbuild/protobuf/wkt";
import { describe, expect, test } from "@rstest/core";
import {
  InstanceSchema,
  PostgresConfigSchema,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { protoToFormValues } from "./read";
import { formValuesToProto } from "./write";

const DISPLAYED_TIMESTAMP_FRACTION = /\.123$/u;

const roundTrip = <Desc extends DescMessage>(
  desc: Desc,
  message: MessageShape<Desc>
) =>
  formValuesToProto({
    desc,
    values: protoToFormValues(desc, message),
    source: message,
  });

describe("protobuf form conversion", () => {
  test("round trips nested messages, maps, and unknown wire fields", () => {
    const configWire = toBinary(
      PostgresConfigSchema,
      create(PostgresConfigSchema, { host: "localhost", port: 5432 })
    );

    const config = fromBinary(
      PostgresConfigSchema,
      new Uint8Array([...configWire, 0xb8, 0x3e, 0x02])
    );

    const instanceWire = toBinary(
      InstanceSchema,
      create(InstanceSchema, {
        displayName: "Primary",
        labels: { environment: "development", "app.tier": "backend" },
        config,
      })
    );

    const wire = new Uint8Array([...instanceWire, 0xb8, 0x3e, 0x01]);
    const source = fromBinary(InstanceSchema, wire);

    expect(toBinary(InstanceSchema, roundTrip(InstanceSchema, source))).toEqual(
      wire
    );
  });

  test("round trips oneofs, nested JSON lists, and binary Any payloads", () => {
    const value = create(ValueSchema, {
      kind: {
        case: "listValue",
        value: create(ListValueSchema, {
          values: [
            create(ValueSchema, {
              kind: { case: "stringValue", value: "entry" },
            }),
          ],
        }),
      },
    });

    const any = create(AnySchema, {
      typeUrl: "type.googleapis.com/example.Payload",
      value: new Uint8Array([0, 127, 255]),
    });

    expect(roundTrip(ValueSchema, value)).toEqual(value);
    expect(roundTrip(AnySchema, any)).toEqual(any);

    expect(
      roundTrip(StringValueSchema, create(StringValueSchema, { value: "text" }))
    ).toEqual(create(StringValueSchema, { value: "text" }));
  });

  test("preserves nanoseconds when a timestamp form value remains unchanged", () => {
    const timestamp = create(TimestampSchema, {
      seconds: 1_700_000_000n,
      nanos: 123_456_789,
    });

    expect(roundTrip(TimestampSchema, timestamp)).toEqual(timestamp);
  });
});

test("preserves a nested timestamp's precision only while its displayed value is unchanged", () => {
  const createTime = create(TimestampSchema, {
    seconds: 1_700_000_000n,
    nanos: 123_456_789,
  });

  const source = create(InstanceSchema, { createTime });
  const values = protoToFormValues(InstanceSchema, source);

  expect(values.createTime).toMatch(DISPLAYED_TIMESTAMP_FRACTION);

  expect(
    formValuesToProto({ desc: InstanceSchema, values, source }).createTime
  ).toEqual(createTime);

  const next = formValuesToProto({
    desc: InstanceSchema,
    values: {
      ...values,
      createTime: values.createTime?.replace(
        DISPLAYED_TIMESTAMP_FRACTION,
        ".2"
      ),
    },
    source,
  });

  expect(next.createTime).toEqual(
    create(TimestampSchema, {
      seconds: createTime.seconds,
      nanos: 200_000_000,
    })
  );
});
