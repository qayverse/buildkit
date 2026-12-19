import { useEffect } from "react";

const leaving = "buildkit:leave-editor";
const signedOut = "buildkit:signed-out";

// Programmatic navigation (search and sign-out) bypasses Next links.
export function confirmEditorExit() {
  return window.dispatchEvent(new Event(leaving, { cancelable: true }));
}

export function finishSignOut() {
  window.dispatchEvent(new Event(signedOut));
}

export function useUnsavedDraft(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const original = new URL(location.href);
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    function confirmLeave(event: Event) {
      if (
        !window.confirm(
          "Leave without saving? Your unsaved tool changes will be lost.",
        )
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    function sameEditor(url: URL) {
      return (
        url.origin === original.origin &&
        url.pathname === original.pathname &&
        url.search === original.search
      );
    }
    document.addEventListener(
      "click",
      (event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        const link =
          event.target instanceof Element
            ? event.target.closest("a[href]")
            : null;
        if (
          !(link instanceof HTMLAnchorElement) ||
          link.hasAttribute("download") ||
          link.getAttribute("aria-disabled") === "true" ||
          (link.target && link.target !== "_self")
        )
          return;
        const url = new URL(link.href);
        if (url.origin === original.origin && !sameEditor(url))
          confirmLeave(event);
      },
      options,
    );
    window.addEventListener(leaving, confirmLeave, options);
    window.addEventListener(signedOut, () => controller.abort(), options);
    window.addEventListener(
      "beforeunload",
      (event) => {
        event.preventDefault();
        event.returnValue = true;
      },
      options,
    );

    // Same-document history traversal does not fire beforeunload.
    if ("navigation" in window && window.navigation instanceof EventTarget) {
      window.navigation.addEventListener(
        "navigate",
        (event) => {
          if (
            !event.cancelable ||
            !("navigationType" in event) ||
            event.navigationType !== "traverse" ||
            !("destination" in event)
          )
            return;
          const dest = event.destination;
          if (
            dest &&
            typeof dest === "object" &&
            "sameDocument" in dest &&
            dest.sameDocument &&
            "url" in dest &&
            typeof dest.url === "string" &&
            !sameEditor(new URL(dest.url))
          )
            confirmLeave(event);
        },
        options,
      );
    } else {
      const state = history.state;
      window.addEventListener(
        "popstate",
        (event) => {
          if (sameEditor(new URL(location.href))) return;
          confirmLeave(event);
          if (event.cancelBubble) history.pushState(state, "", original.href);
        },
        options,
      );
    }
    return () => controller.abort();
  }, [dirty]);
}
