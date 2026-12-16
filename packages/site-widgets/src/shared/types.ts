export type Theme = "light" | "dark" | "auto";

/** Options shared by both widgets. */
export interface BaseConfig {
  /** Brand color, hex (`#0071E3`). */
  accent?: string;
  theme?: Theme;
}
