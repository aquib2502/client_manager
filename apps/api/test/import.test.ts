import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";
import { HEADERS, makeWorkbook, multipartBody, row } from "./workbook";

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp());
});
beforeEach(() => wipeBusinessData());
afterAll(() => prisma.$disconnect());

const send = async (kind: "preview" | "commit", file: Buffer) => {
  const { payload, headers } = multipartBody(file);
  return app.inject({ method: "POST", url: `/api/import/${kind}`, payload, headers, cookies });
};
const importFile = async (kind: "preview" | "commit", rows: unknown[][]) =>
  send(kind, await makeWorkbook(rows));
const counts = async () => ({
  clients: await prisma.client.count(),
  vehicles: await prisma.vehicle.count(),
  policies: await prisma.policy.count(),
});

const two = () => [
  row({
    "Customer Name": "Asha Kumar",
    "Mobile No": 9820732667,
    "Policy No": "P-1",
    "Vehicle Reg No": "MH04KD6738",
  }),
  row({
    "Customer Name": "Ravi Shah",
    "Mobile No": 9000000002,
    "Policy No": "P-2",
    "Vehicle Reg No": "MH01AA0001",
  }),
];

describe("commit", () => {
  it("creates clients, vehicles and policies and reports what it did", async () => {
    const res = await importFile("commit", two());
    expect(res.statusCode).toBe(200);
    const report = res.json();
    expect(report).toMatchObject({
      dryRun: false,
      totalRows: 2,
      created: { clients: 2, vehicles: 2, policies: 2 },
      updated: { policies: 0 },
      unchanged: 0,
      skipped: [],
    });
    expect(await counts()).toEqual({ clients: 2, vehicles: 2, policies: 2 });
    const p = await prisma.policy.findUniqueOrThrow({
      where: { policyNo: "P-1" },
      include: { client: true, vehicle: true },
    });
    expect(p.client).toMatchObject({ name: "Asha Kumar", mobile: "9820732667" });
    expect(p.vehicle).toMatchObject({
      regNo: "MH04KD6738",
      makeModel: "HYUNDAI CRETA CRDI 1.6 SX",
    });
    expect(p.dueDate?.toISOString().slice(0, 10)).toBe("2026-01-02");
    expect(p.renewalStatus).toBe("follow_up");
    expect(Number(p.grossPremium)).toBe(20961);
  });

  it("importing the same file twice changes nothing the second time", async () => {
    await importFile("commit", two());
    const before = await counts();
    const second = (await importFile("commit", two())).json();
    expect(second.created).toEqual({ clients: 0, vehicles: 0, policies: 0 });
    expect(second.updated).toEqual({ policies: 0 });
    expect(second.unchanged).toBe(2);
    expect(await counts()).toEqual(before);
  });

  it("imports a client with no phone number", async () => {
    const res = await importFile("commit", [row({ "Mobile No": null })]);
    expect(res.json().created.clients).toBe(1);
    expect((await prisma.client.findFirstOrThrow()).mobile).toBeNull();
  });
});

describe("preview", () => {
  it("reports exactly what commit will do, and writes nothing", async () => {
    const preview = (await importFile("preview", two())).json();
    expect(preview.dryRun).toBe(true);
    expect(await counts()).toEqual({ clients: 0, vehicles: 0, policies: 0 });
    const commit = (await importFile("commit", two())).json();
    expect({ ...commit, dryRun: true }).toEqual(preview);
  });

  it("previews updates and unchanged rows against existing data", async () => {
    await importFile("commit", two());
    const changed = [
      row({
        "Customer Name": "Asha Kumar",
        "Mobile No": 9820732667,
        "Policy No": "P-1",
        "Vehicle Reg No": "MH04KD6738",
        "Insurance Company": "NEW INSURER",
      }),
      two()[1]!,
    ];
    const preview = (await importFile("preview", changed)).json();
    expect(preview.updated).toEqual({ policies: 1 });
    expect(preview.unchanged).toBe(1);
    expect(
      (await prisma.policy.findUniqueOrThrow({ where: { policyNo: "P-1" } })).insurer,
    ).not.toBe("NEW INSURER");
  });
});

describe("bad rows", () => {
  it("skips a bad row with its row number and reason, and still imports the others", async () => {
    const rows = [
      row({ "Policy No": "GOOD-1" }),
      row({ "Policy No": "BAD", "Due Date": "2026-02-30" }),
      row({
        "Customer Name": "Other Person",
        "Mobile No": 9111111111,
        "Policy No": "GOOD-2",
        "Vehicle Reg No": "MH01AA0001",
      }),
    ];
    const report = (await importFile("commit", rows)).json();
    expect(report.created.policies).toBe(2);
    expect(report.skipped).toEqual([{ rowNumber: 3, message: expect.stringMatching(/due date/i) }]);
    expect(await prisma.policy.count()).toBe(2);
  });
});

