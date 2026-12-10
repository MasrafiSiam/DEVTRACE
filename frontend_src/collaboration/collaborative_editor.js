import * as monaco from "monaco-editor";
import * as Y from "yjs";
import { MonacoBinding } from "y-monaco";


globalThis.MonacoEnvironment = {
    getWorker(_workerId, _label) {
        return new Worker(
            new URL("./editor.worker.js", import.meta.url),
            {
                type: "module",
            }
        );
    },
};

/**
 * Creates an independent Monaco editor connected to a Yjs document.
 *
 * No WebSocket connection yet.
 * This first version tests the Monaco + Yjs integration locally.
 */
export function createCollaborativeEditor({
    container,
    initialContent = "",
    language = "plaintext",
}) {
    if (!container) {
        throw new Error("A Monaco editor container is required.");
    }

    // 1. Create a Yjs document.
    const ydoc = new Y.Doc();

    // 2. Create a shared text type.
    const ytext = ydoc.getText("monaco");

    // 3. Initialize the shared text with the initial file content.
    if (initialContent && ytext.length === 0) {
        ytext.insert(0, initialContent);
    }

    // 4. Create a Monaco model.
    const model = monaco.editor.createModel(
        "",
        language
    );

    // 5. Create the Monaco editor.
    const editor = monaco.editor.create(container, {
        model,
        theme: "vs-dark",
        automaticLayout: true,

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

    // 6. Connect Monaco and Yjs.
    const binding = new MonacoBinding(
        ytext,
        model,
        new Set([editor])
    );

    console.log("Collaborative editor initialized.");
    console.log("Yjs document ID:", ydoc.clientID);

    // 7. Return references and cleanup functionality.
    return {
        editor,
        model,
        ydoc,
        ytext,

        destroy() {
            binding.destroy();
            editor.dispose();
            model.dispose();
            ydoc.destroy();

            console.log("Collaborative editor destroyed.");
        },
    };
}
