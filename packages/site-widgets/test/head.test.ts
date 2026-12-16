import { beforeEach, describe, expect, it } from "vitest";
import { headScript } from "../src/head";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
  document.getElementById("sw-a11y")?.remove();
  delete (window as any).gtag;
  delete (window as any).dataLayer;
});

const run = (cfg?: Parameters<typeof headScript>[0]) => new Function(headScript(cfg))();
const calls = () => ((window as any).dataLayer as IArguments[]).map((a) => [...a]);

describe("head script", () => {
  it("sets Consent Mode defaults to denied", () => {
    run();
    expect(calls()[0][0]).toBe("consent");
    expect(calls()[0][1]).toBe("default");
    expect(calls()[0][2]).toMatchObject({ analytics_storage: "denied", ad_storage: "denied", security_storage: "granted" });
    expect(calls()).toHaveLength(1);
  });

  it("updates right away for a returning visitor", () => {
    localStorage.setItem("consent", JSON.stringify({ v: 1, necessary: true, analytics: true, marketing: false, functional: false, at: new Date().toISOString() }));
    run();
    expect(calls()[1].slice(0, 2)).toEqual(["consent", "update"]);
    expect(calls()[1][2]).toMatchObject({ analytics_storage: "granted", ad_storage: "denied" });
  });

  it("applies saved a11y settings before paint", () => {
    localStorage.setItem("a11y", JSON.stringify({ size: 1, color: "high", read: true }));
    run();
    const h = document.documentElement;
    expect([...h.classList].sort()).toEqual(["a11y-high", "a11y-read", "a11y-size"]);
    expect(h.style.getPropertyValue("--a11y-scale")).toBe("1.15");
    expect(document.getElementById("sw-a11y")).not.toBeNull();
  });

  it("skips parts turned off", () => {
    localStorage.setItem("a11y", JSON.stringify({ read: true }));
    run({ consent: false, a11y: false });
    expect((window as any).dataLayer).toBeUndefined();
    expect(document.documentElement.classList.length).toBe(0);
  });
});