describe("who counts as the same client", () => {
  it("same name and same phone in different formats is one client", async () => {
    const rows = [
      row({ "Mobile No": "98207 32667", "Policy No": "A", "Vehicle Reg No": "MH01AA0001" }),
      row({ "Mobile No": "+919820732667", "Policy No": "B", "Vehicle Reg No": "MH01AA0002" }),
      row({
        "Mobile No": 9820732667,
        "Customer Name": "salman umar patel",
        "Policy No": "C",
        "Vehicle Reg No": "MH01AA0003",
      }),
    ];
    const report = (await importFile("commit", rows)).json();
    expect(report.created.clients).toBe(1);
    expect(await prisma.policy.count()).toBe(3);
  });

  it("different names sharing one phone number stay separate clients, and the report notes it", async () => {
    const rows = ["Customer One", "Customer Two", "Customer Three"].map((name, i) =>
      row({
        "Customer Name": name,
        "Mobile No": 9000000000,
        "Policy No": `S-${i}`,
        "Vehicle Reg No": `MH01AA000${i}`,
      }),
    );
    const report = (await importFile("commit", rows)).json();
    expect(report.created.clients).toBe(3);
    expect(report.notes.join(" ")).toMatch(/1 phone number/i);
  });

  it("rows without a phone join the one client with that exact name", async () => {
    const rows = [
      row({
        "Customer Name": "No Phone Person",
        "Mobile No": null,
        "Policy No": "N-1",
        "Vehicle Reg No": "MH01AA0001",
      }),
      row({
        "Customer Name": "no phone person",
        "Mobile No": null,
        "Policy No": "N-2",
        "Vehicle Reg No": "MH01AA0002",
      }),
    ];
    expect((await importFile("commit", rows)).json().created.clients).toBe(1);
  });

  it("reuses an existing client with the same name and phone, and fills a missing phone", async () => {
    const withPhone = await prisma.client.create({
      data: { name: "Asha Kumar", mobile: "09820732667" },
    });
    const withoutPhone = await prisma.client.create({ data: { name: "Ravi Shah" } });
    const report = (await importFile("commit", two())).json();
    expect(report.created.clients).toBe(0);
    expect((await prisma.policy.findUniqueOrThrow({ where: { policyNo: "P-1" } })).clientId).toBe(
      withPhone.id,
    );
    const ravi = await prisma.client.findUniqueOrThrow({ where: { id: withoutPhone.id } });
    expect(ravi.mobile).toBe("9000000002");
  });

  it("warns when several existing clients share a name and no phone decides between them", async () => {
    await prisma.client.create({ data: { name: "Same Name", mobile: "9000000011" } });
    await prisma.client.create({ data: { name: "Same Name", mobile: "9000000012" } });
    const report = (
      await importFile("commit", [row({ "Customer Name": "Same Name", "Mobile No": null })])
    ).json();
    expect(report.created.clients).toBe(0);
    expect(report.warnings.map((w: { message: string }) => w.message).join(" ")).toMatch(
      /several clients/i,
    );
  });
});

describe("updating existing policies", () => {
  it("updates changed fields, keeps data the file leaves blank, and never resets the renewal status", async () => {
    await importFile("commit", [row({ "Policy No": "P-1", "Remarks ": "from file" })]);
    await prisma.policy.update({
      where: { policyNo: "P-1" },
      data: { renewalStatus: "promised", notes: "typed in the app" },
    });
    const next = [
      row({
        "Policy No": "P-1",
        "Insurance Company": "CHANGED CO",
        "Remarks ": null,
        "Status#2": "follow up",
      }),
    ];
    const report = (await importFile("commit", next)).json();
    expect(report.updated).toEqual({ policies: 1 });
    const p = await prisma.policy.findUniqueOrThrow({ where: { policyNo: "P-1" } });
    expect(p.insurer).toBe("CHANGED CO");
    expect(p.notes).toBe("typed in the app"); // blank cell did not erase it
    expect(p.renewalStatus).toBe("promised"); // an old sheet cannot reset follow-up progress
  });

  it("reuses a vehicle by registration number across policies", async () => {
    const rows = [
      row({ "Policy No": "V-1", "Vehicle Reg No": "mh 04 kd 6738" }),
      row({
        "Policy No": "V-2",
        "Vehicle Reg No": "MH04KD6738",
        "Customer Name": "Someone Else",
        "Mobile No": 9333333333,
      }),
    ];
    const report = (await importFile("commit", rows)).json();
    expect(report.created.vehicles).toBe(1);
    expect(report.created.policies).toBe(2);
  });

  it("recognises a row without a policy number on re-import (same client, vehicle, due date and insurer), so a retry never duplicates it", async () => {
    const rows = [row({ "Policy No": null, "Proposal No": null })];
    const first = (await importFile("commit", rows)).json();
    expect(first.created.policies).toBe(1);
    expect(first.warnings[0].message).toMatch(/policy number/i);
    const again = (await importFile("commit", rows)).json();
    expect(again.created.policies).toBe(0);
    expect(again.unchanged).toBe(1);
    expect(await prisma.policy.count()).toBe(1);
  });

  it("treats two rows without policy numbers as different policies when the due date differs", async () => {
    const rows = [
      row({ "Policy No": null, "Proposal No": null }),
      row({ "Policy No": null, "Proposal No": null, "Due Date": new Date(Date.UTC(2027, 0, 2)) }),
    ];
    expect((await importFile("commit", rows)).json().created.policies).toBe(2);
    expect((await importFile("commit", rows)).json().created.policies).toBe(0);
  });
});

