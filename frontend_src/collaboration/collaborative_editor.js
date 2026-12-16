
import * as monaco from "monaco-editor";
import * as Y from "yjs";
import { MonacoBinding } from "y-monaco";
import { WebsocketProvider } from "y-websocket";
import { removeAwarenessStates } from "y-protocols/awareness";


// MONACO WORKERS


globalThis.MonacoEnvironment = {
    getWorker(_workerId, _label) {
        return new Worker(
            new URL("./editor.worker.js", import.meta.url),
            { type: "module" }
        );
    },
};

// CONFIGURATION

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

// OMNI THEME

monaco.editor.defineTheme("devtrace-omni", {
    base: "vs-dark",
    inherit: true,

    rules: [
        { token: "", foreground: "E1E1E6", background: "191622" },

        // Keywords
        { token: "keyword", foreground: "FF79C6" },
        { token: "keyword.control", foreground: "FF79C6" },
        { token: "keyword.operator", foreground: "FF79C6" },

        // Functions
        { token: "entity.name.function", foreground: "988BC7" },
        { token: "support.function", foreground: "988BC7" },

        // Variables and identifiers
        { token: "identifier", foreground: "E1E1E6" },
        { token: "variable", foreground: "E1E1E6" },
        { token: "variable.parameter", foreground: "E7DE79" },

        // Types and classes
        { token: "type", foreground: "78D1E1" },
        { token: "type.identifier", foreground: "78D1E1" },
        { token: "entity.name.type", foreground: "78D1E1" },
        { token: "entity.name.class", foreground: "78D1E1" },

        // Strings
        { token: "string", foreground: "67E480" },
        { token: "string.escape", foreground: "E7DE79" },

        // Numbers
        { token: "number", foreground: "E89E64" },

        // Comments
        { token: "comment", foreground: "6D697A", fontStyle: "italic" },

        // Constants
        { token: "constant", foreground: "E89E64" },

        // Operators
        { token: "operator", foreground: "FF79C6" },

        // Delimiters
        { token: "delimiter", foreground: "B4A7D6" },
        { token: "delimiter.bracket", foreground: "B4A7D6" },

        // HTML / CSS
        { token: "tag", foreground: "FF79C6" },
        { token: "attribute.name", foreground: "988BC7" },
        { token: "attribute.value", foreground: "67E480" },
    ],

    colors: {
        "editor.background": "#191622",
        "editor.foreground": "#E1E1E6",

        "editorLineNumber.foreground": "#565161",
        "editorLineNumber.activeForeground": "#988BC7",

        "editorCursor.foreground": "#FF79C6",
        "editor.selectionBackground": "#44405A",
        "editor.inactiveSelectionBackground": "#302C40",

        "editor.lineHighlightBackground": "#211D2B",

        "editorIndentGuide.background1": "#302C40",
        "editorIndentGuide.activeBackground1": "#988BC7",

        "editorWhitespace.foreground": "#302C40",

        "editorBracketMatch.background": "#383047",
        "editorBracketMatch.border": "#988BC7",

        "editorGutter.background": "#191622",

        "editorWidget.background": "#211D2B",
        "editorWidget.border": "#383047",

        "editorSuggestWidget.background": "#211D2B",
        "editorSuggestWidget.border": "#383047",
        "editorSuggestWidget.foreground": "#E1E1E6",
        "editorSuggestWidget.selectedBackground": "#383047",
        "editorSuggestWidget.highlightForeground": "#FF79C6",

        "editorHoverWidget.background": "#211D2B",
        "editorHoverWidget.border": "#383047",

        "editorOverviewRuler.border": "#191622",

        "scrollbarSlider.background": "#56516155",
        "scrollbarSlider.hoverBackground": "#988BC755",
        "scrollbarSlider.activeBackground": "#988BC788",
    },
});


// LANGUAGE COMPLETION / INTELLISENSE

const K = monaco.languages.CompletionItemKind;
const S = monaco.languages.CompletionItemInsertTextRule;

function completion(
    label,
    insertText,
    kind = K.Snippet,
    documentation = "",
    isSnippet = true
) {
    return {
        label,
        kind,
        insertText,
        insertTextRules: isSnippet
            ? S.InsertAsSnippet
            : undefined,
        documentation,
        sortText: `0_${label}`,
    };
}


