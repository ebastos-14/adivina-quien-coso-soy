const socket = io({
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000
});


// ======================================================
// ESTADO LOCAL
// ======================================================

let playerName = localStorage.getItem("cosoPlayerName") || "";
let playerId = localStorage.getItem("cosoPlayerId") || "";

let currentRoom = null;
let categories = [];


// ======================================================
// ELEMENTOS
// ======================================================

const homeView = document.getElementById("homeView");
const createView = document.getElementById("createView");
const joinView = document.getElementById("joinView");
const lobbyView = document.getElementById("lobbyView");
const gameView = document.getElementById("gameView");

const playerNameInput = document.getElementById("playerName");
const saveNameButton = document.getElementById("saveName");

const createRoomButton = document.getElementById("createRoomButton");
const joinRoomButton = document.getElementById("joinRoomButton");

const roomNameInput = document.getElementById("roomName");
const roomTypeSelect = document.getElementById("roomType");
const maxPlayersSelect = document.getElementById("maxPlayers");

const confirmCreateRoomButton =
    document.getElementById("confirmCreateRoom");

const privateRoomCodeInput =
    document.getElementById("privateRoomCode");

const confirmJoinRoomButton =
    document.getElementById("confirmJoinRoom");

const backHomeButtons =
    document.querySelectorAll("[data-back-home]");

const roomTitle =
    document.getElementById("roomTitle");

const roomCode =
    document.getElementById("roomCode");

const roomTypeLabel =
    document.getElementById("roomTypeLabel");

const roomPlayersList =
    document.getElementById("roomPlayersList");

const roomPlayersCount =
    document.getElementById("roomPlayersCount");

const roomMaxPlayers =
    document.getElementById("roomMaxPlayers");

const queueSection =
    document.getElementById("queueSection");

const queueList =
    document.getElementById("queueList");

const categorySelect =
    document.getElementById("categorySelect");

const categoryInfo =
    document.getElementById("categoryInfo");

const startGameButton =
    document.getElementById("startGameButton");

const leaveRoomButton =
    document.getElementById("leaveRoomButton");

const closeRoomButton =
    document.getElementById("closeRoomButton");

const connectionStatus =
    document.getElementById("connectionStatus");

const gameRound =
    document.getElementById("gameRound");

const gameTurnPlayer =
    document.getElementById("gameTurnPlayer");

const gamePlayersList =
    document.getElementById("gamePlayersList");

const backToHomeFromGame =
    document.getElementById("backToHomeFromGame");


// ======================================================
// INICIO
// ======================================================

document.addEventListener("DOMContentLoaded", () => {

    if (playerNameInput) {
        playerNameInput.value = playerName;
    }

    showView("homeView");

    if (playerName) {
        registerPlayer();
    }
});


// ======================================================
// NAVEGACIÓN
// ======================================================

function showView(viewId) {

    const views = [
        homeView,
        createView,
        joinView,
        lobbyView,
        gameView
    ];

    views.forEach(view => {
        if (!view) return;

        view.classList.remove("active");
        view.style.display = "none";
    });

    const target = document.getElementById(viewId);

    if (!target) return;

    target.classList.add("active");
    target.style.display = "block";
}


// ======================================================
// GUARDAR NOMBRE
// ======================================================

if (saveNameButton) {

    saveNameButton.addEventListener("click", () => {

        const name = playerNameInput.value.trim();

        if (!name) {
            alert("Escribe un nombre.");
            return;
        }

        playerName = name;

        localStorage.setItem(
            "cosoPlayerName",
            playerName
        );

        registerPlayer();

        alert("Nombre guardado.");
    });
}


// ======================================================
// REGISTRAR JUGADOR
// ======================================================

function registerPlayer() {

    if (!playerName) return;

    socket.emit("registerPlayer", {
        name: playerName,
        playerId
    });
}


// ======================================================
// CONEXIÓN
// ======================================================

socket.on("connect", () => {

    setConnectionStatus(
        "Conectado"
    );

    if (playerName) {
        registerPlayer();
    }
});

