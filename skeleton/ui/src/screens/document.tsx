/**
 * The page document (kit-ui design.md "Shell"): the html element with the page's language, a head that runs the theme
 * script before the page is painted, and a body with the kit's `UiProvider`. Each app's root layout renders it. It has no state and no
 * effect, so it renders in the app's server component; the provider inside it is a client component.
 */
import type { ReactNode } from "react";
import type { Locale } from "../messages/keys";
import { UiProvider } from "../provider";
import { THEME_SCRIPT } from "../theme/script";

export interface KitDocumentProps {
  locale: Locale;
  children: ReactNode;
}

export function KitDocument({ locale, children }: KitDocumentProps): ReactNode {
  return (
    // The theme script may set data-theme on the html element before React hydrates, so that attribute may differ.
    <html lang={locale} suppressHydrationWarning>
      <head>
        {/* Applies a saved theme before the first paint (requirement 28.3). It reads one storage key and requests nothing. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <UiProvider locale={locale}>{children}</UiProvider>
      </body>
    </html>
  );
}
