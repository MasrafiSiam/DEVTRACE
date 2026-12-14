
import { initializeNavigation } from "./navigation.js";
import { initializeExplorer } from "./explorer.js";
import { initializeSourceControl } from "./source_control.js";
import { initializePeople } from "./people.js";

export function initializeSidebar({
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
  getLastCommittedContent,
  setLastCommittedContent,
  isEditorDirty,
  updateDirtyState,
  showStatus,
  aiStatus,
  showCollabToast,
}) {
  const activityButtons = document.querySelectorAll(
    ".activity-button"
  );

  const sideViews = document.querySelectorAll(".side-view");

  // Source control is initialized first because navigation
  // needs its loadHistory function.
  const sourceControl = initializeSourceControl({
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
  });

  const explorer = initializeExplorer({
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
    statusElement: aiStatus,
  });

  const people = initializePeople({
    collaborativeEditor,
  });

  const navigation = initializeNavigation({
    workspaceLayout,
    activityButtons,
    sideViews,
    loadHistory: sourceControl.loadHistory,
    commitMessage: document.getElementById("commit-message"),
  });

  return {
    navigation,
    explorer,
    sourceControl,
    people,

    openCommitView: navigation.openCommitView,
    showSideView: navigation.showSideView,
    loadHistory: sourceControl.loadHistory,

    destroy() {
      sourceControl.destroy();
      people.destroy();
    },
  };
}
