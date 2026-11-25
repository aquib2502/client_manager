import { expect, it } from "vitest";
import { vehicleLabel } from "./vehicle";

it("joins registration and make/model", () => {
  expect(vehicleLabel({ regNo: "MH04KD6738", regNote: null, makeModel: "CRETA" })).toBe(
    "MH04KD6738 · CRETA",
  );
});

it("shows the placeholder text for a car that is not registered yet", () => {
  expect(vehicleLabel({ regNo: null, regNote: "NEW MUMBAI MH 47", makeModel: "LEXUS" })).toBe(
    "NEW MUMBAI MH 47 · LEXUS",
  );
});

it("copes with missing parts and no vehicle", () => {
  expect(vehicleLabel({ regNo: null, regNote: null, makeModel: "ACTIVA" })).toBe("ACTIVA");
  expect(vehicleLabel({ regNo: "MH01AA0001", regNote: null, makeModel: null })).toBe("MH01AA0001");
  expect(vehicleLabel({ regNo: null, regNote: null, makeModel: null })).toBe("No vehicle");
  expect(vehicleLabel(null)).toBe("No vehicle");
});
