import "@civic-data-kit/ui/app.css";
import "@civic-data-kit/ui/fonts";
import { KitDocument } from "@civic-data-kit/ui";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import config from "../app.config";
import messages from "../messages/en";

// Next.js 15 Metadata API (kit-ui task 5.1): every page's title names its screen and the app; Home's is the app name.
export const metadata: Metadata = {
  metadataBase: new URL(config.siteUrl),
  title: { default: messages.appName, template: `%s · ${messages.appName}` },
  description: messages.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <KitDocument locale="en">{children}</KitDocument>;
}