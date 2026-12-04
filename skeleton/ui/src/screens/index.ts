/**
 * The shared screens of the Civic Data Kit (kit-ui). Each app's routes render one of them with the app's
 * configuration, its wording and the city bundles read at build time. Screens may use the browser-safe main entry of
 * `@civic-data-kit/adapters` (C37); nothing here uses Node.js.
 */
export { FEATURE_SWITCHES, REPORT_PARTS, AppConfigSchema, checkAppConfig, isOn, type AppConfig, type FeatureSwitch, type ReportPart } from "./config";
export { checkAppWording, fillText, wordingProblems, type AppMessages, type Text } from "./app-messages";
export { datasetName } from "./logic/datasets";
export { appDriver, checkPlaceReport, checkSearchResult, DriverResultError, liveCitiesOf, liveDriverOf, useCities, useDriver, useOnline, type CityBundleJson } from "./data";
export { REPORT_PATH, decodeMatch, encodeMatch, parseReportQuery, reportHref, type ReportTarget } from "./address";
export { KitDocument, type KitDocumentProps } from "./document";
export { AppShell, METHOD_PATH, SAVED_PATH, type AppShellProps, type ShellCity } from "./shell";
export { SavedScreen, type SavedScreenProps } from "./saved";
export { printView, type PrintView } from "./logic/print-view";
export { shareReport, shareUrl, type ShareOutcome } from "./logic/share";
export { isSaved, readSaved, savedKey, savedTitle, toggleSaved, type PlaceToSave, type SavedPlace } from "./logic/saved-store";
export { HomeScreen, chooseCity, type HomeScreenProps } from "./home";
export { ReportScreen, renderedParts, reportTitle, type ReportScreenProps } from "./report";
export { focusedRecordsHash, reportView, type ReportView, type SourceView } from "./logic/report-view";
export { MethodScreen, type MethodScreenProps } from "./method";
export { methodTitle, methodView, type MethodCity, type MethodDataset, type MethodSeverity, type MethodView } from "./logic/method-view";
export { GLOSSARY_PATH, GlossaryScreen, type GlossaryScreenProps } from "./glossary";
export { glossaryTitle, glossaryView, type GlossaryCity, type GlossaryDataset, type GlossaryRow } from "./logic/glossary-view";
