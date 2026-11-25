// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/clients",
}));
const me = vi.fn();
vi.mock("../lib/api", () => ({ me: () => me() }));

import { AuthGate } from "./AuthGate";

afterEach(() => {
  cleanup();
  replace.mockClear();
  me.mockReset();
});

describe("AuthGate", () => {
  it("redirects to /login with the requested path when not authenticated", async () => {
    me.mockResolvedValue(false);
    render(<AuthGate>secret</AuthGate>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?next=%2Fclients"));
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("renders children when authenticated", async () => {
    me.mockResolvedValue(true);
    render(<AuthGate>secret</AuthGate>);
    expect(await screen.findByText("secret")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows a status element, not children, while checking", () => {
    me.mockReturnValue(new Promise(() => {}));
    render(<AuthGate>secret</AuthGate>);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByText("secret")).toBeNull();
  });
});
