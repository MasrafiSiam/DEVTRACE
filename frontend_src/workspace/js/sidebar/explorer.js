
import { readResponse } from "../utils.js";

export function initializeExplorer({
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
  isEditorDirty,
  showStatus,
  statusElement,
}) {
  // CREATE FILE FORM TOGGLE

  if (canEdit && newFileButton && newFileForm) {
    newFileButton.addEventListener("click", () => {
      const isHidden = newFileForm.hidden;

      newFileForm.hidden = !isHidden;

      if (isHidden && newFilePath) {
        newFilePath.focus();
      }
    });
  }

  // CANCEL FILE CREATION

  if (cancelNewFile && newFileForm) {
    cancelNewFile.addEventListener("click", () => {
      newFileForm.hidden = true;

      if (newFilePath) {
        newFilePath.value = "";
      }
    });
  }

  // CREATE FILE

  if (canEdit && newFileForm) {
    newFileForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!newFilePath || !createFileUrl) return;

      const path = newFilePath.value.trim();

      if (!path) {
        showStatus(statusElement, "Enter a file path first.");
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
        showStatus(statusElement, error.message);

      } finally {
        if (submitButton) {
          submitButton.disabled = false;
        }
      }
    });
  }

  // FILE SWITCHING

  function openFile(fileId) {
    if (!fileId) return;

    if (isEditorDirty() && canEdit) {
      const shouldDiscard = window.confirm(
        "This file has uncommitted changes. Commit them first if you want to keep them. Switch files anyway?"
      );

      if (!shouldDiscard) return;
    }

    window.location.assign(
      `${editorUrl}?file=${encodeURIComponent(fileId)}`
    );
  }

  // FILE DELETION

  async function deleteFile(fileId, filePath, deleteButton) {
    if (!canEdit || !fileId || !deleteUrlTemplate || !fileList) {
      return;
    }

    const isCurrentFile =
      String(fileId) === String(currentFileId);

    let message = `Are you sure you want to delete "${filePath}"?`;

    if (isCurrentFile && isEditorDirty()) {
      message +=
        "\n\nThis file has uncommitted changes. They will be lost.";
    }

    if (!window.confirm(message)) return;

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

      if (!fileList.querySelector(".file-item-row")) {
        const emptyMessage = document.createElement("p");

        emptyMessage.className = "empty-state";
        emptyMessage.textContent = "No files yet.";

        fileList.appendChild(emptyMessage);
      }

      showStatus(
        statusElement,
        data.message || "File deleted successfully.",
        "success"
      );

    } catch (error) {
      showStatus(
        statusElement,
        `Delete failed: ${error.message}`,
        "error"
      );

      if (deleteButton) {
        deleteButton.disabled = false;
      }
    }
  }

  // FILE LIST EVENTS

  if (fileList) {
    fileList.addEventListener("click", (event) => {
      const deleteButton = event.target.closest(
        ".delete-file-button"
      );

      if (deleteButton) {
        if (!canEdit) return;

        deleteFile(
          deleteButton.dataset.fileId,
          deleteButton.dataset.filePath,
          deleteButton
        );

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

  return {
    openFile,
    deleteFile,
  };
}
