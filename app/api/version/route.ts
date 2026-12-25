import {
  TACHOCOMMAND_VERSIONS,
  getTachoCommandBuildSha,
} from "../../../lib/product-version.js";

// Public, non-sensitive release identity for post-deploy verification and support.
export function GET() {
  return Response.json({
    status: "ready",
    releaseDate: TACHOCOMMAND_VERSIONS.releaseDate,
    product: TACHOCOMMAND_VERSIONS.product,
    site: TACHOCOMMAND_VERSIONS.site,
    app: TACHOCOMMAND_VERSIONS.app,
    cardEngine: TACHOCOMMAND_VERSIONS.cardEngine,
    transport: TACHOCOMMAND_VERSIONS.transport,
    buildSha: getTachoCommandBuildSha(),
  }, { headers: { "cache-control": "no-store" } });
}
