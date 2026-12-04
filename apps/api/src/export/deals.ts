import ExcelJS from "exceljs";
import type { PrismaClient } from "@prisma/client";
import { DEAL_DETAIL_INCLUDE, toDealDto, toExpenseDto } from "../deals/dto";

type Column = { header: string; width: number; format?: string };
const DATE = "mm-dd-yy";
const MONEY = "#,##0.00";

const DEAL_COLUMNS: Column[] = [
  { header: "Vehicle Reg No", width: 18 },
  { header: "Make/Model", width: 28 },
  { header: "Year", width: 8 },
  { header: "Fuel", width: 10 },
  { header: "Type", width: 8 },
  { header: "Status", width: 10 },
  { header: "Bought From", width: 24 },
  { header: "Bought From Mobile", width: 20 },
  { header: "Buy Date", width: 12, format: DATE },
  { header: "Buy Price", width: 14, format: MONEY },
  { header: "Expenses Total", width: 16, format: MONEY },
  { header: "Sold To", width: 24 },
  { header: "Sold To Mobile", width: 18 },
  { header: "Sell Date", width: 12, format: DATE },
  { header: "Sell Price", width: 14, format: MONEY },
  { header: "Profit", width: 14, format: MONEY },
  { header: "Notes", width: 32 },
];

const EXPENSE_COLUMNS: Column[] = [
  { header: "Vehicle", width: 22 },
  { header: "Date", width: 12, format: DATE },
  { header: "Category", width: 14 },
  { header: "Amount", width: 14, format: MONEY },
  { header: "Note", width: 32 },
];

const asDate = (day: string | null) => (day ? new Date(`${day}T00:00:00.000Z`) : null);

function addSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: Column[],
  rows: ExcelJS.CellValue[][],
) {
  const sheet = workbook.addWorksheet(name);
  sheet.addRow(columns.map((c) => c.header)).font = { bold: true };
  for (const values of rows) {
    const row = sheet.addRow(values);
    columns.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      if (c.format && cell.value !== null) cell.numFmt = c.format;
    });
  }
  columns.forEach((c, i) => {
    sheet.getColumn(i + 1).width = c.width;
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

/** Live deals only, in the order of the app's list: in stock first, newest purchase first. */
export async function buildDealsWorkbook(db: PrismaClient): Promise<Buffer> {
  const rows = await db.vehicleDeal.findMany({
    where: { deletedAt: null },
    include: DEAL_DETAIL_INCLUDE,
    orderBy: [
      { status: "asc" },
      { buyDate: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
      { id: "asc" },
    ],
  });
  const deals = rows.map((r) => ({ ...toDealDto(r), expenses: r.expenses.map(toExpenseDto) }));
  const regOf = (d: (typeof deals)[number]) => d.vehicle.regNo ?? d.vehicle.regNote;

  const workbook = new ExcelJS.Workbook();
  addSheet(
    workbook,
    "Deals",
    DEAL_COLUMNS,
    deals.map((d) => [
      regOf(d),
      d.vehicle.makeModel,
      d.vehicle.regYear,
      d.vehicle.fuel,
      d.vehicle.kind,
      d.status === "sold" ? "Sold" : "In stock",
      d.seller?.name ?? null,
      d.seller?.mobile ?? null,
      asDate(d.buyDate),
      d.buyPrice,
      d.expensesTotal,
      d.buyer?.name ?? null,
      d.buyer?.mobile ?? null,
      asDate(d.sellDate),
      d.sellPrice,
      d.profit,
      d.notes,
    ]),
  );
  addSheet(
    workbook,
    "Expenses",
    EXPENSE_COLUMNS,
    deals.flatMap((d) =>
      // Oldest first reads like a ledger.
      [...d.expenses]
        .reverse()
        .map((e) => [regOf(d) ?? d.vehicle.makeModel, asDate(e.date), e.category, e.amount, e.note]),
    ),
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
