
const $ = id => document.getElementById(id);

// FAVORITOS COMPARTIDOS: solo se guardan cuando el usuario toca la estrella.
const FAVORITES_KEY = "shadowFavoritesV1";
let favorites = [];

try {
    const stored = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    if (Array.isArray(stored)) favorites = stored;
} catch {
    favorites = [];
}

function saveFavorites() {
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); }
    catch { alert("No se pudieron guardar los favoritos en este dispositivo."); }
}

function isFavorite(type, title, content = "") {
    return favorites.some(item =>
        item.type === type && item.title === title &&
        (type === "CHAT" || item.content === content)
    );
}

function renderFavorites() {
    const list = $("favorites-list");
    if (!list) return;
    list.replaceChildren();

    if (!favorites.length) {
        const empty = document.createElement("p");
        empty.className = "favorites-empty";
        empty.textContent = "Todavía no guardaste favoritos.";
        list.appendChild(empty);
    }

    favorites.forEach(item => {
        const card = document.createElement("div");
        card.className = "favorite-item";

        const open = document.createElement("button");
        open.className = "favorite-item-main";
        const title = document.createElement("strong");
        title.textContent = (item.type === "CHAT" ? "CHAT · " : item.type + " · ") + item.title;
        const preview = document.createElement("small");
        preview.textContent = item.type === "CHAT"
            ? "Conversación guardada"
            : (item.content || "").slice(0, 100);
        open.append(title, preview);
        open.addEventListener("click", () => {
            if (item.type === "CHAT") {
                selectContact(item.title);
                document.querySelector('.tab[data-tab="chats"]')?.click();
                return;
            }
            const target = item.type === "CIFRADO" ? "resultado-cifrado" : "resultado-descifrado";
            const tab = item.type === "CIFRADO" ? "cifrar" : "descifrar";
            const output = $(target);
            if (output) output.value = item.content || "";
            syncFavoriteButtons();
            document.querySelector('.tab[data-tab="' + tab + '"]')?.click();
        });

        const remove = document.createElement("button");
        remove.className = "favorite-remove";
        remove.textContent = "QUITAR";
        remove.addEventListener("click", () => {
            favorites = favorites.filter(entry => entry.id !== item.id);
            saveFavorites();
            renderFavorites();
            syncFavoriteButtons();
        });

        card.append(open, remove);
        list.appendChild(card);
    });

    syncFavoriteButtons();
}

function syncFavoriteButtons() {
    document.querySelectorAll("[data-favorite-contact]").forEach(button => {
        const active = isFavorite("CHAT", button.dataset.favoriteContact);
        button.classList.toggle("active", active);
        button.textContent = active ? "★" : "☆";
    });
    document.querySelectorAll("[data-favorite-output]").forEach(button => {
        const target = $(button.dataset.favoriteOutput);
        const content = target?.value || "";
        const active = content && isFavorite(button.dataset.favoriteKind, button.dataset.favoriteTitle, content);
        button.classList.toggle("active", Boolean(active));
        button.textContent = active ? "★ GUARDADO EN FAVORITOS" : "☆ GUARDAR EN FAVORITOS";
    });
}

function addFavorite(item) {
    if (isFavorite(item.type, item.title, item.content || "")) return false;
    favorites.unshift({ id: Date.now().toString(36) + "-" + favorites.length, ...item });
    saveFavorites();
    renderFavorites();
    return true;
}

function selectContact(name) {
    document.querySelectorAll("[data-contact]").forEach(button => {
        button.classList.toggle("active", button.dataset.contact === name);
    });
    const title = $("chat-title");
    if (title) title.textContent = name;
}

document.querySelectorAll("[data-contact]").forEach(button => {
    button.addEventListener("click", () => selectContact(button.dataset.contact));
});

document.querySelectorAll("[data-favorite-contact]").forEach(button => {
    button.addEventListener("click", () => {
        const name = button.dataset.favoriteContact;
        if (isFavorite("CHAT", name)) {
            favorites = favorites.filter(item => !(item.type === "CHAT" && item.title === name));
        } else {
            addFavorite({ type: "CHAT", title: name, content: "" });
        }
        saveFavorites();
        renderFavorites();
    });
});

document.querySelectorAll("[data-favorite-output]").forEach(button => {
    button.addEventListener("click", () => {
        const content = $(button.dataset.favoriteOutput)?.value || "";
        if (!content.trim()) {
            alert("Primero generá un resultado para guardarlo.");
            return;
        }
        const type = button.dataset.favoriteKind;
        const title = button.dataset.favoriteTitle;
        if (isFavorite(type, title, content)) {
            favorites = favorites.filter(item =>
                !(item.type === type && item.title === title && item.content === content)
            );
        } else {
            addFavorite({ type, title, content });
        }
        saveFavorites();
        renderFavorites();
    });
});

renderFavorites();

// PESTAÑAS
document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach(x => x.classList.remove("active"));
        document.querySelectorAll(".page").forEach(x => x.classList.remove("active"));

        button.classList.add("active");
        $(button.dataset.tab)?.classList.add("active");
    });
});

