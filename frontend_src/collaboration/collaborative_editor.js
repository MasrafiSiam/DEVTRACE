import * as monaco from "monaco-editor";
import * as Y from "yjs";
import { MonacoBinding } from "y-monaco";
import { WebsocketProvider } from "y-websocket";
import { removeAwarenessStates } from "y-protocols/awareness";

// Monaco Web Worker configuration
globalThis.MonacoEnvironment = {
    getWorker(_workerId, _label) {
        return new Worker(
            new URL("./editor.worker.js", import.meta.url),
            { type: "module" }
        );
    },
};


const TYPING_TIMEOUT_MS = 2500;
const IDLE_AFTER_MS = 60 * 1000;
const CURSOR_LABEL_VISIBLE_MS = 3500;
const JOIN_GRACE_MS = 2000;

const USER_COLORS = [
    "#38BDF8",
    "#F472B6",
    "#A78BFA",
    "#34D399",
    "#FBBF24",
    "#FB7185",
    "#2DD4BF",
    "#818CF8",
    "#F97316",
    "#A3E635",
    "#22D3EE",
    "#E879F9",
];


function getUserColor(userId) {
    let hash = 0;

    for (let i = 0; i < String(userId).length; i++) {
        hash = String(userId).charCodeAt(i) + ((hash << 5) - hash);
    }

    return USER_COLORS[Math.abs(hash) % USER_COLORS.length];
}


function safeColor(value) {
    return /^#[0-9a-fA-F]{6}$/.test(String(value))
        ? value
        : "#38BDF8";
}

function safeName(value) {
    const name = String(value ?? "").replace(/[\u0000-\u001f]/g, "").trim();

    return (name || "Anonymous").slice(0, 32);
}


export function hashContent(text) {
    let hash = 0x811c9dc5;

    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }

    return `${text.length}:${(hash >>> 0).toString(16)}`;
}


export function createDiffViewer({
    container,
    original = "",
    modified = "",
    language = "plaintext",
}) {
    const originalModel = monaco.editor.createModel(original, language);
    const modifiedModel = monaco.editor.createModel(modified, language);

    const diffEditor = monaco.editor.createDiffEditor(container, {
        theme: "vs-dark",
        automaticLayout: true,
        readOnly: true,
        originalEditable: false,
        renderSideBySide: true,
        minimap: { enabled: false },
        fontSize: 13,
        fontFamily: "Consolas, 'Courier New', monospace",
        scrollBeyondLastLine: false,
    });

    diffEditor.setModel({
        original: originalModel,
        modified: modifiedModel,
    });

    return {
        dispose() {
            diffEditor.dispose();
            originalModel.dispose();
            modifiedModel.dispose();
        },
    };
}

