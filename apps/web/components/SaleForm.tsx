"use client";

import { useRef, useState, type FormEvent } from "react";
import { dealBaseSchema, todayIso } from "@cm/shared";
import { ApiError } from "../lib/clientsApi";
import type { DealDto, DealPayload } from "../lib/dealsApi";
import { PartyField, partyError, partyFields, partyValue, type PartyValue } from "./PartyField";

export function SaleForm({
  deal,
  onSubmit,
}: {
  deal: DealDto;
  onSubmit: (payload: DealPayload) => Promise<void>;
}) {
  const sold = deal.status === "sold";
  const initialBuyer = useRef<PartyValue>(partyValue(deal.buyer));
  const [buyer, setBuyer] = useState<PartyValue>(initialBuyer.current);
  const [price, setPrice] = useState(deal.sellPrice === null ? "" : String(deal.sellPrice));
  const [date, setDate] = useState(deal.sellDate ?? (sold ? "" : todayIso()));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (locked.current) return;
    setFormError("");
    const found: Record<string, string> = {};
    const parsed = dealBaseSchema.safeParse({ sellPrice: price, sellDate: date });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
    }
    const buyerProblem = partyError(buyer);
    if (buyerProblem) found.buyerClientId = buyerProblem;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    locked.current = true;
    setSaving(true);
    try {
      const payload: DealPayload = { status: "sold" };
      if (date || deal.sellDate) payload.sellDate = date;
      if (price) payload.sellPrice = Number(price);
      else if (deal.sellPrice !== null) payload.sellPrice = "";
      Object.assign(payload, await partyFields("buyer", buyer, initialBuyer.current, setBuyer));
      await onSubmit(payload);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setFormError(err instanceof Error ? err.message : "Could not save. Try again.");
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Sale" className="space-y-3">
      <PartyField
        label="Sold to"
        side="buyer"
        value={buyer}
        onChange={setBuyer}
        error={errors.buyerClientId}
      />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="sale-price" className="label">
            Sell price
          </label>
          <input
            id="sale-price"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Rupees received"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-invalid={errors.sellPrice ? true : undefined}
            className="field"
          />
          {errors.sellPrice && <p className="field-error">{errors.sellPrice}</p>}
        </div>
        <div>
          <label htmlFor="sale-date" className="label">
            Sell date
          </label>
          <input
            id="sale-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={errors.sellDate ? true : undefined}
            className="field"
          />
          {errors.sellDate && <p className="field-error">{errors.sellDate}</p>}
        </div>
      </div>
      {formError && (
        <p role="alert" className="alert-error">
          {formError}
        </p>
      )}
      <button type="submit" disabled={saving} className="btn btn-primary btn-lg w-full">
        {saving ? "Saving..." : sold ? "Save sale" : "Mark as sold"}
      </button>
    </form>
  );
}
