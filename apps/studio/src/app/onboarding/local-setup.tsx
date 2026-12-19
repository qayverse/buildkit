"use client";
import SetupForm from "./setup-form";
import { initial, type Draft } from "../model";
import { useWorkspace } from "../shared";

export default function LocalSetup() {
  const { data, save, error, fallback } = useWorkspace();
  if (!data || error) return fallback;
  const d = data.draft;
  function update(change: Partial<Draft>) {
    if (data) save({ ...data, started: true, draft: { ...d, ...change } });
  }
  return (
    <SetupForm
      draft={d}
      update={update}
      busy={false}
      exit="/preview"
      status={
        data.started
          ? "Progress saved on this device"
          : "Drafts stay on this device"
      }
      complete={() => {
        if (
          save({
            ...data,
            business: d.business.trim(),
            industry: d.industry,
            started: false,
            draft: {
              ...initial,
              business: d.business.trim(),
              industry: d.industry,
            },
            tools: [
              {
                ...d,
                id: crypto.randomUUID(),
                views: 0,
                leads: 0,
                live: false,
              },
              ...data.tools,
            ],
          })
        )
          window.location.replace("/preview?created=1");
      }}
    />
  );
}
