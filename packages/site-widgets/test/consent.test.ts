import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasConsent, onConsentChange, readConsent, saveConsent, unblock } from "../src/consent/store";
import { acceptAll, initConsent, rejectAll } from "../src/consent/index";
import { destroy } from "../src/index";

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = "";
  delete window.gtag;
  destroy();
});

const shadow = () => document.getElementById("sw-root")!.shadowRoot!;

describe("storage", () => {
  it("saves and reads a versioned choice", () => {
    saveConsent({ analytics: true });
    expect(readConsent()).toMatchObject({ v: 1, necessary: true, analytics: true, marketing: false, functional: false });
    expect(hasConsent("analytics")).toBe(true);
    expect(hasConsent("marketing")).toBe(false);
    expect(hasConsent("necessary")).toBe(true);
  });

  it("asks again after a version bump", () => {
    saveConsent({ analytics: true });
    expect(readConsent({ version: 2 })).toBeNull();
  });

  it("asks again after 12 months", () => {
    localStorage.setItem("consent", JSON.stringify({ v: 1, necessary: true, analytics: true, at: new Date(Date.now() - 366 * 864e5).toISOString() }));
    expect(readConsent()).toBeNull();
  });

  it("ignores broken storage", () => {
    localStorage.setItem("consent", "{oops");
    expect(readConsent()).toBeNull();
  });

  it("fires consent:change", () => {
    const cb = vi.fn();
    const off = onConsentChange(cb);
    saveConsent({ marketing: true });
    off();
    saveConsent({});
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0].marketing).toBe(true);
  });
});

describe("Consent Mode v2", () => {
  it("pushes an update matching the choice", () => {
    window.gtag = vi.fn();
    saveConsent({ analytics: true });
    expect(window.gtag).toHaveBeenCalledWith("consent", "update", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      functionality_storage: "denied",
      personalization_storage: "denied",
    });
  });
});

describe("unblocking", () => {
  it("runs only scripts and iframes of allowed categories", () => {
    document.body.innerHTML = `
      <script type="text/plain" data-consent="analytics" id="a">window.__a = 1</script>
      <script type="text/plain" data-consent="marketing" id="m">window.__m = 1</script>
      <iframe data-consent="marketing" data-src="about:blank"></iframe>`;
    unblock({ analytics: true, marketing: false, functional: false });
    const a = document.getElementById("a") as HTMLScriptElement;
    expect(a.type).toBe("");
    expect(a.hasAttribute("data-consent")).toBe(false);
    expect((document.getElementById("m") as HTMLScriptElement).type).toBe("text/plain");
    expect(document.querySelector("iframe")!.getAttribute("src")).toBeNull();

    unblock({ analytics: true, marketing: true, functional: false });
    expect(document.querySelector("iframe")!.getAttribute("src")).toBe("about:blank");
  });
});

describe("banner", () => {
  it("shows on first visit with Reject and Accept side by side", () => {
    initConsent({ privacyUrl: "/privacy" });
    const bn = shadow().querySelector(".bn")!;
    const labels = [...bn.querySelectorAll("button")].map((b) => b.textContent);
    expect(labels).toEqual(["Manage", "Reject All", "Accept All"]);
    expect(bn.querySelector("a")!.getAttribute("href")).toBe("/privacy");
  });

  it("Accept All saves, hides banner, shows cookie button + toast", () => {
    initConsent();
    acceptAll();
    expect(readConsent()).toMatchObject({ functional: true, analytics: true, marketing: true });
    expect(shadow().querySelector(".bn")).toBeNull();
    expect(shadow().querySelector(".ck")!.getAttribute("aria-label")).toBe("Cookie settings");
    expect(shadow().querySelector(".ts")!.textContent).toContain("All cookies allowed");
  });

  it("Reject All stores everything off", () => {
    initConsent();
    rejectAll();
    expect(readConsent()).toMatchObject({ functional: false, analytics: false, marketing: false });
  });

  it("returning visitor gets no banner", () => {
    saveConsent({});
    initConsent();
    expect(shadow().querySelector(".bn")).toBeNull();
    expect(shadow().querySelector(".ck")).not.toBeNull();
  });

  it("escapes config text", () => {
    initConsent({ text: { title: "<img src=x onerror=alert(1)>" } });
    expect(shadow().querySelector(".bn img")).toBeNull();
  });
});

describe("preferences sheet", () => {
  it("lists only configured categories and saves switches", async () => {
    initConsent({ categories: ["analytics"] });
    shadow().querySelector<HTMLButtonElement>('[data-a="m"]')!.click();
    await vi.waitFor(() => expect(shadow().querySelector(".sh")).not.toBeNull());
    const switches = shadow().querySelectorAll<HTMLButtonElement>(".sh [role=switch]");
    expect(switches).toHaveLength(1);
    switches[0].click();
    expect(switches[0].getAttribute("aria-checked")).toBe("true");
    shadow().querySelector<HTMLButtonElement>('[data-a="s"]')!.click();
    expect(readConsent()).toMatchObject({ analytics: true, marketing: false });
    expect(shadow().querySelector(".sh")).toBeNull();
  });
});
