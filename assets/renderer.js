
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
                const friendButton = [...document.querySelectorAll("[data-contact]")].find(button => button.querySelector("b")?.textContent === item.title);
                friendButton?.click();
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

let activeContact = null;
let firebaseApi = null;
let currentUser = null;
let currentProfile = null;
let unsubscribeFriends = null;
let unsubscribeRequests = null;
let unsubscribeMessages = null;

function selectContact(uid, username) {
    if (!firebaseApi || !currentUser) return;
    activeContact = { uid, username };
    document.querySelectorAll("[data-contact]").forEach(button => {
        button.classList.toggle("active", button.dataset.contact === uid);
    });
    $("chat-title").textContent = username;
    $("chat-subtitle").textContent = "Chat privado · Sincronización en tiempo real";
    $("message-text").disabled = false;
    $("send-message").disabled = false;
    openChat(uid, username);
}

function showInlineStatus(id, message, isError = false) {
    const node = $(id);
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("error", isError);
}

function renderContacts(friends) {
    const list = $("contacts-list");
    list.replaceChildren();
    if (!friends.length) {
        const empty = document.createElement("p");
        empty.className = "favorites-empty";
        empty.textContent = "Todavía no tenés amigos. Agregá a alguien por su nombre de usuario.";
        list.appendChild(empty);
        return;
    }
    friends.sort((a, b) => a.username.localeCompare(b.username));
    friends.forEach(friend => {
        const row = document.createElement("div");
        row.className = "contact-row";
        const open = document.createElement("button");
        open.className = "contact" + (activeContact?.uid === friend.uid ? " active" : "");
        open.dataset.contact = friend.uid;
        const name = document.createElement("b");
        name.textContent = friend.username;
        const detail = document.createElement("small");
        detail.textContent = "Amigo · Abrir conversación";
        open.append(name, detail);
        open.addEventListener("click", () => selectContact(friend.uid, friend.username));
        const star = document.createElement("button");
        star.className = "contact-star";
        star.dataset.favoriteContact = friend.username;
        star.setAttribute("aria-label", "Guardar " + friend.username + " en favoritos");
        star.textContent = isFavorite("CHAT", friend.username) ? "★" : "☆";
        star.classList.toggle("active", isFavorite("CHAT", friend.username));
        star.addEventListener("click", () => {
            if (isFavorite("CHAT", friend.username)) {
                favorites = favorites.filter(item => !(item.type === "CHAT" && item.title === friend.username));
            } else {
                addFavorite({ type: "CHAT", title: friend.username, content: "" });
            }
            saveFavorites();
            renderFavorites();
            renderContacts(friends);
        });
        row.append(open, star);
        list.appendChild(row);
    });
}

let requestsRenderToken = 0;

