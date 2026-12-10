
import "./team_chat.js";
import { readResponse } from "./utils.js";
import {
  createCollaborativeEditor,
} from "../../collaboration/js/collaborative_editor.js";

document.addEventListener("DOMContentLoaded", () => {
  // DOM ELEMENTS

  const workspaceLayout = document.querySelector(".workspace-layout");

  if (!workspaceLayout) return;

  const canEdit = workspaceLayout.dataset.canEdit === "true";

  const fileList = document.getElementById("file-list");
  const newFileButton = document.getElementById("new-file-button");
  const newFileForm = document.getElementById("new-file-form");
  const newFilePath = document.getElementById("new-file-path");
  const cancelNewFile = document.getElementById("cancel-new-file");

  const dirtyIndicator = document.getElementById("dirty-indicator");
  const saveButton = document.getElementById("save-button");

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

  const initialFileId = initialIdElement
    ? JSON.parse(initialIdElement.textContent)
    : null;

  let currentFileId = initialFileId || null;
  let currentFilePath = initialPath || "";
  let lastSavedContent = initialCode || "";

  let editor = null;
  let collaborativeEditor = null;

  let pendingSuggestion = "";
  let requestInProgress = false;
  let saveInProgress = false;

  // URLS AND CSRF

  const editorUrl = workspaceLayout.dataset.editorUrl;
  const createFileUrl = workspaceLayout.dataset.createUrl;
  const saveUrlTemplate = workspaceLayout.dataset.saveUrlTemplate;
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

  function getSaveUrl(fileId) {
    return buildFileUrl(saveUrlTemplate, fileId);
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

    if (saveButton) {
      saveButton.disabled = true;
    }

    if (reviewButton) {
      reviewButton.disabled = true;
    }

    if (suggestButton) {
      suggestButton.disabled = true;
    }

    if (aiPrompt) {
      aiPrompt.disabled = true;
    }

    if (importButton) {
      importButton.disabled = true;
    }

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
    return Boolean(editor && editor.getValue() !== lastSavedContent);
  }

  function updateDirtyState() {
    const dirty = isEditorDirty();

    if (dirtyIndicator) {
      dirtyIndicator.hidden = !dirty;
      dirtyIndicator.textContent = dirty ? "● Unsaved" : "";
      dirtyIndicator.dataset.state = dirty ? "dirty" : "saved";
    }

    if (saveButton) {
      saveButton.disabled =
        !canEdit || !currentFileId || !dirty || saveInProgress;
    }
  }

  // COLLABORATIVE MONACO EDITOR

  function initializeMonaco() {
    const editorContainer = document.getElementById("monaco-editor");

    if (!editorContainer || !currentFileId) {
      return;
    }

    try {
      collaborativeEditor = createCollaborativeEditor({
        container: editorContainer,
        language: getLanguageFromPath(currentFilePath),
        fileId: currentFileId,
        readOnly: !canEdit,
      });

      editor = collaborativeEditor.editor;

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
    }
  }

  function updateCursorPosition() {
    if (!editor) return;

    const cursorPosition = document.getElementById("cursor-position");

    if (!cursorPosition) return;

    const position = editor.getPosition();

    if (position) {
      cursorPosition.textContent =
        `Ln ${position.lineNumber}, Col ${position.column}`;
    }
  }

  // CONVERT YJS UPDATE TO BASE64

  function uint8ArrayToBase64(bytes) {
    let binary = "";

    const chunkSize = 0x8000;

    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...chunk);
    }

    return btoa(binary);
  }

  // FILE CREATION

  if (canEdit && newFileButton && newFileForm) {
    newFileButton.addEventListener("click", () => {
      const isHidden = newFileForm.hidden;

      newFileForm.hidden = !isHidden;

      if (isHidden && newFilePath) {
        newFilePath.focus();
      }
    });
  }

  // CANCEL NEW FILE FORM

  if (cancelNewFile && newFileForm) {
    cancelNewFile.addEventListener("click", () => {
      newFileForm.hidden = true;

      if (newFilePath) {
        newFilePath.value = "";
      }
    });
  }

  // CREATE NEW FILE

  if (canEdit && newFileForm) {
    newFileForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!newFilePath || !createFileUrl) return;

      const path = newFilePath.value.trim();

      if (!path) {
        showStatus(aiStatus, "Enter a file path first.");
        newFilePath.focus();
        return;
      }

      const formData = new FormData();

      formData.append("path", path);

      const submitButton = newFileForm.querySelector(
        'button[type="submit"]'
      );

      if (submitButton) {
        submitButton.disabled = true;
      }

      try {
        const response = await fetch(createFileUrl, {
          method: "POST",
          headers: {
            "X-CSRFToken": csrfToken,
          },
          body: formData,
          credentials: "same-origin",
        });

        const data = await readResponse(response);

        if (data.url) {
          window.location.assign(data.url);
          return;
        }

        throw new Error("The server did not return the new file URL.");
      } catch (error) {
        showStatus(aiStatus, error.message);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
        }
      }
    });
  }

  // FILE SWITCHING

  function openFile(fileId) {
    if (editor && isEditorDirty() && canEdit) {
      const shouldDiscard = window.confirm(
        "You have unsaved changes. Switch files and discard them?"
      );

      if (!shouldDiscard) return;
    }

    window.location.assign(
      `${editorUrl}?file=${encodeURIComponent(fileId)}`
    );
  }

  // FILE DELETION

  async function deleteFile(fileId, filePath) {
    if (!canEdit || !fileId || !deleteUrlTemplate || !fileList) return;

    const isCurrentFile = String(fileId) === String(currentFileId);

    let message = `Are you sure you want to delete "${filePath}"?`;

    if (isCurrentFile && isEditorDirty()) {
      message += "\n\nThis file has unsaved changes. They will be lost.";
    }

    const shouldDelete = window.confirm(message);

    if (!shouldDelete) return;

    const deleteButton = fileList.querySelector(
      `.delete-file-button[data-file-id="${fileId}"]`
    );

    if (deleteButton) {
      deleteButton.disabled = true;
    }

    try {
      const response = await fetch(getDeleteUrl(fileId), {
        method: "POST",
        headers: {
          "X-CSRFToken": csrfToken,
        },
        credentials: "same-origin",
      });

      const data = await readResponse(response);

      if (isCurrentFile) {
        window.location.assign(editorUrl);
        return;
      }

      const fileRow = deleteButton
        ? deleteButton.closest(".file-item-row")
        : null;

      if (fileRow) {
        fileRow.remove();
      }

      if (fileList && !fileList.querySelector(".file-item-row")) {
        const emptyMessage = document.createElement("p");

        emptyMessage.className = "empty-state";
        emptyMessage.textContent = "No files yet.";

        fileList.appendChild(emptyMessage);
      }

      showStatus(
        aiStatus,
        data.message || "File deleted successfully.",
        "success"
      );
    } catch (error) {
      showStatus(
        aiStatus,
        `Delete failed: ${error.message}`,
        "error"
      );

      if (deleteButton) {
        deleteButton.disabled = false;
      }
    }
  }

  // FILE LIST CLICK HANDLING

  if (fileList) {
    fileList.addEventListener("click", (event) => {
      const deleteButton = event.target.closest(".delete-file-button");

      if (deleteButton) {
        if (!canEdit) return;

        const fileId = deleteButton.dataset.fileId;
        const filePath = deleteButton.dataset.filePath;

        deleteFile(fileId, filePath);
        return;
      }

      const button = event.target.closest(".file-item");

      if (!button) return;

      const fileId = button.dataset.fileId;

      if (!fileId || String(fileId) === String(currentFileId)) {
        return;
      }

      openFile(fileId);
    });
  }

  // SAVE FILE

  async function saveCurrentFile() {
    if (!canEdit) {
      showStatus(aiStatus, "You have viewer access and cannot save changes.");
      return;
    }

    if (!editor || !collaborativeEditor || !currentFileId) {
      showStatus(aiStatus, "Select a file before saving.");
      return;
    }

    if (saveInProgress) return;

    const content = editor.getValue();

    let collabState;

    try {
      const stateUpdate = collaborativeEditor.getStateAsUpdate();
      collabState = uint8ArrayToBase64(stateUpdate);
    } catch (error) {
      console.error("Could not encode Yjs document state:", error);

      showStatus(
        aiStatus,
        "Could not prepare the collaborative document for saving.",
        "error"
      );

      return;
    }

    saveInProgress = true;
    updateDirtyState();

    showStatus(aiStatus, "Saving file...");

    try {
      const response = await fetch(getSaveUrl(currentFileId), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
        },
        credentials: "same-origin",
        body: JSON.stringify({
          content: content,
          collab_state: collabState,
        }),
      });

      const data = await readResponse(response);

      if (editor.getValue() === content) {
        lastSavedContent = content;
      }

      showStatus(
        aiStatus,
        data.message || "File saved.",
        "success"
      );
    } catch (error) {
      showStatus(
        aiStatus,
        `Save failed: ${error.message}`,
        "error"
      );
    } finally {
      saveInProgress = false;
      updateDirtyState();
    }
  }

  if (saveButton) {
    saveButton.addEventListener("click", saveCurrentFile);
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

  // AI REQUEST

  async function requestAI(action) {
    if (!canEdit) {
      showStatus(aiStatus, "AI editing tools are unavailable in viewer mode.");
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

      if (aiPrompt) {
        aiPrompt.focus();
      }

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
          action: action,
          code: code,
          prompt: prompt,
        }),
      });

      const data = await readResponse(response);

      if (aiReview) {
        aiReview.textContent = data.review || "No review was returned.";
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

      const shouldImport = window.confirm(
        "Import this suggestion into the editor? Your current editor contents will be replaced. You can review the changes before saving."
      );

      if (!shouldImport) return;

      editor.setValue(pendingSuggestion);
      editor.focus();

      updateDirtyState();

      showStatus(
        aiStatus,
        "Suggestion imported into the editor. Click Save to save it.",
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

    if (canEdit) {
      saveCurrentFile();
    }
  });

  // INITIALIZE

  applyPermissions();
  clearAIResult();
  updateLanguageLabel();
  initializeMonaco();
});
