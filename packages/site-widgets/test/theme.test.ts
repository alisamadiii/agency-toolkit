import { afterEach, expect, it } from "vitest";
import { destroyHost, shadow } from "../src/shared/host";

afterEach(destroyHost);
const v = (k: string) => document.getElementById("sw-root")!.style.getPropertyValue("--" + k);

it("white text on dark accents, ink on light accents", () => {
  shadow({ accent: "#0071E3", theme: "light" });
  expect(v("on")).toBe("#fff");
  destroyHost();
  shadow({ accent: "#FFD60A", theme: "light" });
  expect(v("on")).toBe("#1D1D1F");
  expect(v("atx-l")).toBe("#1D1D1F");
});

it("dark theme sets data-dark", () => {
  shadow({ theme: "dark" });
  expect(document.getElementById("sw-root")!.hasAttribute("data-dark")).toBe(true);
});
