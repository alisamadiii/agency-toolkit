import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULTS, isActive, pickProfile } from "../src/a11y/state";
import { initA11y, setA11y, getState } from "../src/a11y/index";
import { destroy } from "../src/index";

const html = document.documentElement;
const shadow = () => document.getElementById("sw-root")!.shadowRoot!;

beforeEach(() => {
  localStorage.clear();
  html.className = "";
  document.body.innerHTML = "";
  destroy();
});

describe("profiles", () => {
  it("apply their set on top of defaults", () => {
    expect(pickProfile({ ...DEFAULTS, heads: true }, "low")).toEqual({ ...DEFAULTS, size: 2, color: "high", links: true, profile: "low" });
  });
  it("picking the active profile clears it", () => {
    expect(pickProfile(pickProfile(DEFAULTS, "dys"), "dys")).toEqual(DEFAULTS);
  });
  it("isActive detects any change", () => {
    expect(isActive(DEFAULTS)).toBe(false);
    expect(isActive({ ...DEFAULTS, guide: true })).toBe(true);
    expect(isActive({ ...DEFAULTS, size: 1 })).toBe(true);
  });
});

describe("widget", () => {
  it("applies classes, persists and shows the active dot", () => {
    initA11y();
    setA11y({ ...DEFAULTS, size: 2, color: "dark", links: true });
    expect(html.classList.contains("a11y-size")).toBe(true);
    expect(html.style.getPropertyValue("--a11y-scale")).toBe("1.3");
    expect(html.classList.contains("a11y-dark")).toBe(true);
    expect(html.classList.contains("a11y-links")).toBe(true);
    expect(JSON.parse(localStorage.getItem("a11y")!).color).toBe("dark");
    expect(shadow().querySelector(".ln")!.hasAttribute("data-on")).toBe(true);
    expect(document.getElementById("sw-a11y")).not.toBeNull();
  });

  it("hide images adds alt boxes, skipping decorative images", () => {
    document.body.innerHTML = '<main><img alt="A loaf"><img alt=""></main>';
    initA11y();
    setA11y({ ...DEFAULTS, noimg: true });
    const boxes = document.querySelectorAll(".a11y-alt");
    expect(boxes).toHaveLength(1);
    expect(boxes[0].textContent).toBe("Image: A loaf");
  });

  it("panel: single change deselects profile, reset clears", async () => {
    initA11y({ statementUrl: "/accessibility" });
    const ln = shadow().querySelector<HTMLButtonElement>(".ln")!;
    ln.click();
    await vi.waitFor(() => expect(shadow().querySelector(".pn")).not.toBeNull());
    expect(ln.getAttribute("aria-expanded")).toBe("true");
    const q = (s: string) => shadow().querySelector<HTMLButtonElement>(s)!;
    q('[data-p="low"]').click();
    expect(getState().profile).toBe("low");
    expect(q('[data-p="low"]').getAttribute("aria-pressed")).toBe("true");
    expect(q(".stp span").textContent).toBe("130%");
    q('[data-k="heads"]').click();
    expect(getState()).toMatchObject({ profile: null, heads: true, size: 2 });
    q('[data-m="mono"]').click();
    expect(q('[data-m="mono"]').getAttribute("aria-checked")).toBe("true");
    q('[data-a="r"]').click();
    expect(getState()).toEqual(DEFAULTS);
    expect(shadow().querySelector(".pn a")!.getAttribute("href")).toBe("/accessibility");
    q('[data-a="x"]').click();
    expect(shadow().querySelector(".pn")).toBeNull();
    expect(ln.getAttribute("aria-expanded")).toBe("false");
  });
});