async function renderRequests(requests) {
    const list = $("requests-list");
    const renderToken = ++requestsRenderToken;
    const ownerUid = currentUser?.uid;
    list.replaceChildren();

    if (!requests.length) {
        const empty = document.createElement("p");
        empty.className = "favorites-empty";
        empty.textContent = "No hay solicitudes pendientes.";
        list.appendChild(empty);
        return;
    }

    const hydrated = await Promise.all(requests.map(async request => {
        try {
            const profileSnap = await firebaseApi.getDoc(
                firebaseApi.doc(firebaseApi.db, "users", request.fromUid)
            );
            return { ...request, username: profileSnap.exists() ? profileSnap.data().username : "Usuario" };
        } catch {
            return { ...request, username: "Usuario" };
        }
    }));

    if (renderToken !== requestsRenderToken || !currentUser || currentUser.uid !== ownerUid) return;

    list.replaceChildren();
    hydrated.forEach(request => {
        const row = document.createElement("div");
        row.className = "request-row";
        const name = document.createElement("b");
        name.textContent = request.username;
        const actions = document.createElement("div");
        actions.className = "request-actions";

        const accept = document.createElement("button");
        accept.className = "primary";
        accept.textContent = "ACEPTAR";
        accept.addEventListener("click", async () => {
            accept.disabled = true;
            try {
                if (!currentUser || currentUser.uid !== ownerUid) return;
                const myProfileSnap = await firebaseApi.getDoc(
                    firebaseApi.doc(firebaseApi.db, "users", ownerUid)
                );
                if (!myProfileSnap.exists()) throw new Error("No se encontró tu perfil.");
                const myUsername = myProfileSnap.data().username;
                const batch = firebaseApi.writeBatch(firebaseApi.db);
                batch.update(firebaseApi.doc(firebaseApi.db, "friendRequests", request.id), { status: "accepted" });
                batch.set(firebaseApi.doc(firebaseApi.db, "users", ownerUid, "friends", request.fromUid), {
                    uid: request.fromUid, username: request.username, createdAt: firebaseApi.serverTimestamp()
                });
                batch.set(firebaseApi.doc(firebaseApi.db, "users", request.fromUid, "friends", ownerUid), {
                    uid: ownerUid, username: myUsername, createdAt: firebaseApi.serverTimestamp()
                });
                const participants = [ownerUid, request.fromUid].sort();
                const chatId = participants.join("_");
                batch.set(firebaseApi.doc(firebaseApi.db, "chats", chatId), {
                    participants, createdAt: firebaseApi.serverTimestamp(), updatedAt: firebaseApi.serverTimestamp()
                });
                await batch.commit();
                showInlineStatus("friend-status", "Solicitud aceptada.");
            } catch (error) {
                accept.disabled = false;
                showInlineStatus("friend-status", friendlyFirebaseError(error), true);
            }
        });

        const reject = document.createElement("button");
        reject.textContent = "RECHAZAR";
        reject.addEventListener("click", async () => {
            reject.disabled = true;
            try {
                await firebaseApi.deleteDoc(firebaseApi.doc(firebaseApi.db, "friendRequests", request.id));
            } catch (error) {
                reject.disabled = false;
                showInlineStatus("friend-status", friendlyFirebaseError(error), true);
            }
        });

        actions.append(accept, reject);
        row.append(name, actions);
        list.appendChild(row);
    });
}
function friendlyFirebaseError(error) {
    const code = error?.code || "";
    const messages = {
        "auth/email-already-in-use": "Ese correo ya tiene una cuenta.",
        "auth/invalid-email": "El correo no tiene un formato válido.",
        "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
        "auth/invalid-credential": "Correo o contraseña incorrectos.",
        "auth/user-not-found": "No encontramos esa cuenta.",
        "auth/wrong-password": "Correo o contraseña incorrectos.",
        "permission-denied": "Firebase bloqueó la operación. Revisá las reglas de Firestore.",
        "unavailable": "No hay conexión con Firebase. Revisá Internet e intentá otra vez."
    };
    return messages[code] || error?.message || "Ocurrió un error. Intentá nuevamente.";
}

async function openChat(otherUid, otherUsername) {
    if (unsubscribeMessages) unsubscribeMessages();
    const messagesBox = $("messages");
    messagesBox.replaceChildren();
    const participants = [currentUser.uid, otherUid].sort();
    const chatId = participants.join("_");
    const chatRef = firebaseApi.doc(firebaseApi.db, "chats", chatId);
    try {
        const chatSnap = await firebaseApi.getDoc(chatRef);
        if (!chatSnap.exists()) {
            throw new Error("No se encontró la conversación. Volvé a aceptar la amistad o contactá al otro usuario.");
        }
        if (activeContact?.uid !== otherUid) return;
        const messagesQuery = firebaseApi.query(
            firebaseApi.collection(firebaseApi.db, "chats", chatId, "messages"),
            firebaseApi.orderBy("createdAt", "asc")
        );
        unsubscribeMessages = firebaseApi.onSnapshot(messagesQuery, snapshot => {
            messagesBox.replaceChildren();
            if (snapshot.empty) {
                const empty = document.createElement("p");
                empty.className = "favorites-empty";
                empty.textContent = "Todavía no hay mensajes. ¡Empezá la conversación!";
                messagesBox.appendChild(empty);
            }
            snapshot.forEach(messageDoc => {
                const data = messageDoc.data();
                const bubble = document.createElement("div");
                bubble.className = "message " + (data.senderId === currentUser.uid ? "sent" : "received");
                bubble.textContent = data.text;
                messagesBox.appendChild(bubble);
            });
            messagesBox.scrollTop = messagesBox.scrollHeight;
        }, error => showInlineStatus("friend-status", friendlyFirebaseError(error), true));
    } catch (error) {
        showInlineStatus("friend-status", friendlyFirebaseError(error), true);
    }
}

