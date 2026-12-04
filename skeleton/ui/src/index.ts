/**
 * @civic-data-kit/ui — the shared design system for both Civic Data Kit apps.
 * Browser-safe: no Node.js APIs, no next/, no @civic-data-kit/adapters.
 */
export type { CivicRecord, Place, Summary, Severity, Status } from "@civic-data-kit/core";

// Language, messages, formatting and themes
export { UiProvider, useUi, type Ui, type UiProviderProps } from "./provider";
export { LOCALES, FORMAT_LOCALE, type Locale, type MessageKey } from "./messages/keys";
export { THEME_STORAGE_KEY, resolveTheme, type ThemeChoice } from "./theme/resolve";
export { THEME_SCRIPT } from "./theme/script";
export type { Coverage, Freshness, RecordView } from "./types";

// Icons
export { Icon, ICONS, DESIGNED_ICONS, NEW_ICONS, type IconName, type IconProps } from "./icons";

// Foundation elements (task 8)
export { Page, type PageProps } from "./components/page";
export { Card, type CardProps } from "./components/card";
export { Button, type ButtonProps } from "./components/button";
export { IconButton, type IconButtonProps } from "./components/icon-button";
export { TextLink, type TextLinkProps } from "./components/text-link";
export { Chip, type ChipProps } from "./components/chip";
export { AppMark, type AppMarkProps } from "./components/app-mark";
export { Notice, type NoticeProps } from "./components/notice";
export { StatusPill, type StatusPillProps } from "./components/status-pill";
export { LanguageSwitch, type LanguageSwitchProps } from "./components/language-switch";
export { ThemeSwitch } from "./components/theme-switch";
export { Footer, type FooterLink, type FooterProps } from "./components/footer";

// Building outline (task 9)
export { BuildingOutline, type BuildingOutlineProps } from "./components/building-outline";
export { MAX_MARKERS } from "./logic/outline-layout";
// Search card (task 10)
export { SearchCard, type SearchCardProps } from "./components/search-card";
export { SearchBox, SEARCH_MAX_LENGTH, type SearchBoxProps } from "./components/search-box";
export { CityPicker, type CityPickerProps } from "./components/city-picker";
export { suggestionMessage, suggestionText, type PlaceKind, type SuggestionState } from "./logic/suggestions";
// Freshness badge (task 11; the notice kinds are exported with the foundation elements above)
export { FreshnessBadge, type FreshnessBadgeProps } from "./components/freshness-badge";
// Empty, error and loading states (task 16)
export { EmptyState, type EmptyStateProps } from "./components/empty-state";
export { ErrorState, type ErrorStateProps } from "./components/error-state";
export { LoadingState } from "./components/loading-state";
// Severity and summary cards (task 12)
export { SeverityTag, hasSeverityTag, type SeverityTagProps } from "./components/severity-tag";
export { AddressCard, FreshnessLine, type AddressCardProps } from "./components/address-card";
export { PlainSentenceCard, type PlainSentenceCardProps } from "./components/plain-sentence-card";
export { LatestInspectionCard, type LatestInspection, type LatestInspectionCardProps } from "./components/latest-inspection-card";
export { severityRows, showsBreakdown, type SeverityRow } from "./logic/severity-rows";
// Timeline (task 13)
export { YearChart, type YearChartProps } from "./components/year-chart";
export { HistoryTimeline, historyOrder, type HistoryItem, type HistoryTimelineProps } from "./components/history-timeline";
export { yearColumns, BAR_MAX_HEIGHT, MIN_COLUMN_WIDTH, type YearColumn } from "./logic/year-chart";
// Records (tasks 14.1 to 14.4)
export { RecordRow, type RecordRowProps } from "./components/record-row";
// Questions list (design-system task 15.3, written with lease-check task 12.1)
export { QuestionsList, type QuestionsListProps } from "./components/questions-list";
// Print layout (design-system task 18.1, with kit-ui task 14.1)
export { PrintLayout, type PrintLayoutProps } from "./components/print-layout";
export { RecordList, type RecordListProps } from "./components/record-list";
export { RecordFilters, type RecordFiltersProps } from "./components/record-filters";
export { officialWording, recordTitle, reviewedEntryOf, type OfficialWording } from "./logic/official-wording";
export { NO_FILTERS, filterOptions, filterRecords, optionCount, type FilterValue } from "./logic/filters";
// Shared screens (kit-ui). Screens may use the browser-safe main entry of @civic-data-kit/adapters (C37).
export * from "./screens";
