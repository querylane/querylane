import { DangerZoneSection } from "@/components/resource-controls/danger-zone-section";
import { InlineCode } from "@/components/ui/querylane/content/inline-code";
import { isNonEmptyString } from "@/lib/value-guards";

export const InstanceDangerZoneSection = ({
  deleteDisabledReason = null,
  instanceDisplayName,
  onDelete,
  pending,
}: {
  deleteDisabledReason?: string | null;
  instanceDisplayName: string;
  onDelete: () => void;
  pending: boolean;
}) => {
  const deleteDisabled = pending || Boolean(deleteDisabledReason);

  return (
    <DangerZoneSection
      actions={[
        {
          actionLabel: "Delete instance",
          description: (
            <>
              Permanently remove <InlineCode>{instanceDisplayName}</InlineCode>
              from Querylane. This action cannot be undone.
              {isNonEmptyString(deleteDisabledReason) ? (
                <span className="mt-2 block text-destructive">
                  {deleteDisabledReason}
                </span>
              ) : null}
            </>
          ),
          disabled: deleteDisabled,
          disabledReason: deleteDisabledReason,
          handleClick: onDelete,
          title: "Delete this instance",
        },
      ]}
      description="Destructive and irreversible actions for this instance live here."
      testId="instance-danger-zone"
    />
  );
};
