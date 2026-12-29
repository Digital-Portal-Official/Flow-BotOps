const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const os = require("os");

const generateVaultKeys = async () => {

    try {

        const { default: password } =
            await import("@inquirer/password");

        const publicKeyDirectory = path.join(
            __dirname,
            "src",
            "keys"
        );

        const privateKeyDirectory = path.join(
            os.homedir(),
            ".flow-botops",
            "worker-secrets"
        );

        fs.mkdirSync(publicKeyDirectory, {
            recursive: true
        });

        fs.mkdirSync(privateKeyDirectory, {
            recursive: true,
            mode: 0o700
        });

        const publicKeyPath = path.join(
            publicKeyDirectory,
            "vault-public.pem"
        );

        const privateKeyPath = path.join(
            privateKeyDirectory,
            "vault-private.pem"
        );

        // Prevent accidental key replacement
        if (
            fs.existsSync(publicKeyPath) ||
            fs.existsSync(privateKeyPath)
        ) {
            throw new Error("Vault keys already exist");
        }

        const passphrase = await password({
            message: "Enter private key passphrase:"
        });

        if (passphrase.length < 16) {
            throw new Error(
                "Passphrase must contain at least 16 characters"
            );
        }

        const confirmation = await password({
            message: "Confirm private key passphrase:"
        });

        if (passphrase !== confirmation) {
            throw new Error("Passphrases do not match");
        }

        console.log("Generating vault keys...");

        const { publicKey, privateKey } =
            crypto.generateKeyPairSync("rsa", {

                modulusLength: 3072,

                publicKeyEncoding: {
                    type: "spki",
                    format: "pem"
                },

                privateKeyEncoding: {
                    type: "pkcs8",
                    format: "pem",
                    cipher: "aes-256-cbc",
                    passphrase
                }
            });

        // Test key pair using temporary random data
        const testKey = crypto.randomBytes(32);

        const wrappedKey = crypto.publicEncrypt(
            {
                key: publicKey,
                padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
                oaepHash: "sha256"
            },
            testKey
        );

        const unwrappedKey = crypto.privateDecrypt(
            {
                key: privateKey,
                passphrase,
                padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
                oaepHash: "sha256"
            },
            wrappedKey
        );

        if (!crypto.timingSafeEqual(testKey, unwrappedKey)) {
            throw new Error("Key verification failed");
        }

        testKey.fill(0);
        unwrappedKey.fill(0);

        fs.writeFileSync(privateKeyPath, privateKey, {
            flag: "wx",
            mode: 0o600
        });

        fs.writeFileSync(publicKeyPath, publicKey, {
            flag: "wx"
        });

        console.log("RSA 3072-bit key pair generated");
        console.log("Public key saved successfully");
        console.log("Encrypted private key saved successfully");
        console.log("Key pair verification passed");
        console.log("Vault key setup completed");

    } catch (error) {

        console.error("Error:", error.message);
        process.exitCode = 1;
    }
};

generateVaultKeys();