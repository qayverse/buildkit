"use client";
import { useEffect, useState } from "react";
import { api } from "./client";

export function useResource<T>(path: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    path: string;
    attempt: number;
    data?: T;
    error?: unknown;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ path, attempt, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ path, attempt, error });
      });
    return () => controller.abort();
  }, [path, attempt]);
  const current =
    result?.path === path && result.attempt === attempt ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    reload: () => setAttempt((value) => value + 1),
  };
}