// JAVASCRIPT

const javascriptSuggestions = [
    completion(
        "console.log",
        "console.log(${1:value});",
        K.Function,
        "Print a value to the console."
    ),

    completion(
        "console.error",
        "console.error(${1:error});",
        K.Function
    ),

    completion(
        "console.warn",
        "console.warn(${1:message});",
        K.Function
    ),

    completion(
        "function",
        "function ${1:name}(${2:parameters}) {\n\t${3}\n}",
        K.Snippet,
        "Create a function."
    ),

    completion(
        "arrow function",
        "const ${1:name} = (${2:parameters}) => {\n\t${3}\n};",
        K.Snippet,
        "Create an arrow function."
    ),

    completion(
        "async function",
        "async function ${1:name}(${2:parameters}) {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "for loop",
        "for (let ${1:i} = 0; ${1:i} < ${2:length}; ${1:i}++) {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "for...of",
        "for (const ${1:item} of ${2:items}) {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "for...in",
        "for (const ${1:key} in ${2:object}) {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "if statement",
        "if (${1:condition}) {\n\t${2}\n}",
        K.Snippet
    ),

    completion(
        "if else",
        "if (${1:condition}) {\n\t${2}\n} else {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "try catch",
        "try {\n\t${1}\n} catch (${2:error}) {\n\t${3:console.error(error);}\n}",
        K.Snippet
    ),

    completion(
        "class",
        "class ${1:ClassName} {\n\tconstructor(${2:parameters}) {\n\t\t${3}\n\t}\n}",
        K.Class
    ),

    completion(
        "promise",
        "new Promise((resolve, reject) => {\n\t${1}\n});",
        K.Snippet
    ),

    completion(
        "setTimeout",
        "setTimeout(() => {\n\t${1}\n}, ${2:1000});",
        K.Function
    ),

    completion(
        "import",
        "import ${2:name} from '${1:module}';",
        K.Module
    ),

    completion(
        "export default",
        "export default ${1:value};",
        K.Snippet
    ),

    completion(
        "JSON.stringify",
        "JSON.stringify(${1:value}, null, 2)",
        K.Function
    ),
];


// PYTHON

const pythonSuggestions = [
    completion(
        "print",
        "print(${1:value})",
        K.Function,
        "Print objects to standard output."
    ),

    completion(
        "def",
        "def ${1:function_name}(${2:parameters}):\n\t${3:pass}",
        K.Function
    ),

    completion(
        "class",
        "class ${1:ClassName}:\n\tdef __init__(self, ${2:parameters}):\n\t\t${3:pass}",
        K.Class
    ),

    completion(
        "if",
        "if ${1:condition}:\n\t${2:pass}",
        K.Snippet
    ),

    completion(
        "if else",
        "if ${1:condition}:\n\t${2:pass}\nelse:\n\t${3:pass}",
        K.Snippet
    ),

    completion(
        "for",
        "for ${1:item} in ${2:items}:\n\t${3:pass}",
        K.Snippet
    ),

    completion(
        "while",
        "while ${1:condition}:\n\t${2:pass}",
        K.Snippet
    ),

    completion(
        "try except",
        "try:\n\t${1:pass}\nexcept ${2:Exception} as ${3:error}:\n\t${4:print(error)}",
        K.Snippet
    ),

    completion(
        "with open",
        "with open('${1:file.txt}', '${2:r}') as ${3:file}:\n\t${4:content = file.read()}",
        K.Snippet
    ),

    completion(
        "lambda",
        "lambda ${1:x}: ${2:x}",
        K.Function
    ),

    completion(
        "list comprehension",
        "[${1:expression} for ${2:item} in ${3:items}]",
        K.Snippet
    ),

    completion(
        "main",
        'if __name__ == "__main__":\n\t${1:main()}',
        K.Snippet
    ),

    completion(
        "import numpy",
        "import numpy as np",
        K.Module
    ),

    completion(
        "import pandas",
        "import pandas as pd",
        K.Module
    ),

    completion(
        "import matplotlib",
        "import matplotlib.pyplot as plt",
        K.Module
    ),

    completion(
        "import sklearn",
        "from sklearn.model_selection import train_test_split",
        K.Module
    ),

    completion(
        "dataclass",
        "from dataclasses import dataclass\n\n@dataclass\nclass ${1:ClassName}:\n\t${2:field}: ${3:str}",
        K.Snippet
    ),

    completion(
        "async def",
        "async def ${1:function_name}(${2:parameters}):\n\t${3:pass}",
        K.Function
    ),
];


