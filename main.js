const { app, BrowserWindow, protocol, dialog } = require("electron");
const path = require("path");
const fs = require("fs/promises");

const ASSET_ROOT = path.resolve(__dirname, "assets");
const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2"
};

protocol.registerSchemesAsPrivileged([{
    scheme: "app",
    privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true
    }
}]);

async function registerAppProtocol() {
    await protocol.handle("app", async request => {
        try {
            const url = new URL(request.url);
            if (url.host !== "bundle") {
                return new Response("Not found", { status: 404 });
            }

            const relativePath = decodeURIComponent(url.pathname).replace(/^\\/+/, "") || "index.html";
            const filePath = path.resolve(ASSET_ROOT, relativePath);
            const safeRoot = ASSET_ROOT + path.sep;

            if (!filePath.startsWith(safeRoot)) {
                return new Response("Forbidden", { status: 403 });
            }

            const content = await fs.readFile(filePath);
            const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
            return new Response(content, {
                status: 200,
                headers: {
                    "Content-Type": contentType,
                    "X-Content-Type-Options": "nosniff",
                    "Cache-Control": "no-store"
                }
            });
        } catch (error) {
            const status = error && error.code === "ENOENT" ? 404 : 500;
            return new Response(status === 404 ? "Not found" : "Unable to load application resource", { status });
        }
    });
}

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 850,
        minHeight: 600,
        backgroundColor: "#070707",
        autoHideMenuBar: true,
        show: false,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    });

    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (event, targetUrl) => {
        if (!targetUrl.startsWith("app://bundle/")) event.preventDefault();
    });

    win.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL) => {
        dialog.showErrorBox(
            "SH4D0W - No se pudo cargar",
            "No se pudo iniciar la interfaz.\n\n" +
            "Código: " + errorCode + "\n" +
            "Detalle: " + errorDescription + "\n" +
            "Recurso: " + validatedURL
        );
    });

    win.webContents.on("render-process-gone", (_event, details) => {
        dialog.showErrorBox(
            "SH4D0W - Error de ejecución",
            "El proceso de la interfaz se cerró inesperadamente.\n\nMotivo: " +
            (details.reason || "desconocido")
        );
    });

    win.loadURL("app://bundle/index.html");
    win.once("ready-to-show", () => win.show());
}

process.on("uncaughtException", error => {
    dialog.showErrorBox(
        "SH4D0W - Error de inicio",
        error && error.stack ? error.stack : String(error)
    );
});

process.on("unhandledRejection", reason => {
    dialog.showErrorBox(
        "SH4D0W - Error de inicio",
        reason && reason.stack ? reason.stack : String(reason)
    );
});

app.whenReady().then(async () => {
    await registerAppProtocol();
    createWindow();
}).catch(error => {
    dialog.showErrorBox(
        "SH4D0W - No se pudo iniciar",
        error && error.stack ? error.stack : String(error)
    );
    app.quit();
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});