describe("re-importing after the owner edited things in the app", () => {
  it("keeps a policy with its client and vehicle when the file still has the old name/registration, and warns", async () => {
    await importFile("commit", two());
    await prisma.client.updateMany({
      where: { name: "Asha Kumar" },
      data: { name: "Asha Kumari" },
    });
    await prisma.vehicle.updateMany({
      where: { regNo: "MH04KD6738" },
      data: { regNo: "MH04KD9999" },
    });
    const clientsBefore = await prisma.client.count();
    const vehiclesBefore = await prisma.vehicle.count();
    const report = (await importFile("commit", two())).json();
    expect(report.created).toEqual({ clients: 0, vehicles: 0, policies: 0 });
    expect(await prisma.client.count()).toBe(clientsBefore);
    expect(await prisma.vehicle.count()).toBe(vehiclesBefore);
    const p = await prisma.policy.findUniqueOrThrow({
      where: { policyNo: "P-1" },
      include: { client: true, vehicle: true },
    });
    expect(p.client.name).toBe("Asha Kumari");
    expect(p.vehicle?.regNo).toBe("MH04KD9999");
    const messages = report.warnings.map((w: { message: string }) => w.message).join(" | ");
    expect(messages).toMatch(/Asha Kumari/);
    expect(messages).toMatch(/MH04KD9999/);
  });

  it("still attaches a vehicle to an existing policy that had none", async () => {
    await importFile("commit", [
      row({
        "Policy No": "P-1",
        "Vehicle Reg No": null,
        VehicleMakeModel: null,
        "Engine No": null,
        "Chassis No": null,
        "CC/GVW": null,
        "Fuel Type": null,
        SeatingCapacity: null,
        "Vehicle Reg Date": null,
      }),
    ]);
    expect(
      (await prisma.policy.findUniqueOrThrow({ where: { policyNo: "P-1" } })).vehicleId,
    ).toBeNull();
    const report = (await importFile("commit", [row({ "Policy No": "P-1" })])).json();
    expect(report.created.vehicles).toBe(1);
    expect(
      (await prisma.policy.findUniqueOrThrow({ where: { policyNo: "P-1" } })).vehicleId,
    ).not.toBeNull();
  });
});

describe("policies in the trash", () => {
  it("skips a row whose policy was deleted, with a reason, and leaves it deleted", async () => {
    await importFile("commit", two());
    await prisma.policy.update({ where: { policyNo: "P-1" }, data: { deletedAt: new Date() } });
    const report = (await importFile("commit", two())).json();
    expect(report.skipped).toEqual([
      { rowNumber: 2, message: expect.stringMatching(/deleted|trash/i) },
    ]);
    expect(report.unchanged).toBe(1);
    expect(
      (await prisma.policy.findUniqueOrThrow({ where: { policyNo: "P-1" } })).deletedAt,
    ).not.toBeNull();
  });
});

