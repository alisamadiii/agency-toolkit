# Acceptance checklist

## Cookie consent
- [ ] Matches screens 01–07 (desktop, bottom-left dark, phone, preferences, after choice).
- [ ] Nothing tracking runs before consent; scripts unblock by category after consent.
- [ ] Google Consent Mode v2 default denied, updated on every choice.
- [ ] Reject All and Accept All same size and prominence; Manage opens preferences.
- [ ] Strictly Necessary always on (no switch); other switches start off.
- [ ] Choice saved with version + date; asked again after 12 months or a version bump.
- [ ] Toast after a choice; cookie button bottom-left reopens preferences.
- [ ] Phone ≤600px: stacked full-width buttons, bottom sheet.
- [ ] Light/dark, accent per client, center/left position from config; unused categories hidden.
- [ ] Keyboard: Tab order, Esc closes the pop-up, focus trapped and returned.

## Accessibility widget
- [ ] Launcher variants: circle right, circle left (above the cookie button), side tab 100px from top. Never overlaps the cookie button.
- [ ] Panel matches screens 10–17; bottom sheet on phone.
- [ ] Every setting works as in SPEC table; widget itself unaffected.
- [ ] Profiles apply their set; changing a single setting deselects the profile; Reset clears all.
- [ ] Settings saved and applied before first paint on every page.
- [ ] Green active dot when anything is on.
- [ ] prefers-reduced-motion respected.
- [ ] Panel: role="dialog", focus trap, Esc, aria-expanded on launcher, switches use role="switch".
- [ ] No "ADA compliant" wording; statement link configurable.