socket.on("disconnect", () => {

    setConnectionStatus(
        "Conexión perdida. Intentando reconectar..."
    );
});

function setConnectionStatus(message) {

    if (!connectionStatus) return;

    connectionStatus.textContent = message;
}


// ======================================================
// REGISTRO CONFIRMADO
// ======================================================

socket.on("playerRegistered", data => {

    if (data.playerId) {

        playerId = data.playerId;

        localStorage.setItem(
            "cosoPlayerId",
            playerId
        );
    }

    if (data.name) {
        playerName = data.name;

        localStorage.setItem(
            "cosoPlayerName",
            playerName
        );
    }
});


// ======================================================
// BOTONES PRINCIPALES
// ======================================================

if (createRoomButton) {

    createRoomButton.addEventListener("click", () => {

        if (!playerName) {
            alert("Primero guarda tu nombre.");
            return;
        }

        showView("createView");
    });
}


if (joinRoomButton) {

    joinRoomButton.addEventListener("click", () => {

        if (!playerName) {
            alert("Primero guarda tu nombre.");
            return;
        }

        showView("joinView");
    });
}


backHomeButtons.forEach(button => {

    button.addEventListener("click", () => {
        showView("homeView");
    });

});


// ======================================================
// CREAR SALA
// ======================================================

if (confirmCreateRoomButton) {

    confirmCreateRoomButton.addEventListener("click", () => {

        const name =
            roomNameInput.value.trim() || "Sala";

        const type =
            roomTypeSelect.value === "private"
                ? "private"
                : "public";

        const maxPlayers =
            Number(maxPlayersSelect.value) || 6;

        socket.emit("createRoom", {
            name,
            type,
            maxPlayers
        });
    });
}


socket.on("roomCreated", data => {

    if (!data.room) return;

    currentRoom = data.room;

    renderRoom(currentRoom);

    requestCategories();

    showView("lobbyView");
});


// ======================================================
// UNIRSE A SALA PRIVADA
// ======================================================

if (confirmJoinRoomButton) {

    confirmJoinRoomButton.addEventListener("click", () => {

        const code =
            privateRoomCodeInput.value.trim();

        if (!code) {
            alert("Introduce el código de la sala.");
            return;
        }

        socket.emit("joinPrivateRoom", {
            code
        });
    });
}


// ======================================================
// SOLICITUD DE UNIÓN
// ======================================================

socket.on("joinRequestSent", data => {

    alert(
        "Solicitud enviada. Espera a que el anfitrión te acepte."
    );
});


// ======================================================
// ESTADO DE SALA
// ======================================================

socket.on("roomState", room => {

    currentRoom = room;

    if (!room) return;

    const isInRoom =
        room.players.some(
            player => player.id === playerId
        );

    const isInQueue =
        room.queue.some(
            player => player.id === playerId
        );

    if (isInQueue && !isInRoom) {

        renderRoom(room);

        showView("lobbyView");

        return;
    }

    if (!isInRoom) {
        return;
    }

    renderRoom(room);

    if (room.state === "playing") {

        renderGame(room);

        showView("gameView");

    } else {

        showView("lobbyView");
    }
});


// ======================================================
// RENDER SALA
// ======================================================

function renderRoom(room) {

    if (!room) return;

    if (roomTitle) {
        roomTitle.textContent =
            room.name;
    }

    if (roomCode) {
        roomCode.textContent =
            room.code;
    }

    if (roomTypeLabel) {

        roomTypeLabel.textContent =
            room.type === "private"
                ? "Privada"
                : "Pública";
    }

    if (roomPlayersCount) {

        roomPlayersCount.textContent =
            room.players.length;
    }

    if (roomMaxPlayers) {

        roomMaxPlayers.textContent =
            room.maxPlayers;
    }

    renderPlayers(room);

    renderQueue(room);

    renderCategory(room);

    renderHostControls(room);
}


// ======================================================
// JUGADORES
// ======================================================

