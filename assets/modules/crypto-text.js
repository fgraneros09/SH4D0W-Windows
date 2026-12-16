
const CryptoText = (() => {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const DEFAULT_KEY = "BASTARD";

    const morse = {
        A:".-", B:"-...", C:"-.-.", D:"-..", E:".",
        F:"..-.", G:"--.", H:"....", I:"..", J:".---",
        K:"-.-", L:".-..", M:"--", N:"-.", O:"---",
        P:".--.", Q:"--.-", R:".-.", S:"...", T:"-",
        U:"..-", V:"...-", W:".--", X:"-..-", Y:"-.--",
        Z:"--..", "0":"-----", "1":".----", "2":"..---",
        "3":"...--", "4":"....-", "5":".....",
        "6":"-....", "7":"--...", "8":"---..", "9":"----."
    };

    function caesar(text, shift) {
        return [...text].map(c => {
            const upper = c.toUpperCase();
            const i = alphabet.indexOf(upper);
            if (i < 0) return c;

            const result = alphabet[(i + shift + 26) % 26];
            return c === upper ? result : result.toLowerCase();
        }).join("");
    }

    function atbash(text) {
        return [...text].map(c => {
            const upper = c.toUpperCase();
            const i = alphabet.indexOf(upper);
            if (i < 0) return c;

            const result = alphabet[25 - i];
            return c === upper ? result : result.toLowerCase();
        }).join("");
    }

    function rot47(text) {
        return [...text].map(c => {
            const n = c.charCodeAt(0);
            if (n < 33 || n > 126) return c;
            return String.fromCharCode(33 + ((n - 33 + 47) % 94));
        }).join("");
    }

    function vigenere(text, key = DEFAULT_KEY, reverse = false) {
        if (!key || !/[a-z]/i.test(key)) {
            throw new Error("La clave no es válida.");
        }

        let position = 0;

        return [...text].map(c => {
            const upper = c.toUpperCase();
            const i = alphabet.indexOf(upper);
            if (i < 0) return c;

            const k = alphabet.indexOf(
                key[position++ % key.length].toUpperCase()
            );

            const shift = reverse ? -k : k;
            const result = alphabet[(i + shift + 26) % 26];

            return c === upper ? result : result.toLowerCase();
        }).join("");
    }

    function substitution(text, reverse = false) {
        const encoded = "QWERTYUIOPASDFGHJKLZXCVBNM";
        const from = reverse ? encoded : alphabet;
        const to = reverse ? alphabet : encoded;

        return [...text].map(c => {
            const upper = c.toUpperCase();
            const i = from.indexOf(upper);
            if (i < 0) return c;

            const result = to[i];
            return c === upper ? result : result.toLowerCase();
        }).join("");
    }

    function toBase64(text) {
        const bytes = new TextEncoder().encode(text);
        let binary = "";
        bytes.forEach(b => binary += String.fromCharCode(b));
        return btoa(binary);
    }

    function fromBase64(text) {
        const binary = atob(text);
        const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }

    function hexEncode(text) {
        return [...new TextEncoder().encode(text)]
            .map(b => b.toString(16).padStart(2, "0"))
            .join(" ");
    }

    function hexDecode(text) {
        const clean = text.replace(/\s+/g, "");
        if (clean.length % 2 || !/^[0-9a-f]*$/i.test(clean)) {
            throw new Error("Texto hexadecimal inválido.");
        }

        const bytes = new Uint8Array(
            clean.match(/.{2}/g)?.map(x => parseInt(x, 16)) || []
        );

        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }

    function binaryEncode(text) {
        return [...new TextEncoder().encode(text)]
            .map(b => b.toString(2).padStart(8, "0"))
            .join(" ");
    }

    function binaryDecode(text) {
        const parts = text.trim().split(/\s+/);
        if (text.trim() && parts.some(x => !/^[01]{8}$/.test(x))) {
            throw new Error("Texto binario inválido.");
        }

        const bytes = new Uint8Array(
            parts.filter(Boolean).map(x => parseInt(x, 2))
        );

        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }

    function morseEncode(text) {
        return text.toUpperCase().split(" ").map(word =>
            [...word].map(c => {
                if (!morse[c]) {
                    throw new Error("Carácter no compatible con Morse: " + c);
                }
                return morse[c];
            }).join(" ")
        ).join(" / ");
    }

    function morseDecode(text) {
        const reverse = Object.fromEntries(
            Object.entries(morse).map(([k, v]) => [v, k])
        );

        if (!text.trim()) return "";

        return text.trim().split(/\s*\/\s*/).map(word =>
            word.split(/\s+/).map(code => {
                if (!reverse[code]) {
                    throw new Error("Código Morse desconocido: " + code);
                }
                return reverse[code];
            }).join("")
        ).join(" ");
    }

    function encrypt(text, method, options = {}) {
        switch (method) {
            case "César":
                return caesar(text, Number(options.shift ?? 3));
            case "ROT13":
                return caesar(text, 13);
            case "Atbash":
                return atbash(text);
            case "ROT47":
                return rot47(text);
            case "Base64":
                return toBase64(text);
            case "Hexadecimal":
                return hexEncode(text);
            case "Binario":
                return binaryEncode(text);
            case "Vigenère":
                return vigenere(text, options.key || DEFAULT_KEY);
            case "Sustitución":
                return substitution(text);
            case "Morse":
                return morseEncode(text);
            case "Combinado":
                return toBase64(
                    vigenere(text, options.key || DEFAULT_KEY)
                );
            default:
                throw new Error("Método desconocido.");
        }
    }

    function decrypt(text, method, options = {}) {
        switch (method) {
            case "César":
                return caesar(text, -Number(options.shift ?? 3));
            case "ROT13":
                return caesar(text, 13);
            case "Atbash":
                return atbash(text);
            case "ROT47":
                return rot47(text);
            case "Base64":
                return fromBase64(text);
            case "Hexadecimal":
                return hexDecode(text);
            case "Binario":
                return binaryDecode(text);
            case "Vigenère":
                return vigenere(text, options.key || DEFAULT_KEY, true);
            case "Sustitución":
                return substitution(text, true);
            case "Morse":
                return morseDecode(text);
            case "Combinado":
                return vigenere(
                    fromBase64(text),
                    options.key || DEFAULT_KEY,
                    true
                );
            default:
                throw new Error("Método desconocido.");
        }
    }

    return { encrypt, decrypt };
})();

if (typeof window !== "undefined") {
    window.CryptoText = CryptoText;
}

if (typeof module !== "undefined") {
    module.exports = CryptoText;
}
