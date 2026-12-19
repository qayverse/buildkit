"use client";
import { WorkspaceAccess } from "../workspaces/access";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  CreditCard,
  ShieldCheck,
  ArrowUpRight,
  Layers,
  RefreshCw,
  LockKeyhole,
} from "lucide-react";
import { Brand } from "../shared";
import { Overlay, Skeleton } from "../controls";
import {
  money,
  safeUrl,
  validBilling,
  type Billing,
  type Plan,
} from "./contracts";
import "../library/library.css";
import "./billing.css";

export default function BillingPage() {
  return (
    <WorkspaceAccess require="manageBilling">
      {() => <BillingPageContent />}
    </WorkspaceAccess>
  );
}
function BillingPageContent() {
  return (
    <Suspense
      fallback={
        <main className="lib billing">
          <Skeleton />
        </main>
      }
    >
      <BillingPageBody />
    </Suspense>
  );
}
function BillingPageBody() {
  const query = useSearchParams();
  const workspace = query.get("workspace") ?? "";
  const endpoint = /^[0-9a-f-]{36}$/.test(workspace)
    ? "/api/workspaces/" + workspace + "/billing"
    : "/api/billing";
  const [data, setData] = useState<Billing>();
  const [loading, wait] = useState(true);
  const [error, warn] = useState("");
  const [interval, period] = useState<"monthly" | "yearly">("monthly");
  const [tab, show] = useState(
    query.get("tab") === "Plans" ? "Plans" : "Overview",
  );
  const [chosen, choose] = useState<Plan>();
  const [action, setAction] = useState("checkout");
  const [confirmed, confirm] = useState(false);
  const [busy, work] = useState(false);
  const [destination, setDestination] = useState<string>();
  const [notice, notify] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const operation = useRef<string | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    const timer = setTimeout(() => {
      controller.abort();
      wait(false);
      warn("Billing request timed out. Reload to try again.");
    }, 15000);
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok)
          throw Error(
            response.status === 401
              ? "Sign in to manage billing."
              : response.status === 403
                ? "Only workspace owners can manage billing."
                : response.status === 404
                  ? "Workspace billing is unavailable. Choose an accessible workspace."
                  : "Billing service is awaiting connection.",
          );
        const text = await response.text();
        if (text.length > 100000) throw Error("Billing response is too large.");
        const value: unknown = JSON.parse(text);
        if (!validBilling(value))
          throw Error("Billing details could not be verified.");
        if (!controller.signal.aborted) {
          setData(value);
          period(value.interval);
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          warn(
            reason instanceof Error
              ? reason.message
              : "Couldn’t load billing details.",
          );
      })
      .finally(() => {
        clearTimeout(timer);
        if (!controller.signal.aborted) wait(false);
      });
    return () => {
      clearTimeout(timer);
      controller.abort();
      active.current?.abort();
    };
  }, [endpoint]);
  function open(kind: string, plan?: Plan) {
    setAction(kind);
    choose(plan);
    confirm(false);
    setDestination(undefined);
    notify("");
    operation.current = crypto.randomUUID();
    dialog.current?.showModal();
  }
  async function submit() {
    if (!data || busy) return;
    work(true);
    warn("");
    notify("");
    const controller = new AbortController();
    active.current = controller;
    const timer = setTimeout(() => {
      controller.abort();
      work(false);
      warn("Billing request timed out. Reload to try again.");
    }, 15000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": operation.current!,
          "If-Match": data.revision,
        },
        body: JSON.stringify({ action, planId: chosen?.id, interval }),
        signal: controller.signal,
      });
      if (!response.ok)
        throw Error(
          response.status === 409
            ? "Your subscription changed. Reload billing before continuing."
            : response.status === 429
              ? "Too many requests. Please try again later."
              : "Billing is unavailable. You can retry this request.",
        );
      const text = await response.text();
      if (text.length > 100000) throw Error("Billing response is too large.");
      const result = JSON.parse(text);
      if (controller.signal.aborted) return;
      if (
        result.mode === "local" &&
        typeof result.localSessionId === "string" &&
        /^[0-9a-f-]{36}$/.test(result.localSessionId)
      ) {
        setDestination(
          "/billing/local?workspace=" +
            workspace +
            "&session=" +
            result.localSessionId,
        );
        notify(
          "Local sandbox session ready. No real payment will be collected.",
        );
      } else if (result.url) {
        setDestination(safeUrl(result.url));
        notify("Continue to the secure billing service to finish.");
      } else if (validBilling(result.billing)) {
        setData(result.billing);
        dialog.current?.close();
        notify("Subscription details updated by the billing service.");
      } else
        throw Error("The billing service returned an incomplete response.");
    } catch (reason) {
      warn(
        reason instanceof Error
          ? reason.message
          : "Couldn’t complete this request.",
      );
    } finally {
      clearTimeout(timer);
      if (!controller.signal.aborted) work(false);
    }
  }
  const current = data?.plans.find((plan) => plan.id === data.planId);
  return (
    <main className="lib billing">
      <Brand />
      <nav>
        <Link
          href={
            workspace ? "/workspaces?workspace=" + workspace : "/workspaces"
          }
        >
          Dashboard
        </Link>
        <Link
          href={
            workspace
              ? "/workspaces/settings?workspace=" + workspace
              : "/settings"
          }
        >
          Workspace settings
        </Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Plans and payments</small>
          <h1>Room to grow</h1>
          <p>Choose the capacity your business needs.</p>
        </div>
        <ShieldCheck size={38} />
      </div>
      <div className="lib-actions">
        {["Overview", "Plans", "Payment & invoices"].map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => show(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {error && (
        <div role="alert" className="billing-alert">
          {error}
          <button onClick={() => location.reload()}>
            <RefreshCw />
            Reload billing
          </button>
        </div>
      )}
      {data?.mode && (
        <p className="billing-notice">
          {data.pricingNotice ??
            (data.mode === "local"
              ? "Local sandbox — no real charges."
              : "Secure billing by Polar.")}
        </p>
      )}
      {data?.pendingPlanId && (
        <p className="billing-alert">
          Your switch to{" "}
          {data.plans.find((p) => p.id === data.pendingPlanId)?.name ??
            data.pendingPlanId}{" "}
          is scheduled for the current period end. Existing drafts remain
          available.
        </p>
      )}
      {data?.usageResetsAt && (
        <p>
          Monthly usage resets{" "}
          {new Date(data.usageResetsAt).toLocaleDateString()} (UTC).
        </p>
      )}
      <p role="status">{notice}</p>
      {loading ? (
        <Skeleton />
      ) : !data ? (
        <section className="panel lib-card">
          <CreditCard />
          <h2>Connect billing to see your plan</h2>
          <p>
            Plan prices, account usage and invoices will appear here when
            billing is available.
          </p>
        </section>
      ) : (
        <>
          {data.status === "past_due" && (
            <section className="billing-alert">
              <h2>Payment needs attention</h2>
              <p>
                Update your payment method to resolve the outstanding invoice.
              </p>
              <button onClick={() => open("payment-recovery")}>
                Resolve payment
              </button>
            </section>
          )}
          {data.status === "canceling" && (
            <p className="billing-alert">
              Cancellation is scheduled
              {data.periodEnd
                ? " for " + new Date(data.periodEnd).toLocaleDateString()
                : " at the end of this billing period"}
              .<button onClick={() => open("resume")}>Keep subscription</button>
            </p>
          )}
          {tab === "Overview" && (
            <div className="billing-grid">
              <section className="panel lib-card">
                <Layers />
                <small>Current plan</small>
                <h2>{current?.name ?? data.planId}</h2>
                <p>
                  {data.status} · billed {data.interval}
                </p>
                {data.periodEnd && (
                  <p>
                    Current period ends{" "}
                    {new Date(data.periodEnd).toLocaleDateString()}
                  </p>
                )}
                <button className="primary" onClick={() => show("Plans")}>
                  Compare plans
                </button>
                <button
                  disabled={
                    data.planId === "free" || data.mode === "unconfigured"
                  }
                  onClick={() => open("cancel")}
                >
                  Cancel subscription
                </button>
              </section>
              <section className="panel lib-card">
                <h2>Usage this period</h2>
                {data.usage.length ? (
                  data.usage.map((item) => (
                    <div className="billing-usage" key={item.label}>
                      <strong>{item.label}</strong>
                      <span>
                        {item.used} / {item.limit ?? "Unlimited"}
                      </span>
                      {item.limit !== null && (
                        <progress
                          aria-label={item.label}
                          max={item.limit}
                          value={Math.min(item.used, item.limit)}
                        />
                      )}
                      {item.limit !== null && item.used >= item.limit * 0.8 && (
                        <p>
                          {item.used >= item.limit
                            ? "Limit reached"
                            : "Approaching your limit"}
                          <button
                            onClick={() => {
                              const upgrade = data.plans.find(
                                (plan) =>
                                  plan.monthly > (current?.monthly ?? 0),
                              );
                              if (upgrade) open("checkout", upgrade);
                              else show("Plans");
                            }}
                          >
                            View upgrade options
                          </button>
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <p>Usage details are unavailable.</p>
                )}
              </section>
            </div>
          )}
          {tab === "Plans" && (
            <>
              <div className="billing-cycle" aria-label="Billing interval">
                <button
                  aria-pressed={interval === "monthly"}
                  onClick={() => period("monthly")}
                >
                  Monthly
                </button>
                <button
                  aria-pressed={interval === "yearly"}
                  onClick={() => period("yearly")}
                >
                  Yearly
                </button>
              </div>
              <div className="lib-grid">
                {data.plans.map((plan) => (
                  <article
                    className={
                      "panel lib-card billing-plan " +
                      (plan.id === data.planId ? "billing-current" : "")
                    }
                    key={plan.id}
                  >
                    <small>
                      {plan.id === data.planId
                        ? "Your current plan"
                        : "Available plan"}
                    </small>
                    <h2>{plan.name}</h2>
                    <p>{plan.description}</p>
                    <strong className="billing-price">
                      {money(plan[interval], plan.currency)}
                    </strong>
                    <span> / {interval === "yearly" ? "year" : "month"}</span>
                    <ul>
                      {plan.features.map((feature) => (
                        <li key={feature}>
                          <Check />
                          {feature}
                        </li>
                      ))}
                    </ul>
                    <button
                      className="primary"
                      disabled={
                        data.mode === "unconfigured" ||
                        (plan.id === data.planId && interval === data.interval)
                      }
                      onClick={() =>
                        open(
                          plan.monthly < (current?.monthly ?? 0)
                            ? "downgrade"
                            : "checkout",
                          plan,
                        )
                      }
                    >
                      {plan.id === data.planId && interval === data.interval
                        ? "Current plan"
                        : plan.monthly < (current?.monthly ?? 0)
                          ? "Review downgrade"
                          : "Choose plan"}
                    </button>
                  </article>
                ))}
              </div>
              <section className="panel lib-card">
                <LockKeyhole />
                <h2>Need more capacity?</h2>
                <p>
                  Review the included features before changing your plan.
                  Checkout confirms the final tax and total.
                </p>
                <button
                  onClick={() => {
                    const plan = data.plans.find(
                      (item) => item.id !== data.planId,
                    );
                    if (plan) open("checkout", plan);
                  }}
                >
                  Explore upgrades
                </button>
              </section>
            </>
          )}
          {tab === "Payment & invoices" && (
            <>
              <section className="panel lib-card">
                <h2>Payment method</h2>
                {data.payment ? (
                  <p>
                    {data.payment.brand} ending {data.payment.last4} · Expires{" "}
                    {data.payment.expiry}
                  </p>
                ) : (
                  <p>No payment method is available.</p>
                )}
                <button onClick={() => open("payment-method")}>
                  Manage payment method
                </button>
                <p>
                  Payment details are entered through the secure billing
                  service.
                </p>
              </section>
              <section className="panel lib-card">
                <h2>Billing history</h2>
                {data.invoices.length ? (
                  <div className="billing-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Invoice</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.invoices.map((invoice) => (
                          <tr key={invoice.id}>
                            <td>
                              {new Date(invoice.date).toLocaleDateString()}
                            </td>
                            <td>{money(invoice.amount, invoice.currency)}</td>
                            <td>{invoice.status}</td>
                            <td>
                              {data.mode === "local" && workspace ? (
                                <a
                                  href={
                                    "/api/workspaces/" +
                                    workspace +
                                    "/billing/invoices/" +
                                    encodeURIComponent(invoice.id)
                                  }
                                  download
                                >
                                  Download local invoice
                                </a>
                              ) : invoice.url ? (
                                <InvoiceLink url={invoice.url} />
                              ) : (
                                "Awaiting invoice"
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>Your invoices will appear after a payment.</p>
                )}
              </section>
            </>
          )}
        </>
      )}
      <Overlay panel={dialog} title="subscription change">
        <h2>
          {action === "cancel"
            ? "Cancel subscription?"
            : action === "downgrade"
              ? "Review downgrade"
              : action === "checkout"
                ? "Review your plan"
                : "Manage billing"}
        </h2>
        {chosen && (
          <>
            <h3>{chosen.name}</h3>
            <p>
              {money(chosen[interval], chosen.currency)} /{" "}
              {interval === "yearly" ? "year" : "month"}
            </p>
          </>
        )}
        <p>
          {action === "cancel" || action === "downgrade"
            ? "Your drafts remain available. The billing service confirms the effective date and any changes to your limits."
            : "Confirm the plan and billing interval before continuing."}
        </p>
        <label className="billing-check">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => confirm(event.target.checked)}
          />
          I reviewed this billing change.
        </label>
        <div className="lib-actions">
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            Go back
          </button>
          <button
            className="primary"
            disabled={!confirmed || busy || !!destination}
            onClick={submit}
          >
            {busy ? "Preparing secure billing…" : "Continue securely"}
          </button>
        </div>
        {destination?.startsWith("/billing/local?") ? (
          <Link className="primary" href={destination}>
            Open local billing sandbox <ArrowUpRight />
          </Link>
        ) : (
          destination && (
            <a
              className="primary"
              href={destination}
              rel="noopener noreferrer"
              target="_blank"
            >
              Open secure billing <ArrowUpRight />
            </a>
          )
        )}
        {error && <p role="alert">{error}</p>}
      </Overlay>
    </main>
  );
}
function InvoiceLink({ url }: { url: string }) {
  let href: string;
  try {
    href = safeUrl(url);
  } catch {
    return <span>Invoice unavailable</span>;
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      Download invoice
    </a>
  );
}
