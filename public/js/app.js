const socket = io();

const views = {
    home: document.getElementById("homeView"),
    create: document.getElementById("createRoomView"),
    list: document.getElementById("roomListView"),
    private: document.getElementById("privateRoomView"),
    room: document.getElementById("roomView")
};

const playerNameInput = document.getElementById("playerName");
const saveNameButton = document.getElementById("saveNameButton");
const savedName = document.getElementById("savedName");

const createRoomButton = document.getElementById("createRoomButton");
const joinRoomButton = document.getElementById("joinRoomButton");

const roomNameInput = document.getElementById("roomName");
const roomTypeSelect = document.getElementById("roomType");
const maxPlayersSelect = document.getElementById("maxPlayers");

const confirmCreateRoomButton =
    document.getElementById("confirmCreateRoomButton");

const cancelCreateRoomButton =
    document.getElementById("cancelCreateRoomButton");

const roomList = document.getElementById("roomList");

const refreshRoomsButton =
    document.getElementById("refreshRoomsButton");

const joinPrivateFromListButton =
    document.getElementById("joinPrivateFromListButton");

const backFromRoomListButton =
    document.getElementById("backFromRoomListButton");

const privateRoomCodeInput =
    document.getElementById("privateRoomCode");

const confirmPrivateJoinButton =
    document.getElementById("confirmPrivateJoinButton");

const cancelPrivateJoinButton =
    document.getElementById("cancelPrivateJoinButton");

const currentRoomName =
    document.getElementById("currentRoomName");

const currentRoomType =
    document.getElementById("currentRoomType");

const currentRoomCode =
    document.getElementById("currentRoomCode");

const roomPlayerCount =
    document.getElementById("roomPlayerCount");

const playersList =
    document.getElementById("playersList");

const closeRoomButton =
    document.getElementById("closeRoomButton");

const leaveRoomButton =
    document.getElementById("leaveRoomButton");

const serverStatus =
    document.getElementById("serverStatus");


const PLAYER_NAME_KEY =
    "adivinaCosoSoy_playerName";


let playerName = "";
let currentRoom = null;
let isRegistered = false;


/* =========================================
   UTILIDADES
========================================= */

function showView(view) {
    Object.values(views).forEach((element) => {
        element.classList.add("hidden");
    });

    view.classList.remove("hidden");
}


function getSavedPlayerName() {
    return localStorage.getItem(PLAYER_NAME_KEY) || "";
}


function savePlayerName(name) {
    localStorage.setItem(
        PLAYER_NAME_KEY,
        name
    );
}


function updateHomeButtons() {
    const enabled =
        isRegistered &&
        playerName.trim().length >= 2;

    createRoomButton.disabled = !enabled;
    joinRoomButton.disabled = !enabled;
}


function clearRoomInterface() {
    currentRoom = null;

    currentRoomName.textContent = "Sala";
    currentRoomType.textContent = "";
    currentRoomCode.textContent = "------";
    roomPlayerCount.textContent = "0/6";

    playersList.innerHTML = `
        <p class="status-text">
            Esperando jugadores...
        </p>
    `;

    closeRoomButton.classList.add("hidden");
    leaveRoomButton.classList.add("hidden");
}


/* =========================================
   NOMBRE DEL JUGADOR
========================================= */

const savedPlayerName =
    getSavedPlayerName();

if (savedPlayerName) {
    playerNameInput.value =
        savedPlayerName;

    savedName.textContent =
        `Nombre guardado: ${savedPlayerName}`;
}


saveNameButton.addEventListener("click", () => {

    const name =
        playerNameInput.value.trim();

    if (name.length < 2) {
        alert(
            "El nombre debe tener al menos 2 caracteres."
        );

        return;
    }

    if (name.length > 20) {
        alert(
            "El nombre no puede superar los 20 caracteres."
        );

        return;
    }

    playerName = name;

    savePlayerName(playerName);

    if (socket.connected) {
        socket.emit("registerPlayer", {
            name: playerName
        });
    }

    savedName.textContent =
        `Nombre guardado: ${playerName}`;
});


