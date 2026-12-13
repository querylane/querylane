import type { presentActivityStats } from "@/components/console-pages/instance/activity/activity-stats";
import type {
  getActivityBlockingChains,
  presentActivitySessionRows,
} from "@/components/console-pages/instance/activity/instance-activity-model";

type ActivityStat = ReturnType<typeof presentActivityStats>[number];

type ActivitySessionRow = ReturnType<typeof presentActivitySessionRows>[number];

type BlockingChain = ReturnType<typeof getActivityBlockingChains>[number];

export type { ActivitySessionRow, ActivityStat, BlockingChain };
