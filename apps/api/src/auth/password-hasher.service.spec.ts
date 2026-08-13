import { PasswordHasher } from "./password-hasher.service";

describe("PasswordHasher", () => {
  const hasher = new PasswordHasher();

  it("hashes and verifies a password without storing the original", async () => {
    const password = "SecurePassword123";
    const hash = await hasher.hash(password);

    expect(hash).not.toContain(password);
    await expect(hasher.verify(password, hash)).resolves.toBe(true);
  });

  it("rejects an incorrect password and malformed hash", async () => {
    const hash = await hasher.hash("SecurePassword123");

    await expect(hasher.verify("WrongPassword123", hash)).resolves.toBe(false);
    await expect(hasher.verify("SecurePassword123", "invalid")).resolves.toBe(
      false,
    );
  });
});
