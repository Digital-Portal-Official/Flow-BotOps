const crypto = require("node:crypto");
const fs = require("node:fs");
const { aad } = require("../../../worker/protocol");
const pub = crypto.createPublicKey(
  fs.readFileSync(require.resolve("../keys/vault-public.pem")),
);
function seal(record, secret, key = pub) {
  const keyId = crypto
    .createHash("sha256")
    .update(key.export({ type: "spki", format: "der" }))
    .digest("hex");
  const dek = crypto.randomBytes(32);
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", dek, iv);
    cipher.setAAD(aad({ ...record, keyId }));
    const data = Buffer.concat([
      cipher.update(JSON.stringify(secret)),
      cipher.final(),
    ]);
    return {
      keyId,
      iv: iv.toString("base64"),
      authTag: cipher.getAuthTag().toString("base64"),
      encryptedData: data.toString("base64"),
      encryptedDEK: crypto
        .publicEncrypt({ key, oaepHash: "sha256" }, dek)
        .toString("base64"),
    };
  } finally {
    dek.fill(0);
  }
}
module.exports = seal;
