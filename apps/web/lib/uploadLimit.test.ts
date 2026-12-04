import { describe, expect, it } from "vitest";
import config from "../next.config";

describe("upload size", () => {
  it("lets the largest upload the API accepts (10 MB sheet) through the web server to the API", () => {
    // Next keeps only the first 10 MB of a proxied body unless told otherwise; the request then hangs.
    const limit = (config.experimental as { proxyClientMaxBodySize?: number }).proxyClientMaxBodySize;
    expect(limit).toBeGreaterThanOrEqual(16 * 1024 * 1024);
  });
});
