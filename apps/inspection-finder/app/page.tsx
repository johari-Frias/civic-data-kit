import { HomeScreen } from "@civic-data-kit/ui";
import { loadAppBundles } from "@civic-data-kit/ui/server";
import config from "../app.config";
import messages from "../messages/en";

export default function Page() {
  return <HomeScreen config={config} messages={messages} bundles={loadAppBundles(config.app)} />;
}