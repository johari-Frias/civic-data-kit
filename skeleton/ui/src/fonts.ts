/**
 * Import the Fontsource CSS for every weight used in docs/design.md section 4.
 * These are bundled with the app build — no font is ever requested from another origin.
 * Fonts are licensed under the SIL Open Font License 1.1 (see skeleton/ui/licenses/).
 */
import "@fontsource/nunito/800.css";       // headings
import "@fontsource/dm-sans/400.css";      // body
import "@fontsource/dm-sans/500.css";      // freshness line, city picker
import "@fontsource/dm-sans/700.css";      // buttons, labels
import "@fontsource/jetbrains-mono/400.css"; // dates, chart numbers
import "@fontsource/jetbrains-mono/500.css"; // dates, chart numbers (medium)
