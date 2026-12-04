import { ReportScreen } from "@civic-data-kit/ui";
import { loadAppBundles } from "@civic-data-kit/ui/server";
import config from "../../app.config";
import messages from "../../messages/en";
export default function Page() {
  return <ReportScreen config={config} messages={messages} bundles={loadAppBundles(config.app)} />;
}