// C++

const cppSuggestions = [
    completion(
        "#include bits/stdc++.h",
        "#include <bits/stdc++.h>\nusing namespace std;",
        K.Snippet
    ),

    completion(
        "main",
        "int main() {\n\t${1}\n\treturn 0;\n}",
        K.Function
    ),

    completion(
        "cout",
        "cout << ${1:value} << endl;",
        K.Function
    ),

    completion(
        "cin",
        "cin >> ${1:value};",
        K.Function
    ),

    completion(
        "for",
        "for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "range for",
        "for (auto& ${1:item} : ${2:container}) {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "while",
        "while (${1:condition}) {\n\t${2}\n}",
        K.Snippet
    ),

    completion(
        "if else",
        "if (${1:condition}) {\n\t${2}\n} else {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "class",
        "class ${1:ClassName} {\npublic:\n\t${1}() {\n\t\t${2}\n\t}\n};",
        K.Class
    ),

    completion(
        "struct",
        "struct ${1:StructName} {\n\t${2}\n};",
        K.Struct
    ),

    completion(
        "vector",
        "vector<${1:int}> ${2:values};",
        K.Class
    ),

    completion(
        "unordered_map",
        "unordered_map<${1:string}, ${2:int}> ${3:mp};",
        K.Class
    ),

    completion(
        "unordered_set",
        "unordered_set<${1:int}> ${2:st};",
        K.Class
    ),

    completion(
        "sort",
        "sort(${1:arr}.begin(), ${1:arr}.end());",
        K.Function
    ),

    completion(
        "binary search",
        "binary_search(${1:arr}.begin(), ${1:arr}.end(), ${2:value})",
        K.Function
    ),

    completion(
        "function",
        "${1:int} ${2:functionName}(${3:parameters}) {\n\t${4}\n}",
        K.Function
    ),

    completion(
        "template",
        "template <typename ${1:T}>\n${2:T} ${3:functionName}(${4:T value}) {\n\t${5:return value;}\n}",
        K.Snippet
    ),

    completion(
        "lambda",
        "auto ${1:functionName} = [](${2:parameters}) {\n\t${3}\n};",
        K.Function
    ),
];


// C

const cSuggestions = [
    completion(
        "#include stdio",
        "#include <stdio.h>",
        K.Snippet
    ),

    completion(
        "#include stdlib",
        "#include <stdlib.h>",
        K.Snippet
    ),

    completion(
        "main",
        "int main(void) {\n\t${1}\n\treturn 0;\n}",
        K.Function
    ),

    completion(
        "printf",
        'printf("${1:%d\\\\n}", ${2:value});',
        K.Function
    ),

    completion(
        "scanf",
        'scanf("${1:%d}", &${2:value});',
        K.Function
    ),

    completion(
        "for",
        "for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "while",
        "while (${1:condition}) {\n\t${2}\n}",
        K.Snippet
    ),

    completion(
        "if else",
        "if (${1:condition}) {\n\t${2}\n} else {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "function",
        "${1:int} ${2:functionName}(${3:parameters}) {\n\t${4}\n}",
        K.Function
    ),

    completion(
        "struct",
        "struct ${1:StructName} {\n\t${2:int value;}\n};",
        K.Struct
    ),

    completion(
        "typedef",
        "typedef struct {\n\t${1:int value;}\n} ${2:StructName};",
        K.Snippet
    ),

    completion(
        "array",
        "${1:int} ${2:arr}[${3:10}] = {${4:0}};",
        K.Snippet
    ),

    completion(
        "pointer",
        "${1:int} *${2:ptr} = &${3:value};",
        K.Snippet
    ),

    completion(
        "malloc",
        "${1:int} *${2:arr} = malloc(${3:n} * sizeof(${1:int}));",
        K.Function
    ),

    completion(
        "free",
        "free(${1:ptr});",
        K.Function
    ),

    completion(
        "switch",
        "switch (${1:expression}) {\n\tcase ${2:value}:\n\t\t${3:break;}\n\tdefault:\n\t\tbreak;\n}",
        K.Snippet
    ),
];


