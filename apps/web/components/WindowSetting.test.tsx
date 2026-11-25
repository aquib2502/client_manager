// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSettings = vi.fn();
const saveSettings = vi.fn();
vi.mock("../lib/settingsApi", () => ({
  getSettings: () => getSettings(),
  saveSettings: (v: unknown) => saveSettings(v),
}));

import { WindowSetting } from "./WindowSetting";

beforeEach(() => {
  getSettings.mockResolvedValue({ todayWindowDays: 30 });
  render(<WindowSetting />);
});
afterEach(() => {
  cleanup();
  getSettings.mockReset();
  saveSettings.mockReset();
});

const input = async () => (await screen.findByLabelText(/due within/i)) as HTMLInputElement;
const save = () => fireEvent.click(screen.getByRole("button", { name: /^save/i }));

describe("WindowSetting", () => {
  it("loads and shows the current value", async () => {
    expect((await input()).value).toBe("30");
  });

  it("saves a valid value and says Saved", async () => {
    saveSettings.mockResolvedValue({ todayWindowDays: 10 });
    fireEvent.change(await input(), { target: { value: "10" } });
    save();
    expect(await screen.findByText("Saved")).toBeTruthy();
    expect(saveSettings).toHaveBeenCalledWith({ todayWindowDays: 10 });
  });

  it("accepts the limits 0 and 365", async () => {
    saveSettings.mockImplementation(async (v: { todayWindowDays: number }) => v);
    for (const n of ["0", "365"]) {
      fireEvent.change(await input(), { target: { value: n } });
      save();
      await waitFor(() =>
        expect(saveSettings).toHaveBeenLastCalledWith({ todayWindowDays: Number(n) }),
      );
    }
  });

  it("refuses empty, negative, decimal, huge and non-numeric input without calling the API", async () => {
    for (const bad of ["", "-1", "1.5", "366", "99999", "abc", " "]) {
      fireEvent.change(await input(), { target: { value: bad } });
      save();
      expect(
        await screen.findByText("Enter a whole number from 0 to 365"),
        JSON.stringify(bad),
      ).toBeTruthy();
    }
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it("shows the server message when saving fails and keeps the typed value", async () => {
    saveSettings.mockRejectedValue(new Error("Can't reach the server. Check your connection."));
    fireEvent.change(await input(), { target: { value: "12" } });
    save();
    expect(await screen.findByText(/can't reach the server/i)).toBeTruthy();
    expect((await input()).value).toBe("12");
    expect(screen.queryByText("Saved")).toBeNull();
  });

  it("saves once when Save is tapped twice quickly", async () => {
    let finish!: () => void;
    saveSettings.mockImplementation(
      () =>
        new Promise<{ todayWindowDays: number }>(
          (res) => (finish = () => res({ todayWindowDays: 10 })),
        ),
    );
    fireEvent.change(await input(), { target: { value: "10" } });
    const button = screen.getByRole("button", { name: /^save/i });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(saveSettings).toHaveBeenCalledTimes(1);
    finish();
  });

  it("shows a readable message when the current value cannot be loaded", async () => {
    cleanup();
    getSettings.mockRejectedValue(new Error("Can't reach the server. Check your connection."));
    render(<WindowSetting />);
    expect(await screen.findByText(/can't reach the server/i)).toBeTruthy();
  });
});
