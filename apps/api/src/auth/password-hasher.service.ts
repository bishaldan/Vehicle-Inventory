import { Injectable } from "@nestjs/common";
import {
  randomBytes,
  scrypt as callbackScrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(callbackScrypt);
const KEY_LENGTH = 64;

@Injectable()
export class PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;

    return `scrypt$${salt.toString("base64url")}$${derivedKey.toString("base64url")}`;
  }

  async verify(password: string, encodedHash: string): Promise<boolean> {
    const [algorithm, saltValue, keyValue] = encodedHash.split("$");

    if (algorithm !== "scrypt" || !saltValue || !keyValue) {
      return false;
    }

    try {
      const salt = Buffer.from(saltValue, "base64url");
      const expectedKey = Buffer.from(keyValue, "base64url");
      const actualKey = (await scrypt(
        password,
        salt,
        expectedKey.length,
      )) as Buffer;

      return timingSafeEqual(actualKey, expectedKey);
    } catch {
      return false;
    }
  }
}