// JAVA

const javaSuggestions = [
    completion(
        "main",
        "public static void main(String[] args) {\n\t${1}\n}",
        K.Function
    ),

    completion(
        "class",
        "public class ${1:ClassName} {\n\t${2}\n}",
        K.Class
    ),

    completion(
        "System.out.println",
        "System.out.println(${1:value});",
        K.Function
    ),

    completion(
        "System.out.print",
        "System.out.print(${1:value});",
        K.Function
    ),

    completion(
        "Scanner",
        "Scanner ${1:scanner} = new Scanner(System.in);",
        K.Class
    ),

    completion(
        "for",
        "for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "enhanced for",
        "for (${1:String} ${2:item} : ${3:items}) {\n\t${4}\n}",
        K.Snippet
    ),

    completion(
        "while",
        "while (${1:condition}) {\n\t${2}\n}",
        K.Snippet
    ),

    completion(
        "if else",
        "if (${1:condition}) {\n\t${2}\n} else {\n\t${3}\n}",
        K.Snippet
    ),

    completion(
        "method",
        "public ${1:void} ${2:methodName}(${3:parameters}) {\n\t${4}\n}",
        K.Function
    ),

    completion(
        "constructor",
        "public ${1:ClassName}(${2:parameters}) {\n\t${3}\n}",
        K.Constructor
    ),

    completion(
        "interface",
        "public interface ${1:InterfaceName} {\n\t${2}\n}",
        K.Interface
    ),

    completion(
        "try catch",
        "try {\n\t${1}\n} catch (${2:Exception} e) {\n\t${3:e.printStackTrace();}\n}",
        K.Snippet
    ),

    completion(
        "ArrayList",
        "ArrayList<${1:String}> ${2:list} = new ArrayList<>();",
        K.Class
    ),

    completion(
        "HashMap",
        "HashMap<${1:String}, ${2:Integer}> ${3:map} = new HashMap<>();",
        K.Class
    ),

    completion(
        "lambda",
        "(${1:parameter}) -> ${2:expression}",
        K.Function
    ),

    completion(
        "import util",
        "import java.util.*;",
        K.Module
    ),
];


// REGISTER COMPLETION PROVIDERS

function registerCompletionProvider(language, suggestions) {
    return monaco.languages.registerCompletionItemProvider(language, {
        triggerCharacters: [".", " ", "#"],

        provideCompletionItems(model, position) {
            const word = model.getWordUntilPosition(position);

            const range = new monaco.Range(
                position.lineNumber,
                word.startColumn,
                position.lineNumber,
                word.endColumn
            );

            return {
                suggestions: suggestions.map((item) => ({
                    ...item,
                    range,
                })),
            };
        },
    });
}

// Register only once at module load.
// This avoids duplicate providers when editors are opened repeatedly.

const completionProviders = [
    registerCompletionProvider("javascript", javascriptSuggestions),
    registerCompletionProvider("typescript", javascriptSuggestions),

    registerCompletionProvider("python", pythonSuggestions),

    registerCompletionProvider("cpp", cppSuggestions),
    registerCompletionProvider("c", cSuggestions),

    registerCompletionProvider("java", javaSuggestions),
];


// UTILITY FUNCTIONS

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
    const name = String(value ?? "")
        .replace(/[\u0000-\u001f]/g, "")
        .trim();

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


// DIFF VIEWER