export function createCollaborativeEditor({
    container,
    language = "plaintext",
    fileId = 1,
    readOnly = false,
    user = {},
}) {
    if (!container) {
        throw new Error("Monaco editor container was not found.");
    }

    // USER IDENTITY
    const userId = String(user.id ?? "guest");
    const username = safeName(user.name);
    const userColor = getUserColor(userId);
    const userRole = ["owner", "editor", "viewer"].includes(user.role)
        ? user.role
        : readOnly ? "viewer" : "editor";
    const sessionStartedAt = Date.now();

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
            disableBc: true,
            resyncInterval: 10000,
        }
    );

    const awareness = provider.awareness;

    // EVENTS
    const listeners = {
        presence: new Set(),
        peer: new Set(),
        connection: new Set(),
        committed: new Set(),
    };

    function on(type, callback) {
        listeners[type].add(callback);

        return () => listeners[type].delete(callback);
    }

    function emit(type, payload) {
        listeners[type].forEach((callback) => {
            try {
                callback(payload);
            } catch (error) {
                console.error(`[DEVTRACE] ${type} listener failed:`, error);
            }
        });
    }

    // PUBLISH LOCAL USER IDENTITY AND ACTIVITY
    awareness.setLocalStateField("user", {
        id: userId,
        name: username,
        color: userColor,
        colorLight: `${userColor}35`,
        role: userRole,
        joinedAt: sessionStartedAt,
    });

    awareness.setLocalStateField("activity", {
        state: "active",
        at: Date.now(),
    });

    // MONACO MODEL
    const model = monaco.editor.createModel("", language);

    // MONACO EDITOR
    const editor = monaco.editor.create(container, {
        model,
        theme: "vs-dark",
        automaticLayout: true,
        readOnly: readOnly,
        domReadOnly: readOnly,
        minimap: { enabled: false },
        fontSize: 14,
        fontFamily: "Consolas, 'Courier New', monospace",
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "on",
        scrollBeyondLastLine: false,
        renderLineHighlight: "all",
        
        padding: { top: 24, bottom: 12 },
    });

    // INITIAL SYNC
    let hasSyncedOnce = false;
    let syncTimeout = null;

    container.dataset.sync = "pending";

    if (!readOnly) {
        editor.updateOptions({ readOnly: true });
    }

    syncTimeout = setTimeout(() => {
        if (!hasSyncedOnce) {
            container.dataset.sync = "failed";
        }
    }, 8000);

    function finishInitialSync() {
        if (hasSyncedOnce) return;

        hasSyncedOnce = true;
        clearTimeout(syncTimeout);

        if (!readOnly) {
            editor.updateOptions({ readOnly: false });
        }

        container.dataset.sync = "done";
    }

    // YJS <-> MONACO BINDING
    // Awareness enables remote cursor and selection synchronization.
    const binding = new MonacoBinding(
        ytext,
        model,
        new Set([editor]),
        awareness
    );

    // ACTIVITY TRACKING (typing / active / idle / away)
    let lastEditAt = 0;
    let lastInteractionAt = Date.now();
    let currentActivity = "active";

    function computeActivity() {
        const now = Date.now();

        if (document.hidden) return "away";
        if (now - lastEditAt < TYPING_TIMEOUT_MS) return "typing";
        if (now - lastInteractionAt < IDLE_AFTER_MS) return "active";

        return "idle";
    }

    function publishActivity() {
        const next = computeActivity();

        if (next === currentActivity) return;

        currentActivity = next;

        awareness.setLocalStateField("activity", {
            state: next,
            at: Date.now(),
        });
    }

    function noteInteraction() {
        lastInteractionAt = Date.now();
        publishActivity();
    }

    // Only edits made in THIS browser count as typing. Changes that arrive
    function onTextChange(_event, transaction) {
        if (!transaction.local) return;

        lastEditAt = Date.now();
        lastInteractionAt = lastEditAt;
        publishActivity();
    }

    ytext.observe(onTextChange);

    const editorListeners = [
        editor.onDidChangeCursorSelection(noteInteraction),
        editor.onMouseDown(noteInteraction),
        editor.onKeyDown(noteInteraction),
        editor.onDidFocusEditorText(noteInteraction),
    ];

    // Lets "typing" fade back to "active", and "active" to "idle".
    const activityTimer = setInterval(publishActivity, 1000);

    document.addEventListener("visibilitychange", publishActivity);

    // REMOTE CURSOR STYLING
    const cursorStyles = document.createElement("style");

    cursorStyles.id = `devtrace-cursors-${ydoc.clientID}`;

    document.head.appendChild(cursorStyles);

    // clientId -> { key, at } : when each remote cursor last moved.
    const cursorSeen = new Map();

    let fadeTimer = null;
    let lastCursorCss = "";

    function updateRemoteCursorStyles() {
        const now = Date.now();
        const rules = [];

        let nextFadeIn = Infinity;

        awareness.getStates().forEach((state, clientId) => {
            if (clientId === ydoc.clientID || !state.user) {
                return;
            }

            const color = safeColor(state.user.color);
            const name = safeName(state.user.name);
            const activity = state.activity?.state || "active";

            // Remember when this collaborator's cursor last moved.
            const key = JSON.stringify(state.selection ?? null);
            const seen = cursorSeen.get(clientId);

            if (!seen || seen.key !== key) {
                cursorSeen.set(clientId, { key, at: now });
            }

            const movedAgo = now - cursorSeen.get(clientId).at;
            const typing = activity === "typing";

            const labelVisible =
                typing || movedAgo < CURSOR_LABEL_VISIBLE_MS;

            if (!typing && labelVisible) {
                nextFadeIn = Math.min(
                    nextFadeIn,
                    CURSOR_LABEL_VISIBLE_MS - movedAgo
                );
            }

            const label = typing ? `${name} \u00b7 typing` : name;
            const dimmed = activity === "idle" || activity === "away";

            rules.push(`
                .yRemoteSelection-${clientId} {
                    background-color: ${color}30;
                }

                .yRemoteSelectionHead-${clientId} {
                    border-left: 2px solid ${color};
                    position: relative;
                    opacity: ${dimmed ? 0.55 : 1};
                }

                .yRemoteSelectionHead-${clientId}::before {
                    content: "";
                    position: absolute;
                    left: -6px;
                    top: 0;
                    width: 12px;
                    height: 1.4em;
                }

                .yRemoteSelectionHead-${clientId}::after {
                    content: ${JSON.stringify(label)};
                    position: absolute;
                    left: -2px;
                    top: -20px;
                    padding: 2px 6px;
                    border-radius: 3px 3px 3px 0;
                    background: ${color};
                    color: #0b0f18;
                    font-family: Arial, sans-serif;
                    font-size: 11px;
                    font-weight: 700;
                    line-height: 16px;
                    white-space: nowrap;
                    z-index: 100;
                    pointer-events: none;
                    opacity: ${labelVisible ? 1 : 0};
                    transition: opacity 0.25s ease;
                }

                .yRemoteSelectionHead-${clientId}:hover::after {
                    opacity: 1;
                }
            `);
        });

        // Forget cursors of people who left.
        cursorSeen.forEach((_value, clientId) => {
            if (!awareness.getStates().has(clientId)) {
                cursorSeen.delete(clientId);
            }
        });

        // Rewriting the stylesheet makes the browser re-style the editor,
        const css = rules.join("\n");

        if (css !== lastCursorCss) {
            lastCursorCss = css;
            cursorStyles.textContent = css;
        }

        // Come back when the next name tag should collapse.
        clearTimeout(fadeTimer);

        if (nextFadeIn !== Infinity) {
            fadeTimer = setTimeout(
                updateRemoteCursorStyles,
                nextFadeIn + 50
            );
        }
    }

    // PRESENCE: WHO IS ONLINE, WHAT ARE THEY DOING
    function getCursorPosition(state) {
        const head = state.selection?.head;

        if (!head) return null;

        try {
            const absolute =
                Y.createAbsolutePositionFromRelativePosition(head, ydoc);

            if (!absolute || absolute.type !== ytext) return null;

            const position = model.getPositionAt(absolute.index);

            return {
                line: position.lineNumber,
                column: position.column,
            };

        } catch {
            return null;
        }
    }

    // Every connected browser tab (one entry per Yjs client).
    function getCollaborators() {
        const collaborators = [];

        awareness.getStates().forEach((state, clientId) => {
            if (!state.user) {
                return;
            }

            collaborators.push({
                clientId,
                isSelf: clientId === ydoc.clientID,
                user: {
                    id: String(state.user.id ?? clientId),
                    name: safeName(state.user.name),
                    color: safeColor(state.user.color),
                    role: ["owner", "editor", "viewer"].includes(state.user.role)
                        ? state.user.role
                        : "editor",
                    joinedAt: Number(state.user.joinedAt) || null,
                },
                activity: state.activity?.state || "active",
                cursor: getCursorPosition(state),
            });
        });

        return collaborators;
    }

    function jumpToCollaborator(clientId) {
        const state = awareness.getStates().get(clientId);
        const head = state?.selection?.head;

        if (!head) return false;

        try {
            const absolute =
                Y.createAbsolutePositionFromRelativePosition(head, ydoc);

            if (!absolute) return false;

            const position = model.getPositionAt(absolute.index);

            editor.revealPositionInCenter(position, 0);

            // Show their name tag for a moment so the jump is obvious.
            cursorSeen.set(clientId, {
                key: JSON.stringify(state.selection ?? null),
                at: Date.now(),
            });

            updateRemoteCursorStyles();

            return true;

        } catch {
            return false;
        }
    }

    // JOIN / LEAVE / REMOTE SAVE NOTIFICATIONS
    let notificationsReady = false;

    // userId -> user, for everybody currently online except this person.
    let knownPeers = new Map();

    // clientId -> timestamp of the last save we have seen from them.
    const seenSaves = new Map();

    setTimeout(() => {
        notificationsReady = true;
    }, JOIN_GRACE_MS + 500);

    function reconcilePeers() {
        const nextPeers = new Map();

        awareness.getStates().forEach((state, clientId) => {
            if (clientId === ydoc.clientID || !state.user) {
                return;
            }

            const id = String(state.user.id ?? clientId);

            // The same person in two tabs is still one collaborator.
            if (id === userId) {
                return;
            }

            nextPeers.set(id, {
                id,
                name: safeName(state.user.name),
                color: safeColor(state.user.color),
            });
        });

        nextPeers.forEach((peer, id) => {
            if (!knownPeers.has(id) && notificationsReady) {
                emit("peer", { type: "join", user: peer });
            }
        });

        knownPeers.forEach((peer, id) => {
            if (!nextPeers.has(id) && notificationsReady) {
                emit("peer", { type: "leave", user: peer });
            }
        });

        knownPeers = nextPeers;
    }

    function reconcileSaves() {
        awareness.getStates().forEach((state, clientId) => {
            const save = state.lastSave;

            if (clientId === ydoc.clientID || !save || !state.user) {
                return;
            }

            if (seenSaves.get(clientId) === save.at) {
                return;
            }

            const firstSight = !seenSaves.has(clientId);

            seenSaves.set(clientId, save.at);

            emit("committed", {
                message: String(save.message || "").slice(0, 255),
                user: {
                    id: String(state.user.id ?? clientId),
                    name: safeName(state.user.name),
                    color: safeColor(state.user.color),
                },
                at: save.at,
                hash: String(save.hash),
                // Old saves seen while loading must not pop up as news.
                fresh:
                    notificationsReady &&
                    (!firstSight || Date.now() - save.at < 10000),
            });
        });
    }

    function onAwarenessChange() {
        updateRemoteCursorStyles();
        reconcilePeers();
        reconcileSaves();

        emit("presence", getCollaborators());
    }

    awareness.on("change", onAwarenessChange);

    updateRemoteCursorStyles();

    // CONNECTION STATUS
    let synced = false;
    let connectionStatus = "connecting";

    function emitConnection() {
        emit("connection", {
            status: connectionStatus,
            synced,
        });
    }

    provider.on("status", (event) => {
        connectionStatus = event.status;

        console.log(
            `[DEVTRACE] Collaboration connection: ${event.status}`
        );

        if (event.status === "connected") {
            // The server announces a dropped connection as "this user left"
            // with a higher awareness clock. Raise ours past it so everybody
            // sees this browser come back right away instead of after the
            // next 15 second heartbeat.
            const state = awareness.getLocalState();

            if (state) {
                awareness.setLocalState({ ...state });
                awareness.setLocalState({ ...state });
            }
        }

        if (event.status === "disconnected") {
            // drops and raises its record of their awareness clocks to do
            awareness.meta.forEach((_meta, clientId) => {
                if (clientId !== ydoc.clientID) {
                    awareness.meta.delete(clientId);
                }
            });
        }

        if (event.status !== "connected") {
            synced = false;
        }

        emitConnection();
    });

    provider.on("sync", (isSynced) => {
        synced = isSynced;

        if (isSynced) {
            finishInitialSync();
        }

        console.log(
            `[DEVTRACE] Collaboration sync: ${
                synced ? "complete" : "pending"
            }`
        );

        emitConnection();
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

        emitConnection();
    });

    // Tell everybody right away when this tab is closed or navigated away.
    function announceLeaving() {
        removeAwarenessStates(awareness, [ydoc.clientID], "page-hide");
    }

    window.addEventListener("pagehide", announceLeaving);

    // COMMIT ANNOUNCEMENT

    function announceCommit(content, message) {
        awareness.setLocalStateField("lastSave", {
            hash: hashContent(content),
            at: Date.now(),
            by: username,
            message: String(message || "").slice(0, 255),
        });
    }

    // Replace the whole shared text (restore / discard) while touching only

    function replaceContent(text) {
        const current = ytext.toString();

        if (current === text) return;

        let start = 0;

        while (
            start < current.length &&
            start < text.length &&
            current[start] === text[start]
        ) {
            start++;
        }

        let endCurrent = current.length;
        let endText = text.length;

        while (
            endCurrent > start &&
            endText > start &&
            current[endCurrent - 1] === text[endText - 1]
        ) {
            endCurrent--;
            endText--;
        }

        ydoc.transact(() => {
            if (endCurrent > start) {
                ytext.delete(start, endCurrent - start);
            }

            if (endText > start) {
                ytext.insert(start, text.slice(start, endText));
            }
        });
    }

    // RETURN EDITOR INSTANCE
    return {
        editor,
        model,
        ydoc,
        ytext,
        provider,
        awareness,

        user: {
            id: userId,
            name: username,
            color: userColor,
            role: userRole,
        },

        getContent() {
            return ytext.toString();
        },

        getStateAsUpdate() {
            return Y.encodeStateAsUpdate(ydoc);
        },

        getCollaborators,
        jumpToCollaborator,
        announceCommit,
        replaceContent,
        hashContent,
        on,

        getConnectionState() {
            return { status: connectionStatus, synced };
        },

        isSynced() {
            return synced;
        },

        destroy() {
            clearInterval(activityTimer);
            clearTimeout(fadeTimer);
            clearTimeout(syncTimeout);

            document.removeEventListener("visibilitychange", publishActivity);
            window.removeEventListener("pagehide", announceLeaving);

            awareness.off("change", onAwarenessChange);
            ytext.unobserve(onTextChange);

            editorListeners.forEach((listener) => listener.dispose());

            Object.values(listeners).forEach((set) => set.clear());

            binding.destroy();
            provider.destroy();

            cursorStyles.remove();

            editor.dispose();
            model.dispose();
            ydoc.destroy();
        },
    };
}
