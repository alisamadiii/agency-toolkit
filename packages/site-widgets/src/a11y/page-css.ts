// Page-level styles for the accessibility settings. Classes live on <html>;
// every rule skips the widget host so the widget never changes.
const S = "body>:not(#sw-root)";

export const PAGE_CSS = `html.a11y-size{font-size:calc(100% * var(--a11y-scale,1))}
.a11y-read ${S},.a11y-read ${S} *{font-family:"Atkinson Hyperlegible",Verdana,sans-serif!important}
.a11y-space ${S} *{letter-spacing:.05em!important;word-spacing:.12em!important;line-height:1.75!important}
.a11y-dark ${S}{filter:invert(.93) hue-rotate(180deg)}
.a11y-dark ${S} :is(img,video,picture,svg[role=img],[role=img]){filter:invert(1) hue-rotate(180deg)}
.a11y-high ${S},.a11y-high ${S} *{background-color:#000!important;color:#fff!important;border-color:#fff!important}
.a11y-high ${S} a{color:#FFE14D!important;text-decoration:underline!important}
.a11y-mono ${S}{filter:grayscale(1)}
.a11y-noimg ${S} :is(img,picture,video,[role=img]){display:none!important}
.a11y-alt{display:none;border:1.5px dashed #AEAEB2;border-radius:12px;padding:16px;align-items:center;justify-content:center;text-align:center;box-sizing:border-box;font-size:15px}
.a11y-noimg .a11y-alt{display:flex!important}
.a11y-text ${S} :is(img,picture,video,svg,iframe,canvas,.a11y-alt){display:none!important}
.a11y-text ${S} *{background:transparent!important;color:#1D1D1F!important;box-shadow:none!important}
.a11y-text ${S}{background:#fff!important}
.a11y-text main{max-width:680px!important;margin-inline:auto!important}
.a11y-still ${S} *{animation:none!important;transition:none!important;scroll-behavior:auto!important}
.a11y-links ${S} a{text-decoration:underline!important;text-underline-offset:3px;background:#FFF3B0!important;color:#1D1D1F!important;outline:2px solid #1D1D1F;border-radius:4px}
.a11y-high.a11y-links ${S} a{background:#FFE14D!important;color:#000!important;outline-color:#FFE14D}
.a11y-heads ${S} :is(h1,h2,h3,h4,h5,h6){outline:3px dashed var(--a11y-accent,#0071E3);outline-offset:6px;border-radius:4px}`;
