// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
const logout = vi.fn().mockResolvedValue(undefined);
vi.mock("../lib/api", () => ({ logout: () => logout() }));

import { LogoutButton } from "./LogoutButton";

afterEach(cleanup);

it("logs out then navigates to /login", async () => {
  render(<LogoutButton />);
  fireEvent.click(screen.getByRole("button", { name: /log out/i }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  expect(logout).toHaveBeenCalledTimes(1);
});
