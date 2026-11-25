// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const previewImport = vi.fn();
const commitImport = vi.fn();
vi.mock("../lib/importApi", () => ({
  previewImport: (f: File) => previewImport(f),
  commitImport: (f: File) => commitImport(f),
}));

import { ImportCard } from "./ImportCard";

afterEach(() => {
  cleanup();
  previewImport.mockReset();
  commitImport.mockReset();
});

const report = (over: Record<string, unknown> = {}) => ({
  dryRun: true,
  totalRows: 79,
  created: { clients: 76, vehicles: 79, policies: 79 },
  updated: { policies: 0 },
  unchanged: 0,
  skipped: [],
  warnings: [],
  ignoredColumns: [],
  notes: [],
  ...over,
});
const xlsx = (name = "policies.xlsx") => new File([new Uint8Array([80, 75])], name);
const choose = (file: File) =>
  fireEvent.change(screen.getByLabelText(/excel file/i), { target: { files: [file] } });
const check = () => fireEvent.click(screen.getByRole("button", { name: /check file/i }));
const importNow = () => screen.getByRole("button", { name: /import now/i }) as HTMLButtonElement;

describe("ImportCard", () => {
  it("cannot check or import before a file is chosen", () => {
    render(<ImportCard />);
    expect(
      (screen.getByRole("button", { name: /check file/i }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole("button", { name: /import now/i })).toBeNull();
  });

  it("shows what will happen after checking, and only then offers Import now", async () => {
    previewImport.mockResolvedValue(report({ updated: { policies: 3 }, unchanged: 5 }));
    render(<ImportCard />);
    choose(xlsx());
    check();
    expect(await screen.findByText(/79 policies/i)).toBeTruthy();
    expect(screen.getByText(/76 new clients/i)).toBeTruthy();
    expect(screen.getByText(/3 policies updated/i)).toBeTruthy();
    expect(screen.getByText(/5 unchanged/i)).toBeTruthy();
    expect(importNow().disabled).toBe(false);
    expect(previewImport).toHaveBeenCalledTimes(1);
  });

  it("lists skipped rows with their number and reason, capped with 'and N more'", async () => {
    const skipped = Array.from({ length: 25 }, (_, i) => ({
      rowNumber: i + 2,
      message: `Due Date: bad ${i}`,
    }));
    previewImport.mockResolvedValue(report({ skipped }));
    render(<ImportCard />);
    choose(xlsx());
    check();
    expect(await screen.findByText(/25 rows will be skipped/i)).toBeTruthy();
    expect(screen.getByText(/Row 2: Due Date: bad 0/)).toBeTruthy();
    expect(screen.queryByText(/Row 26:/)).toBeNull();
    expect(screen.getByText(/and 5 more/i)).toBeTruthy();
  });

  it("shows warnings and notes", async () => {
    previewImport.mockResolvedValue(
      report({
        warnings: [{ rowNumber: 7, message: "Vehicle MH01 already has fuel" }],
        notes: [
          "6 phone numbers appear on more than one customer name; they were kept as separate clients.",
        ],
      }),
    );
    render(<ImportCard />);
    choose(xlsx());
    check();
    expect(await screen.findByText(/6 phone numbers appear/i)).toBeTruthy();
    expect(screen.getByText(/Row 7: Vehicle MH01 already has fuel/)).toBeTruthy();
  });

  it("imports once even when Import now is tapped twice, then shows the result", async () => {
    previewImport.mockResolvedValue(report());
    let finish!: (v: unknown) => void;
    commitImport.mockImplementation(() => new Promise((res) => (finish = res)));
    render(<ImportCard />);
    choose(xlsx());
    check();
    await screen.findByText(/79 policies/i);
    const button = importNow();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(commitImport).toHaveBeenCalledTimes(1);
    finish(report({ dryRun: false }));
    expect(await screen.findByText(/import finished/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /import now/i })).toBeNull();
  });

  it("ignores a different file chosen while checking, and never imports a file other than the checked one", async () => {
    let finishCheck!: (v: unknown) => void;
    previewImport.mockImplementation(() => new Promise((res) => (finishCheck = res)));
    commitImport.mockResolvedValue(report({ dryRun: false }));
    render(<ImportCard />);
    const a = xlsx("a.xlsx");
    choose(a);
    check();
    expect((screen.getByLabelText(/excel file/i) as HTMLInputElement).disabled).toBe(true);
    choose(xlsx("b.xlsx")); // ignored while the check runs
    finishCheck(report());
    await screen.findByText(/79 policies/i);
    expect(screen.getByText(/a\.xlsx/)).toBeTruthy();
    fireEvent.click(importNow());
    await screen.findByText(/import finished/i);
    expect(commitImport).toHaveBeenCalledTimes(1);
    expect(commitImport.mock.calls[0]![0]).toBe(a);
  });

  it("choosing another file clears the previous check", async () => {
    previewImport.mockResolvedValue(report());
    render(<ImportCard />);
    choose(xlsx("a.xlsx"));
    check();
    await screen.findByText(/79 policies/i);
    choose(xlsx("b.xlsx"));
    expect(screen.queryByText(/79 policies/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /import now/i })).toBeNull();
  });

  it("shows the server message and keeps the chosen file when checking fails", async () => {
    previewImport.mockRejectedValue(new Error("This is not an Excel (.xlsx) file"));
    render(<ImportCard />);
    choose(xlsx("notes.xlsx"));
    check();
    expect(await screen.findByText("This is not an Excel (.xlsx) file")).toBeTruthy();
    expect(screen.getByText(/notes\.xlsx/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: /check file/i }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("shows the error and allows a retry when the import itself fails", async () => {
    previewImport.mockResolvedValue(report());
    commitImport.mockRejectedValueOnce(new Error("Can't reach the server. Check your connection."));
    render(<ImportCard />);
    choose(xlsx());
    check();
    await screen.findByText(/79 policies/i);
    fireEvent.click(importNow());
    expect(await screen.findByText(/can't reach the server/i)).toBeTruthy();
    await waitFor(() => expect(importNow().disabled).toBe(false));
  });

  it("says when there is nothing to import", async () => {
    previewImport.mockResolvedValue(
      report({ totalRows: 0, created: { clients: 0, vehicles: 0, policies: 0 } }),
    );
    render(<ImportCard />);
    choose(xlsx());
    check();
    expect(await screen.findByText(/no rows to import/i)).toBeTruthy();
  });
});
