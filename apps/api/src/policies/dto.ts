import type { Prisma } from "@prisma/client";

export const POLICY_INCLUDE = {
  client: { select: { id: true, name: true, mobile: true, deletedAt: true } },
  vehicle: { select: { id: true, regNo: true, regNote: true, makeModel: true } },
} satisfies Prisma.PolicyInclude;

type PolicyRow = Prisma.PolicyGetPayload<{ include: typeof POLICY_INCLUDE }>;

export const dayOf = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);
const num = (d: Prisma.Decimal | null): number | null => (d === null ? null : d.toNumber());

export function toPolicyDto(p: PolicyRow) {
  return {
    id: p.id,
    clientId: p.clientId,
    vehicleId: p.vehicleId,
    renewalOfId: p.renewalOfId,
    policyType: p.policyType,
    lob: p.lob,
    insurer: p.insurer,
    product: p.product,
    subProduct: p.subProduct,
    policyNo: p.policyNo,
    proposalNo: p.proposalNo,
    loginDate: dayOf(p.loginDate),
    issuanceDate: dayOf(p.issuanceDate),
    startDate: dayOf(p.startDate),
    endDate: dayOf(p.endDate),
    dueDate: dayOf(p.dueDate),
    netPremium: num(p.netPremium),
    gstAmt: num(p.gstAmt),
    grossPremium: num(p.grossPremium),
    sumAssured: num(p.sumAssured),
    odPremium: num(p.odPremium),
    tpPremium: num(p.tpPremium),
    ncbPercent: p.ncbPercent,
    commissionBasedOn: p.commissionBasedOn,
    creditedPremium: num(p.creditedPremium),
    paymentMode: p.paymentMode,
    premiumPaymentMode: p.premiumPaymentMode,
    premiumPaymentTerm: p.premiumPaymentTerm,
    policyTerm: p.policyTerm,
    associateCode: p.associateCode,
    associateName: p.associateName,
    rmSaName: p.rmSaName,
    bmName: p.bmName,
    policyCopyStatus: p.policyCopyStatus,
    issueStatus: p.issueStatus,
    renewalStatus: p.renewalStatus,
    notes: p.notes,
    refName: p.refName,
    refMobile: p.refMobile,
    intermediaryName: p.intermediaryName,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    client: {
      id: p.client.id,
      name: p.client.name,
      mobile: p.client.mobile,
      deleted: p.client.deletedAt !== null,
    },
    vehicle: p.vehicle,
  };
}

export type PolicyDto = ReturnType<typeof toPolicyDto>;
