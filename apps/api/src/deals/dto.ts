import type { Prisma } from "@prisma/client";
import { calcProfit } from "@cm/shared";
import { dayOf } from "../policies/dto";

const PARTY = { select: { id: true, name: true, mobile: true, deletedAt: true } } as const;

/** Everything the list needs: expenses are read only to add them up. */
export const DEAL_INCLUDE = {
  vehicle: {
    select: {
      id: true,
      regNo: true,
      regNote: true,
      makeModel: true,
      regYear: true,
      fuel: true,
      kind: true,
      engineNo: true,
      chassisNo: true,
    },
  },
  seller: PARTY,
  buyer: PARTY,
  expenses: { select: { amount: true } },
  _count: { select: { attachments: true } },
} satisfies Prisma.VehicleDealInclude;

/** The detail page also wants the expense rows themselves, newest first. */
export const DEAL_DETAIL_INCLUDE = {
  ...DEAL_INCLUDE,
  expenses: { orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }] },
} satisfies Prisma.VehicleDealInclude;

type ClientBit = { id: string; name: string; mobile: string | null; deletedAt: Date | null } | null;

export interface Party {
  clientId: string | null;
  name: string | null;
  mobile: string | null;
  deleted: boolean;
}

function party(client: ClientBit, name: string | null, mobile: string | null): Party | null {
  if (client) {
    return {
      clientId: client.id,
      name: client.name,
      mobile: client.mobile,
      deleted: client.deletedAt !== null,
    };
  }
  if (name || mobile) return { clientId: null, name, mobile, deleted: false };
  return null;
}

const paise = (d: { toNumber(): number } | null | undefined) =>
  d == null ? 0 : Math.round(d.toNumber() * 100);
const money = (d: { toNumber(): number } | null) => (d === null ? null : d.toNumber());

export function toExpenseDto(e: {
  id: string;
  dealId: string;
  date: Date | null;
  amount: { toNumber(): number };
  category: string | null;
  note: string | null;
}) {
  return {
    id: e.id,
    dealId: e.dealId,
    date: dayOf(e.date),
    amount: e.amount.toNumber(),
    category: e.category,
    note: e.note,
  };
}

type DealRow = Prisma.VehicleDealGetPayload<{ include: typeof DEAL_INCLUDE }> & {
  expenses: { amount: { toNumber(): number } }[];
};

export function toDealDto(d: DealRow) {
  const expensesPaise = d.expenses.reduce((sum, e) => sum + paise(e.amount), 0);
  const expensesTotal = expensesPaise / 100;
  const buyPrice = money(d.buyPrice);
  const sellPrice = money(d.sellPrice);
  return {
    id: d.id,
    status: d.status,
    vehicle: d.vehicle,
    seller: party(d.seller, d.sellerName, d.sellerMobile),
    buyer: party(d.buyer, d.buyerName, d.buyerMobile),
    buyDate: dayOf(d.buyDate),
    buyPrice,
    sellDate: dayOf(d.sellDate),
    sellPrice,
    notes: d.notes,
    expensesTotal,
    costSoFar: (Math.round((buyPrice ?? 0) * 100) + expensesPaise) / 100,
    profit:
      d.status === "sold" ? calcProfit({ sellPrice, buyPrice, expenses: [expensesTotal] }) : null,
    expenseCount: d.expenses.length,
    attachmentCount: d._count.attachments,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export type DealDto = ReturnType<typeof toDealDto>;
