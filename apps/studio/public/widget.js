(() => {
  "use strict";
  const script = document.currentScript;
  if (!(script instanceof HTMLScriptElement)) return;
  const slug = script.dataset.slug;
  if (!slug || !/^[-a-z0-9]{1,120}$/.test(slug)) return;
  try {
    const origin = new URL(script.dataset.widgetOrigin || script.src).origin;
    const url = new URL(origin);
    if (
      url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      )
    )
      return;
    const frame = document.createElement("iframe");
    frame.src = origin + "/w/" + encodeURIComponent(slug) + "?src=embed";
    frame.title = script.dataset.title || "Interactive estimate";
    frame.loading = "lazy";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.style.cssText =
      "width:100%;min-height:720px;border:0;border-radius:20px;display:block";
    script.insertAdjacentElement("afterend", frame);
  } catch {
    return;
  }
})();