/* =========================================
   CONEXIÓN
========================================= */

socket.on("connect", () => {

    serverStatus.textContent =
        "Servidor conectado";

    const savedName =
        getSavedPlayerName();

    if (savedName) {

        playerName = savedName;

        socket.emit("registerPlayer", {
            name: playerName
        });
    }
});


socket.on("disconnect", () => {

    isRegistered = false;

    serverStatus.textContent =
        "Servidor desconectado";

    updateHomeButtons();
});


socket.on("playerRegistered", (data) => {

    isRegistered = true;

    playerName = data.name;

    savePlayerName(playerName);

    updateHomeButtons();

    savedName.textContent =
        `Nombre guardado: ${playerName}`;

    serverStatus.textContent =
        "Servidor conectado";
});


/* =========================================
   CREAR SALA
========================================= */

createRoomButton.addEventListener("click", () => {

    if (!isRegistered) {
        alert(
            "Primero debes guardar tu nombre."
        );

        return;
    }

    roomNameInput.value = "";

    roomTypeSelect.value = "public";

    maxPlayersSelect.value = "6";

    showView(views.create);
});


cancelCreateRoomButton.addEventListener(
    "click",
    () => {

        showView(views.home);
    }
);


confirmCreateRoomButton.addEventListener(
    "click",
    () => {

        const name =
            roomNameInput.value.trim();

        const type =
            roomTypeSelect.value;

        const maxPlayers =
            Number(maxPlayersSelect.value);

        if (name.length < 2) {

            alert(
                "El nombre de la sala debe tener al menos 2 caracteres."
            );

            return;
        }

        socket.emit("createRoom", {
            name,
            type,
            maxPlayers
        });
    }
);


/* =========================================
   LISTA DE SALAS
========================================= */

joinRoomButton.addEventListener("click", () => {

    if (!isRegistered) {
        alert(
            "Primero debes guardar tu nombre."
        );

        return;
    }

    socket.emit("requestRoomList");

    showView(views.list);
});


refreshRoomsButton.addEventListener("click", () => {

    socket.emit("requestRoomList");
});


backFromRoomListButton.addEventListener(
    "click",
    () => {

        showView(views.home);
    }
);


joinPrivateFromListButton.addEventListener(
    "click",
    () => {

        privateRoomCodeInput.value = "";

        showView(views.private);
    }
);


/* =========================================
   MOSTRAR SALAS PÚBLICAS
========================================= */

socket.on("roomList", (rooms) => {

    if (!Array.isArray(rooms)) {
        rooms = [];
    }

    if (rooms.length === 0) {

        roomList.innerHTML = `
            <p class="status-text">
                No hay salas públicas disponibles.
            </p>
        `;

        return;
    }

    roomList.innerHTML = "";

    rooms.forEach((room) => {

        const roomElement =
            document.createElement("div");

        roomElement.className =
            "room-list-item";

        const roomInformation =
            document.createElement("div");

        roomInformation.className =
            "room-list-information";

        const title =
            document.createElement("strong");

        title.textContent =
            room.name;

        const players =
            document.createElement("span");

        players.textContent =
            `${room.playerCount}/${room.maxPlayers} jugadores`;

        roomInformation.appendChild(title);
        roomInformation.appendChild(players);


        const joinButton =
            document.createElement("button");

        joinButton.textContent =
            "Unirse";

        joinButton.disabled =
            room.playerCount >= room.maxPlayers;

        joinButton.addEventListener(
            "click",
            () => {

                socket.emit(
                    "joinPublicRoom",
                    {
                        roomId: room.id
                    }
                );
            }
        );


        roomElement.appendChild(
            roomInformation
        );

        roomElement.appendChild(
            joinButton
        );

        roomList.appendChild(
            roomElement
        );
    });
});


/* =========================================
   SALA PRIVADA
========================================= */

cancelPrivateJoinButton.addEventListener(
    "click",
    () => {

        showView(views.list);
    }
);


privateRoomCodeInput.addEventListener(
    "input",
    () => {

        privateRoomCodeInput.value =
            privateRoomCodeInput.value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "")
                .slice(0, 6);
    }
);


