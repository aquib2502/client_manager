// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = {
  listAttachments: vi.fn(),
  uploadAttachment: vi.fn(),
  deleteAttachment: vi.fn(),
};
vi.mock("../lib/dealsApi", () => ({
  listAttachments: (...a: unknown[]) => api.listAttachments(...a),
  uploadAttachment: (...a: unknown[]) => api.uploadAttachment(...a),
  deleteAttachment: (...a: unknown[]) => api.deleteAttachment(...a),
}));

import { PhotoGrid } from "./PhotoGrid";

const item = (id: string, kind: "image" | "pdf" = "image") => ({
  id,
  kind,
  url: `/api/attachments/${id}/file`,
  thumbUrl: kind === "image" ? `/api/attachments/${id}/thumb` : null,
});
const file = (name: string, type = "image/jpeg", size = 10) => {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};
const choose = (...files: File[]) =>
  fireEvent.change(screen.getByLabelText("Add photos"), { target: { files } });

beforeEach(() => api.listAttachments.mockResolvedValue([]));
afterEach(() => {
  cleanup();
  Object.values(api).forEach((m) => m.mockReset());
});

describe("PhotoGrid", () => {
  it("uploads one by one, keeps the successes and offers retry for a failure", async () => {
    let running = 0;
    let most = 0;
    api.uploadAttachment.mockImplementation(async (_d: string, f: File) => {
      most = Math.max(most, ++running);
      await Promise.resolve();
      running--;
      if (f.name === "bad.jpg") throw new Error("Not a photo");
      return item(f.name);
    });
    render(<PhotoGrid dealId="d1" />);
    await screen.findByText("No photos or documents yet.");
    choose(file("a.jpg"), file("bad.jpg"), file("c.jpg"));
    expect(await screen.findByText(/bad\.jpg: Not a photo/)).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(2));
    expect(most).toBe(1);
    api.uploadAttachment.mockResolvedValue(item("b"));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(3));
    expect(screen.queryByText(/Not a photo/)).toBeNull();
  });

  it("refuses files that are too large or the wrong type before sending", async () => {
    render(<PhotoGrid dealId="d1" />);
    await screen.findByText("No photos or documents yet.");
    choose(file("big.jpg", "image/jpeg", 6 * 1024 * 1024 + 1), file("a.zip", "application/zip"));
    expect(screen.getByText(/big\.jpg: larger than 6 MB/)).toBeTruthy();
    expect(screen.getByText(/a\.zip: only photos and PDF files/)).toBeTruthy();
    expect(api.uploadAttachment).not.toHaveBeenCalled();
  });

  it("opens in a new tab and deletes only after a second tap", async () => {
    api.listAttachments.mockResolvedValue([item("p", "pdf")]);
    api.deleteAttachment.mockResolvedValue(undefined);
    render(<PhotoGrid dealId="d1" />);
    const link = await screen.findByRole("link");
    expect(link.getAttribute("target")).toBe("_blank");
    fireEvent.click(screen.getByRole("button", { name: "Delete file" }));
    expect(api.deleteAttachment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete file" }));
    await screen.findByText("No photos or documents yet.");
    expect(api.deleteAttachment).toHaveBeenCalledWith("p");
  });
});
