# Demo steps: both live apps in 3 minutes

This script shows Lease Check and Inspection Finder for New York City, Chicago and Austin. Every address and business below was checked in `docs/kiro-log.md` or `docs/deployments/*.md`.

The apps read each city's portal when the page opens. The counts change when the city updates its data. The numbers below are examples, with the date of the log entry they come from. Say "for example" when you narrate them.

## Before you record

1. Use a desktop browser at full width, or a phone-size window (the apps were checked at 390 px wide).
2. Open these tabs in this order. The Chicago food search was the slowest read in the log (13.8 s on 4 December 2026), so let every tab finish loading before you start.
   - Lease Check: <https://main.d1fslx9m5womam.amplifyapp.com>
   - Inspection Finder, Chicago report for AMERICANO 1816: <https://main.d2hc4syzeeboag.amplifyapp.com/report/?city=chicago&place=chicago%3Alicense%3A2939260>
3. Leave the theme on "Device" or "Light", so the switch to dark shows on camera.
4. Open the empty-state address in step 7 once before recording to check that it still shows the empty state.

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
| 0:00 to 0:10 | 1. Lease Check Home |
| 0:10 to 0:45 | 2. New York building report |
| 0:45 to 1:00 | 3. Footer and dark theme |
| 1:00 to 1:15 | 4. Method and sources |
| 1:15 to 1:30 | 5. Chicago building report |
| 1:30 to 1:45 | 6. Austin building report |
| 1:45 to 1:55 | 7. Empty state |
| 1:55 to 2:20 | 8. Inspection Finder, New York |
| 2:20 to 2:35 | 9. Inspection Finder, Chicago |
| 2:35 to 2:50 | 10. Inspection Finder, Austin |
| 2:50 to 3:00 | 11. Close on the footer |

Steps 12 to 14 cover features that were not finished when this file was written. Add them only if they are live, and shorten steps 2 and 8 to make room.

## Lease Check

### 1. Home

- Go to the Lease Check tab.
- The viewer sees the headline "See a building's bones before you sign.", a city picker, the "Address" box and the "Check building" button.
- Say: free to use, no sign-in.

### 2. New York: 411 WEST 24 STREET

- Click the city picker and choose "New York City".
- Type `411 West 24` in the address box.
- Click the suggestion "411 WEST 24 STREET" (MANHATTAN).
- The viewer sees:
  - The title "Building check" and the address card with the load time.
  - A plain sentence first, then the counts. For example: 3 open and 16 closed, most recent record 28 Oct 2026 (log entry `lease-check` task 2.2, 4 December 2026).
  - Counts by severity, with New York's own labels beside them, for example C, B and A.
  - "What is still open", then "All records" with filters.
  - "See the official record" on each record.
  - "Where this comes from", listing "Housing violations" and "Housing complaints", each with its load time and "See the city's page".
- Alternative building: type `260 Underhill` and choose "260 UNDERHILL AVENUE, BRONX". For example: 6 open, 18 closed, most recent record 26 Dec 2012, labels C, B and EMERGENCY (log entry for `lease-check` tasks 2.1, 3.1 and 7, 3 December 2026).
- If New York's portal does not answer, the report shows "The city's data service did not answer." and "Snapshot from …" with the saved date. Say that the app shows a saved copy and its date.

### 3. Footer and dark theme

- Scroll to the footer.
- The viewer sees:
  - "These are the city's records. They are not a verdict, and this is not legal advice."
  - "The city wrote:" followed by New York's disclaimer, word for word.
  - The link "How this works and where the data comes from".
  - The theme switch, labelled "Theme", with "Device", "Light" and "Dark".
- Click "Dark". The page changes to the dark theme.

### 4. Method and sources

- Click "How this works and where the data comes from".
- The viewer sees the "Method and sources" page with:
  - "How the data is loaded": each record is read from the city's public data website; after 15 seconds and a second try, the app shows a saved copy and its date.
  - "What severity means": each city rates records in its own way, and levels from different cities are not compared.
  - "Sources": each dataset, how often the city updates it, and when its data counts as out of date.
  - "Terms of use".
- Click the back arrow ("Back to search").

### 5. Chicago: 4335 W MAYPOLE AVE

