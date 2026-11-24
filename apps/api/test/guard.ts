/** Tests delete data, so they may only ever run against a database whose name contains "test". */
export function assertTestDatabase(url: string | undefined): void {
  if (!url) throw new Error("TEST_DATABASE_URL is not set; tests need their own database");
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!name.toLowerCase().includes("test")) {
    throw new Error(`Refusing to run tests against "${name}": database name must contain "test"`);
  }
}
