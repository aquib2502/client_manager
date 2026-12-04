import ExcelJS from "exceljs";

/** The 46 headings of the older sheet, which must keep importing. */
export const HEADERS = [
  "Sr. No", "Policy Type", "LOB", "Associate Code", "Associate Name", "RM/SA Name", "BM Name",
  "Proposal No", "Policy No", "Payment Mode", "Premium Payment Mode", "Customer Name", "Mobile No",
  "Email ID", "Product Name", "Sub Product Name", "Insurance Company", "Premium Payment Term",
  "Policy Term", "Login Date", "Issuance Date", "Start Date", "End Date", "Due Date", "Due Month",
  "Net Premium", "GST AMT", "Gross Premium", "Sum Assured", "Vehicle Reg No", "Vehicle Reg Date",
  "VehicleMakeModel", "Engine No", "Chassis No", "CC/GVW", "Fuel Type", "SeatingCapacity",
  "ODPremiumAmt", "TPPremiumAmt", "Status", "Policy Copy", "NCB%", "Comission Based On",
  "Credited Premium", "Status", "Remarks ",
];

/** A complete, valid data row keyed by column index (so both "Status" columns can be set). */
export function baseCells(): Record<number, unknown> {
  const cells: Record<number, unknown> = {};
  const set = (header: string, value: unknown, nth = 0) => {
    let seen = 0;
    HEADERS.forEach((h, i) => {
      if (h === header) {
        if (seen === nth) cells[i] = value;
        seen++;
      }
    });
  };
  set("Sr. No", 1);
  set("Policy Type", "Rollover");
  set("LOB", "Motor");
  set("Associate Code", "BWA0214");
  set("Associate Name", "Misbah Inayatbhai Lohia");
  set("RM/SA Name", "Asif Menon");
  set("BM Name", "Abutalha");
  set("Proposal No", "6203951701");
  set("Policy No", "6203951701");
  set("Payment Mode", "Online");
  set("Premium Payment Mode", "Annual");
  set("Customer Name", "SALMAN UMAR PATEL");
  set("Mobile No", 9920732667);
  set("Email ID", "SALIM.DELUXE@GMAIL.COM");
  set("Product Name", "PRIVATE CAR COMPREHENSIVE");
  set("Sub Product Name", "Comprehensive");
  set("Insurance Company", "TATA AIG General Insurance Company Limited");
  set("Premium Payment Term", 0);
  set("Policy Term", 0);
  set("Login Date", new Date(Date.UTC(2024, 11, 19)));
  set("Issuance Date", new Date(Date.UTC(2024, 11, 19)));
  set("Start Date", new Date(Date.UTC(2025, 0, 3)));
  set("End Date", new Date(Date.UTC(2026, 0, 2)));
  set("Due Date", new Date(Date.UTC(2026, 0, 2)));
  set("Due Month", new Date(Date.UTC(2026, 0, 1)));
  set("Net Premium", 17763);
  set("GST AMT", 3198);
  set("Gross Premium", 20961);
  set("Sum Assured", 800000);
  set("Vehicle Reg No", "MH04KD6738");
  set("Vehicle Reg Date", 2020);
  set("VehicleMakeModel", "HYUNDAI CRETA CRDI 1.6 SX");
  set("Engine No", "D4FBKM809527");
  set("Chassis No", "MALC381ULKM598332");
  set("CC/GVW", 1582);
  set("Fuel Type", "DIESEL");
  set("SeatingCapacity", 5);
  set("ODPremiumAmt", 9691);
  set("TPPremiumAmt", 8072);
  set("Status", "Issued", 0);
  set("Policy Copy", "Received");
  set("NCB%", 45);
  set("Comission Based On", "OD");
  set("Credited Premium", 9691);
  set("Status", "follow up", 1);
  set("Remarks ", "call after 10am");
  return cells;
}

/** Row overrides by header; a header that repeats ("Status") accepts "Status#2" for the second one. */
export function row(over: Record<string, unknown> = {}): unknown[] {
  const cells = baseCells();
  const arr: unknown[] = HEADERS.map((_, i) => cells[i]);
  for (const [key, value] of Object.entries(over)) {
    const second = key.endsWith("#2");
    const header = second ? key.slice(0, -2) : key;
    const indexes = HEADERS.map((h, i) => (h === header ? i : -1)).filter((i) => i >= 0);
    const target = indexes[second ? 1 : 0];
    if (target === undefined) throw new Error(`Unknown header in test row: ${key}`);
    arr[target] = value;
  }
  return arr;
}

export async function makeWorkbook(
  rows: unknown[][],
  headers: string[] = HEADERS,
  sheetName = "Sheet1",
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);
  ws.addRow(headers);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** A multipart/form-data body holding one file field, for app.inject. */
export function multipartBody(file: Buffer, filename = "policies.xlsx", field = "file") {
  const boundary = "----cmtestboundary7MA4YWxkTrZu0gW";
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\n` +
      `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    payload: Buffer.concat([head, file, tail]),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
  };
}
