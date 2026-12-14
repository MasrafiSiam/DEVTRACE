
import { readResponse } from "../utils.js";
import {
    createDiffViewer,
} from "../../../collaboration/collaborative_editor.js";

export function initializeSourceControl({
  canEdit,
  currentFileId,
  currentFilePath,
  commitUrlTemplate,
  historyUrlTemplate,
  versionUrlTemplate,
  csrfToken,
  getCommitUrl,
  getHistoryUrl,
  getVersionUrl,
  editor,
  collaborativeEditor,
  getLanguageFromPath,
  getLastCommittedContent,
  setLastCommittedContent,
  isEditorDirty,
  updateDirtyState,
  showStatus,
  showCollabToast,
}) {
  const commitForm = document.getElementById("commit-form");
  const commitMessage = document.getElementById("commit-message");
  const commitButton = document.getElementById("commit-button");
  const viewChangesButton = document.getElementById("view-changes-button");
  const discardButton = document.getElementById("discard-button");
  const commitStatus = document.getElementById("commit-status");
  const scmChangeCount = document.getElementById("scm-change-count");
  const historyList = document.getElementById("history-list");
  const historyCount = document.getElementById("history-count");
  const refreshHistoryButton = document.getElementById("refresh-history-button");
  const commitBadge = document.getElementById("commit-badge");

  const diffModal = document.getElementById("diff-modal");
  const diffTitle = document.getElementById("diff-title");
  const diffSubtitle = document.getElementById("diff-subtitle");
  const diffLeftLabel = document.getElementById("diff-left-label");
  const diffRightLabel = document.getElementById("diff-right-label");
  const diffContainer = document.getElementById("diff-container");
  const diffClose = document.getElementById("diff-close");
  const diffRestore = document.getElementById("diff-restore");

  let commitInProgress = false;
  let historyVersions = [];
  let diffViewer = null;
  let diffRestoreAction = null;

  function setCommitStatus(message, type = "") {
    showStatus(commitStatus, message, type);
  }

  function countChangedLines(before, after) {
    if (before === after) return 0;

    const a = before.split("\n");
    const b = after.split("\n");

    let start = 0;

    while (
      start < a.length &&
      start < b.length &&
      a[start] === b[start]
    ) {
      start++;
    }

    let endA = a.length;
    let endB = b.length;

    while (
      endA > start &&
      endB > start &&
      a[endA - 1] === b[endB - 1]
    ) {
      endA--;
      endB--;
    }

    return Math.max(endA - start, endB - start);
  }

  function updateCommitUi() {
    const dirty = isEditorDirty();
    const lastCommittedContent = getLastCommittedContent();

    if (scmChangeCount) {
      if (!editor) {
        scmChangeCount.textContent = "";
      } else if (dirty) {
        const lines = countChangedLines(
          lastCommittedContent,
          editor.getValue()
        );

        scmChangeCount.textContent =
          `${lines} line${lines === 1 ? "" : "s"} changed`;
      } else {
        scmChangeCount.textContent = "No changes";
      }
    }

    if (commitBadge) {
      commitBadge.hidden = !dirty;
    }

    const hasMessage = Boolean(
      commitMessage && commitMessage.value.trim()
    );

    if (commitButton) {
      commitButton.disabled =
        !canEdit ||
        !currentFileId ||
        !dirty ||
        !hasMessage ||
        commitInProgress;
    }

    if (viewChangesButton) {
      viewChangesButton.disabled = !dirty;
    }

    if (discardButton) {
      discardButton.disabled =
        !canEdit || !dirty || commitInProgress;
    }
  }

  function uint8ArrayToBase64(bytes) {
    let binary = "";
    const chunkSize = 0x8000;

    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...chunk);
    }

    return btoa(binary);
  }

  async function commitCurrentFile() {
    if (!canEdit) {
      setCommitStatus(
        "You have viewer access and cannot commit.",
        "error"
      );
      return;
    }

    if (!editor || !collaborativeEditor || !currentFileId) {
      setCommitStatus("Select a file before committing.", "error");
      return;
    }

    if (commitInProgress) return;

    const message = commitMessage
      ? commitMessage.value.trim()
      : "";

    if (!message) {
      setCommitStatus("Write a commit message first.", "error");

      if (commitMessage) commitMessage.focus();

      return;
    }

    if (!isEditorDirty()) {
      setCommitStatus("There are no changes to commit.", "error");
      return;
    }

    const content = editor.getValue();

    let collabState;

    try {
      collabState = uint8ArrayToBase64(
        collaborativeEditor.getStateAsUpdate()
      );
    } catch (error) {
      console.error("Could not encode Yjs document state:", error);

      setCommitStatus(
        "Could not prepare the collaborative document for committing.",
        "error"
      );

      return;
    }

    commitInProgress = true;
    updateCommitUi();

    setCommitStatus("Committing...");

    try {
      const response = await fetch(getCommitUrl(currentFileId), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
        },
        credentials: "same-origin",
        body: JSON.stringify({
          content,
          collab_state: collabState,
          message,
        }),
      });

      const data = await readResponse(response);

      if (editor.getValue() === content) {
        setLastCommittedContent(content);
      }

      if (commitMessage) {
        commitMessage.value = "";
      }

      collaborativeEditor.announceCommit(content, message);

      setCommitStatus(
        `Committed: ${data.version ? data.version.message : message}`,
        "success"
      );

      loadHistory();

    } catch (error) {
      if (/no changes/i.test(error.message)) {
        setLastCommittedContent(content);
        loadHistory();
      }

      setCommitStatus(
        `Commit failed: ${error.message}`,
        "error"
      );

    } finally {
      commitInProgress = false;
      updateDirtyState();
    }
  }

  function timeAgo(isoString) {
    const seconds = Math.max(
      0,
      Math.round(
        (Date.now() - new Date(isoString).getTime()) / 1000
      )
    );

    if (seconds < 45) return "just now";
    if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`;
    if (seconds < 7 * 86400) return `${Math.round(seconds / 86400)} d ago`;

    return new Date(isoString).toLocaleDateString();
  }

  function renderHistory() {
    if (!historyList) return;

    historyList.replaceChildren();

    if (historyCount) {
      historyCount.textContent = historyVersions.length
        ? String(historyVersions.length)
        : "";
    }

    if (historyVersions.length === 0) {
      const empty = document.createElement("li");

      empty.className = "history-empty";
      empty.textContent =
        "No commits yet. Your first commit starts the history.";

      historyList.appendChild(empty);
      return;
    }

    historyVersions.forEach((version, index) => {
      const item = document.createElement("li");
      item.className = "history-item";

      const dot = document.createElement("span");
      dot.className = "history-dot";

      const body = document.createElement("div");
      body.className = "history-body";

      const message = document.createElement("div");
      message.className = "history-message";
      message.textContent = version.message;
      message.title = version.message;

      if (index === 0) {
        const latest = document.createElement("span");

        latest.className = "history-latest";
        latest.textContent = "latest";

        message.appendChild(latest);
      }

      const meta = document.createElement("div");
      meta.className = "history-meta";
      meta.textContent =
        `${version.author} · ${timeAgo(version.created_at)}`;
      meta.title = new Date(version.created_at).toLocaleString();

      const actions = document.createElement("div");
      actions.className = "history-actions";

      const compare = document.createElement("button");
      compare.type = "button";
      compare.textContent = "Compare";
      compare.addEventListener("click", () => compareVersion(version));

      actions.appendChild(compare);

      if (canEdit) {
        const restore = document.createElement("button");

        restore.type = "button";
        restore.textContent = "Restore";
        restore.addEventListener("click", () => restoreVersion(version));

        actions.appendChild(restore);
      }

      body.append(message, meta, actions);
      item.append(dot, body);

      historyList.appendChild(item);
    });
  }

  async function loadHistory() {
    if (!historyList || !currentFileId) return;

    try {
      const response = await fetch(
        getHistoryUrl(currentFileId),
        { credentials: "same-origin" }
      );

      const data = await readResponse(response);

      historyVersions = data.versions || [];
      renderHistory();

    } catch (error) {
      historyList.replaceChildren();

      const failed = document.createElement("li");
      failed.className = "history-empty";
      failed.textContent =
        `Could not load history: ${error.message}`;

      historyList.appendChild(failed);
    }
  }

  async function fetchVersionContent(version) {
    const response = await fetch(
      getVersionUrl(currentFileId, version.id),
      { credentials: "same-origin" }
    );

    const data = await readResponse(response);

    return data.content;
  }

  function openDiff({
    title,
    subtitle,
    leftLabel,
    rightLabel,
    original,
    modified,
    onRestore,
  }) {
    if (!diffModal || !diffContainer) return;

    closeDiff();

    diffTitle.textContent = title;
    diffSubtitle.textContent = subtitle || "";
    diffLeftLabel.textContent = leftLabel;
    diffRightLabel.textContent = rightLabel;

    diffRestoreAction = onRestore || null;

    if (diffRestore) {
      diffRestore.hidden = !(canEdit && onRestore);
    }

    diffModal.hidden = false;

    diffViewer = createDiffViewer({
      container: diffContainer,
      original,
      modified,
      language: getLanguageFromPath(currentFilePath),
    });

    if (diffClose) diffClose.focus();
  }

  function closeDiff() {
    if (diffViewer) {
      diffViewer.dispose();
      diffViewer = null;
    }

    if (diffContainer) {
      diffContainer.replaceChildren();
    }

    diffRestoreAction = null;

    if (diffModal) {
      diffModal.hidden = true;
    }
  }

  async function compareVersion(version) {
    if (!editor) return;

    try {
      const content = await fetchVersionContent(version);

      openDiff({
        title: version.message,
        subtitle:
          `${version.author} · ${timeAgo(version.created_at)}`,
        leftLabel: "This version",
        rightLabel: "Working copy (what you see in the editor)",
        original: content,
        modified: editor.getValue(),
        onRestore: () => applyVersion(version, content),
      });

    } catch (error) {
      setCommitStatus(
        `Could not open version: ${error.message}`,
        "error"
      );
    }
  }

  function applyVersion(version, content) {
    if (!collaborativeEditor) return;

    collaborativeEditor.replaceContent(content);
    updateDirtyState();

    if (commitMessage && !commitMessage.value.trim()) {
      commitMessage.value =
        `Restore: ${version.message}`.slice(0, 255);
    }

    updateCommitUi();

    setCommitStatus(
      "Version restored in the editor. Review it, then commit to keep it.",
      "success"
    );

    showCollabToast(
      `Restored "${version.message}" (not committed yet)`
    );
  }

  async function restoreVersion(version) {
    if (!canEdit || !collaborativeEditor) return;

    const proceed = window.confirm(
      `Restore "${version.message}"?\n\n` +
      "The editor will show that version for everyone in this file. " +
      "Nothing is saved until you commit, and your commit history is kept."
    );

    if (!proceed) return;

    try {
      const content = await fetchVersionContent(version);
      applyVersion(version, content);

    } catch (error) {
      setCommitStatus(
        `Could not restore: ${error.message}`,
        "error"
      );
    }
  }

  // FORM EVENTS

  if (commitForm) {
    commitForm.addEventListener("submit", (event) => {
      event.preventDefault();
      commitCurrentFile();
    });
  }

  if (commitMessage) {
    commitMessage.addEventListener("input", updateCommitUi);

    commitMessage.addEventListener("keydown", (event) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key === "Enter"
      ) {
        event.preventDefault();
        commitCurrentFile();
      }
    });
  }

  if (refreshHistoryButton) {
    refreshHistoryButton.addEventListener("click", loadHistory);
  }

  if (viewChangesButton) {
    viewChangesButton.addEventListener("click", () => {
      if (!editor) return;

      openDiff({
        title: "Uncommitted changes",
        subtitle: currentFilePath,
        leftLabel: "Last commit",
        rightLabel: "Working copy",
        original: getLastCommittedContent(),
        modified: editor.getValue(),
      });
    });
  }

  if (discardButton) {
    discardButton.addEventListener("click", () => {
      if (
        !canEdit ||
        !collaborativeEditor ||
        !isEditorDirty()
      ) {
        return;
      }

      const proceed = window.confirm(
        "Discard all uncommitted changes in this file?\n\n" +
        "This reverts the file back to the last commit for everyone " +
        "who has it open."
      );

      if (!proceed) return;

      collaborativeEditor.replaceContent(
        getLastCommittedContent()
      );

      updateDirtyState();

      setCommitStatus(
        "Uncommitted changes discarded.",
        "success"
      );
    });
  }

  if (diffClose) {
    diffClose.addEventListener("click", closeDiff);
  }

  if (diffModal) {
    diffModal.addEventListener("click", (event) => {
      if (event.target === diffModal) {
        closeDiff();
      }
    });
  }

  if (diffRestore) {
    diffRestore.addEventListener("click", () => {
      const action = diffRestoreAction;

      closeDiff();

      if (action) action();
    });
  }

  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      diffModal &&
      !diffModal.hidden
    ) {
      closeDiff();
    }
  });

  // Keep history timestamps fresh while the commit view is visible.
  const historyInterval = setInterval(() => {
    const view = document.getElementById("view-commit");

    if (view && !view.hidden && historyVersions.length) {
      renderHistory();
    }
  }, 60000);

  return {
    loadHistory,
    commitCurrentFile,
    updateCommitUi,
    closeDiff,

    destroy() {
      clearInterval(historyInterval);
      closeDiff();
    },
  };
}
