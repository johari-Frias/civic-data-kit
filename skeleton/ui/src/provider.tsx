"use client";

import { I18nProvider } from "react-aria-components";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { formatCalendarDate, formatDateTime, formatRelative } from "./format/dates";
import { formatMiles, formatNumber } from "./format/numbers";
import { FORMAT_LOCALE, type Locale, type MessageKey } from "./messages/keys";
import { t as translate, type Params } from "./messages/format";

export interface Ui {
  locale: Locale;
  /** The text of a catalogue message in the active language. */
  t(key: MessageKey, params?: Params): string;
  /** The current time. Components describe load times relative to it, so tests and stories can fix it. */
  now(): Date;
  date(calendarDate: string, style?: "short" | "long"): string;
  dateTime(iso: string): string;
  relative(iso: string): string;
  number(value: number, options?: Intl.NumberFormatOptions): string;
  miles(meters: number): string;
}

const UiContext = createContext<Ui | undefined>(undefined);

export interface UiProviderProps {
  locale: Locale;
  /**
   * The clock. Pass the server's time on a server-rendered page, so that the server and the browser describe a load
   * time the same way. Defaults to the system time.
   */
  now?: () => Date;
  /**
   * The IANA time zone used for exact date-times. Without it, the prerender and the first browser render use UTC, so
   * they agree, and after hydration the browser's own zone is used (Bugfix `load-time-zone`).
   */
  timeZone?: string;
  children: ReactNode;
}

/** Gives components the active language, its messages and the clock, and sets React Aria's locale to match (V22). */
export function UiProvider({ locale, now = () => new Date(), timeZone, children }: UiProviderProps): ReactNode {
  const [zone, setZone] = useState(timeZone ?? "UTC");
  useEffect(() => {
    setZone(timeZone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, [timeZone]);
  const ui = useMemo<Ui>(
    () => ({
      locale,
      t: (key, params) => translate(locale, key, params, (value) => formatNumber(value, locale)),
      now,
      date: (d, style) => formatCalendarDate(d, locale, style),
      dateTime: (iso) => formatDateTime(iso, locale, zone),
      relative: (iso) => formatRelative(iso, now(), locale),
      number: (value, options) => formatNumber(value, locale, options),
      miles: (meters) => formatMiles(meters, locale),
    }),
    [locale, now, zone],
  );
  return (
    <UiContext.Provider value={ui}>
      <I18nProvider locale={FORMAT_LOCALE[locale]}>{children}</I18nProvider>
    </UiContext.Provider>
  );
}

export function useUi(): Ui {
  const ui = useContext(UiContext);
  if (ui === undefined) throw new Error("useUi must be used inside <UiProvider>");
  return ui;
}
