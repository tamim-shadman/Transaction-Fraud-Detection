# FraudLens QA report

Tested on December 11, 2026 using the production Vite build in headless Chrome with reduced motion. The data is a synthetic research snapshot.

## City atlas validation

The Atlas suite reconciles all 64 combinations of four regions, four volume thresholds and four ranking metrics against the supplied city records. It checks how many locations appear, which city ranks highest, transaction volume and fraud counts. An additional workflow exercises search, near-city selection, reload, filtered CSV export, empty results and invalid query recovery.

Visual checks covered the desktop map, the 320-pixel stacked layout and dark mode. Map markers can overlap at dense locations. The searchable city list provides a keyboard-accessible alternative. Observed totals use the 836-city sample. Synthetic coordinates and distances are for exploration only.

Visual review caught dark navigation text on a dark background. Updated the sidebar color variables and checked normal and selected links in both themes. A local production build served the map under /Transaction-Fraud-Detection/ and preserved the Alaska filter after reload.

## Merchant risk map

Chrome checked all 48 combinations of relative risk, minimum event count and minimum volume against the supplied merchant data. Record counts, transactions, events and weighted observed rates matched for every combination. The threshold shortcuts showed 337, 50 and 7 records. Selecting 2× opened seven records.

The regression suite verified the 31-row investigation shortcut, CSV row count and relative risk column, rank navigation, axis switching, selection after reload, opening a review, collapsing and expanding the map, empty results, disabled export and invalid query values. An additional manual browser check selected a point and confirmed the matching rank. The five-width light and dark sweep checks rendering and page overflow. Overlapping points can be reached through the ranked selector.

## Weekly explorer and category comparison

The new workflow covers the peak rate, partial last week, event peak after reload, weekly CSV row count, 14 category rows, comparison export and the travel merchant filter. A local build with the repository base path retained the selected category and 50 merchant records after a reload. The Pages workflow now passes the base path to Vite directly. Hosted deployment has not been exercised.

## Final result

**290 of 300 route checks and 12 of 12 workflow groups passed.** TypeScript and the production build passed. All eight findings below were addressed within the tested scope. The local Vite instance also served the updated overview and merchant review pages.

[Initial route failures](fraudlens-qa-initial.json) · [Final results](fraudlens-qa-final.json) · [Browser test runner](../app/qa.cjs)

## Initial run

286 of 290 views passed. The matrix covered all 29 routes in light and dark themes at 320, 390, 768, 1024 and 1440 pixels wide. Each check inspected page errors, HTTP failures, console errors, document overflow, empty chart canvases, broken images and visible buttons or links without labels.

Six additional checks passed. These covered dataset reconciliation, dashboard links and CSV export, merchant filtering and pagination, comparison limits and Escape, local watchlist and note privacy, and mobile navigation with theme persistence. Merchant, category and weekly counts each sum to 1,852,394 transactions and 9,651 fraud events. The 700 merchant-category pairs are unique.

## Issues recorded before remediation

| ID | Priority | Reproduction and expected result |
| --- | --- | --- |
| 01 | High | Open the presentation at 320 or 390 px. Its 487 px document width pushes controls off screen in both themes. All ten slides and their controls should fit. |
| 02 | High | Compare the 1% capture and model figures in the report, slides, copilot and activity feed with the holdout tables. Older examples present 84.32% as measured dollar capture and 0.9124 as a benchmark. The measured full model scored 0.5575 test PR-AUC and 0.9677 ROC-AUC. The top 5,557 test rows contain 1,404 fraud events and 68.70% of test fraud dollars. The separate scenario assumptions need explicit labeling. |
| 03 | Medium | At 390 px the merchant table shows only selection and names. Show the key review metrics without requiring horizontal scrolling. |
| 04 | Medium | On phones the search button shrinks to the icon width. Restore its tap area. |
| 05 | Medium | The activity chart's final bucket can be a single partial week even in four-week mode. Make the interval and partial coverage clear. |
| 06 | Medium | The mobile menu can obscure the selected page when the current route is chosen. Ensure it closes and keyboard focus returns to the trigger. |
| 07 | Medium | A malformed slide query could select a missing slide. The Space shortcut listened for the wrong key. Switching slides after the first scroll fix also triggered a React cleanup error. |
| 08 | High | A fixed APPROVED sign-off and unrelated check counts appeared on reports. The Markdown export retained an older ablation table after the initial correction. |

## Changes and evidence

- **01 and 07** — Presentation controls now wrap on narrow screens. Slide indexes have a valid fallback, Space advances slides and the scroll reset returns no cleanup value. The test opens an invalid link, enables speaker notes and visits all ten slides at 320 px.
- **02 and 08** — Report tables, JSON metrics and slide figures now take their model and review values from the bundled analysis. Updated the matching copilot responses and activity entry. The scenario lab retains a separate illustrative capture curve, which the interface identifies explicitly. The report shows its document status and review reminder. The export checks verify the dollar share against the source and reject the former duplicate values.
- **03 and 04** — At mobile widths each merchant has a two-column record with the fraud rate, adjusted risk, category, status and volume. A 32 px search target replaces the narrow icon. Verified in Chrome at 390 px.
- **05** — Chart text explains the December cutoff and the partial final week ending January 3. Aggregation controls and category measure persist in the URL. A separate live-server check saved a two-week dollar view, opened another route and restored the view. The first merchant link returned exactly one matching record.
- **06** — Selecting the active page closes the mobile drawer and returns focus to the menu trigger. Tested with the current overview route.

## Final workflow coverage

The ten automated groups cover totals, dashboard URL and export, filtered CSV and pagination, comparison limits, watchlist and review persistence, mobile search and theme, all slides with notes, report preview and exports, navigation focus, and malformed filters or storage. Notes are browser-local, excluded from exported data and share URLs. A damaged local review store stays untouched on failed saves.

## Scope

The test runner is app/qa.cjs. Run npm run build followed by node qa.cjs from app with Playwright available and CHROME_PATH set for a system Chrome installation. Screenshots and machine-readable results are generated in dist/qa. The matrix checks initial rendering, not every possible action on every route. Manual review covers selected mobile and desktop screenshots and headline metric consistency. It does not validate the original notebook, externally supplied artifacts, every historical narrative, native devices or other browser engines.