describe("vehicles", () => {
  it("never merges cars whose registration is a 'NEW ...' placeholder, and keeps the text", async () => {
    const rows = [
      row({
        "Policy No": "N-1",
        "Customer Name": "New Car One",
        "Mobile No": 9000000001,
        "Vehicle Reg No": "NEW MUMBAI MH 47",
        VehicleMakeModel: "LEXUS RX 350H",
        "Engine No": "E-1",
      }),
      row({
        "Policy No": "N-2",
        "Customer Name": "New Car Two",
        "Mobile No": 9000000002,
        "Vehicle Reg No": "New Mumbai MH 47",
        VehicleMakeModel: "LEXUS ES 300",
        "Engine No": "E-2",
      }),
    ];
    const report = (await importFile("commit", rows)).json();
    expect(report.created.vehicles).toBe(2);
    const vehicles = await prisma.vehicle.findMany({ orderBy: { engineNo: "asc" } });
    expect(vehicles.map((v) => v.regNo)).toEqual([null, null]);
    expect(vehicles.map((v) => v.regNote)).toEqual(["NEW MUMBAI MH 47", "New Mumbai MH 47"]);
    expect(vehicles.map((v) => v.makeModel)).toEqual(["LEXUS RX 350H", "LEXUS ES 300"]);
    // importing again reuses each policy's own vehicle
    const again = (await importFile("commit", rows)).json();
    expect(again.created.vehicles).toBe(0);
    expect(again.unchanged).toBe(2);
    expect(await prisma.vehicle.count()).toBe(2);
  });

  it("warns when a shared registration number has different details on another row, and keeps the first", async () => {
    const rows = [
      row({
        "Policy No": "K-1",
        "Vehicle Reg No": "MH01AA0001",
        VehicleMakeModel: "KTM DUKE 250",
        "CC/GVW": 249,
      }),
      row({
        "Policy No": "K-2",
        "Customer Name": "Other Owner",
        "Mobile No": 9111111111,
        "Vehicle Reg No": "MH01AA0001",
        VehicleMakeModel: "KTM DUKE 200",
        "CC/GVW": 200,
      }),
    ];
    const report = (await importFile("commit", rows)).json();
    expect(report.created.vehicles).toBe(1);
    const messages = report.warnings
      .map((w: { rowNumber: number; message: string }) => `${w.rowNumber}: ${w.message}`)
      .join(" | ");
    expect(messages).toMatch(/3: .*MH01AA0001.*KTM DUKE 250.*KTM DUKE 200/);
    expect((await prisma.vehicle.findFirstOrThrow()).makeModel).toBe("KTM DUKE 250");
  });
});

describe("bad files and access", () => {
  const code = (res: { json: () => { error: { code: string } } }) => res.json().error.code;

  it("rejects things that are not an xlsx with a clear 400", async () => {
    for (const bytes of [
      Buffer.from("name,phone\nAsha,123"),
      Buffer.alloc(0),
      Buffer.from("PK\u0003\u0004 not really a zip"),
    ]) {
      const res = await send("preview", bytes);
      expect(res.statusCode).toBe(400);
      expect(code(res)).toBe("bad_file");
      expect(res.json().error.message.length).toBeGreaterThan(10);
    }
  });

  it("rejects a workbook with the wrong headers", async () => {
    const res = await send("preview", await makeWorkbook([["a", "b"]], ["Foo", "Bar"]));
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toMatch(/expected columns/i);
  });

  it("answers 400 no_file when no file is sent", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/import/preview",
      payload: { hello: "world" },
      cookies,
    });
    expect(res.statusCode).toBe(400);
    expect(code(res)).toBe("no_file");
  });

  it("answers 400 when the file field has another name", async () => {
    const { payload, headers } = multipartBody(await makeWorkbook([row()]), "x.xlsx", "upload");
    const res = await app.inject({
      method: "POST",
      url: "/api/import/preview",
      payload,
      headers,
      cookies,
    });
    expect(res.statusCode).toBe(400);
  });

  it("accepts a header-only workbook as a no-op", async () => {
    const res = await importFile("commit", []);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ totalRows: 0, created: { policies: 0 } });
  });

  it("requires a session", async () => {
    const { payload, headers } = multipartBody(await makeWorkbook([row()]));
    for (const kind of ["preview", "commit"]) {
      expect(
        (await app.inject({ method: "POST", url: `/api/import/${kind}`, payload, headers }))
          .statusCode,
      ).toBe(401);
    }
  });
});

describe("size", () => {
  it("commits 3,000 rows in one go", async () => {
    const rows = Array.from({ length: 3000 }, (_, i) =>
      row({
        "Customer Name": `Bulk Customer ${i}`,
        "Mobile No": 9000000000 + i,
        "Policy No": `BULK-${i}`,
        "Vehicle Reg No": `MH01BB${String(i).padStart(4, "0")}`,
      }),
    );
    const started = Date.now();
    const res = await importFile("commit", rows);
    expect(res.statusCode).toBe(200);
    expect(res.json().created.policies).toBe(3000);
    expect(await prisma.policy.count()).toBe(3000);
    expect(Date.now() - started).toBeLessThan(60_000);
  }, 120_000);
});

describe("sanity of the test workbook", () => {
  it("has 46 headers", () => {
    expect(HEADERS).toHaveLength(46);
  });
});
