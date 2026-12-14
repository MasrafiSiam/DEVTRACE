
export function initializeNavigation({
  workspaceLayout,
  activityButtons,
  sideViews,
  loadHistory,
  commitMessage,
}) {
  function showSideView(name) {
    const validView = Array.from(activityButtons).some(
      (button) => button.dataset.view === name
    );

    if (!validView) return;

    activityButtons.forEach((button) => {
      const active = button.dataset.view === name;

      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    sideViews.forEach((view) => {
      view.hidden = view.dataset.view !== name;
    });

    workspaceLayout.classList.remove("sidebar-collapsed");

    try {
      sessionStorage.setItem("devtrace.sideView", name);
    } catch {
      // Storage is optional.
    }

    if (name === "commit") {
      loadHistory();
    }
  }

  activityButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const alreadyOpen =
        button.classList.contains("active") &&
        !workspaceLayout.classList.contains("sidebar-collapsed");

      if (alreadyOpen) {
        workspaceLayout.classList.add("sidebar-collapsed");
        return;
      }

      showSideView(button.dataset.view);
    });
  });

  function openCommitView() {
    showSideView("commit");

    if (commitMessage && !commitMessage.disabled) {
      commitMessage.focus();
    }
  }

  function openPeopleView() {
    showSideView("people");
  }

  function openExplorerView() {
    showSideView("explorer");
  }

  // Restore the previous sidebar view.
  try {
    const remembered = sessionStorage.getItem("devtrace.sideView");

    if (remembered && remembered !== "explorer") {
      showSideView(remembered);
    }
  } catch {
    // Ignore unavailable sessionStorage.
  }

  return {
    showSideView,
    openCommitView,
    openPeopleView,
    openExplorerView,
  };
}
