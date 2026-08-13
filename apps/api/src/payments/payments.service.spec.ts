import {
  signEsewaFields,
  verifyEsewaSignedFields,
} from "./payments.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("eSewa signatures", () => {
  const secret = "8gBm/:&EnhH.1/q";
  const signedFields = "total_amount,transaction_uuid,product_code";
  const values = {
    total_amount: "100",
    transaction_uuid: "11-201-13",
    product_code: "EPAYTEST",
  };

  it("matches the HMAC-SHA256 vector for the documented UAT input", () => {
    expect(signEsewaFields(values, signedFields, secret)).toBe(
      "5DZywcrTKD0gia/rsSMcrRHmJl+4Tbol6S+lWgdJ94E=",
    );
  });

  it("verifies signed response fields and rejects tampering", () => {
    const signature = signEsewaFields(values, signedFields, secret);

    expect(
      verifyEsewaSignedFields(values, signedFields, signature, secret),
    ).toBe(true);
    expect(
      verifyEsewaSignedFields(
        { ...values, total_amount: "101" },
        signedFields,
        signature,
        secret,
      ),
    ).toBe(false);
  });
});
