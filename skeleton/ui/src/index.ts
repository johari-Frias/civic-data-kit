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
