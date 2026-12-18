"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, ArrowLeft, CreditCard } from "lucide-react";
import { Brand } from "../../shared";
import { Button, Skeleton } from "../../controls";
import {
  settingsApi as call,
  failure,
  SettingsError,
} from "../../workspaces/settings/client";
import { money, type Billing } from "../contracts";
import "../../library/library.css";
import "../billing.css";
type Session = {
  id: string;
  action: string;
  status: string;
  planId?: string;
  interval: "monthly" | "yearly";
  expiresAt: string;
  mode: string;
  subscription: Billing;
};
export default function LocalBillingPage() {
  return (
    <Suspense
      fallback={
        <main className="lib">
          <Skeleton />
        </main>
      }
    >
      <Sandbox />
    </Suspense>
  );
}
function Sandbox() {
  const params = useSearchParams(),
    workspace = params.get("workspace") ?? "",
    id = params.get("session") ?? "";
  const valid = /^[0-9a-f-]{36}$/.test(workspace) && /^[0-9a-f-]{36}$/.test(id),
    endpoint = "/api/workspaces/" + workspace + "/billing/sessions/" + id;
  const [data, setData] = useState<Session>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState("");
  useEffect(() => {
    if (!valid) return;
    let active = true;
    call<Session>(endpoint)
      .then((value) => {
        if (active) setData(value);
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof SettingsError && e.status === 409
              ? "Your subscription or session changed. Return to billing and open a fresh session."
              : failure(e),
          );
      });
    return () => {
      active = false;
    };
  }, [valid, endpoint]);
  async function complete(
    outcome: "success" | "failure" | "cancel" | "advance-period",
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const value = await call<{ status: string; billing: Billing }>(
        endpoint + "/complete",
        "POST",
        { outcome },
      );
      setData((old) =>
        old
          ? { ...old, status: value.status, subscription: value.billing }
          : old,
      );
      setResult(
        outcome === "failure"
          ? "Test payment failed. Access follows the verified unpaid or grace-period state."
          : outcome === "cancel"
            ? "Session cancelled. No subscription change was applied."
            : "Sandbox billing state saved and verified through a signed event.",
      );
    } catch (e) {
      setError(
        e instanceof SettingsError && e.status === 409
          ? "Your subscription or session changed. Return to billing and open a fresh session."
          : failure(e),
      );
    } finally {
      setBusy(false);
    }
  }
  const plan = data?.subscription.plans.find(
    (p) =>
      p.id ===
      (data.planId ??
        data.subscription.subscribedPlanId ??
        data.subscription.planId),
  );
  return (
    <main className="lib billing billing-sandbox">
      <Brand />
      <nav>
        <Link href={"/billing?workspace=" + workspace}>
          <ArrowLeft size={16} />
          Back to billing
        </Link>
      </nav>
      <header>
        <small>DEVELOPMENT SANDBOX</small>
        <h1>Try your billing journey</h1>
        <p>
          Real application state. Simulated payments. No card details or money
          required.
        </p>
      </header>
      <section className="panel lib-card">
        <ShieldCheck size={30} />
        <h2>
          {data
            ? ({
                checkout: "Review your test subscription",
                downgrade: "Schedule a test downgrade",
                cancel: "Schedule cancellation",
                resume: "Keep your subscription",
                "payment-method": "Manage sandbox billing",
                "payment-recovery": "Resolve a test payment",
              }[data.action] ?? "Local billing session")
            : "Your billing session"}
        </h2>
        <p className="billing-notice">
          Local sandbox only. Polar handles real checkout and payment details
          when hosted credentials are configured.
        </p>
        {(!valid || error) && (
          <p role="alert">
            {!valid ? "This billing session link is invalid." : error}
          </p>
        )}
        {valid && !data && !error && <Skeleton />}
        {data && (
          <>
            <h3>{plan?.name ?? "Your subscription"}</h3>
            {plan && (
              <p className="billing-price">
                {money(plan[data.interval], plan.currency)}{" "}
                <small>/ {data.interval === "yearly" ? "year" : "month"}</small>
              </p>
            )}
            <p>Session expires {new Date(data.expiresAt).toLocaleString()}</p>
            <p>
              Current access:{" "}
              <strong>
                {data.subscription.plans.find(
                  (p) => p.id === data.subscription.planId,
                )?.name ?? data.subscription.planId}
              </strong>{" "}
              · {data.subscription.status}
            </p>
            {data.subscription.pendingPlanId && (
              <p>Scheduled next plan: {data.subscription.pendingPlanId}</p>
            )}
            <p role="status">
              {result ||
                (data.status !== "created"
                  ? "This session has already been handled. Open billing to review its current state."
                  : "")}
            </p>
            {data.status === "created" && (
              <div className="billing-sandbox-actions">
                <Button
                  disabled={busy}
                  onClick={() => void complete("success")}
                >
                  <CreditCard size={17} />
                  {busy ? "Applying signed event…" : "Confirm sandbox change"}
                </Button>
                {["checkout", "payment-method", "payment-recovery"].includes(
                  data.action,
                ) && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void complete("failure")}
                  >
                    Simulate payment failure
                  </Button>
                )}
                {data.action === "payment-method" && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void complete("advance-period")}
                  >
                    Advance test billing period
                  </Button>
                )}
                <Button
                  variant="quiet"
                  disabled={busy}
                  onClick={() => void complete("cancel")}
                >
                  Cancel this session
                </Button>
              </div>
            )}
            {data.status !== "created" && (
              <Link
                className="primary"
                href={"/billing?workspace=" + workspace}
              >
                Return to workspace billing
              </Link>
            )}
          </>
        )}
      </section>
    </main>
  );
}