function renderPlayers(room) {

    if (!roomPlayersList) return;

    roomPlayersList.innerHTML = "";

    room.players.forEach(player => {

        const item =
            document.createElement("div");

        item.className = "player-item";

        const status =
            player.connected
                ? ""
                : " <span class='disconnected'>Desconectado</span>";

        const host =
            player.isHost
                ? " 👑"
                : "";

        item.innerHTML = `
            <span>
                ${escapeHtml(player.name)}
                ${host}
                ${status}
            </span>
            <span>
                ${player.currentGamePoints || 0}
                / ${player.totalPoints || 0}
            </span>
        `;

        if (
            currentRoom &&
            currentRoom.hostId === playerId &&
            player.id !== playerId
        ) {

            const kickButton =
                document.createElement("button");

            kickButton.textContent =
                "Expulsar";

            kickButton.addEventListener(
                "click",
                () => {

                    if (
                        confirm(
                            `¿Expulsar a ${player.name}?`
                        )
                    ) {

                        socket.emit(
                            "kickPlayer",
                            {
                                playerId: player.id
                            }
                        );
                    }
                }
            );

            item.appendChild(kickButton);
        }

        roomPlayersList.appendChild(item);
    });
}


// ======================================================
// COLA
// ======================================================

function renderQueue(room) {

    if (!queueSection || !queueList) return;

    const isHost =
        room.hostId === playerId;

    if (!isHost || room.queue.length === 0) {

        queueSection.style.display =
            isHost
                ? "block"
                : "none";

        queueList.innerHTML =
            isHost
                ? "<p>No hay solicitudes pendientes.</p>"
                : "";

        return;
    }

    queueSection.style.display =
        "block";

    queueList.innerHTML = "";

    room.queue.forEach(player => {

        const item =
            document.createElement("div");

        item.className =
            "queue-item";

        item.innerHTML = `
            <span>
                ${escapeHtml(player.name)}
            </span>
        `;

        const acceptButton =
            document.createElement("button");

        acceptButton.textContent =
            "Aceptar";

        acceptButton.addEventListener(
            "click",
            () => {

                socket.emit(
                    "acceptJoinRequest",
                    {
                        playerId: player.id
                    }
                );
            }
        );

        const rejectButton =
            document.createElement("button");

        rejectButton.textContent =
            "Rechazar";

        rejectButton.addEventListener(
            "click",
            () => {

                socket.emit(
                    "rejectJoinRequest",
                    {
                        playerId: player.id
                    }
                );
            }
        );

        item.appendChild(acceptButton);
        item.appendChild(rejectButton);

        queueList.appendChild(item);
    });
}


// ======================================================
// CATEGORÍAS
// ======================================================

function requestCategories() {

    socket.emit("requestCategories");
}

socket.on("categoriesList", data => {

    categories = Array.isArray(data)
        ? data
        : [];

    renderCategoryOptions();

    if (currentRoom) {
        renderCategory(currentRoom);
    }
});


function renderCategoryOptions() {

    if (!categorySelect) return;

    categorySelect.innerHTML = "";

    const emptyOption =
        document.createElement("option");

    emptyOption.value = "";
    emptyOption.textContent =
        "Seleccionar categoría";

    categorySelect.appendChild(
        emptyOption
    );

    categories.forEach(category => {

        const option =
            document.createElement("option");

        option.value =
            category.id;

        option.textContent =
            `${category.name} (${category.characterCount}/15)`;

        categorySelect.appendChild(option);
    });
}


function renderCategory(room) {

    if (!categorySelect) return;

    const isHost =
        room.hostId === playerId;

    categorySelect.disabled =
        !isHost ||
        room.state !== "lobby";

    if (room.category) {

        categorySelect.value =
            room.category.id;

        if (categoryInfo) {

            categoryInfo.textContent =
                `${room.category.name} · ` +
                `${room.category.characterCount} personajes`;
        }

    } else {

        categorySelect.value = "";

        if (categoryInfo) {

            categoryInfo.textContent =
                "No se ha seleccionado ninguna categoría.";
        }
    }
}


// ======================================================
// CAMBIAR CATEGORÍA
// ======================================================

