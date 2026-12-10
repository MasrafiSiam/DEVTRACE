
import * as monaco from "monaco-editor";
import * as Y from "yjs";
import { MonacoBinding } from "y-monaco";
import { WebsocketProvider } from "y-websocket";

// Monaco Web Worker configuration
globalThis.MonacoEnvironment = {
    getWorker(_workerId, _label) {
        return new Worker(
            new URL("./editor.worker.js", import.meta.url),
            { type: "module" }
        );
    },
};

export function createCollaborativeEditor({
    container,
    language = "plaintext",
    fileId = 1,
    readOnly = false,
}) {
    if (!container) {
        throw new Error("Monaco editor container was not found.");
    }

    // YJS DOCUMENT
    const ydoc = new Y.Doc();
    const ytext = ydoc.getText("monaco");

    // WEBSOCKET CONNECTION
    const protocol =
        window.location.protocol === "https:" ? "wss:" : "ws:";

    const websocketUrl =
        `${protocol}//${window.location.host}/ws/collaboration/files/${fileId}/`;

    const provider = new WebsocketProvider(
        websocketUrl,
        "",
        ydoc,
        {
            connect: true,
            maxBackoffTime: 10000,
        }
    );

    // MONACO MODEL
    const model = monaco.editor.createModel("", language);

    // MONACO EDITOR
    const editor = monaco.editor.create(container, {
        model,
        theme: "vs-dark",
        automaticLayout: true,

        // Permission control
        readOnly: readOnly,
        domReadOnly: readOnly,

        minimap: {
            enabled: false,
        },

        fontSize: 14,
        fontFamily: "Consolas, 'Courier New', monospace",
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "on",
        scrollBeyondLastLine: false,
        renderLineHighlight: "all",

        padding: {
            top: 12,
            bottom: 12,
        },
    });

    // CONNECT MONACO TO YJS
    const binding = new MonacoBinding(
        ytext,
        model,
        new Set([editor])
    );

    // CONNECTION STATUS
    let synced = false;

    provider.on("status", (event) => {
        console.log(
            `[DEVTRACE] Collaboration connection: ${event.status}`
        );
    });

    provider.on("sync", (isSynced) => {
        synced = isSynced;

        console.log(
            `[DEVTRACE] Collaboration sync: ${
                synced ? "complete" : "pending"
            }`
        );
    });

    provider.on("connection-error", (event) => {
        console.error(
            "[DEVTRACE] Collaboration connection error:",
            event
        );
    });

    provider.on("connection-close", (event) => {
        synced = false;

        console.warn(
            "[DEVTRACE] Collaboration connection closed:",
            event
        );
    });

    // PUBLIC API
    return {
        editor,
        model,
        ydoc,
        ytext,
        provider,

        getContent() {
            return ytext.toString();
        },

        getStateAsUpdate() {
            return Y.encodeStateAsUpdate(ydoc);
        },

        isSynced() {
            return synced;
        },

        destroy() {
            provider.destroy();
            binding.destroy();
            editor.dispose();
            model.dispose();
            ydoc.destroy();
        },
    };
}