export function createDiffViewer({
    container,
    original = "",
    modified = "",
    language = "plaintext",
}) {
    const originalModel = monaco.editor.createModel(original, language);
    const modifiedModel = monaco.editor.createModel(modified, language);

    const diffEditor = monaco.editor.createDiffEditor(container, {
        theme: "devtrace-omni",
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


// COLLABORATIVE EDITOR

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

    // LOCAL USER IDENTITY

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

        theme: "devtrace-omni",
        automaticLayout: true,

        readOnly,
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

        // INTELLISENSE

        quickSuggestions: {
            other: true,
            comments: false,
            strings: true,
        },

        quickSuggestionsDelay: 100,

        suggestOnTriggerCharacters: true,
        acceptSuggestionOnEnter: "on",
        acceptSuggestionOnCommitCharacter: true,

        tabCompletion: "on",
        wordBasedSuggestions: "allDocuments",

        suggest: {
            showKeywords: true,
            showSnippets: true,
            showFunctions: true,
            showVariables: true,
            showClasses: true,
            showMethods: true,
            showProperties: true,
            showModules: true,
            showConstructors: true,
            showFields: true,
            showConstants: true,

            preview: true,
            filterGraceful: true,
            localityBonus: true,
        },

        parameterHints: {
            enabled: true,
        },

        autoClosingBrackets: "always",
        autoClosingQuotes: "always",
        autoIndent: "full",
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

    const binding = new MonacoBinding(
        ytext,
        model,
        new Set([editor]),
        awareness
    );

    // ACTIVITY TRACKING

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

    const activityTimer = setInterval(publishActivity, 1000);

    document.addEventListener("visibilitychange", publishActivity);

    // REMOTE CURSOR STYLING

    const cursorStyles = document.createElement("style");

    cursorStyles.id = `devtrace-cursors-${ydoc.clientID}`;

    document.head.appendChild(cursorStyles);

    const cursorSeen = new Map();

    let fadeTimer = null;
    let lastCursorCss = "";

    function updateRemoteCursorStyles() {
        const now = Date.now();
        const rules = [];

        let nextFadeIn = Infinity;

        awareness.getStates().forEach((state, clientId) => {
            if (clientId === ydoc.clientID || !state.user) return;

            const color = safeColor(state.user.color);
            const name = safeName(state.user.name);
            const activity = state.activity?.state || "active";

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

            const label = typing ? `${name} · typing` : name;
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
                    border-radius: 3px;
                    background: ${color};
                    color: #191622;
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

        cursorSeen.forEach((_value, clientId) => {
            if (!awareness.getStates().has(clientId)) {
                cursorSeen.delete(clientId);
            }
        });

        const css = rules.join("\n");

        if (css !== lastCursorCss) {
            lastCursorCss = css;
            cursorStyles.textContent = css;
        }

        clearTimeout(fadeTimer);

        if (nextFadeIn !== Infinity) {
            fadeTimer = setTimeout(
                updateRemoteCursorStyles,
                nextFadeIn + 50
            );
        }
    }

    // PRESENCE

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

    function getCollaborators() {
        const collaborators = [];

        awareness.getStates().forEach((state, clientId) => {
            if (!state.user) return;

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

    // JOIN / LEAVE / SAVE NOTIFICATIONS

    let notificationsReady = false;
    let knownPeers = new Map();

    const seenSaves = new Map();

    setTimeout(() => {
        notificationsReady = true;
    }, JOIN_GRACE_MS + 500);

    function reconcilePeers() {
        const nextPeers = new Map();

        awareness.getStates().forEach((state, clientId) => {
            if (clientId === ydoc.clientID || !state.user) return;

            const id = String(state.user.id ?? clientId);

            if (id === userId) return;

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

            if (clientId === ydoc.clientID || !save || !state.user) return;

            if (seenSaves.get(clientId) === save.at) return;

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
            const state = awareness.getLocalState();

            if (state) {
                awareness.setLocalState({ ...state });
                awareness.setLocalState({ ...state });
            }
        }

        if (event.status === "disconnected") {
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

    // LEAVING

    function announceLeaving() {
        removeAwarenessStates(
            awareness,
            [ydoc.clientID],
            "page-hide"
        );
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

    // REPLACE SHARED CONTENT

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
            return {
                status: connectionStatus,
                synced,
            };
        },

        isSynced() {
            return synced;
        },

        destroy() {
            clearInterval(activityTimer);
            clearTimeout(fadeTimer);
            clearTimeout(syncTimeout);

            document.removeEventListener(
                "visibilitychange",
                publishActivity
            );

            window.removeEventListener(
                "pagehide",
                announceLeaving
            );

            awareness.off("change", onAwarenessChange);
            ytext.unobserve(onTextChange);

            editorListeners.forEach((listener) => {
                listener.dispose();
            });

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