if (categorySelect) {

    categorySelect.addEventListener(
        "change",
        () => {

            if (!currentRoom) return;

            if (
                currentRoom.hostId !== playerId
            ) {
                return;
            }

            const categoryId =
                categorySelect.value;

            if (!categoryId) {
                return;
            }

            socket.emit(
                "selectCategory",
                {
                    categoryId
                }
            );
        }
    );
}


// ======================================================
// CONTROLES DEL ANFITRIÓN
// ======================================================

function renderHostControls(room) {

    const isHost =
        room.hostId === playerId;

    if (startGameButton) {

        startGameButton.style.display =
            isHost
                ? "inline-block"
                : "none";

        startGameButton.disabled =
            !isHost ||
            room.state !== "lobby" ||
            room.players.length < 2 ||
            !room.category;
    }

    if (closeRoomButton) {

        closeRoomButton.style.display =
            isHost
                ? "inline-block"
                : "none";
    }

    if (leaveRoomButton) {

        leaveRoomButton.style.display =
            isHost
                ? "none"
                : "inline-block";
    }
}


// ======================================================
// INICIAR PARTIDA
// ======================================================

if (startGameButton) {

    startGameButton.addEventListener(
        "click",
        () => {

            if (!currentRoom) return;

            if (!currentRoom.category) {

                alert(
                    "Selecciona una categoría primero."
                );

                return;
            }

            if (
                currentRoom.players.length < 2
            ) {

                alert(
                    "Se necesitan al menos 2 jugadores."
                );

                return;
            }

            socket.emit("startGame");
        }
    );
}


// ======================================================
// PARTIDA INICIADA
// ======================================================

socket.on("gameStarted", data => {

    if (currentRoom) {
        renderGame(currentRoom);
    }

    showView("gameView");
});


// ======================================================
// RENDER PARTIDA PROVISIONAL
// ======================================================

function renderGame(room) {

    if (!room) return;

    if (gameRound) {

        gameRound.textContent =
            room.game
                ? room.game.round
                : 1;
    }

    if (gameTurnPlayer) {

        const turnPlayer =
            room.players.find(
                player =>
                    player.id ===
                    room.game?.turnPlayerId
            );

        gameTurnPlayer.textContent =
            turnPlayer
                ? turnPlayer.name
                : "—";
    }

    if (gamePlayersList) {

        gamePlayersList.innerHTML = "";

        room.players.forEach(player => {

            const item =
                document.createElement("div");

            item.className =
                "game-player";

            item.innerHTML = `
                <strong>
                    ${escapeHtml(player.name)}
                </strong>
                <span>
                    ${player.currentGamePoints || 0} pts
                </span>
            `;

            gamePlayersList.appendChild(item);
        });
    }
}


// ======================================================
// SALIR DE SALA
// ======================================================

if (leaveRoomButton) {

    leaveRoomButton.addEventListener(
        "click",
        () => {

            if (
                confirm(
                    "¿Quieres salir de la sala?"
                )
            ) {

                socket.emit("leaveRoom");
            }
        }
    );
}


socket.on("leftRoom", () => {

    currentRoom = null;

    showView("homeView");
});


socket.on("kickedFromRoom", () => {

    currentRoom = null;

    alert(
        "Has sido expulsado de la sala."
    );

    showView("homeView");
});


socket.on("roomClosed", () => {

    currentRoom = null;

    alert(
        "La sala ha sido cerrada."
    );

    showView("homeView");
});


// ======================================================
// CERRAR SALA
// ======================================================

if (closeRoomButton) {

    closeRoomButton.addEventListener(
        "click",
        () => {

            if (
                confirm(
                    "¿Seguro que quieres cerrar la sala?"
                )
            ) {

                socket.emit("closeRoom");
            }
        }
    );
}


// ======================================================
// ERRORES
// ======================================================

socket.on("serverError", data => {

    alert(
        data?.message ||
        "Ha ocurrido un error."
    );
});


// ======================================================
// SESIÓN REEMPLAZADA
// ======================================================

socket.on("sessionReplaced", () => {

    setConnectionStatus(
        "Esta sesión fue abierta en otro lugar."
    );
});


// ======================================================
// SEGURIDAD HTML
// ======================================================

function escapeHtml(value) {

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
