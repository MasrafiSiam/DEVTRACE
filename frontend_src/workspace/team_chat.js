import { readResponse } from "./utils.js";

document.addEventListener("DOMContentLoaded", () => {

    const workspaceLayout = document.querySelector(".workspace-layout");

    if (!workspaceLayout) return;

   //--------------------------------------TEAM CHAT------------------------------------

  const chatUser = workspaceLayout.dataset.chatUser || "";
  const projectId = workspaceLayout.dataset.projectId;

  const rightTabs = document.querySelectorAll(".right-tab");

  const tabPanels = {
    ai: document.getElementById("panel-ai"),
    chat: document.getElementById("panel-chat"),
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

  // Prevent duplicate messages
  const displayedMessageIds = new Set();

  const chatSubmitButton = chatForm
    ? chatForm.querySelector('button[type="submit"]')
    : null;

  function updateChatBadge() {
    if (!chatBadge) return;

    chatBadge.hidden = unreadCount === 0;
    chatBadge.textContent =
      unreadCount > 9 ? "9+" : String(unreadCount);
  }

  function scrollChatToBottom() {
    if (chatList) {
      chatList.scrollTop = chatList.scrollHeight;
    }
  }

  function updateChatSendButton() {
    if (!chatSubmitButton) return;

    const connected =
      chatSocket &&
      chatSocket.readyState === WebSocket.OPEN;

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

  // RENDER A CHAT MESSAGE

  function addChatMessage({
    id = null,
    user,
    text,
    timestamp = new Date(),
  }) {
    if (!chatList || !text) return;

    // Ignore messages already displayed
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

    message.className =
      `chat-message ${isSelf ? "self" : "other"}`;

    const meta = document.createElement("div");
    meta.className = "chat-meta";

    const author = document.createElement("span");
    author.className = "chat-author";
    author.textContent = isSelf ? "You" : user;

    const time = document.createElement("time");

    const parsedDate = new Date(timestamp);

    time.textContent = !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";

    meta.append(author, time);

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";

    // Never interpret messages as HTML
    bubble.textContent = text;

    message.append(meta, bubble);

    chatList.appendChild(message);

    scrollChatToBottom();

    if (!isSelf && activeTab !== "chat") {
      unreadCount += 1;
      updateChatBadge();
    }
  }

  // LOAD PREVIOUS MESSAGES

  async function loadChatHistory() {
    if (!projectId) {
      console.error("Chat: project ID is missing.");
      return;
    }

    const historyUrl =
      `/messaging/projects/${encodeURIComponent(projectId)}/chat/history/`;

    try {
      const response = await fetch(historyUrl, {
        method: "GET",
        credentials: "same-origin",
        headers: {
          "Accept": "application/json",
        },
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
          timestamp: message.timestamp,
        });
      });

      scrollChatToBottom();
    } catch (error) {
      console.error("Unable to load chat history:", error);
    }
  }

  // WEBSOCKET CONNECTION

  function connectChatSocket() {
    if (!projectId) {
      console.error("Chat: project ID is missing.");
      return;
    }

    if (
      chatSocket &&
      (
        chatSocket.readyState === WebSocket.OPEN ||
        chatSocket.readyState === WebSocket.CONNECTING
      )
    ) {
      return;
    }

    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    const protocol =
      window.location.protocol === "https:" ? "wss:" : "ws:";

    const socketUrl =
      `${protocol}//${window.location.host}` +
      `/ws/projects/${encodeURIComponent(projectId)}/chat/`;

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
          timestamp: data.timestamp,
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

      // A normal close generally indicates that the server
      // intentionally rejected or closed the connection.
      if (manuallyClosed || event.code === 1000) {
        return;
      }

      scheduleChatReconnect();
    });

    chatSocket.addEventListener("error", (error) => {
      console.error("DEVTRACE chat WebSocket error:", error);
    });
  }

  // RECONNECT WITH INCREASING DELAY

  function scheduleChatReconnect() {
    if (manuallyClosed || reconnectTimer) return;

    reconnectAttempts += 1;

    const delay = Math.min(
      1000 * Math.pow(2, reconnectAttempts - 1),
      10000
    );

    console.log(
      `Chat reconnecting in ${delay / 1000} seconds...`
    );

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectChatSocket();
    }, delay);
  }

  // SEND MESSAGE TO SERVER

  function sendChatMessage(text) {
    if (!chatSocket || chatSocket.readyState !== WebSocket.OPEN) {
      console.warn("Chat connection is not ready.");
      return false;
    }

    chatSocket.send(
      JSON.stringify({
        message: text,
      })
    );

    return true;
  }

  // CHAT TAB HANDLING

  rightTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      switchTab(tab.dataset.tab);
    });
  });

  // CHAT FORM SUBMISSION

  if (chatForm && chatInput) {
    chatForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const text = chatInput.value.trim();

      if (!text) return;

      if (text.length > 2000) {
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

  // INITIALIZE CHAT

  if (chatList && chatForm && chatInput) {
    updateChatSendButton();

    // Connect first, then load history.
    // Message IDs prevent duplicates if a new message arrives
    // while the history request is being processed.
    connectChatSocket();

    loadChatHistory();
  }

  // CLOSE SOCKET WHEN LEAVING PAGE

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