async function sendCurrentMessage(event) {
    event.preventDefault();
    const input = $("message-text");
    const text = input.value.trim();
    if (!text || !activeContact || !currentUser) return;
    if (text.length > 4000) {
        showInlineStatus("friend-status", "El mensaje no puede superar los 4000 caracteres.", true);
        return;
    }

    const senderUid = currentUser.uid;
    const recipientUid = activeContact.uid;
    const button = $("send-message");
    button.disabled = true;
    try {
        const chatId = [senderUid, recipientUid].sort().join("_");
        const messageRef = firebaseApi.doc(firebaseApi.collection(firebaseApi.db, "chats", chatId, "messages"));
        const batch = firebaseApi.writeBatch(firebaseApi.db);
        batch.set(messageRef, {
            senderId: senderUid, text, createdAt: firebaseApi.serverTimestamp()
        });
        batch.update(firebaseApi.doc(firebaseApi.db, "chats", chatId), {
            updatedAt: firebaseApi.serverTimestamp()
        });
        await batch.commit();
        if (currentUser?.uid === senderUid && activeContact?.uid === recipientUid) input.value = "";
    } catch (error) {
        showInlineStatus("friend-status", friendlyFirebaseError(error), true);
    } finally {
        button.disabled = false;
        if (currentUser?.uid === senderUid && activeContact?.uid === recipientUid) input.focus();
    }
}

function setupAuthenticatedUser(user) {
    if (currentUser && currentUser.uid !== user.uid) {
        if (unsubscribeFriends) unsubscribeFriends();
        if (unsubscribeRequests) unsubscribeRequests();
        if (unsubscribeMessages) unsubscribeMessages();
        activeContact = null;
        currentProfile = null;
    }
    currentUser = user;
    $("auth-screen").classList.add("hidden");
    $("account-identity").textContent = user.email || "Cuenta autenticada";
    firebaseApi.getDoc(firebaseApi.doc(firebaseApi.db, "users", user.uid)).then(profileSnap => {
        if (currentUser?.uid !== user.uid) return;
        if (profileSnap.exists()) {
            currentProfile = profileSnap.data();
            $("account-identity").textContent = "@" + currentProfile.username + " · " + (user.email || "");
        }
    }).catch(error => showInlineStatus("friend-status", friendlyFirebaseError(error), true));
    if (unsubscribeFriends) unsubscribeFriends();
    if (unsubscribeRequests) unsubscribeRequests();
    if (unsubscribeMessages) unsubscribeMessages();
    const friendsRef = firebaseApi.collection(firebaseApi.db, "users", user.uid, "friends");
    unsubscribeFriends = firebaseApi.onSnapshot(friendsRef, snapshot => {
        const friends = snapshot.docs.map(item => item.data());
        renderContacts(friends);
        if (activeContact && !friends.some(friend => friend.uid === activeContact.uid)) {
            activeContact = null;
            $("chat-title").textContent = "Seleccioná un amigo";
            $("messages").textContent = "Elegí un amigo para abrir una conversación.";
            $("message-text").disabled = true;
            $("send-message").disabled = true;
        }
    }, error => showInlineStatus("friend-status", friendlyFirebaseError(error), true));
    const requestsRef = firebaseApi.query(
        firebaseApi.collection(firebaseApi.db, "friendRequests"),
        firebaseApi.where("toUid", "==", user.uid)
    );
    unsubscribeRequests = firebaseApi.onSnapshot(requestsRef, snapshot => {
        const requests = snapshot.docs.map(item => ({ id: item.id, ...item.data() }))
            .filter(item => item.status === "pending");
        renderRequests(requests);
    }, error => showInlineStatus("friend-status", friendlyFirebaseError(error), true));
}

let firebaseSetupDone = false;