// SELECTOR TEXTO / IMAGEN
document.querySelectorAll(".mode-selector").forEach(selector => {
    selector.querySelectorAll(".mode").forEach(button => {
        button.addEventListener("click", () => {
            selector.querySelectorAll(".mode").forEach(x => x.classList.remove("active"));
            button.classList.add("active");

            const page = selector.closest(".page");
            page.querySelectorAll(".mode-content").forEach(x => x.classList.add("hidden"));

            $(page.id + "-" + button.dataset.mode)?.classList.remove("hidden");
        });
    });
});

// CÉSAR
function updateCaesarVisibility(selectId, panelId) {
    const select = $(selectId);
    const panel = $(panelId);

    if (!select || !panel) return;

    const update = () => panel.classList.toggle("hidden", select.value !== "César");

    select.addEventListener("change", update);
    update();
}

updateCaesarVisibility("metodo-cifrar", "cesar-cifrar");
updateCaesarVisibility("metodo-descifrar", "cesar-descifrar");

// VISTA PREVIA DE IMÁGENES
function previewImage(inputId, previewId) {
    const input = $(inputId);
    const preview = $(previewId);

    if (!input || !preview) return;

    let previousURL = null;

    input.addEventListener("change", () => {
        const file = input.files[0];

        if (previousURL) URL.revokeObjectURL(previousURL);
        previousURL = null;
        preview.innerHTML = "";

        if (!file) {
            preview.textContent = "VISTA PREVIA";
            return;
        }

        if (!file.type.startsWith("image/")) {
            preview.textContent = "Seleccioná una imagen válida.";
            input.value = "";
            return;
        }

        previousURL = URL.createObjectURL(file);

        const image = document.createElement("img");
        image.src = previousURL;
        image.alt = "Vista previa";
        preview.appendChild(image);
    });
}

previewImage("imagen-cifrar", "preview-cifrar");

// ARCHIVO CIFRADO: MOSTRAR NOMBRE, NO INTENTAR MOSTRARLO COMO IMAGEN
$("archivo-descifrar").addEventListener("change", () => {
    const file = $("archivo-descifrar").files[0];
    const preview = $("preview-descifrar");

    preview.textContent = file
        ? "ARCHIVO CIFRADO: " + file.name
        : "VISTA PREVIA";
});

// CIFRADO DE TEXTO
$("btn-cifrar").addEventListener("click", () => {
    try {
        const text = $("texto-original").value;
        const method = $("metodo-cifrar").value;

        if (!text.trim()) throw new Error("Escribí un mensaje primero.");

        const shift = Number($("desplazamiento-cifrar")?.value ?? 3);
        $("resultado-cifrado").value = CryptoText.encrypt(text, method, { shift });
        syncFavoriteButtons();
    } catch (error) {
        alert("No se pudo cifrar: " + error.message);
    }
});

// DESCIFRADO DE TEXTO
$("btn-descifrar").addEventListener("click", () => {
    try {
        const text = $("texto-cifrado").value;
        const method = $("metodo-descifrar").value;

        if (!text.trim()) throw new Error("Pegá un mensaje cifrado primero.");

        const shift = Number($("desplazamiento-descifrar")?.value ?? 3);
        $("resultado-descifrado").value = CryptoText.decrypt(text, method, { shift });
        syncFavoriteButtons();
    } catch (error) {
        alert("No se pudo descifrar: " + error.message);
    }
});

// VENTANA DE CONTRASEÑA
function askPassword(confirmMode) {
    return new Promise(resolve => {
        const modal = $("password-modal");
        const title = $("password-title");
        const description = $("password-description");
        const input = $("password-input");
        const confirmation = $("password-confirm");
        const accept = $("password-accept");
        const cancel = $("password-cancel");

        title.textContent = confirmMode ? "CIFRAR IMAGEN" : "DESCIFRAR IMAGEN";
        description.textContent = confirmMode
            ? "Creá una contraseña para proteger tu imagen."
            : "Ingresá la contraseña utilizada al cifrar.";

        input.value = "";
        confirmation.value = "";
        confirmation.classList.toggle("hidden", !confirmMode);
        input.placeholder = "Contraseña (mínimo 12 caracteres)";
        modal.classList.remove("hidden");
        input.focus();

        let finished = false;

        function finish(value) {
            if (finished) return;
            finished = true;

            modal.classList.add("hidden");
            accept.removeEventListener("click", onAccept);
            cancel.removeEventListener("click", onCancel);
            input.removeEventListener("keydown", onEnter);
            confirmation.removeEventListener("keydown", onEnter);

            input.value = "";
            confirmation.value = "";

            resolve(value);
        }

        function onAccept() {
            const password = input.value;

            if (password.length < 12) {
                alert("La contraseña debe tener al menos 12 caracteres.");
                input.focus();
                return;
            }

            if (confirmMode && password !== confirmation.value) {
                alert("Las contraseñas no coinciden.");
                confirmation.focus();
                return;
            }

            finish(password);
        }

        function onCancel() {
            finish(null);
        }

        function onEnter(event) {
            if (event.key === "Enter") onAccept();
            if (event.key === "Escape") onCancel();
        }

        accept.addEventListener("click", onAccept);
        cancel.addEventListener("click", onCancel);
        input.addEventListener("keydown", onEnter);
        confirmation.addEventListener("keydown", onEnter);
    });
}

