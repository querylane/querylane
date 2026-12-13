"use client";

import {
  OBJECT_X,
  ROLE_NODE_WIDTH,
  ROLE_X,
} from "@/components/console-pages/role/access-map/node-columns";
import type { RolesAccessMapModel } from "@/components/console-pages/role/access-map/roles-access-map-model";

const CANVAS_WIDTH = 920;

const CANVAS_BASE_HEIGHT = 588;

const ROLE_NODE_HEIGHT = 36;

const OBJECT_NODE_HEIGHT = 42;

const ROLE_ROW_GAP = 60;

const OBJECT_ROW_GAP = 76;

const ROLE_TOP = 34;

const OBJECT_TOP = 40;

const ROLE_ANCHOR_X = ROLE_X + ROLE_NODE_WIDTH;

const ROLE_MEMBER_CURVE_X = 300;

const OBJECT_CURVE_START_X = 420;

const OBJECT_CURVE_END_X = 500;

function roleY(index: number) {
  return ROLE_TOP + index * ROLE_ROW_GAP;
}

function objectY(index: number) {
  return OBJECT_TOP + index * OBJECT_ROW_GAP;
}

function canvasHeight(model: RolesAccessMapModel) {
  return Math.max(
    CANVAS_BASE_HEIGHT,
    ROLE_TOP + model.roles.length * ROLE_ROW_GAP + ROLE_NODE_HEIGHT,
    OBJECT_TOP + model.objects.length * OBJECT_ROW_GAP + OBJECT_NODE_HEIGHT
  );
}

function edgePath({
  objectIndex,
  roleIndex,
  targetRoleIndex,
}: {
  objectIndex: number | null;
  roleIndex: number;
  targetRoleIndex: number | null;
}) {
  const startY = roleY(roleIndex) + ROLE_NODE_HEIGHT / 2;

  if (targetRoleIndex !== null) {
    const endY = roleY(targetRoleIndex) + ROLE_NODE_HEIGHT / 2;

    return `M ${ROLE_ANCHOR_X} ${startY} C ${ROLE_MEMBER_CURVE_X} ${startY}, ${ROLE_MEMBER_CURVE_X} ${endY}, ${ROLE_ANCHOR_X} ${endY}`;
  }

  if (objectIndex === null) {
    return "";
  }

  const endY = objectY(objectIndex) + OBJECT_NODE_HEIGHT / 2;

  return `M ${ROLE_ANCHOR_X} ${startY} C ${OBJECT_CURVE_START_X} ${startY}, ${OBJECT_CURVE_END_X} ${endY}, ${OBJECT_X} ${endY}`;
}

export { CANVAS_WIDTH, canvasHeight, edgePath, OBJECT_TOP, objectY, roleY };