- Choose "Chicago" in the city picker.
- Type `4335 W Maypole` and click "4335 W MAYPOLE AVE".
- The viewer sees, for example, 5 open and 5 closed (log, 3 and 4 December 2026; the recording of 4 December gives the most recent record as 20 Dec 2019).
- Sources: "Chicago violation records".
- Footer: "The city wrote:" followed by Chicago's disclaimer.
- Click "Back to search".

### 6. Austin: 8205 SAM RAYBURN DR

- Choose "Austin" in the city picker.
- Type `8205 Sam Rayburn` and click "8205 SAM RAYBURN DR".
- The viewer sees, for example, 1 open, 5 closed and 3 other status, most recent record 3 Dec 2026 (log, deployment job 5, 4 December 2026). Each record is a "Complaint".
- Sources: "Austin complaint records", with a link to <https://data.austintexas.gov/d/6wtj-zbtb>.
- Footer: "The city wrote:" followed by Austin's disclaimer.

### 7. Empty state

- Open <https://main.d1fslx9m5womam.amplifyapp.com/report/?city=chicago&place=chicago%3Aproperty-group%3A999999999>. This identifier has no records. The end-to-end journeys use it (`skeleton/ui/e2e/lease-check/data.ts`, `chicagoNone`).
- The viewer sees "No records were found, and this does not prove there are no problems.", then "We searched these city records:" with each dataset and its load time. No counts and no records are shown.

## Inspection Finder

### 8. New York: 5 NAPKIN BURGER

- Open <https://main.d2hc4syzeeboag.amplifyapp.com>, or click "Open Inspection Finder" in the footer of Lease Check Home.
- The viewer sees the headline "See what the city's inspectors recorded before you eat." and the "Business name or address" box.
- Choose "New York City" in the city picker.
- Type `5 napkin` and click the suggestion "5 NAPKIN BURGER", shown above "2315 BROADWAY".
- The viewer sees:
  - The title "Inspection check".
  - "Latest inspection", for example Jan 22, 2026, with "Result as the city published it:" "Violations were cited in the following area(s)." and "Grade: A" (log, deployment job 5, 4 December 2026).
  - A plain sentence with the number of inspection records. For example, a portal query on 4 December 2026 found 10 rows on 4 inspection dates.
  - The record list, each record with "See the official record", and "Where this comes from" with "Restaurant inspections".

### 9. Chicago: AMERICANO 1816

- Switch to the tab opened before recording, or choose "Chicago", type `americano 1816` and click "AMERICANO 1816" (1800 N LINCOLN AVE).
- The viewer sees "Latest inspection", for example Nov 30, 2026, with "Pass w/ Conditions", and 10 inspections (log, `inspection-finder` task 9, 4 December 2026).
- There is no grade pill, because the Chicago mapping has no grade column. Each city's result is shown as that city publishes it.
- Footer: Chicago's disclaimer.

### 10. Austin: Buffet Palace

- Choose "Austin", type `Buffet Palace` and click "Buffet Palace 4608 West Gate Blvd Austin, TX 78745-1411".
- The viewer sees, for example, "The city has 13 inspection records for this place.", "Latest inspection" Nov 3, 2026, "Grade: 70-89 (Yellow)" as Austin publishes it, and "The city wrote: Routine Inspection" on a record (log, 4 December 2026).
- Sources link to <https://datahub.austintexas.gov/d/ecmv-9xxi>.

### 11. Close on the footer

- Scroll to the footer, still in the dark theme.
- Point to "These are the city's records. They are not a verdict, and this is not legal advice." and to Austin's disclaimer after "The city wrote:".
- Say: no names of people, every record links to the city's official record, and every source shows when it was loaded.

## Steps for features not finished yet

Add these only if the feature is live when you record.

### 12. Serious violations (Inspection Finder) <!-- recheck at freeze -->

- On the 5 NAPKIN BURGER report, show the list of serious violations under the latest inspection. In the log's query of 4 December 2026, 4 of its 10 rows were marked Critical by the city. <!-- recheck at freeze -->

### 13. Inspection history timeline <!-- recheck at freeze -->

- On the 5 NAPKIN BURGER report, show the inspection history, newest first. On 411 WEST 24 STREET in Lease Check, show the timeline of records. <!-- recheck at freeze -->

### 14. Share, print and saved places <!-- recheck at freeze -->

- On any report, press "Share this report" in the top bar. <!-- recheck at freeze -->
- Print the report and show the clean print layout. <!-- recheck at freeze -->
- Save a building, then show it in the saved list. <!-- recheck at freeze -->
