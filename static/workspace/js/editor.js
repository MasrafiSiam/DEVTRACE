var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// frontend_src/workspace/utils.js
async function readResponse(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }
  if (!response.ok) {
    throw new Error(
      data.error || `Request failed (${response.status}).`
    );
  }
  return data;
}
var init_utils = __esm({
  "frontend_src/workspace/utils.js"() {
  }
});

// frontend_src/workspace/team_chat.js
var require_team_chat = __commonJS({
  "frontend_src/workspace/team_chat.js"() {
    init_utils();
    document.addEventListener("DOMContentLoaded", () => {
      const workspaceLayout = document.querySelector(".workspace-layout");
      if (!workspaceLayout) return;
      const chatUser = workspaceLayout.dataset.chatUser || "";
      const projectId = workspaceLayout.dataset.projectId;
      const rightTabs = document.querySelectorAll(".right-tab");
      const tabPanels = {
        ai: document.getElementById("panel-ai"),
        chat: document.getElementById("panel-chat")
      };
      const chatList = document.getElementById("chat-list");
      const chatEmpty = document.getElementById("chat-empty");
      const chatForm = document.getElementById("chat-form");
      const chatInput = document.getElementById("chat-input");
      const chatBadge = document.getElementById("chat-badge");
      let activeTab = "ai";
      let unreadCount = 0;
      let chatSocket = null;
      let reconnectTimer = null;
      let reconnectAttempts = 0;
      let manuallyClosed = false;
      const displayedMessageIds = /* @__PURE__ */ new Set();
      const chatSubmitButton = chatForm ? chatForm.querySelector('button[type="submit"]') : null;
      function updateChatBadge() {
        if (!chatBadge) return;
        chatBadge.hidden = unreadCount === 0;
        chatBadge.textContent = unreadCount > 9 ? "9+" : String(unreadCount);
      }
      function scrollChatToBottom() {
        if (chatList) {
          chatList.scrollTop = chatList.scrollHeight;
        }
      }
      function updateChatSendButton() {
        if (!chatSubmitButton) return;
        const connected = chatSocket && chatSocket.readyState === WebSocket.OPEN;
        chatSubmitButton.disabled = !connected;
      }
      function switchTab(name) {
        if (!tabPanels[name]) return;
        activeTab = name;
        rightTabs.forEach((tab) => {
          const isActive = tab.dataset.tab === name;
          tab.classList.toggle("active", isActive);
          tab.setAttribute("aria-selected", String(isActive));
        });
        Object.entries(tabPanels).forEach(([key, panel]) => {
          if (panel) {
            panel.hidden = key !== name;
          }
        });
        if (name === "chat") {
          unreadCount = 0;
          updateChatBadge();
          scrollChatToBottom();
          if (chatInput) {
            chatInput.focus();
          }
        }
      }
      function addChatMessage({
        id = null,
        user,
        text,
        timestamp = /* @__PURE__ */ new Date()
      }) {
        if (!chatList || !text) return;
        if (id !== null && displayedMessageIds.has(id)) {
          return;
        }
        if (id !== null) {
          displayedMessageIds.add(id);
        }
        if (chatEmpty) {
          chatEmpty.remove();
        }
        const isSelf = user === chatUser;
        const message = document.createElement("div");
        message.className = `chat-message ${isSelf ? "self" : "other"}`;
        const meta = document.createElement("div");
        meta.className = "chat-meta";
        const author = document.createElement("span");
        author.className = "chat-author";
        author.textContent = isSelf ? "You" : user;
        const time = document.createElement("time");
        const parsedDate = new Date(timestamp);
        time.textContent = !Number.isNaN(parsedDate.getTime()) ? parsedDate.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit"
        }) : "";
        meta.append(author, time);
        const bubble = document.createElement("div");
        bubble.className = "chat-bubble";
        bubble.textContent = text;
        message.append(meta, bubble);
        chatList.appendChild(message);
        scrollChatToBottom();
        if (!isSelf && activeTab !== "chat") {
          unreadCount += 1;
          updateChatBadge();
        }
      }
      async function loadChatHistory() {
        if (!projectId) {
          console.error("Chat: project ID is missing.");
          return;
        }
        const historyUrl = `/messaging/projects/${encodeURIComponent(projectId)}/chat/history/`;
        try {
          const response = await fetch(historyUrl, {
            method: "GET",
            credentials: "same-origin",
            headers: {
              "Accept": "application/json"
            }
          });
          const data = await readResponse(response);
          if (!Array.isArray(data.messages)) {
            throw new Error("Invalid chat history response.");
          }
          data.messages.forEach((message) => {
            addChatMessage({
              id: message.id,
              user: message.user,
              text: message.message,
              timestamp: message.timestamp
            });
          });
          scrollChatToBottom();
        } catch (error) {
          console.error("Unable to load chat history:", error);
        }
      }
      function connectChatSocket() {
        if (!projectId) {
          console.error("Chat: project ID is missing.");
          return;
        }
        if (chatSocket && (chatSocket.readyState === WebSocket.OPEN || chatSocket.readyState === WebSocket.CONNECTING)) {
          return;
        }
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const socketUrl = `${protocol}//${window.location.host}/ws/projects/${encodeURIComponent(projectId)}/chat/`;
        chatSocket = new WebSocket(socketUrl);
        chatSocket.addEventListener("open", () => {
          console.log("DEVTRACE chat connected.");
          reconnectAttempts = 0;
          updateChatSendButton();
        });
        chatSocket.addEventListener("message", (event) => {
          let data;
          try {
            data = JSON.parse(event.data);
          } catch (error) {
            console.error("Invalid WebSocket response:", error);
            return;
          }
          if (data.type === "chat.message") {
            addChatMessage({
              id: data.id,
              user: data.user,
              text: data.message,
              timestamp: data.timestamp
            });
            return;
          }
          if (data.type === "error") {
            console.error("Chat error:", data.message);
          }
        });
        chatSocket.addEventListener("close", (event) => {
          console.warn(
            "DEVTRACE chat disconnected.",
            event.code
          );
          updateChatSendButton();
          if (manuallyClosed || event.code === 1e3) {
            return;
          }
          scheduleChatReconnect();
        });
        chatSocket.addEventListener("error", (error) => {
          console.error("DEVTRACE chat WebSocket error:", error);
        });
      }
      function scheduleChatReconnect() {
        if (manuallyClosed || reconnectTimer) return;
        reconnectAttempts += 1;
        const delay = Math.min(
          1e3 * Math.pow(2, reconnectAttempts - 1),
          1e4
        );
        console.log(
          `Chat reconnecting in ${delay / 1e3} seconds...`
        );
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connectChatSocket();
        }, delay);
      }
      function sendChatMessage(text) {
        if (!chatSocket || chatSocket.readyState !== WebSocket.OPEN) {
          console.warn("Chat connection is not ready.");
          return false;
        }
        chatSocket.send(
          JSON.stringify({
            message: text
          })
        );
        return true;
      }
      rightTabs.forEach((tab) => {
        tab.addEventListener("click", () => {
          switchTab(tab.dataset.tab);
        });
      });
      if (chatForm && chatInput) {
        chatForm.addEventListener("submit", (event) => {
          event.preventDefault();
          const text = chatInput.value.trim();
          if (!text) return;
          if (text.length > 2e3) {
            console.warn("Chat messages cannot exceed 2000 characters.");
            return;
          }
          const sent = sendChatMessage(text);
          if (sent) {
            chatInput.value = "";
            chatInput.focus();
          }
        });
      }
      if (chatList && chatForm && chatInput) {
        updateChatSendButton();
        connectChatSocket();
        loadChatHistory();
      }
      window.addEventListener("beforeunload", () => {
        manuallyClosed = true;
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
        }
        if (chatSocket) {
          chatSocket.close();
        }
      });
    });
  }
});

