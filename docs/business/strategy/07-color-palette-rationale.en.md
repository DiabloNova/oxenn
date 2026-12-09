# OXENN Color Palette Strategy and Application Guidance

**Document status:** Strategic proposal for evaluation; not final approval or a claim of product deployment  
**Repository:** `DiabloNova/oxenn`  
**Location:** `docs/business/strategy/`  
**Version:** 1.0  
**Date:** 2026-12-09  
**Source language:** English

## 1. Executive rationale

The supplied palette is built around four intended perceptions: **trust, clarity, calm, and productivity**. Blue is the action and orientation color; white and light-gray surfaces create a quiet, scannable workspace; green, yellow, red, and purple distinguish data and status meanings. The dark theme preserves the same semantic logic through near-black foundations, layered surfaces, and softened blue accents.

This is a credible direction for an analytical and management product because it favors legibility, predictability, and decision focus over visual spectacle. Color alone, however, cannot create trust or differentiation. Data quality, evidence transparency, consistent interface behavior, and actionable recommendations must substantiate the promise.

**Important adoption caveat:** A static inspection of the repository's `main` branch shows that OXENN's existing token system in `src/styles/tokens.css` uses a sky-blue and orange brand ramp and defines dark mode at `:root`. The supplied palette instead uses a Google-like blue and a different light/dark structure. This document therefore evaluates it as a **new proposal**, not as OXENN's current or deployed brand palette. Adoption requires an explicit decision about replacing or reconciling existing tokens and reviewing the complete product surface.

## 2. Psychological associations of the colors

Color associations are contextual rather than universal. Culture, contrast, saturation, surrounding elements, and prior experience affect interpretation. The following are design tendencies, not guaranteed user reactions.

| Color and sample | Common association | Recommended OXENN role | Misuse risk |
|---|---|---|---|
| Primary blue `#1a73e8`; dark-theme blue `#a8c7fa` | Trust, competence, stability, clarity, control | Primary actions, links, active selection, focus and interactive cues | Overuse can make the interface generic and overly familiar |
| Pale blue `#e8f0fe`; dark accent `#394457` | Calm, support, gentle focus, low-intensity emphasis | Selected backgrounds, active navigation, guidance and neutral highlights | Turning every card and region blue erases hierarchy |
| White `#ffffff` and dark foundation `#131314` | Simplicity, order, focus, reduced visual noise | Main application canvas and work surfaces | Excessive white can glare; excessive darkness can feel heavy |
| Grays `#f1f3f4`, `#dadce0`, `#5f6368` and dark equivalents | Neutrality, maturity, structure, lower visual noise | Dividers, secondary surfaces, lower-priority text and inactive controls | Weak contrast can make text or essential boundaries hard to perceive |
| Green `#34a853`; dark `#81c995` | Progress, confirmation, health, positive outcome | Success, completion, positive movement and verified states | Decorative use weakens its status meaning |
| Yellow `#fbbc05`; dark `#fde293` | Attention, caution, energy, pause | Non-critical warnings, risks to review and noteworthy items | Low-contrast text/icons; inappropriate use for critical failures |
| Red `#ea4335` and destructive red `#d93025`; dark `#f28b82` | Urgency, danger, stop, negative consequence | Errors, destructive actions, failed states and serious warnings | Frequent use creates visual anxiety and makes normal actions feel alarming |
| Purple `#a142f4`; dark `#d7aefb` | Creativity, complexity, exploration, innovation | A distinct analytical category or special capability when its meaning is stable | Labeling every AI-related element purple without a useful semantic reason |

### Why blue is the anchor

Blue is the palette's central choice because it can signal reliability and control without carrying the urgency of red or the caution of yellow. For a product that brings findings, analysis, and recommendations together, blue should be the **color of action and orientation**, not a color used to paint the entire interface.

## 3. The combined brand emotion

The palette's strength comes from the relationship between its colors:

1. **Blue + light neutrals:** combines trust with readability and calm, making the interface feel professional and low-friction.
2. **Blue + structural grays:** creates the impression of a disciplined work tool rather than a decorative marketing page.
3. **Green, yellow, and red as semantic colors:** separates status and outcome from primary action, helping users interpret data quickly.
4. **Purple as a restrained secondary color:** creates room for a distinct analytical or exploratory layer without displacing the blue identity.
5. **A dark theme with the same semantic logic:** supports longer sessions and low-light environments, provided surface hierarchy and text contrast remain clear.

