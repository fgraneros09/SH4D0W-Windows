const { app, BrowserWindow, net, protocol } = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");

const ASSET_ROOT = path.join(__dirname, "assets");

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
    await protocol.handle("app", request => {
        const url = new URL(request.url);
        if (url.host !== "bundle") {
            return new Response("Not found", { status: 404 });
        }

        let relativePath;
        try {
            relativePath = decodeURIComponent(url.pathname).replace(/^\\/+/, "") || "index.html";
        } catch {
            return new Response("Bad request", { status: 400 });
        }

        const filePath = path.resolve(ASSET_ROOT, relativePath);
        if (!filePath.startsWith(ASSET_ROOT + path.sep) && filePath !== ASSET_ROOT) {
            return new Response("Forbidden", { status: 403 });
        }

        return net.fetch(pathToFileURL(filePath).toString());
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

    win.loadURL("app://bundle/index.html");
    win.once("ready-to-show", () => win.show());
}

app.whenReady().then(async () => {
    await registerAppProtocol();
    createWindow();
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});
