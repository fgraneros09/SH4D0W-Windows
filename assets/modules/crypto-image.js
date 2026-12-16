
const CryptoImage = (() => {
    const MAGIC = new TextEncoder().encode("SHDIMG01");
    const SALT_LENGTH = 16;
    const IV_LENGTH = 12;
    const ITERATIONS = 310000;

    function requireCrypto() {
        if (!globalThis.crypto?.subtle) {
            throw new Error("El cifrado seguro no está disponible.");
        }
    }

    function makeAAD(metadataBytes, salt, iv) {
        const length = new Uint8Array(4);
        new DataView(length.buffer).setUint32(0, metadataBytes.length);

        const result = new Uint8Array(
            MAGIC.length + length.length +
            metadataBytes.length + salt.length + iv.length
        );

        let offset = 0;

        for (const part of [MAGIC, length, metadataBytes, salt, iv]) {
            result.set(part, offset);
            offset += part.length;
        }

        return result;
    }

    async function deriveKey(password, salt) {
        const material = await crypto.subtle.importKey(
            "raw",
            new TextEncoder().encode(password),
            "PBKDF2",
            false,
            ["deriveKey"]
        );

        return crypto.subtle.deriveKey(
            {
                name: "PBKDF2",
                salt,
                iterations: ITERATIONS,
                hash: "SHA-256"
            },
            material,
            {
                name: "AES-GCM",
                length: 256
            },
            false,
            ["encrypt", "decrypt"]
        );
    }

    async function encryptFile(file, password) {
        requireCrypto();

        if (!file || !file.type.startsWith("image/")) {
            throw new Error("Seleccioná una imagen válida.");
        }

        if (typeof password !== "string" || password.length < 12) {
            throw new Error("La contraseña debe tener al menos 12 caracteres.");
        }

        const metadata = {
            name: file.name,
            type: file.type,
            lastModified: file.lastModified
        };

        const metadataBytes = new TextEncoder().encode(
            JSON.stringify(metadata)
        );

        const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
        const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));

        const key = await deriveKey(password, salt);
        const aad = makeAAD(metadataBytes, salt, iv);

        const encrypted = await crypto.subtle.encrypt(
            {
                name: "AES-GCM",
                iv,
                additionalData: aad,
                tagLength: 128
            },
            key,
            await file.arrayBuffer()
        );

        return new Blob(
            [aad, new Uint8Array(encrypted)],
            { type: "application/x-shadow-image" }
        );
    }

    async function decryptFile(file, password) {
        requireCrypto();

        if (!file) {
            throw new Error("Seleccioná un archivo cifrado.");
        }

        if (typeof password !== "string" || password.length < 12) {
            throw new Error("La contraseña debe tener al menos 12 caracteres.");
        }

        const data = new Uint8Array(await file.arrayBuffer());

        const minimum = MAGIC.length + 4 + SALT_LENGTH + IV_LENGTH + 16;

        if (data.length < minimum) {
            throw new Error("El archivo no es válido o está incompleto.");
        }

        let offset = 0;

        const magic = data.slice(offset, offset + MAGIC.length);
        offset += MAGIC.length;

        if (!MAGIC.every((value, index) => value === magic[index])) {
            throw new Error("Este archivo no pertenece a SH4D0W.");
        }

        const metadataLength = new DataView(
            data.buffer,
            data.byteOffset + offset,
            4
        ).getUint32(0);

        const lengthBytes = data.slice(offset, offset + 4);
        offset += 4;

        if (metadataLength > 65536 ||
            offset + metadataLength + SALT_LENGTH + IV_LENGTH + 16 > data.length) {
            throw new Error("La estructura del archivo está dañada.");
        }

        const metadataBytes = data.slice(offset, offset + metadataLength);
        offset += metadataLength;

        const salt = data.slice(offset, offset + SALT_LENGTH);
        offset += SALT_LENGTH;

        const iv = data.slice(offset, offset + IV_LENGTH);
        offset += IV_LENGTH;

        const aad = new Uint8Array(
            MAGIC.length + lengthBytes.length +
            metadataBytes.length + salt.length + iv.length
        );

        let aadOffset = 0;

        for (const part of [MAGIC, lengthBytes, metadataBytes, salt, iv]) {
            aad.set(part, aadOffset);
            aadOffset += part.length;
        }

        let metadata;

        try {
            metadata = JSON.parse(
                new TextDecoder("utf-8", { fatal: true }).decode(metadataBytes)
            );
        } catch {
            throw new Error("Los datos de la imagen están dañados.");
        }

        if (
            typeof metadata.name !== "string" ||
            typeof metadata.type !== "string" ||
            !metadata.type.startsWith("image/")
        ) {
            throw new Error("Los datos originales de la imagen no son válidos.");
        }

        const key = await deriveKey(password, salt);
        const encrypted = data.slice(offset);

        let decrypted;

        try {
            decrypted = await crypto.subtle.decrypt(
                {
                    name: "AES-GCM",
                    iv,
                    additionalData: aad,
                    tagLength: 128
                },
                key,
                encrypted
            );
        } catch {
            throw new Error("Contraseña incorrecta o archivo modificado.");
        }

        return {
            blob: new Blob([decrypted], { type: metadata.type }),
            name: metadata.name
        };
    }

    return { encryptFile, decryptFile };
})();

if (typeof window !== "undefined") {
    window.CryptoImage = CryptoImage;
}

if (typeof module !== "undefined") {
    module.exports = CryptoImage;
}