// DESCARGA DE ARCHIVOS
function downloadBlob(blob, filename) {
    if (window.AndroidBridge?.saveFile) {
        const reader = new FileReader();
        reader.onload = () => {
            const base64 = String(reader.result).split(",")[1] || "";
            window.AndroidBridge.saveFile(base64, filename, blob.type || "application/octet-stream");
        };
        reader.onerror = () => alert("No se pudo preparar el archivo para guardarlo.");
        reader.readAsDataURL(blob);
        return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// CIFRAR IMAGEN
$("btn-cifrar-imagen").addEventListener("click", async () => {
    const button = $("btn-cifrar-imagen");

    try {
        const file = $("imagen-cifrar").files[0];

        if (!file) throw new Error("Seleccioná una imagen primero.");

        const password = await askPassword(true);
        if (password === null) return;

        button.disabled = true;
        button.textContent = "CIFRANDO...";

        const encrypted = await CryptoImage.encryptFile(file, password);

        downloadBlob(encrypted, file.name + ".shd");
        alert("Imagen cifrada correctamente.");
    } catch (error) {
        alert("No se pudo cifrar la imagen: " + error.message);
    } finally {
        button.disabled = false;
        button.textContent = "CIFRAR IMAGEN";
    }
});

// DESCIFRAR IMAGEN
$("btn-descifrar-imagen").addEventListener("click", async () => {
    const button = $("btn-descifrar-imagen");

    try {
        const file = $("archivo-descifrar").files[0];

        if (!file) throw new Error("Seleccioná un archivo cifrado.");

        const password = await askPassword(false);
        if (password === null) return;

        button.disabled = true;
        button.textContent = "RECUPERANDO...";

        const result = await CryptoImage.decryptFile(file, password);

        downloadBlob(result.blob, result.name);
        alert("Imagen recuperada correctamente.");
    } catch (error) {
        alert("No se pudo recuperar la imagen: " + error.message);
    } finally {
        button.disabled = false;
        button.textContent = "RECUPERAR IMAGEN";
    }
});

// COLOR
const colorInput = $("color-panel");

if (colorInput) {
    colorInput.addEventListener("input", () => {
        document.documentElement.style.setProperty("--accent", colorInput.value);
    });
}

// INICIO Y TRANSICIÓN CINEMATOGRÁFICA
window.addEventListener("load", () => {
    setTimeout(async () => {
        const intro = $("intro");
        const app = $("app");
        const source = document.querySelector(".cinematic-logo");
        const target = document.querySelector(".logo");
        const ring = document.querySelector(".cinematic-transition");

        if (!intro || !app || !source || !target) {
            intro?.classList.add("hidden");
            app?.classList.remove("hidden");
            return;
        }

        // El círculo rojo se expande hasta cubrir la pantalla y vuelve al centro.
        if (ring) {
            const ringAnimation = ring.animate([
                { opacity: 0, transform: "translate(-50%, -50%) scale(.01)" },
                { opacity: 1, transform: "translate(-50%, -50%) scale(22)", offset: .48 },
                { opacity: 1, transform: "translate(-50%, -50%) scale(.01)" },
                { opacity: 0, transform: "translate(-50%, -50%) scale(.01)" }
            ], {
                duration: 1500,
                easing: "cubic-bezier(.65,0,.35,1)",
                fill: "forwards"
            });
            try { await ringAnimation.finished; } catch {}
        }

        app.classList.remove("hidden");
        app.style.opacity = "0";
        app.style.transition = "none";

        const start = source.getBoundingClientRect();
        const end = target.getBoundingClientRect();

        const flight = source.cloneNode(true);
        flight.querySelector(".cinematic-hex")?.remove();
        flight.classList.add("shadow-flight");

        Object.assign(flight.style, {
            position: "fixed",
            zIndex: "10001",
            left: start.left + "px",
            top: start.top + "px",
            width: start.width + "px",
            height: start.height + "px",
            pointerEvents: "none"
        });

        document.body.appendChild(flight);

        intro.animate([
            { opacity: 1, transform: "scale(1)", filter: "brightness(1)" },
            { opacity: 0, transform: "scale(.08)", filter: "brightness(3)" }
        ], {
            duration: 1050,
            easing: "cubic-bezier(.7,0,.9,.3)",
            fill: "forwards"
        });

        const animation = flight.animate([
            {
                left: start.left + "px", top: start.top + "px",
                width: start.width + "px", height: start.height + "px", opacity: 1
            },
            {
                left: end.left + "px", top: end.top + "px",
                width: end.width + "px", height: end.height + "px", opacity: 1
            }
        ], {
            duration: 1050,
            easing: "cubic-bezier(.65,0,.25,1)",
            fill: "forwards"
        });

        animation.onfinish = () => {
            flight.remove();
            intro.classList.add("hidden");
            app.style.transition = "opacity 450ms ease";
            requestAnimationFrame(() => { app.style.opacity = "1"; });
        };
    }, 3900);
});