**Desired brand emotion:** “A calm, precise, dependable analytical partner that turns complexity into clear decisions.”

The palette should not make OXENN feel cold, bureaucratic, generic, or like an anonymous dashboard. The intended visual voice is professional and human: precise but not rigid, intelligent but not theatrical, simple but not simplistic.

## 4. Differentiation in OXENN's industry

OXENN operates around product and market analysis, digital presence, and visibility in search and AI-answer environments. Users in these categories commonly encounter dashboards, metrics, charts, and dense reports. Sustainable visual differentiation does not come from using a stranger color; it comes from reducing cognitive load and turning data into decisions.

### Proposed competitive position

- **Against dense dashboards:** use neutral foundations and restrained blue to direct attention to the meaningful finding and next action.
- **Against visually flashy or effect-heavy tools:** favor clear hierarchy, readable charts, and meaningful status over constant gradients and glow.
- **Against generic work-management tools:** connect colors and visual patterns to evidence, confidence, opportunity, risk, and action—not merely task completion.
- **Against highly technical experiences:** whitespace, readable typography, and controlled emphasis make analysis understandable to managers and non-specialist users.

These are design differentiation hypotheses, not proven claims about competitors' interfaces or performance. Before publishing comparative claims, review real competitor products and record the evidence, version, and date.

### The Google visual-language resemblance risk

The combination of `#1a73e8`, neutral grays, and green/yellow/red/purple chart colors strongly recalls Google's product visual language. Familiarity can reduce learning friction, but it can also limit brand distinctiveness.

To avoid imitation:
- Reserve blue for important actions and focal points.
- Build OXENN-specific layouts, iconography, charts, report patterns, and evidence displays.
- Assign stable meanings to chart colors rather than using them decoratively.
- Develop distinctive composition and illustration for marketing materials; changing the shade of blue alone is not enough.
- Do not reproduce recognizable Google product patterns wholesale.

## 5. Product application guidance

### 5.1 Surface hierarchy

| Surface | Light theme | Dark theme | Use |
|---|---|---|---|
| Main background | `#ffffff` | `#131314` | Application canvas |
| Card and overlay | `#ffffff` | `#1e1f20` | Cards, popovers and content surfaces |
| Secondary surface | `#f8f9fa` or `#f1f3f4` | `#282a2d` or `#2d2f31` | Sidebar, grouping and secondary controls |
| Border | `#dadce0` | `#444746` | Dividers and control boundaries |
| Primary text | `#1f1f1f` | `#e3e3e3` | Headings, body copy and primary data |
| Secondary text | `#5f6368` | `#9aa0a6` | Descriptions, metadata and lower-priority text |
| Primary action | `#1a73e8` | `#a8c7fa` | Primary button, link and active selection |
| Accent background | `#e8f0fe` | `#394457` | Selection, guidance and active region |

### 5.2 Buttons and actions

- Primary button: primary blue with white text in light mode; light blue with a suitably dark foreground in dark mode.
- Secondary button: neutral surface, high-contrast text, and a visible boundary.
- Low-emphasis action: text link or unfilled button with a clear interactive cue.
- Destructive action: red only for deletion, irreversible cancellation, or negative consequences—not for routine actions.
- Keyboard focus: a clearly visible blue focus ring; do not rely on a barely perceptible color shift.

### 5.3 Status and feedback

| Status | Suggested color | Example |
|---|---|---|
| Success / verified | Green | Assessment completed; connection verified |
| Needs attention | Yellow | Data is incomplete; further review is needed |
| Error / failure | Red | Analysis run failed |
| Information / selection | Blue | New source added; active section |
| Special category | Purple | A defined analysis type or data group with stable meaning |

Every status must also include text, an icon, or another cue. Users must never have to distinguish a status by color alone.

### 5.4 Charts and data

The five chart colors should retain a stable order and meaning:
- Chart 1: blue `#4285f4` — primary series or key metric.
- Chart 2: green `#34a853` — positive comparison series or progress.
- Chart 3: yellow `#fbbc05` — series requiring attention.
- Chart 4: red `#ea4335` — negative series, risk, or decline.
- Chart 5: purple `#a142f4` — supplementary series or independent category.

