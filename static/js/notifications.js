
document.addEventListener("DOMContentLoaded", function () {


    // GET NAVBAR INVITATION LINK

    const invitationLink = document.querySelector(".nav-invite");

    if (!invitationLink) {
        return;
    }



    // UPDATE NOTIFICATION DOT


    function updateNotificationDot(count) {

        let notificationDot =
            invitationLink.querySelector(".nav-dot");

        if (count > 0) {

            if (!notificationDot) {

                notificationDot = document.createElement("span");

                notificationDot.className = "nav-dot";

                invitationLink.appendChild(notificationDot);
            }

            notificationDot.style.display = "inline-block";

            notificationDot.setAttribute(
                "aria-label",
                `${count} pending invitations`
            );

        } else {

            if (notificationDot) {
                notificationDot.remove();
            }
        }
    }



    // CREATE TOAST CONTAINER


    const toastContainer = document.createElement("div");

    toastContainer.id = "notification-toast-container";

    document.body.appendChild(toastContainer);



    // DISPLAY LIVE NOTIFICATION TOAST


    function showToast(message) {

        if (!message) {
            return;
        }

        const toast = document.createElement("div");

        toast.className = "live-toast";

        const heading = document.createElement("strong");

        heading.textContent = "New Invitation";

        const content = document.createElement("span");

        content.textContent = message;

        toast.appendChild(heading);
        toast.appendChild(content);

        toastContainer.appendChild(toast);

        // Trigger CSS animation.
        requestAnimationFrame(function () {
            toast.classList.add("show");
        });

        // Remove toast after 5 seconds.
        setTimeout(function () {

            toast.classList.remove("show");

            setTimeout(function () {
                toast.remove();
            }, 300);

        }, 5000);
    }



    // WEBSOCKET CONNECTION


    let socket = null;

    let reconnectTimer = null;

    let reconnectAttempts = 0;

    function connect() {

        // Prevent duplicate connections.
        if (
            socket &&
            (
                socket.readyState === WebSocket.OPEN ||
                socket.readyState === WebSocket.CONNECTING
            )
        ) {
            return;
        }

        const protocol =
            window.location.protocol === "https:"
                ? "wss:"
                : "ws:";

        const socketURL =
            `${protocol}//${window.location.host}/ws/notifications/`;

        socket = new WebSocket(socketURL);


        // CONNECTION OPENED

        socket.onopen = function () {

            console.log("Notification WebSocket connected.");

            reconnectAttempts = 0;
        };



        // RECEIVE NOTIFICATION


        socket.onmessage = function (event) {

            try {

                const data = JSON.parse(event.data);

                console.log("Notification received:", data);


                // Initial invitation count or updated count.
                if (
                    data.type === "invitation.count" ||
                    data.type === "invitation.update"
                ) {

                    updateNotificationDot(
                        Number(data.count) || 0
                    );
                }


                // Display toast for new invitations.
                if (
                    data.type === "invitation.update" &&
                    data.message
                ) {

                    showToast(data.message);
                }

            } catch (error) {

                console.error(
                    "Invalid notification data:",
                    error
                );
            }
        };



        // CONNECTION ERROR


        socket.onerror = function (error) {

            console.error(
                "Notification WebSocket error:",
                error
            );

            socket.close();
        };



        // CONNECTION CLOSED

        socket.onclose = function () {

            console.log(
                "Notification WebSocket disconnected."
            );

            // Exponential backoff, maximum 30 seconds.
            reconnectAttempts++;

            const delay = Math.min(
                1000 * Math.pow(2, reconnectAttempts - 1),
                30000
            );

            clearTimeout(reconnectTimer);

            reconnectTimer = setTimeout(
                connect,
                delay
            );
        };

    }


    // START NOTIFICATION SYSTEM

    connect();



    // CLEANUP WHEN PAGE IS CLOSED

    window.addEventListener("pagehide", function () {

        clearTimeout(reconnectTimer);

        if (socket) {
            socket.close();
        }

    });

});
