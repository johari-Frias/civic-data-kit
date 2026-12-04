# Demo steps: both live apps in 3 minutes

This script shows Lease Check and Inspection Finder for New York City, Chicago and Austin. Every step was checked on 4 December 2026 with a headless Playwright script (Chromium, 1280 px wide) against the live apps of deployment job 8. The button and link names below are the names the live pages showed.

The apps read each city's portal when the page opens. The counts change when the city updates its data. The numbers below are examples from 4 December 2026. Say "for example" when you narrate them.

A city portal can be slow or not answer. The app then shows a saved copy and says so: "The city's data service did not answer. This shows a saved copy." with "Snapshot from" and the date of the copy (`docs/kiro-log.md`, deployment jobs 6 and 7). If that happens while you record, point to it. It is a good demo point.

## Before you record

1. Use a desktop browser at full width.
2. Open the Lease Check tab: <https://main.d1fslx9m5womam.amplifyapp.com>. Let it finish loading.
3. Leave the theme on "Device" or "Light", so the switch to dark shows on camera.
4. Open the empty-state address in step 9 once before recording to check that it still shows the empty state.
5. If you use a saved list from an earlier try, open "Saved places" and press "Remove" on each row first.

Backup report addresses, in case a search is slow:

| App | Place | Address |
|---|---|---|
| Lease Check | 411 WEST 24 STREET, New York | <https://main.d1fslx9m5womam.amplifyapp.com/report/?city=nyc&place=nyc%3Ahpd-building%3A31602> |
| Lease Check | 4335 W MAYPOLE AVE, Chicago | <https://main.d1fslx9m5womam.amplifyapp.com/report/?city=chicago&place=chicago%3Aproperty-group%3A1504> |
| Lease Check | 8205 SAM RAYBURN DR, Austin | <https://main.d1fslx9m5womam.amplifyapp.com/report/?city=austin&place=austin%3Aparcel%3A0235150803> |
| Inspection Finder | 5 NAPKIN BURGER, New York | <https://main.d2hc4syzeeboag.amplifyapp.com/report/?city=nyc&place=nyc%3Acamis%3A41460077> |
| Inspection Finder | AMERICANO 1816, Chicago | <https://main.d2hc4syzeeboag.amplifyapp.com/report/?city=chicago&place=chicago%3Alicense%3A2939260> |
| Inspection Finder | Buffet Palace, Austin | <https://main.d2hc4syzeeboag.amplifyapp.com/report/?city=austin&place=austin%3Afacility%3A11798933> |

## Timing

| Time | Step |
|---|---|
| 0:00 to 0:08 | 1. Lease Check Home |
| 0:08 to 0:35 | 2. New York building report |
| 0:35 to 0:48 | 3. Ask the landlord |
| 0:48 to 0:58 | 4. Footer and dark theme |
| 0:58 to 1:12 | 5. Save, share and print |
| 1:12 to 1:20 | 6. Saved places |
| 1:20 to 1:28 | 7. Method and sources |
| 1:28 to 1:38 | 8. Chicago and Austin buildings |
| 1:38 to 1:45 | 9. Empty state |
| 1:45 to 2:15 | 10. Inspection Finder, New York |
| 2:15 to 2:30 | 11. Inspection Finder, Chicago and Austin |
| 2:30 to 2:45 | 12. Offline notice |
| 2:45 to 3:00 | 13. Close on the footer |

## Lease Check

### 1. Home

- The viewer sees "Lease Check", the headline "See a building's bones before you sign.", the "City" picker, the "Address" box and the "Check building" button.
- Below them are the links "How this works and where the data comes from" and "Saved places".
- Say: free to use, no sign-in.

### 2. New York: 411 WEST 24 STREET

- Click the "City" picker and choose "New York City".
- Type `411 West 24` in the "Address" box.
- Click the suggestion "411 WEST 24 STREET" (MANHATTAN).
- The viewer sees:
  - The title "Building check", the address, and the badge "Loaded now" with the load time.
  - A plain sentence first, then the counts. For example, on 4 December 2026: "3 things are still open here.", 3 open, 16 closed, most recent record Oct 28, 2026.
  - "By severity", with New York's own labels beside the shared levels: "City's label: C", "B" and "A", and "Not rated" with "EMERGENCY, IMMEDIATE EMERGENCY, NON EMERGENCY".
  - "Reports by year": one column per year. For example, on 4 December 2026 it ran from 1985 to 2026.
  - "What is still open", each record with "See the official record".
- Click "See all 19 reports" (the number changes with the data). The full list opens under "All records", with filters and "Showing 19 of 19 records".

### 3. Ask the landlord

- Scroll to "Ask the landlord".
- For example, on 4 December 2026 it listed:
  - "The city lists 3 open records that are not marked serious. Which of them have been fixed?"
  - "The city lists 2 open records that are more than a year old, the oldest from 1985. What is the plan for them?"
  - "The city received 3 complaints about this building in the last year. What were they about, and were they resolved?"
- Say: each question comes from the records and links to the records behind it.
- Scroll to "Where this comes from": "Housing complaints" and "Housing violations", each with its load time and "See the city's page".

### 4. Footer and dark theme

