"use client";
import { useWorkspaceRefresh } from "../workspaces/refresh";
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
  CalendarDays,
  ReceiptText,
  ArrowRight,
  ChartNoAxesColumn,
  Info,
  Mail,
} from "lucide-react";
import { Overlay, Loader, Button, SectionSwitch } from "../controls";
import {
  money,
  safeUrl,
  validBilling,
  type Billing,
  type Plan,
} from "./contracts";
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
    <Suspense fallback={null}>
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
  const [fetchAttempt, retryFetch] = useState(0);
  useWorkspaceRefresh(() => {
    if (!busy && !loading) {
      warn("");
      retryFetch((n) => n + 1);
    }
  });
  useEffect(() => {
    wait(true);
    const controller = new AbortController();
    active.current = controller;
    const timer = setTimeout(() => {
      controller.abort();
      wait(false);
      warn("Billing request timed out. Please retry.");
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
  }, [endpoint, fetchAttempt]);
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
    if (!data || busy || data.mode === "unconfigured") return;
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
            ? "Your subscription changed. Retry billing before continuing."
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
  if (data?.demo && (data.subscribedPlanId ?? data.planId) === "free")
    return (
      <main className="billing billing-page">
        <header className="billing-head">
          <div>
            <h1>Free demo access</h1>
            <p>Everyone can create, publish and test unlimited tools during the demo. No payment is required.</p>
          </div>
        </header>
        <section className="bill-card">
          <h2>Workspace usage</h2>
          {data.usage.map((item) => (
            <div className="bill-row" key={item.label}>
              <strong>{item.label}</strong>
              <span>{item.used.toLocaleString()} / {item.limit ?? "Unlimited"}</span>
            </div>
          ))}
        </section>
      </main>
    );
  const current = data?.plans.find((plan) => plan.id === data.planId);
  const standardPlans =
    data?.plans.filter((plan) => plan.id !== "white_label") ?? [];
  const whiteLabel = data?.plans.find((plan) => plan.id === "white_label");
  const discount = Math.max(
    0,
    ...standardPlans.map((plan) =>
      plan.monthly > 0
        ? Math.round(100 * (1 - plan.yearly / (12 * plan.monthly)))
        : 0,
    ),
  );
  return (
    <main className="billing billing-page">
      <header className="billing-head">
        <div>
          <h1>Plans & billing</h1>
          <p>Track workspace usage, compare plans and manage payments.</p>
        </div>
        {current && (
          <span className="billing-badge">
            <Layers size={16} />
            {current.name} plan
          </span>
        )}
      </header>
      <SectionSwitch
        label="Billing sections"
        value={tab}
        options={["Overview", "Plans", "Payment & invoices"]}
        onChange={show}
      />
      {error && (
        <div role="alert" className="billing-alert">
          {error}
          <button
            onClick={() => {
              warn("");
              wait(true);
              retryFetch((n) => n + 1);
            }}
          >
            <RefreshCw />
            Reload billing
          </button>
        </div>
      )}
      {data?.mode && (data.mode === "local" || tab !== "Overview") && (
        <div className="billing-note">
          {data.mode === "unconfigured" ? (
            <Info size={17} />
          ) : (
            <ShieldCheck size={17} />
          )}
          {data.mode === "unconfigured"
            ? "Online payments are unavailable. You can still review plans and invoices."
            : (data.pricingNotice ??
              (data.mode === "local"
                ? "Local sandbox. No real charges."
                : "Secure billing by Polar."))}
        </div>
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
      {notice && <p role="status">{notice}</p>}
      {loading && !data ? (
        <Loader label="Loading billing" />
      ) : !data ? (
        <section className="bill-box">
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
              <button
                disabled={busy || data.mode === "unconfigured"}
                onClick={() => open("payment-recovery")}
              >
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
              .
              <button
                disabled={busy || data.mode === "unconfigured"}
                onClick={() => open("resume")}
              >
                Keep subscription
              </button>
            </p>
          )}
          {tab === "Overview" && (
            <div className="billing-grid">
              <section className="bill-box bill-summary">
                <div className="bill-row">
                  <span className="bill-symbol">
                    <Layers size={22} />
                  </span>
                  <span>Current plan</span>
                </div>
                <h2>{current?.name ?? data.planId}</h2>
                {data.planId === "free" ? (
                  <p>No subscription fees</p>
                ) : (
                  <p>
                    {data.status.replace("_", " ")} &middot; Billed{" "}
                    {data.interval}
                  </p>
                )}
                {data.periodEnd && (
                  <p>
                    Period ends {new Date(data.periodEnd).toLocaleDateString()}
                  </p>
                )}
                <div className="bill-links">
                  <Button onClick={() => show("Plans")}>
                    Compare plans <ArrowRight size={16} />
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => show("Payment & invoices")}
                  >
                    <ReceiptText size={16} />
                    View invoices
                  </Button>
                  {data.planId !== "free" && data.status !== "canceling" && (
                    <Button
                      variant="quiet"
                      disabled={data.mode === "unconfigured" || busy}
                      onClick={() => open("cancel")}
                    >
                      Cancel subscription
                    </Button>
                  )}
                </div>
              </section>
              <section className="bill-box bill-metrics">
                <div className="bill-row">
                  <ChartNoAxesColumn size={20} />
                  <h2>Usage this period</h2>
                </div>
                {data.usageResetsAt && (
                  <p className="bill-row">
                    <CalendarDays size={15} />
                    Monthly usage resets{" "}
                    {new Date(data.usageResetsAt).toLocaleDateString(
                      undefined,
                      {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        timeZone: "UTC",
                      },
                    )}{" "}
                    (UTC)
                  </p>
                )}
                {data.usage.length ? (
                  data.usage.map((item) => (
                    <UsageMeter
                      key={item.label}
                      item={item}
                      compare={() => show("Plans")}
                    />
                  ))
                ) : (
                  <p>Usage details are unavailable.</p>
                )}
              </section>
            </div>
          )}
          {tab === "Plans" && (
            <>
              <div className="bill-row bill-heading">
                <h2>Compare plans</h2>
                <SectionSwitch
                  label="Billing interval"
                  badge={
                    discount > 0
                      ? {
                          option: "Yearly",
                          text: "Up to " + discount + "% off",
                        }
                      : undefined
                  }
                  options={["Monthly", "Yearly"]}
                  value={interval === "monthly" ? "Monthly" : "Yearly"}
                  onChange={(value) =>
                    period(value === "Monthly" ? "monthly" : "yearly")
                  }
                />
              </div>
              <div className="bill-plans">
                {standardPlans.map((plan) => (
                  <article
                    className={
                      "bill-box billing-plan " +
                      (plan.id === data.planId ? "billing-current" : "")
                    }
                    key={plan.id}
                  >
                    <div className="bill-row">
                      <h3>{plan.name}</h3>
                      {plan.id === data.planId && (
                        <span className="billing-badge">
                          <Check size={14} />
                          Current
                        </span>
                      )}
                    </div>
                    <p>{plan.description}</p>
                    <div className="billing-price-line">
                      <strong className="billing-price">
                        {money(plan[interval], plan.currency)}
                      </strong>
                      <span> / {interval === "yearly" ? "year" : "month"}</span>
                    </div>
                    {interval === "yearly" &&
                      plan.yearly < plan.monthly * 12 && (
                        <small>
                          Save{" "}
                          {money(
                            plan.monthly * 12 - plan.yearly,
                            plan.currency,
                          )}{" "}
                          a year
                        </small>
                      )}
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
                        busy ||
                        (plan.id === data.planId &&
                          (interval === data.interval || plan.id === "free"))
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
                      {plan.id === data.planId &&
                      (interval === data.interval || plan.id === "free")
                        ? "Current plan"
                        : data.mode === "unconfigured"
                          ? "Checkout unavailable"
                          : plan.monthly < (current?.monthly ?? 0)
                            ? "Review downgrade"
                            : "Choose plan"}
                    </button>
                  </article>
                ))}
              </div>
              {whiteLabel && (
                <WhiteLabelRequest
                  plan={whiteLabel}
                  current={data.planId === whiteLabel.id}
                />
              )}
              {!data.plans.length && (
                <p>Plan details are currently unavailable.</p>
              )}
            </>
          )}
          {tab === "Payment & invoices" && (
            <>
              <section className="bill-box bill-payment">
                <span className="bill-symbol">
                  <CreditCard />
                </span>
                <div>
                  <h2>Payment method</h2>
                  {data.payment ? (
                    <p>
                      {data.payment.brand} ending {data.payment.last4} · Expires{" "}
                      {data.payment.expiry}
                    </p>
                  ) : (
                    <p>No payment method is available.</p>
                  )}
                </div>
                <Button
                  variant="outline"
                  disabled={data.mode === "unconfigured" || busy}
                  onClick={() => open("payment-method")}
                >
                  Manage payment method
                </Button>
              </section>
              <section className="bill-box bill-history">
                <div className="bill-row">
                  <ReceiptText size={19} />
                  <h2>Billing history</h2>
                </div>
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
                            <td>
                              <span
                                className="billing-badge"
                                data-state={invoice.status}
                              >
                                {invoice.status}
                              </span>
                            </td>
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
                  <div className="bill-empty">
                    <ReceiptText size={30} />
                    <strong>No invoices yet</strong>
                    <p>Your invoices will appear after a payment.</p>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}
      <Overlay
        panel={dialog}
        title="subscription change"
        className="billing-confirm-dialog"
      >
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
        <div className="dialog-actions">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Go back
          </Button>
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
function WhiteLabelRequest({
  plan,
  current,
}: {
  plan: Plan;
  current: boolean;
}) {
  const email = process.env.NEXT_PUBLIC_WHITE_LABEL_EMAIL?.trim();
  const recipient =
    email && /^[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)
      ? email
      : null;
  const subject = current
    ? "White-label plan inquiry"
    : "White-label pricing request";
  const body =
    "Hello BuildKit,\n\nI would like to discuss a White-label plan.\n\nCompany: \nNumber of clients: \nBranding requirements: ";
  return (
    <section className="bill-custom" aria-labelledby="white-label-title">
      <div>
        <div className="bill-row">
          <h3 id="white-label-title">{plan.name}</h3>
          <span className="billing-badge">
            {current ? "Current plan" : "Pricing on request"}
          </span>
        </div>
        <p>{plan.description}</p>
        <ul>
          {plan.features.map((feature) => (
            <li key={feature}>
              <Check size={15} />
              {feature}
            </li>
          ))}
        </ul>
      </div>
      {recipient ? (
        <a
          className="primary"
          href={
            "mailto:" +
            recipient +
            "?subject=" +
            encodeURIComponent(subject) +
            "&body=" +
            encodeURIComponent(body)
          }
        >
          <Mail size={17} />
          {current ? "Contact sales" : "Request pricing"}
        </a>
      ) : (
        <span className="billing-badge">Email requests unavailable</span>
      )}
    </section>
  );
}
function UsageMeter({
  item,
  compare,
}: {
  item: Billing["usage"][number];
  compare: () => void;
}) {
  const { label, used, limit } = item;
  const full = limit !== null && used >= limit;
  const near = limit !== null && used >= limit * 0.8;
  return (
    <div
      className="billing-usage"
      data-level={full ? "full" : near ? "near" : "normal"}
    >
      <div className="bill-row">
        <strong>{label}</strong>
        <span>
          {used.toLocaleString()} / {limit?.toLocaleString() ?? "Unlimited"}
        </span>
      </div>
      {limit !== null && (
        <progress
          aria-label={label}
          max={limit || 1}
          value={limit === 0 ? 1 : Math.min(used, limit)}
        />
      )}
      {near && (
        <div className="bill-row bill-limit">
          {full ? "Limit reached" : "Approaching your limit"}
          <button onClick={compare}>
            View upgrade options <ArrowRight size={13} />
          </button>
        </div>
      )}
    </div>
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
