"use client";

import { useEffect, useRef, useState } from "react";

type LoadingPhase = "idle" | "pending" | "skeleton";

const SKELETON_APPEAR_DELAY_MS = 300;

const SKELETON_MIN_VISIBLE_MS = 400;

const useCalmLoadingPhase = (isLoading: boolean) => {
  const [phase, setPhase] = useState<LoadingPhase>("idle");
  const shownAtRef = useRef(0);
  const [previousLoading, setPreviousLoading] = useState(isLoading);

  if (previousLoading !== isLoading) {
    setPreviousLoading(isLoading);

    if (phase !== "skeleton") {
      setPhase(isLoading ? "pending" : "idle");
    }
  }

  const paceLoadingSkeleton = function paceLoadingSkeleton() {
    if (isLoading) {
      const timer = setTimeout(() => {
        shownAtRef.current = Date.now();

        setPhase("skeleton");
      }, SKELETON_APPEAR_DELAY_MS);

      return () => {
        clearTimeout(timer);
      };
    }

    const remainingVisible =
      shownAtRef.current + SKELETON_MIN_VISIBLE_MS - Date.now();

    const timer = setTimeout(
      () => {
        shownAtRef.current = 0;

        setPhase("idle");
      },
      Math.max(0, remainingVisible)
    );

    return () => {
      clearTimeout(timer);
    };
  };

  useEffect(paceLoadingSkeleton, [isLoading]);

  if (isLoading && phase === "idle") {
    return "pending";
  }

  return phase;
};

export type { LoadingPhase };

export { useCalmLoadingPhase };