// frontend_src/workspace/editor.js
import {
  createCollaborativeEditor
} from "../../collaboration/js/collaborative_editor.js";
var require_editor = __commonJS({
  "frontend_src/workspace/editor.js"() {
    var import_team_chat = __toESM(require_team_chat());
    init_utils();
    document.addEventListener("DOMContentLoaded", () => {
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
      const initialCodeElement = document.getElementById("initial-code");
      const initialPathElement = document.getElementById("initial-file-path");
      const initialIdElement = document.getElementById("initial-file-id");
      const initialCode = initialCodeElement ? JSON.parse(initialCodeElement.textContent) : "";
      const initialPath = initialPathElement ? JSON.parse(initialPathElement.textContent) : "";
      const initialFileId = initialIdElement ? JSON.parse(initialIdElement.textContent) : null;
      let currentFileId = initialFileId || null;
      let currentFilePath = initialPath || "";
      let lastSavedContent = initialCode || "";
      let editor = null;
      let collaborativeEditor = null;
      let pendingSuggestion = "";
      let requestInProgress = false;
      let saveInProgress = false;
      const editorUrl = workspaceLayout.dataset.editorUrl;
      const createFileUrl = workspaceLayout.dataset.createUrl;
      const saveUrlTemplate = workspaceLayout.dataset.saveUrlTemplate;
      const aiUrlTemplate = workspaceLayout.dataset.aiUrlTemplate;
      const deleteUrlTemplate = workspaceLayout.dataset.deleteUrlTemplate;
      const csrfInput = document.querySelector(
        'input[name="csrfmiddlewaretoken"]'
      );
      const csrfToken = csrfInput ? csrfInput.value : window.editorCSRFToken || "";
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
          yaml: "yaml"
        };
        return languages[extension] || "plaintext";
      }
      function updateLanguageLabel() {
        const languageLabel = document.getElementById("language-label");
        if (languageLabel) {
          languageLabel.textContent = currentFilePath ? getLanguageFromPath(currentFilePath) : "plaintext";
        }
      }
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
      function isEditorDirty() {
        return Boolean(editor && editor.getValue() !== lastSavedContent);
      }
      function updateDirtyState() {
        const dirty = isEditorDirty();
        if (dirtyIndicator) {
          dirtyIndicator.hidden = !dirty;
          dirtyIndicator.textContent = dirty ? "\u25CF Unsaved" : "";
          dirtyIndicator.dataset.state = dirty ? "dirty" : "saved";
        }
        if (saveButton) {
          saveButton.disabled = !canEdit || !currentFileId || !dirty || saveInProgress;
        }
      }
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
            readOnly: !canEdit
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
            `[DEVTRACE] Collaborative editor initialized. Mode: ${canEdit ? "Editor" : "Viewer"}`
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
          cursorPosition.textContent = `Ln ${position.lineNumber}, Col ${position.column}`;
        }
      }
      function uint8ArrayToBase64(bytes) {
        let binary = "";
        const chunkSize = 32768;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          const chunk = bytes.subarray(i, i + chunkSize);
          binary += String.fromCharCode(...chunk);
        }
        return btoa(binary);
      }
      if (canEdit && newFileButton && newFileForm) {
        newFileButton.addEventListener("click", () => {
          const isHidden = newFileForm.hidden;
          newFileForm.hidden = !isHidden;
          if (isHidden && newFilePath) {
            newFilePath.focus();
          }
        });
      }
      if (cancelNewFile && newFileForm) {
        cancelNewFile.addEventListener("click", () => {
          newFileForm.hidden = true;
          if (newFilePath) {
            newFilePath.value = "";
          }
        });
      }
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
                "X-CSRFToken": csrfToken
              },
              body: formData,
              credentials: "same-origin"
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
              "X-CSRFToken": csrfToken
            },
            credentials: "same-origin"
          });
          const data = await readResponse(response);
          if (isCurrentFile) {
            window.location.assign(editorUrl);
            return;
          }
          const fileRow = deleteButton ? deleteButton.closest(".file-item-row") : null;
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
      if (fileList) {
        fileList.addEventListener("click", (event) => {
          const deleteButton = event.target.closest(".delete-file-button");
          if (deleteButton) {
            if (!canEdit) return;
            const fileId2 = deleteButton.dataset.fileId;
            const filePath = deleteButton.dataset.filePath;
            deleteFile(fileId2, filePath);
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
              "X-CSRFToken": csrfToken
            },
            credentials: "same-origin",
            body: JSON.stringify({
              content,
              collab_state: collabState
            })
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
        if (prompt.length > 2e3) {
          showStatus(
            aiStatus,
            "Your instructions must be 2,000 characters or fewer."
          );
          return;
        }
        if (code.length > 2e4) {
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
          action === "review" ? "AI is reviewing your code..." : "AI is preparing a code suggestion..."
        );
        try {
          const response = await fetch(getAIUrl(currentFileId), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CSRFToken": csrfToken
            },
            credentials: "same-origin",
            body: JSON.stringify({
              action,
              code,
              prompt
            })
          });
          const data = await readResponse(response);
          if (aiReview) {
            aiReview.textContent = data.review || "No review was returned.";
          }
          pendingSuggestion = typeof data.suggested_code === "string" ? data.suggested_code : "";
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
          const details = model ? `${provider} \xB7 ${model}` : provider;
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
      if (reviewButton) {
        reviewButton.addEventListener("click", () => {
          requestAI("review");
        });
      }
      if (suggestButton) {
        suggestButton.addEventListener("click", () => {
          requestAI("suggest");
        });
      }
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
      document.addEventListener("keydown", (event) => {
        const isSaveShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s";
        if (!isSaveShortcut) return;
        event.preventDefault();
        if (canEdit) {
          saveCurrentFile();
        }
      });
      applyPermissions();
      clearAIResult();
      updateLanguageLabel();
      initializeMonaco();
    });
  }
});
export default require_editor();
