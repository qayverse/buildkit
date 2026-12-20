(() => {
  "use strict";
  const node = document.getElementById("widget-config");
  if (!node) return;
  const config = JSON.parse(node.textContent || "{}");
  const byId = (id) => document.getElementById(id);
  const form = byId("estimate"),
    contact = byId("contact");
  const failure = byId("failure"),
    feedback = byId("feedback");
  const base = config.api + "/api/v1/public/" + config.route;
  const locale = config.locale || "en";
  let current,
    visibility,
    timer,
    revision = 0,
    pending,
    submitting = false,
    complete = false;
  let key = crypto.randomUUID();
  const sessionId = crypto.randomUUID(),
    tracked = new Set();
  const copy = {
    en: {
      calculate: "Calculate estimate",
      send: "Send my request",
      loading: "Calculating your estimate…",
      ready: "Your estimate is ready. Review the details below.",
      saving: "Sending your request…",
      received: "Your request has been received.",
      missing: "Please review the highlighted details.",
      failed: "We could not reach the business. Please try again.",
      stale:
        "This estimate has changed. Load the latest version before continuing.",
    },
    ur: {
      calculate: "تخمینہ نکالیں",
      send: "درخواست بھیجیں",
      loading: "تخمینہ تیار ہو رہا ہے…",
      ready: "آپ کا تخمینہ تیار ہے۔",
      saving: "درخواست بھیجی جا رہی ہے…",
      received: "آپ کی درخواست موصول ہو گئی ہے۔",
      missing: "براہ کرم نمایاں معلومات دیکھیں۔",
      failed: "رابطہ نہیں ہو سکا۔ دوبارہ کوشش کریں۔",
      stale: "قیمت تبدیل ہو گئی ہے۔ تازہ تخمینہ لوڈ کریں۔",
    },
    ar: {
      calculate: "احسب التقدير",
      send: "أرسل الطلب",
      loading: "جار حساب التقدير…",
      ready: "تقديرك جاهز للمراجعة.",
      saving: "جار إرسال الطلب…",
      received: "تم استلام طلبك.",
      missing: "راجع التفاصيل المحددة.",
      failed: "تعذر الاتصال. حاول مجدداً.",
      stale: "تغير التقدير. حمّل أحدث إصدار.",
    },
    es: {
      calculate: "Calcular estimación",
      send: "Enviar solicitud",
      loading: "Calculando…",
      ready: "Tu estimación está lista.",
      saving: "Enviando…",
      received: "Hemos recibido tu solicitud.",
      missing: "Revisa los detalles marcados.",
      failed: "No pudimos conectar. Inténtalo de nuevo.",
      stale: "El presupuesto cambió. Carga la versión actual.",
    },
    nl: {
      calculate: "Bereken schatting",
      send: "Verstuur aanvraag",
      loading: "Schatting berekenen…",
      ready: "Je schatting is klaar.",
      saving: "Aanvraag verzenden…",
      received: "Je aanvraag is ontvangen.",
      missing: "Controleer de gemarkeerde gegevens.",
      failed: "Verbinding mislukt. Probeer opnieuw.",
      stale: "De schatting is gewijzigd. Laad de nieuwste versie.",
    },
  };
  const text = () => copy[locale] || copy.en;
  function values() {
    const result = Object.create(null);
    for (const field of config.fields) {
      const inputs = [...form.querySelectorAll("[data-field]")].filter(
        (input) => input.dataset.field === field.id,
      );
      if (field.type === "multi_select")
        result[field.id] = inputs
          .filter((input) => input.checked)
          .map((input) => input.value);
      else if (field.type === "radio")
        result[field.id] = inputs.find((input) => input.checked)?.value || "";
      else if (field.type === "boolean")
        result[field.id] = !!inputs[0]?.checked;
      else {
        const value = inputs[0]?.value ?? "";
        if (value !== "")
          result[field.id] = ["number", "range"].includes(field.type)
            ? Number(value)
            : value;
      }
    }
    return result;
  }
  if (config.wedding) {
    const date = form.querySelector('[data-field="date"]');
    date.type = "date";
    date.min = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Karachi",
    }).format(new Date());
    const format = (value) =>
      "Rs. " +
      Number(value).toLocaleString("en-PK", { maximumFractionDigits: 2 });
    const menu = form.querySelector('[data-row="menu"]');
    const subtitle = document.createElement("output");
    subtitle.className = "menu-price";
    menu.append(subtitle);
    const refresh = () => {
      const { menu, guests } = values();
      const rate = config.wedding.menu.find(
        (o) => o.value === menu,
      )?.priceDelta;
      subtitle.textContent =
        rate && Number.isInteger(guests) && guests >= 150 && guests <= 800
          ? "Menu only · " +
            guests +
            " × " +
            format(rate) +
            " = " +
            format(guests * rate)
          : "Enter 150 to 800 guests to compare menus.";
    };
    for (const key of ["menu", "extras"]) {
      const row = form.querySelector('[data-row="' + key + '"]');
      row.classList.add("event-options");
      for (const choice of row.querySelectorAll("input")) {
        const option = config.wedding[key].find(
          (o) => o.value === choice.value,
        );
        const label = choice.closest("label");
        const body = document.createElement("span");
        const price = document.createElement("strong");
        price.textContent =
          option.label +
          " · " +
          format(option.priceDelta) +
          (key === "menu" ? " per guest" : "");
        body.append(price);
        if (key === "menu") {
          const dishes = document.createElement("small");
          dishes.textContent = option.description || "";
          body.append(dishes);
        }
        label.replaceChildren(choice, body);
      }
    }
    refresh();
    form.addEventListener("input", refresh);
    byId("contact-value").type = "tel";
    byId("contact-value").pattern = "[+]?[0-9 ]{10,20}";
    byId("whatsapp").textContent = "Open WhatsApp to ask about availability";
  }
  const params = new URLSearchParams(location.search);
  const source =
    window.self !== window.top ||
    params.has("embed") ||
    params.get("src") === "embed"
      ? "embed"
      : params.get("src") === "qr"
        ? "qr"
        : "link";
  const device = matchMedia("(pointer: coarse)").matches
    ? Math.min(screen.width, screen.height) < 600
      ? "mobile"
      : "tablet"
    : "desktop";
  function dimensions() {
    return { source, device, geo: config.geo };
  }
  function evaluation(recordAnalytics) {
    const offers = [...byId("addons").querySelectorAll("input")];
    return {
      inputs: values(),
      versionChecksum: config.checksum,
      locale,
      recordAnalytics,
      firstEstimateAttempt:
        recordAnalytics && !tracked.has("start") ? true : undefined,
      context: recordAnalytics ? dimensions() : undefined,
      acceptedAddonIds: offers
        .filter((input) => input.checked)
        .map((input) => input.value),
      declinedAddonIds: offers
        .filter((input) => !input.checked)
        .map((input) => input.value),
    };
  }
  // Older API deployments reject the new analytics fields before evaluation.
  let legacyEstimate = false;
  async function api(path, body, signal, headers = {}) {
    if (legacyEstimate && (path === "/evaluate" || path === "/submissions")) {
      body = { ...body };
      delete body.context;
      delete body.firstEstimateAttempt;
    }
    const response = await fetch(base + path, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
      redirect: "error",
    });
    const result = await response.json();
    if (!response.ok) {
      if (
        path === "/evaluate" &&
        !legacyEstimate &&
        body.context &&
        response.status === 400 &&
        result.error?.code === "VALIDATION_ERROR" &&
        result.error.details?.some(
          (issue) =>
            issue.path === "body" && issue.code === "unrecognized_keys",
        )
      ) {
        legacyEstimate = true;
        return api(path, body, signal, headers);
      }
      if (response.status === 409) {
        current = undefined;
        contact.hidden = true;
        byId("reload").hidden = false;
        throw Error(text().stale);
      }
      if (response.status === 400 && submitting) {
        pending = undefined;
        form.querySelectorAll("input,select,button").forEach((input) => {
          input.disabled = false;
        });
        byId("addons")
          .querySelectorAll("input")
          .forEach((input) => {
            input.disabled = false;
          });
        contact.querySelectorAll("input,button").forEach((input) => {
          input.disabled = false;
        });
      }
      const wait = response.headers.get("Retry-After");
      throw Error(
        response.status === 429
          ? "Too many requests. Try again in " + (wait || "60") + " seconds."
          : result.error?.message || text().failed,
      );
    }
    return result;
  }
  function setVisibility(result) {
    if (!Array.isArray(result.visibleFieldIds)) throw Error(text().failed);
    form.querySelectorAll("[data-row]").forEach((row) => {
      row.hidden = !result.visibleFieldIds.includes(row.dataset.row);
    });
    form.querySelectorAll("[data-section]").forEach((section) => {
      section.hidden = !result.visibleSectionIds.includes(
        section.dataset.section,
      );
    });
  }
  const actions = byId("quote-actions"),
    directChat = byId("direct-wa"),
    openForm = byId("open-form");
  openForm?.addEventListener("click", () => {
    contact.hidden = !contact.hidden;
    openForm.setAttribute("aria-expanded", String(!contact.hidden));
    if (!contact.hidden) byId("name").focus();
  });
  function reset() {
    if (actions) actions.hidden = true;
    if (openForm) openForm.setAttribute("aria-expanded", "false");
    if (directChat) {
      directChat.hidden = true;
      directChat.removeAttribute("href");
    }
    byId("solar-size").hidden = true;
    if (config.wedding) byId("per-guest").textContent = "";
    current = undefined;
    contact.hidden = true;
    byId("total").textContent = "";
    byId("empty-result").hidden = false;
    byId("breakdown").replaceChildren();
    byId("range").textContent = "";
    byId("decisions").replaceChildren();
    feedback.textContent = "";
  }
  // A preselected option is not consent until the visitor confirms it.
  let analyticsAllowed;
  function track(eventType) {
    if (config.preview || !analyticsAllowed || tracked.has(eventType)) return;
    tracked.add(eventType);
    void api("/events", {
      eventId: crypto.randomUUID(),
      sessionId,
      eventType,
      versionChecksum: config.checksum,
      ...dimensions(),
      consent: true,
    }).catch(() => {
      tracked.delete(eventType);
    });
  }
  let started = false;
  function start() {
    if (config.preview) return;
    started = true;
    track("view");
    track("start");
  }
  function schedule() {
    if (submitting || complete) return;
    reset();
    clearTimeout(timer);
    visibility?.abort();
    const version = ++revision;
    timer = setTimeout(async () => {
      visibility = new AbortController();
      try {
        const result = await api(
          "/evaluate",
          evaluation(false),
          visibility.signal,
        );
        if (version === revision) setVisibility(result);
      } catch (error) {
        if (!visibility.signal.aborted && version === revision)
          failure.textContent = error.message || text().failed;
      }
    }, 450);
  }
  form.addEventListener("input", () => {
    start();
    schedule();
  });
  byId("privacy-open")?.addEventListener("click", () => {
    byId("analytics").checked = analyticsAllowed ?? true;
    byId("privacy").showModal();
  });
  byId("privacy")?.addEventListener("submit", () => {
    analyticsAllowed = byId("analytics").checked;
    track("view");
    if (started) track("start");
  });
  byId("reload").addEventListener("click", () => location.reload());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (complete || submitting || byId("calculate").disabled) return;
    start();
    clearTimeout(timer);
    visibility?.abort();
    ++revision;
    reset();
    failure.textContent = "";
    form.querySelectorAll(".error").forEach((node) => {
      node.textContent = "";
    });
    form
      .querySelectorAll("[aria-invalid]")
      .forEach((node) => node.removeAttribute("aria-invalid"));
    byId("calculate").disabled = true;
    feedback.textContent = text().loading;
    try {
      const request = evaluation(!config.preview),
        result = await api("/evaluate", request);
      if (request.firstEstimateAttempt) tracked.add("start");
      setVisibility(result);
      if (result.validationErrors.length) {
        for (const error of result.validationErrors) {
          const row = [...form.querySelectorAll("[data-row]")].find(
            (row) => row.dataset.row === error.fieldId,
          );
          if (row) {
            row.querySelector(".error").textContent = error.message;
            row
              .querySelectorAll("input,select")
              .forEach((input) => input.setAttribute("aria-invalid", "true"));
          }
        }
        feedback.textContent = "";
        failure.textContent = text().missing;
        form.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
      current = request;
      feedback.textContent = text().ready;
      byId("empty-result").hidden = true;
      const money = (value) =>
        new Intl.NumberFormat(result.localeContract.bcp47, {
          style: "currency",
          currency: result.currency,
        }).format(value);
      byId("total").textContent = config.results.kind
        ? ""
        : money(result.total);
      if (config.wedding)
        byId("per-guest").textContent =
          money(result.total / values().guests) +
          " per guest, including selected extras";
      if (
        !config.results.kind &&
        config.results.showRange &&
        result.rangeMin !== null
      )
        byId("range").textContent =
          money(result.rangeMin) + " – " + money(result.rangeMax);
      if (!config.results.kind && config.results.showBreakdown !== false)
        for (const item of result.breakdown) {
          const row = document.createElement("li");
          const label = document.createElement("span"),
            value = document.createElement("strong");
          label.textContent = item.label;
          value.textContent = money(item.amount);
          row.append(label, value);
          byId("breakdown").append(row);
        }
      for (const item of result.decisions.filter(
        (item) => item.outcomeType !== "addon",
      )) {
        const row = document.createElement("p");
        row.textContent = item.label + ": " + item.explanation;
        byId("decisions").append(row);
      }
      const addons = byId("addons");
      addons.querySelectorAll("label").forEach((node) => node.remove());
      addons.hidden = !result.addonOffers.length;
      for (const item of result.addonOffers) {
        const row = document.createElement("label"),
          input = document.createElement("input");
        input.type = "checkbox";
        input.value = item.id;
        input.checked = item.accepted;
        row.className = "choice";
        row.append(
          input,
          document.createTextNode(
            item.label +
              " · " +
              money(item.priceDelta) +
              " — " +
              item.explanation,
          ),
        );
        input.addEventListener("change", schedule);
        addons.append(row);
      }
      if (Number.isFinite(result.sampleKW)) {
        byId("solar-size").textContent =
          result.sampleKW +
          " kW illustrative package · An installer must verify sizing and price.";
        byId("solar-size").hidden = false;
      }
      if (actions) {
        actions.hidden = false;
        if (
          directChat &&
          /^https:\/\/wa\.me\/[1-9]\d{9,14}\?text=/.test(result.whatsappUrl)
        ) {
          directChat.href = result.whatsappUrl;
          directChat.hidden = false;
        } else if (!openForm)
          failure.textContent =
            "WhatsApp is unavailable. Please contact the business directly.";
      }
      contact.hidden = !!actions || config.lead.enabled === false;
      if (matchMedia("(max-width:720px)").matches) {
        byId("result-title").scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      }
    } catch (error) {
      feedback.textContent = "";
      failure.textContent = error.message || text().failed;
    } finally {
      byId("calculate").disabled = false;
    }
  });
  contact.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!current || submitting || complete || !contact.reportValidity()) return;
    failure.textContent = "";
    const viaWhatsApp = event.submitter?.id === "request-whatsapp";
    let chat = null;
    if (viaWhatsApp) {
      try {
        chat = window.open("about:blank", "_blank");
        if (chat) {
          chat.opener = null;
          chat.document.title = "Preparing your quote";
          chat.document.body.textContent =
            "Saving your enquiry before opening WhatsApp…";
        }
      } catch {
        chat?.close();
        chat = null;
      }
    }
    pending ||= {
      ...current,
      recordAnalytics: undefined,
      firstEstimateAttempt: undefined,
      context: dimensions(),
      notes: byId("event-note")?.value.trim() || undefined,
      name: byId("name").value.trim(),
      contact: byId("contact-value").value.trim(),
      termsAccepted: true,
      consentVersion: "2026-12-v1",
      honeypot: byId("website").value,
    };
    form.querySelectorAll("input,select,button").forEach((input) => {
      input.disabled = true;
    });
    byId("addons")
      .querySelectorAll("input")
      .forEach((input) => {
        input.disabled = true;
      });
    submitting = true;
    feedback.textContent = text().saving;
    contact.querySelectorAll("input,button").forEach((input) => {
      input.disabled = true;
    });
    try {
      const result = await api("/submissions", pending, undefined, {
        "Idempotency-Key": key,
      });
      complete = true;
      if (actions) actions.hidden = true;
      contact.hidden = true;
      byId("receipt").hidden = false;
      byId("receipt-code").textContent =
        "Reference: " +
        result.receiptCode +
        (result.outcome ? " · " + result.outcome : "");
      feedback.textContent =
        result.localeContract.receiptConfirmed || text().received;
      form.querySelectorAll("input,select,button").forEach((input) => {
        input.disabled = true;
      });
      if (
        result.whatsappUrl &&
        /^https:\/\/wa\.me\/[1-9]\d{5,14}\?text=/.test(result.whatsappUrl)
      ) {
        byId("whatsapp").href = result.whatsappUrl;
        byId("whatsapp").hidden = false;
        if (viaWhatsApp) {
          feedback.textContent =
            "Enquiry saved. If WhatsApp didn’t open, use the link above.";
          if (chat && !chat.closed) {
            try {
              chat.location.replace(result.whatsappUrl);
              chat = null;
            } catch {
              chat.close();
            }
          }
        }
      } else if (viaWhatsApp)
        feedback.textContent =
          "Enquiry saved. WhatsApp is unavailable. Keep your reference for follow-up.";
    } catch (error) {
      feedback.textContent = "";
      failure.textContent = error.message || text().failed;
      contact
        .querySelectorAll("button")
        .forEach((button) => (button.disabled = false));
      if (!pending) key = crypto.randomUUID();
    } finally {
      chat?.close();
      submitting = false;
    }
  });
  window.addEventListener(
    "pagehide",
    () => {
      clearTimeout(timer);
      visibility?.abort();
    },
    { once: true },
  );

  schedule();
})();