- Scroll to the footer.
- The viewer sees:
  - "These are the city's records. They are not a verdict, and this is not legal advice."
  - "The city wrote:" followed by New York's disclaimer, word for word, and "New York City's terms of use".
  - The link "How this works and where the data comes from".
  - "Theme", with "Device", "Light" and "Dark".
- Click "Dark". The page changes to the dark theme.

### 5. Save, share and print

- Scroll back to the top of the report.
- Click "Save". It changes to "Saved".
- Click "Share this report" in the top bar. If the browser has a share sheet, it opens. If not, the app copies the link and says "Link copied." (The headless check got "Link copied.")
- Click "Print". The print dialog shows the clean print layout. Close it.

### 6. Saved places

- Click "Back to search". On Home, click "Saved places".
- The viewer sees "Saved places" with a row for "411 WEST 24 STREET", "New York City", "Saved" with the date, "See the report" and "Remove".
- Say: the list stays in this browser only. There is no account.

### 7. Method and sources

- Click "How this works and where the data comes from" in the footer.
- The viewer sees "Method and sources" with "How the data is loaded", "What severity means" (one part per city), "Sources" and "Terms of use".
- Say: each city rates records in its own way, and levels from different cities are not compared.
- Click "Back to search".

### 8. Chicago and Austin buildings

- Choose "Chicago" in the "City" picker. Type `4335 W Maypole` and click "4335 W MAYPOLE AVE".
- For example, on 4 December 2026: "5 things are still open here.", 5 open, 5 closed, most recent record Dec 20, 2019. The source is "Chicago violation records".
- Click "Back to search". Choose "Austin", type `8205 Sam Rayburn` and click "8205 SAM RAYBURN DR".
- For example, on 4 December 2026: "1 thing is still open here.", 1 open, 5 closed, 3 other status, most recent record Dec 3, 2026. The source is "Austin complaint records".
- In the footer: "The city wrote:" followed by Austin's disclaimer.

### 9. Empty state

- Open <https://main.d1fslx9m5womam.amplifyapp.com/report/?city=chicago&place=chicago%3Aproperty-group%3A999999999>. This identifier has no records. The end-to-end journeys use it (`skeleton/ui/e2e/lease-check/data.ts`, `chicagoNone`).
- The viewer sees "No records were found, and this does not prove there are no problems.", then "We searched these city records:" with "Chicago violation records" and its load time. No counts and no records are shown.

## Inspection Finder

### 10. New York: 5 NAPKIN BURGER

- Open <https://main.d2hc4syzeeboag.amplifyapp.com>. (Lease Check Home also links to it in its footer: "Checking a restaurant instead? Open Inspection Finder".)
- The viewer sees the headline "See what the city's inspectors recorded before you eat.", the "Business name or address" box and the "Check inspections" button.
- Choose "New York City" in the "City" picker. Type `5 napkin` and click "5 NAPKIN BURGER" (2315 BROADWAY).
- The viewer sees:
  - The title "Inspection check".
  - "Latest inspection". For example, on 4 December 2026: Jan 22, 2026, "Result as the city published it:" "Violations were cited in the following area(s)." and "Grade: A".
  - "The city has 10 inspection records for this place." (for example, on 4 December 2026).
  - "Serious violations": for example, 4 records, each "High" with "City's label: Critical" and "The city wrote:" before the city's own words.
  - "Inspection history", newest first. For example: Jan 22, 2026 (Grade: A, 2 records), Jan 7, 2025, Nov 20, 2024 (Grade: B) and Feb 1, 2024.
  - "All records" with filters, and "Where this comes from" with "Restaurant inspections".

### 11. Chicago and Austin businesses

- Click "Back to search". Choose "Chicago", type `americano 1816` and click "AMERICANO 1816" (1800 N LINCOLN AVE).
- For example, on 4 December 2026: "Latest inspection" Nov 30, 2026, "Pass w/ Conditions", 10 inspection records.
- There is no grade pill, because the Chicago mapping has no grade column. "Serious violations" says "None of these records are marked as serious by the city.", because the Chicago food mapping rates no severity. The app does not make one up.
- Click "Back to search". Choose "Austin", type `Buffet Palace` and click "Buffet Palace" (4608 West Gate Blvd).
- For example, on 4 December 2026: "Latest inspection" Nov 3, 2026, "Grade: 70-89 (Yellow)" as Austin publishes it, 13 inspection records, and "The city wrote: Routine Inspection" on the records.

### 12. Offline notice

- Turn off the network: switch off Wi-Fi, or choose "Offline" in the browser's developer tools.
- The viewer sees "You are offline." and "This shows what was loaded before. Some parts may be missing." The report stays on screen.
- Turn the network back on. The notice goes away.

### 13. Close on the footer

- Scroll to the footer, still in the dark theme.
- Point to "These are the city's records. They are not a verdict, and this is not legal advice." and to Austin's disclaimer after "The city wrote:".
- Say: no names of people, every record links to the city's official record, and every source shows when it was loaded.

## Not in the 3 minutes

- The glossary screen is live at `/glossary/`, for example <https://main.d1fslx9m5womam.amplifyapp.com/glossary/?city=nyc>. It shows only reviewed entries. No entry is reviewed yet, so it says "No plain explanations have been reviewed for New York City yet. Records still show the city's own wording." No screen links to it yet.
- The AI features, the map, the comparison with similar buildings, Spanish and "near me" are not built. Do not show them.
