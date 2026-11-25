// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const createClient = vi.fn();
vi.mock("../lib/clientsApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/clientsApi")>("../lib/clientsApi");
  return {
    ...actual,
    createClient: (p: unknown) => createClient(p),
    listClients: async () => ({ items: [], total: 0 }),
  };
});

import { PolicyForm } from "./PolicyForm";
import { ApiError, type ClientDto } from "../lib/clientsApi";
import type { PolicyDto } from "../lib/policiesApi";

afterEach(() => {
  cleanup();
  createClient.mockReset();
});

const CLIENT = "11111111-1111-4111-8111-111111111111";
const picked = { kind: "existing" as const, id: CLIENT, name: "Salman Patel", mobile: null };
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: /^save/i }));

describe("PolicyForm", () => {
  it("asks for a client and does not submit without one", async () => {
    const onSubmit = vi.fn();
    render(<PolicyForm onSubmit={onSubmit} />);
    type(/due date/i, "2026-12-01");
    save();
    expect(await screen.findByText("Choose a client")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("asks for a due date and does not submit without one", async () => {
    const onSubmit = vi.fn();
    render(<PolicyForm initialClient={picked} onSubmit={onSubmit} />);
    save();
    expect(await screen.findByText("Due date is required")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects an impossible due date (the test DOM may blank it; a browser date picker cannot make one)", async () => {
    const onSubmit = vi.fn();
    render(<PolicyForm initialClient={picked} onSubmit={onSubmit} />);
    type(/due date/i, "2026-02-30");
    save();
    expect(await screen.findByText(/due date is required|enter a valid date/i)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends only the client and due date when nothing else is filled", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<PolicyForm initialClient={picked} onSubmit={onSubmit} />);
    type(/due date/i, "2026-12-01");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual({ clientId: CLIENT, dueDate: "2026-12-01" });
  });

  it("sends typed essentials, including the vehicle", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<PolicyForm initialClient={picked} onSubmit={onSubmit} />);
    type(/due date/i, "2026-12-01");
    type(/insurer/i, "TATA AIG");
    type(/registration/i, "mh 04 kd 6738");
    type(/make/i, "Creta");
    type(/policy no/i, "P-1");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      clientId: CLIENT,
      dueDate: "2026-12-01",
      insurer: "TATA AIG",
      policyNo: "P-1",
      vehicle: { regNo: "MH04KD6738", makeModel: "Creta" },
    });
  });

  it("creates a brand-new client first, then submits with its id", async () => {
    createClient.mockResolvedValue({ id: CLIENT, name: "Asha" } as ClientDto);
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <PolicyForm
        initialClient={{ kind: "new", name: "Asha", mobile: "9820732667" }}
        onSubmit={onSubmit}
      />,
    );
    type(/due date/i, "2026-12-01");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(createClient).toHaveBeenCalledWith({ name: "Asha", mobile: "9820732667" });
    expect(onSubmit.mock.calls[0]![0].clientId).toBe(CLIENT);
  });

  it("does not create the new client twice when saving the policy has to be retried", async () => {
    createClient.mockResolvedValue({ id: CLIENT, name: "Asha" } as ClientDto);
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(undefined);
    render(
      <PolicyForm initialClient={{ kind: "new", name: "Asha", mobile: "" }} onSubmit={onSubmit} />,
    );
    type(/due date/i, "2026-12-01");
    save();
    expect(await screen.findByText("boom")).toBeTruthy();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(createClient).toHaveBeenCalledTimes(1);
  });

  it("shows a duplicate policy number error under Policy no", async () => {
    const onSubmit = vi
      .fn()
      .mockRejectedValue(
        new ApiError(409, "duplicate_policy_no", "A policy with this number already exists"),
      );
    render(<PolicyForm initialClient={picked} onSubmit={onSubmit} />);
    type(/due date/i, "2026-12-01");
    type(/policy no/i, "P-1");
    save();
    expect(await screen.findByText(/already exists/i)).toBeTruthy();
    expect(
      (screen.getByLabelText(/policy no/i) as HTMLInputElement).getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("stays locked after a successful save, and unlocks after a failure", async () => {
    const ok = vi.fn().mockResolvedValue(undefined);
    const { unmount } = render(<PolicyForm initialClient={picked} onSubmit={ok} />);
    type(/due date/i, "2026-12-01");
    save();
    await waitFor(() => expect(ok).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    const button = screen.getByRole("button", { name: /sav/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(ok).toHaveBeenCalledTimes(1);
    unmount();

    const bad = vi.fn().mockRejectedValue(new Error("nope"));
    render(<PolicyForm initialClient={picked} onSubmit={bad} />);
    type(/due date/i, "2026-12-01");
    save();
    expect(await screen.findByText("nope")).toBeTruthy();
    expect((screen.getByRole("button", { name: /^save/i }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("keeps More details hidden until toggled, and opens it when editing a policy that has them", () => {
    const { unmount } = render(<PolicyForm initialClient={picked} onSubmit={vi.fn()} />);
    expect(screen.queryByLabelText(/gross premium/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /more details/i }));
    expect(screen.getByLabelText(/gross premium/i)).toBeTruthy();
    unmount();

    const existing = {
      id: "p1",
      clientId: CLIENT,
      dueDate: "2026-12-01",
      grossPremium: 20961,
      client: { id: CLIENT, name: "Salman Patel", mobile: null, deleted: false },
      vehicle: null,
    } as unknown as PolicyDto;
    render(<PolicyForm initial={existing} onSubmit={vi.fn()} />);
    expect((screen.getByLabelText(/gross premium/i) as HTMLInputElement).value).toBe("20961");
  });

  it("sends an emptied field as an empty string when editing, so the server clears it", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const existing = {
      id: "p1",
      clientId: CLIENT,
      dueDate: "2026-12-01",
      insurer: "TATA",
      client: { id: CLIENT, name: "Salman Patel", mobile: null, deleted: false },
      vehicle: null,
    } as unknown as PolicyDto;
    render(<PolicyForm initial={existing} onSubmit={onSubmit} />);
    type(/insurer/i, "");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ insurer: "" });
  });
});