function setupFirebase(api) {
    if (firebaseSetupDone) return;
    firebaseSetupDone = true;
    firebaseApi = api;
    let registerMode = false;
    const form = $("auth-form");
    const toggle = $("auth-toggle");
    const usernameWrap = $("auth-username-wrap");
    const heading = $("auth-heading");
    const submit = $("auth-submit");
    function setMode(register) {
        registerMode = register;
        usernameWrap.classList.toggle("hidden", !register);
        $("auth-username").required = register;
        heading.textContent = register ? "CREAR CUENTA" : "INICIAR SESIÓN";
        $("auth-description").textContent = register
            ? "Creá tu cuenta SH4D0W para hablar con tus amigos."
            : "Ingresá a tu cuenta para continuar.";
        submit.textContent = register ? "REGISTRARME" : "INICIAR SESIÓN";
        toggle.textContent = register ? "Ya tengo una cuenta. Iniciar sesión" : "¿No tenés cuenta? Registrate";
        $("auth-password").autocomplete = register ? "new-password" : "current-password";
        showInlineStatus("auth-status", "");
    }
    toggle.addEventListener("click", () => setMode(!registerMode));
    form.addEventListener("submit", async event => {
        event.preventDefault();
        submit.disabled = true;
        showInlineStatus("auth-status", registerMode ? "Creando cuenta..." : "Iniciando sesión...");
        const email = $("auth-email").value.trim();
        const password = $("auth-password").value;
        try {
            if (registerMode) {
                const username = $("auth-username").value.trim();
                const usernameLower = username.toLowerCase();
                if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
                    throw new Error("El nombre debe tener 3 a 20 caracteres: letras, números o guion bajo.");
                }
                const credential = await api.createUserWithEmailAndPassword(api.auth, email, password);
                try {
                    await api.runTransaction(api.db, async transaction => {
                        const usernameRef = api.doc(api.db, "usernames", usernameLower);
                        const usernameSnap = await transaction.get(usernameRef);
                        if (usernameSnap.exists()) throw new Error("Ese nombre de usuario ya está ocupado.");
                        transaction.set(usernameRef, { uid: credential.user.uid });
                        transaction.set(api.doc(api.db, "users", credential.user.uid), {
                            username, usernameLower, createdAt: api.serverTimestamp()
                        });
                    });
                } catch (error) {
                    await api.deleteUser(credential.user);
                    throw error;
                }
                showInlineStatus("auth-status", "Cuenta creada correctamente.");
            } else {
                await api.signInWithEmailAndPassword(api.auth, email, password);
            }
        } catch (error) {
            showInlineStatus("auth-status", friendlyFirebaseError(error), true);
        } finally {
            submit.disabled = false;
        }
    });
    $("add-friend-form").addEventListener("submit", async event => {
        event.preventDefault();
        const usernameLower = $("friend-username").value.trim().toLowerCase();
        if (!currentUser || !usernameLower) return;
        try {
            const usernameSnap = await api.getDoc(api.doc(api.db, "usernames", usernameLower));
            if (!usernameSnap.exists()) throw new Error("No encontramos ese nombre de usuario.");
            const targetUid = usernameSnap.data().uid;
            if (targetUid === currentUser.uid) throw new Error("No podés agregarte a vos mismo.");
            const existingFriend = await api.getDoc(api.doc(api.db, "users", currentUser.uid, "friends", targetUid));
            if (existingFriend.exists()) throw new Error("Ya son amigos.");
            const requestId = currentUser.uid + "_" + targetUid;
            const requestRef = api.doc(api.db, "friendRequests", requestId);
            const requestSnap = await api.getDoc(requestRef);
            if (requestSnap.exists()) throw new Error("Ya existe una solicitud entre estas cuentas.");
            const reverseRequest = await api.getDoc(api.doc(api.db, "friendRequests", targetUid + "_" + currentUser.uid));
            if (reverseRequest.exists() && reverseRequest.data().status === "pending") {
                throw new Error("Esa persona ya te envió una solicitud. Aceptala en Solicitudes recibidas.");
            }
            await api.setDoc(requestRef, {
                fromUid: currentUser.uid, toUid: targetUid,
                status: "pending", createdAt: api.serverTimestamp()
            });
            $("friend-username").value = "";
            showInlineStatus("friend-status", "Solicitud enviada a " + usernameLower + ".");
        } catch (error) {
            showInlineStatus("friend-status", friendlyFirebaseError(error), true);
        }
    });
    $("message-form").addEventListener("submit", sendCurrentMessage);
    $("sign-out").addEventListener("click", async () => {
        try {
            if (unsubscribeFriends) unsubscribeFriends();
            if (unsubscribeRequests) unsubscribeRequests();
            if (unsubscribeMessages) unsubscribeMessages();
            activeContact = null;
            await api.signOut(api.auth);
        } catch (error) { alert(friendlyFirebaseError(error)); }
    });
    api.onAuthStateChanged(api.auth, async user => {
        if (user) {
            setupAuthenticatedUser(user);
        } else {
            currentUser = null;
            currentProfile = null;
            activeContact = null;
            if (unsubscribeFriends) unsubscribeFriends();
            if (unsubscribeRequests) unsubscribeRequests();
            if (unsubscribeMessages) unsubscribeMessages();
            $("auth-screen").classList.remove("hidden");
            $("account-identity").textContent = "No hay una sesión iniciada.";
            $("message-text").disabled = true;
            $("send-message").disabled = true;
            $("contacts-list").innerHTML = '<p class="favorites-empty">Iniciá sesión para ver tus amigos.</p>';
        }
    });
}

window.addEventListener("shadow-firebase-ready", event => setupFirebase(event.detail), { once: true });
if (window.SH4D0W_FIREBASE) setupFirebase(window.SH4D0W_FIREBASE);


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