confirmPrivateJoinButton.addEventListener(
    "click",
    () => {

        const code =
            privateRoomCodeInput.value.trim();

        if (code.length !== 6) {

            alert(
                "El código debe tener 6 caracteres."
            );

            return;
        }

        socket.emit(
            "joinPrivateRoom",
            {
                code
            }
        );
    }
);


/* =========================================
   ESTADO DE LA SALA
========================================= */

socket.on("roomState", (room) => {

    currentRoom = room;

    renderRoom(room);

    showView(views.room);
});


function renderRoom(room) {

    currentRoomName.textContent =
        room.name;

    currentRoomType.textContent =
        room.type === "public"
            ? "Sala pública"
            : "Sala privada";

    currentRoomCode.textContent =
        room.code;

    roomPlayerCount.textContent =
        `${room.playerCount}/${room.maxPlayers}`;


    const amHost =
        room.hostId === socket.id;


    /* =====================================
       TABLA DE JUGADORES
    ===================================== */

    playersList.innerHTML = "";


    if (
        !Array.isArray(room.players) ||
        room.players.length === 0
    ) {

        playersList.innerHTML = `
            <p class="status-text">
                No hay jugadores.
            </p>
        `;

    } else {

        room.players.forEach((player) => {

            const row =
                document.createElement("div");

            row.className =
                "player-row";


            const playerInformation =
                document.createElement("div");

            playerInformation.className =
                "player-information";


            const playerNameElement =
                document.createElement("strong");

            playerNameElement.textContent =
                player.name;


            if (player.isHost) {

                const hostLabel =
                    document.createElement("span");

                hostLabel.className =
                    "host-label";

                hostLabel.textContent =
                    "ANFITRIÓN";

                playerInformation.appendChild(
                    hostLabel
                );
            }


            playerInformation.insertBefore(
                playerNameElement,
                playerInformation.firstChild
            );


            const currentPoints =
                document.createElement("span");

            currentPoints.textContent =
                player.currentGamePoints ?? 0;


            const totalPoints =
                document.createElement("span");

            totalPoints.textContent =
                player.totalPoints ?? 0;


            row.appendChild(
                playerInformation
            );

            row.appendChild(
                currentPoints
            );

            row.appendChild(
                totalPoints
            );


            playersList.appendChild(row);
        });
    }


    /* =====================================
       BOTONES SEGÚN EL TIPO DE JUGADOR
    ===================================== */

    if (amHost) {

        closeRoomButton.classList.remove(
            "hidden"
        );

        leaveRoomButton.classList.add(
            "hidden"
        );

    } else {

        closeRoomButton.classList.add(
            "hidden"
        );

        leaveRoomButton.classList.remove(
            "hidden"
        );
    }
}


/* =========================================
   SALIR DE SALA
========================================= */

leaveRoomButton.addEventListener(
    "click",
    () => {

        const confirmed =
            confirm(
                "¿Quieres salir de esta sala?"
            );

        if (!confirmed) {
            return;
        }

        socket.emit("leaveRoom");
    }
);


/* =========================================
   CERRAR SALA
========================================= */

closeRoomButton.addEventListener(
    "click",
    () => {

        const confirmed =
            confirm(
                "¿Seguro que quieres cerrar la sala?\n\nTodos los jugadores serán expulsados de ella."
            );

        if (!confirmed) {
            return;
        }

        socket.emit("closeRoom");
    }
);


/* =========================================
   SALA CERRADA
========================================= */

socket.on("roomClosed", () => {

    clearRoomInterface();

    showView(views.home);
});


/* =========================================
   JUGADOR SALIÓ
========================================= */

socket.on("leftRoom", () => {

    clearRoomInterface();

    showView(views.home);
});


/* =========================================
   ERRORES DEL SERVIDOR
========================================= */

socket.on("serverError", (message) => {

    alert(message);
});


/* =========================================
   INICIALIZACIÓN
========================================= */

updateHomeButtons();

showView(views.home);
