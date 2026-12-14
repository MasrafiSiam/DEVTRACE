import "./team_chat.js";
import { readResponse } from "./utils.js";

import {
    createCollaborativeEditor,
    createDiffViewer,
} from "../../collaboration/collaborative_editor.js";

import {
  initializeSidebar,
} from "./sidebar/index.js";

document.addEventListener("DOMContentLoaded", () => {
  // DOM ELEMENTS

  const workspaceLayout = document.querySelector(".workspace-layout");

  if (!workspaceLayout) return;

  const canEdit = workspaceLayout.dataset.canEdit === "true";

  const currentUser = {
    id: workspaceLayout.dataset.userId,
    name: workspaceLayout.dataset.username || "Anonymous",
    role: workspaceLayout.dataset.userRole || "viewer",
  };

  const fileList = document.getElementById("file-list");
  const newFileButton = document.getElementById("new-file-button");
  const newFileForm = document.getElementById("new-file-form");
  const newFilePath = document.getElementById("new-file-path");
  const cancelNewFile = document.getElementById("cancel-new-file");

  const dirtyIndicator = document.getElementById("dirty-indicator");

  const aiPrompt = document.getElementById("ai-prompt");
  const reviewButton = document.getElementById("review-button");
  const suggestButton = document.getElementById("suggest-button");
  const aiStatus = document.getElementById("ai-status");
  const aiResult = document.getElementById("ai-result");
  const aiReview = document.getElementById("ai-review");
  const suggestedCode = document.getElementById("suggested-code");
  const importButton = document.getElementById("import-button");

  // INITIAL DATA FROM DJANGO

  const initialCodeElement = document.getElementById("initial-code");
  const initialPathElement = document.getElementById("initial-file-path");
  const initialIdElement = document.getElementById("initial-file-id");

  const initialCode = initialCodeElement
    ? JSON.parse(initialCodeElement.textContent)
    : "";

  const initialPath = initialPathElement
    ? JSON.parse(initialPathElement.textContent)
    : "";

  const initialId = initialIdElement
    ? JSON.parse(initialIdElement.textContent)
    : null;

  let currentFileId = initialId || null;
  let currentFilePath = initialPath || "";
  let lastCommittedContent = initialCode || "";

  let editor = null;
  let collaborativeEditor = null;

  let pendingSuggestion = "";
  let requestInProgress = false;

  // URLS AND CSRF

  const editorUrl = workspaceLayout.dataset.editorUrl;
  const createFileUrl = workspaceLayout.dataset.createUrl;
  const commitUrlTemplate = workspaceLayout.dataset.commitUrlTemplate;
  const historyUrlTemplate = workspaceLayout.dataset.historyUrlTemplate;
  const versionUrlTemplate = workspaceLayout.dataset.versionUrlTemplate;
  const aiUrlTemplate = workspaceLayout.dataset.aiUrlTemplate;
  const deleteUrlTemplate = workspaceLayout.dataset.deleteUrlTemplate;

  const csrfInput = document.querySelector(
    'input[name="csrfmiddlewaretoken"]'
  );

  const csrfToken = csrfInput
    ? csrfInput.value
    : window.editorCSRFToken || "";

  function buildFileUrl(template, fileId) {
    return template.replace(
      "/files/0/",
      `/files/${encodeURIComponent(fileId)}/`
    );
  }

  function getCommitUrl(fileId) {
    return buildFileUrl(commitUrlTemplate, fileId);
  }

  function getHistoryUrl(fileId) {
    return buildFileUrl(historyUrlTemplate, fileId);
  }

  function getVersionUrl(fileId, versionId) {
    return buildFileUrl(versionUrlTemplate, fileId).replace(
      "/versions/0/",
      `/versions/${encodeURIComponent(versionId)}/`
    );
  }

  function getAIUrl(fileId) {
    return buildFileUrl(aiUrlTemplate, fileId);
  }

  function getDeleteUrl(fileId) {
    return buildFileUrl(deleteUrlTemplate, fileId);
  }

  function showStatus(element, message, type = "") {
    if (!element) return;

    element.textContent = message;
    element.dataset.state = type;
  }

  // FILE LANGUAGE DETECTION

  function getLanguageFromPath(path) {
    const extension = path.split(".").pop().toLowerCase();

    const languages = {
      py: "python",
      js: "javascript",
      jsx: "javascript",
      ts: "typescript",
      tsx: "typescript",
      html: "html",
      htm: "html",
      css: "css",
      scss: "scss",
      json: "json",
      md: "markdown",
      markdown: "markdown",
      xml: "xml",
      sql: "sql",
      java: "java",
      c: "c",
      h: "c",
      cpp: "cpp",
      cc: "cpp",
      hpp: "cpp",
      cs: "csharp",
      php: "php",
      rb: "ruby",
      go: "go",
      rs: "rust",
      sh: "shell",
      bash: "shell",
      yml: "yaml",
      yaml: "yaml",
    };

    return languages[extension] || "plaintext";
  }

  function updateLanguageLabel() {
    const languageLabel = document.getElementById("language-label");

    if (languageLabel) {
      languageLabel.textContent = currentFilePath
        ? getLanguageFromPath(currentFilePath)
        : "plaintext";
    }
  }

  // PERMISSION-BASED UI

  function applyPermissions() {
    if (canEdit) return;

    if (newFileButton) {
      newFileButton.disabled = true;
      newFileButton.hidden = true;
    }

    if (newFileForm) {
      newFileForm.hidden = true;
    }

    if (newFilePath) {
      newFilePath.disabled = true;
    }

    const commitMessage = document.getElementById("commit-message");
    const commitButton = document.getElementById("commit-button");
    const discardButton = document.getElementById("discard-button");

    if (commitMessage) commitMessage.disabled = true;
    if (commitButton) commitButton.disabled = true;
    if (discardButton) discardButton.disabled = true;

    if (reviewButton) reviewButton.disabled = true;
    if (suggestButton) suggestButton.disabled = true;
    if (aiPrompt) aiPrompt.disabled = true;
    if (importButton) importButton.disabled = true;

    if (fileList) {
      fileList.querySelectorAll(".delete-file-button").forEach((button) => {
        button.disabled = true;
        button.hidden = true;
      });
    }

    showStatus(aiStatus, "Viewer access: editing is disabled.");
  }

  // EDITOR DIRTY STATE

  function isEditorDirty() {
    return Boolean(
      editor && editor.getValue() !== lastCommittedContent
    );
  }

  let sidebar = null;

  function updateDirtyState() {
    const dirty = isEditorDirty();

    if (dirtyIndicator) {
      dirtyIndicator.hidden = !dirty;
      dirtyIndicator.textContent = dirty ? "● Uncommitted" : "";
      dirtyIndicator.dataset.state = dirty ? "dirty" : "saved";
    }

    if (sidebar) {
      sidebar.sourceControl.updateCommitUi();
    }
  }

  // COLLABORATION TOASTS

  function showCollabToast(message, color) {
    const host = document.querySelector(".editor-panel");

    if (!host) return;

    let stack = document.getElementById("collab-toasts");

    if (!stack) {
      stack = document.createElement("div");
      stack.id = "collab-toasts";
      stack.className = "collab-toasts";
      stack.setAttribute("aria-live", "polite");
      host.appendChild(stack);
    }

    const toast = document.createElement("div");

    toast.className = "collab-toast";
    toast.style.setProperty("--user-color", color || "#38BDF8");
    toast.textContent = message;

    stack.appendChild(toast);

    while (stack.children.length > 3) {
      stack.firstElementChild.remove();
    }

    setTimeout(() => {
      toast.classList.add("leaving");
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // SIDEBAR
  // Must run even when there is no file / no Monaco editor, otherwise
  // the explorer "+" button, activity bar and panels never get wired up.

  function mountSidebar() {
    if (sidebar) return;

    try {
    sidebar = initializeSidebar({
      workspaceLayout,
      canEdit,

      fileList,
      newFileButton,
      newFileForm,
      newFilePath,
      cancelNewFile,

      createFileUrl,
      deleteUrlTemplate,
      editorUrl,
      csrfToken,
      getDeleteUrl,

      currentFileId,
      currentFilePath,

      commitUrlTemplate,
      historyUrlTemplate,
      versionUrlTemplate,
      getCommitUrl,
      getHistoryUrl,
      getVersionUrl,

      editor,
      collaborativeEditor,

      getLanguageFromPath,

      getLastCommittedContent: () => lastCommittedContent,
      setLastCommittedContent: (content) => {
        lastCommittedContent = content;
      },

      isEditorDirty,
      updateDirtyState,
      showStatus,
      aiStatus,
      showCollabToast,
    });

    } catch (error) {
      console.error("[DEVTRACE] Sidebar initialization failed:", error);
    }
  }

  // COLLABORATIVE MONACO EDITOR

  function initializeMonaco() {
    const editorContainer = document.getElementById("monaco-editor");

    if (!editorContainer || !currentFileId) {
      mountSidebar();
      return;
    }

    try {
      collaborativeEditor = createCollaborativeEditor({
        container: editorContainer,
        language: getLanguageFromPath(currentFilePath),
        fileId: currentFileId,
        readOnly: !canEdit,
        user: currentUser,
      });

      editor = collaborativeEditor.editor;

      // Initialize sidebar after the collaborative editor exists.
      mountSidebar();

      // COLLABORATION EVENTS

      collaborativeEditor.on(
        "presence",
        (collaborators) => {
          if (sidebar) sidebar.people.renderPresence(collaborators);
        }
      );

      collaborativeEditor.on("connection", (state) => {
        const saveStatus = document.getElementById("save-status");
        const topbarStatus = document.querySelector(".topbar-status");

        const connectionText = {
          connected: "Live",
          connecting: "Connecting…",
          disconnected: "Offline — reconnecting…",
        };

        const key = connectionText[state.status]
          ? state.status
          : "connecting";

        let text = connectionText[key];

        if (key === "connected" && !state.synced) {
          text = "Syncing…";
        }

        if (saveStatus) {
          saveStatus.textContent = text;
        }

        if (topbarStatus) {
          topbarStatus.dataset.state =
            key === "connected" && state.synced
              ? "live"
              : key;
        }

        const presencePanel = document.getElementById(
          "collaborator-presence"
        );

        if (presencePanel) {
          presencePanel.dataset.connection = key;
        }
      });

      collaborativeEditor.on("peer", ({ type, user }) => {
        showCollabToast(
          type === "join"
            ? `${user.name} joined`
            : `${user.name} left`,
          user.color
        );
      });

      collaborativeEditor.on(
        "committed",
        ({ user, hash, fresh, message }) => {
          if (!editor) return;

          const current = editor.getValue();

          if (collaborativeEditor.hashContent(current) === hash) {
            lastCommittedContent = current;
            updateDirtyState();
          }

          if (fresh) {
            showCollabToast(
              message
                ? `${user.name} committed: ${message}`
                : `${user.name} committed this file`,
              user.color
            );

            if (sidebar) sidebar.loadHistory();
          }
        }
      );

      // Initial collaborator state.
      sidebar.people.renderPresence(
        collaborativeEditor.getCollaborators()
      );

      // Initial connection state.
      const state = collaborativeEditor.getConnectionState();

      const saveStatus = document.getElementById("save-status");

      if (saveStatus) {
        saveStatus.textContent =
          state.status === "connected"
            ? state.synced
              ? "Live"
              : "Syncing…"
            : state.status === "disconnected"
              ? "Offline — reconnecting…"
              : "Connecting…";
      }

      // EDITOR EVENTS

      editor.onDidChangeModelContent(() => {
        updateDirtyState();
        updateCursorPosition();
      });

      editor.onDidChangeCursorPosition(() => {
        updateCursorPosition();
      });

      updateLanguageLabel();
      updateDirtyState();
      updateCursorPosition();

      console.log(
        `[DEVTRACE] Collaborative editor initialized. Mode: ${
          canEdit ? "Editor" : "Viewer"
        }`
      );

    } catch (error) {
      console.error(
        "[DEVTRACE] Collaborative editor initialization failed:",
        error
      );

      showStatus(
        aiStatus,
        "Unable to initialize the collaborative editor. Check the browser console.",
        "error"
      );

      mountSidebar();
    }
  }

  // CURSOR POSITION

  function updateCursorPosition() {
    if (!editor) return;

    const cursorPosition = document.getElementById("cursor-position");

    if (!cursorPosition) return;

    const position = editor.getPosition();

    if (!position) return;

    cursorPosition.textContent =
      `Ln ${position.lineNumber}, Col ${position.column}`;

    const selfCursor = document.querySelector(
      ".person-card.is-self .person-cursor"
    );

    if (selfCursor) {
      selfCursor.textContent =
        `Ln ${position.lineNumber}, Col ${position.column}`;
    }
  }

  // AI ASSISTANT

  function clearAIResult() {
    pendingSuggestion = "";

    if (aiReview) {
      aiReview.textContent = "";
    }

    if (suggestedCode) {
      suggestedCode.textContent = "";
    }

    if (aiResult) {
      aiResult.hidden = true;
    }

    if (importButton) {
      importButton.disabled = true;
    }
  }

  function setAIButtonsDisabled(disabled) {
    if (reviewButton) {
      reviewButton.disabled = disabled || !canEdit;
    }

    if (suggestButton) {
      suggestButton.disabled = disabled || !canEdit;
    }

    if (aiPrompt) {
      aiPrompt.disabled = disabled || !canEdit;
    }

    requestInProgress = disabled;
  }

  async function requestAI(action) {
    if (!canEdit) {
      showStatus(
        aiStatus,
        "AI editing tools are unavailable in viewer mode."
      );
      return;
    }

    if (requestInProgress) return;

    if (!editor || !currentFileId) {
      showStatus(
        aiStatus,
        "Select a file before using the AI assistant."
      );
      return;
    }

    const prompt = aiPrompt ? aiPrompt.value.trim() : "";
    const code = editor.getValue();

    if (!code.trim()) {
      showStatus(
        aiStatus,
        "Write some code before requesting AI assistance."
      );
      return;
    }

    if (action === "suggest" && !prompt) {
      showStatus(
        aiStatus,
        "Describe what code you want the AI to write or change."
      );

      if (aiPrompt) aiPrompt.focus();

      return;
    }

    if (prompt.length > 2000) {
      showStatus(
        aiStatus,
        "Your instructions must be 2,000 characters or fewer."
      );
      return;
    }

    if (code.length > 20000) {
      showStatus(
        aiStatus,
        "This file is too large for the current AI request limit (20,000 characters)."
      );
      return;
    }

    clearAIResult();
    setAIButtonsDisabled(true);

    showStatus(
      aiStatus,
      action === "review"
        ? "AI is reviewing your code..."
        : "AI is preparing a code suggestion..."
    );

    try {
      const response = await fetch(getAIUrl(currentFileId), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
        },
        credentials: "same-origin",
        body: JSON.stringify({
          action,
          code,
          prompt,
        }),
      });

      const data = await readResponse(response);

      if (aiReview) {
        aiReview.textContent =
          data.review || "No review was returned.";
      }

      pendingSuggestion =
        typeof data.suggested_code === "string"
          ? data.suggested_code
          : "";

      if (suggestedCode) {
        suggestedCode.textContent = pendingSuggestion;
      }

      if (aiResult) {
        aiResult.hidden = false;
      }

      if (importButton) {
        importButton.disabled = !pendingSuggestion || !canEdit;
      }

      const provider = data.provider || "AI provider";
      const model = data.model || "";
      const details = model ? `${provider} · ${model}` : provider;

      showStatus(
        aiStatus,
        `AI response received (${details}). Review it before importing.`,
        "success"
      );

    } catch (error) {
      showStatus(
        aiStatus,
        `AI request failed: ${error.message}`,
        "error"
      );

    } finally {
      setAIButtonsDisabled(false);
    }
  }

  // REVIEW CODE

  if (reviewButton) {
    reviewButton.addEventListener("click", () => {
      requestAI("review");
    });
  }

  // SUGGEST CODE

  if (suggestButton) {
    suggestButton.addEventListener("click", () => {
      requestAI("suggest");
    });
  }

  // IMPORT AI SUGGESTION

  if (importButton) {
    importButton.addEventListener("click", () => {
      if (!canEdit) return;

      if (!editor || !pendingSuggestion) {
        showStatus(
          aiStatus,
          "There is no code suggestion to import."
        );
        return;
      }

      const model = editor.getModel();
      const selection = editor.getSelection();
      const cursor = editor.getPosition();

      if (!model || !cursor) return;

      const start = selection
        ? selection.getStartPosition()
        : cursor;

      const range = selection || {
        startLineNumber: cursor.lineNumber,
        startColumn: cursor.column,
        endLineNumber: cursor.lineNumber,
        endColumn: cursor.column,
      };

      const lineText = model.getLineContent(start.lineNumber);
      const leading = (lineText.match(/^[\t ]*/) || [""])[0];
      const indent = leading.slice(
        0,
        Math.max(start.column - 1, 0)
      );

      const text = pendingSuggestion
        .replace(/\r\n/g, "\n")
        .replace(/\n+$/, "")
        .split("\n")
        .map((line, index) =>
          index === 0 || line === ""
            ? line
            : indent + line
        )
        .join("\n");

      editor.focus();
      editor.pushUndoStop();

      const applied = editor.executeEdits("ai-import", [
        {
          range,
          text,
          forceMoveMarkers: true,
        },
      ]);

      editor.pushUndoStop();

      if (!applied) {
        showStatus(
          aiStatus,
          "The editor is still loading. Try again in a moment.",
          "error"
        );
        return;
      }

      editor.revealPositionInCenterIfOutsideViewport(
        editor.getPosition(),
        0
      );

      updateDirtyState();

      showStatus(
        aiStatus,
        selection && !selection.isEmpty()
          ? "Suggestion replaced your selection. Ctrl+Z undoes it; commit to save."
          : "Suggestion inserted at your cursor. Ctrl+Z undoes it; commit to save.",
        "success"
      );
    });
  }

  // KEYBOARD SHORTCUT: CTRL+S / CMD+S

  document.addEventListener("keydown", (event) => {
    const isSaveShortcut =
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "s";

    if (!isSaveShortcut) return;

    event.preventDefault();

    if (canEdit && sidebar) {
      sidebar.openCommitView();
    }
  });

  // INITIALIZE

  applyPermissions();
  clearAIResult();
  updateLanguageLabel();
  initializeMonaco();
});