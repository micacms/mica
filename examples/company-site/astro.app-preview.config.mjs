import { appPreviewConfig } from "@micacms/astro/app-preview";

import website from "./astro.config.mjs";

/** The bundle for the preview in the iPhone app: `astro build --config astro.app-preview.config.mjs`. */
export default appPreviewConfig(website);
