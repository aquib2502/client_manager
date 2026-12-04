import { afterAll, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp } from "./helpers";
import { multipartBody } from "./workbook";

afterAll(() => prisma.$disconnect());

it("still reads Excel files above the 6 MB photo limit", async () => {
  const { app, cookies } = await authedApp();
  const { payload, headers } = multipartBody(Buffer.alloc(8 * 1024 * 1024));
  const res = await app.inject({ method: "POST", url: "/api/import/preview", payload, headers, cookies });
  // Eight megabytes of zeros is not a workbook, but it must not be refused for its size.
  expect(res.statusCode).not.toBe(413);
});