Use the defined lighter counterparts in dark mode. A series should not change color between charts without a reason. Multi-series charts should also provide direct labels, legends, patterns or distinct shapes, and textual explanations—especially for users with color-vision deficiencies.

### 5.5 Sidebar and navigation

- Make the sidebar subtly different from the main canvas; it should not become visually dominant.
- Indicate the active item with a pale-blue background and darker blue text in light mode; use a blue-gray surface and light-blue text in dark mode.
- Use the selection marker, icon, and text together to make the active state clear.
- Avoid assigning unrelated colors to every navigation icon.

### 5.6 Marketing pages and external identity

- Use blue for interactive headings, links, and the primary call to action—not for every heading and background.
- Let neutral surfaces create room for real content, charts, and illustration.
- Use green, yellow, red, and purple in marketing pages only when they carry a clear meaning.
- Make the external identity more distinctive through composition, data illustration, chart style, iconography, and typography rather than relying on blue alone.

## 6. Accessibility and legibility

1. Test contrast for normal text, large text, controls, and focus indicators against the project's accessibility target; familiar colors do not guarantee conformance.
2. White text on light blue `#a8c7fa` in dark mode is not an appropriate default. Select foreground colors based on the actual background and text size.
3. Do not assume bright yellow and green chart colors are suitable for small text on white. They may work for chart lines or large surfaces, but must be measured.
4. Gray boundaries must remain sufficiently visible to identify controls and interactive components.
5. Statuses and charts must also be distinguishable through text, shape, icons, or patterns.
6. Test light and dark themes separately; passing contrast in one theme does not guarantee the other.
7. Measure the contrast ratio of every real color pairing in the final implementation. This document is not a technical accessibility audit.

## 7. Consistency and color governance

- Each semantic color must have a primary role; contradictory roles for the same color are discouraged.
- Keep status colors distinct from decorative colors.
- Use the primary color selectively so it retains emphasis.
- Keep chart-series colors consistent across reports and screens.
- Light and dark themes must share semantic meaning even when their actual color values differ.
- Do not add colors without a functional rationale, semantic name, light/dark value, and contrast review.
- Any palette change must include review of key pages, forms, tables, charts, sidebars, error states, and keyboard focus.

## 8. Relationship to the repository's current color system

In the inspected snapshot of the `main` branch:
- `src/styles/tokens.css` defines a sky-blue brand ramp (`#0ea5e9` at level 500) and an orange accent ramp (`#f97316` at level 500).
- The same file places the dark theme at `:root` and light-theme values under `:root.light`.
- This proposal uses `#1a73e8`, neutrals close to Google's visual language, and a different light/dark model.

Before any code change, the following decisions must be explicit:
1. Does this palette fully replace the existing sky-blue/orange system, or is it only a visual reference for a redesign?
2. Should the product's default theme be light or dark? This document does not decide the product default.
3. Is the current orange removed, demoted to a secondary color, or retained for a distinct semantic role?
4. How should existing tokens map to the new semantic roles so that components do not consume competing or ambiguous color systems?

**Scope of this delivery:** strategic documentation only. No code, color token, interface variable, page, or product behavior has been changed.

## 9. Recommended decision

This palette is defensible for prototyping and evaluation because of its potential clarity, familiarity, legibility, and fit with an analytical tool. Its value depends on disciplined use: blue for orientation, neutrals for focus, status colors for meaning, and purple for restrained distinction.

However, its resemblance to Google's visual language and its incompatibility with OXENN's current tokens are real considerations. The recommendation is **conditional acceptance for prototyping and evaluation**, not immediate replacement of the existing color system. Before final approval, create representative dashboard, analytical report, chart, form, and light/dark-theme samples and assess distinctiveness, legibility, accessibility, and brand coherence.

---

## Internal sources reviewed

- `README.md` — OXENN product introduction and domain.
- `docs/business/strategy/01-positioning-and-narrative.fa.md` — positioning, audiences, value proposition, and boundaries for competitive claims.
- `src/styles/tokens.css` — current color system and tokens in the inspected `main` snapshot.
- `src/app/globals.css` — mapping of design tokens into the styling framework.

This document describes the proposed palette supplied in the request. It does not establish that the palette is deployed in the current product interface.
