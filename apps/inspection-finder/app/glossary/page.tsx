import { GlossaryScreen, glossaryTitle } from "@civic-data-kit/ui";
import { loadAppBundles } from "@civic-data-kit/ui/server";
import type { Metadata } from "next";
import config from "../../app.config";
import messages from "../../messages/en";
export const metadata: Metadata = { title: glossaryTitle("en") };
export default function Page() {
  return <GlossaryScreen config={config} messages={messages} bundles={loadAppBundles(config.app)} />;
}