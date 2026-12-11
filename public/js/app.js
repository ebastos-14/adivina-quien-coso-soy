const socket = io();

// --------------------------------------------------
// ELEMENTOS
// --------------------------------------------------

const playerNameInput = document.getElementById("playerName");
const saveNameButton = document.getElementById("saveNameButton");
const nameStatus = document.getElementById("nameStatus");

const createRoomButton = document.getElementById("createRoomButton");
const joinRoomButton = document.getElementById("joinRoomButton");

const serverStatus = document.getElementById("serverStatus");

const connectedPlayersContainer =
    document.getElementById("connectedPlayersContainer");

const connectedPlayersList =
    document.getElementById("connectedPlayersList");

// --------------------------------------------------
// NOMBRE GUARDADO
// --------------------------------------------------

const savedName = localStorage.getItem(
    "adivinaCosoSoy_playerName"
);

if (savedName) {

    playerNameInput.value = savedName;

    nameStatus.textContent =
        `Nombre guardado: ${savedName}`;
}

// --------------------------------------------------
// GUARDAR NOMBRE
// --------------------------------------------------

saveNameButton.addEventListener("click", () => {

    const name = playerNameInput.value.trim();

    if (!name) {

        nameStatus.textContent =
            "Escribe un nombre.";

        return;
    }

    if (name.length < 2) {

        nameStatus.textContent =
            "El nombre debe tener al menos 2 caracteres.";

        return;
    }

    localStorage.setItem(
        "adivinaCosoSoy_playerName",
        name
    );

    nameStatus.textContent =
        `Nombre guardado: ${name}`;

    registerPlayer();
});

// --------------------------------------------------
// REGISTRAR JUGADOR EN EL SERVIDOR
// --------------------------------------------------

function registerPlayer() {

    const name = playerNameInput.value.trim();

    if (!name) {
        return;
    }

    if (!socket.connected) {

        nameStatus.textContent =
            "Esperando conexión con el servidor.";

        return;
    }

    socket.emit(
        "registerPlayer",
        name
    );
}

// --------------------------------------------------
// CONEXIÓN
// --------------------------------------------------

socket.on("connect", () => {

    serverStatus.textContent =
        "Servidor conectado.";

    serverStatus.classList.add("online");

    serverStatus.classList.remove("offline");

    const savedPlayerName =
        localStorage.getItem(
            "adivinaCosoSoy_playerName"
        );

    if (savedPlayerName) {

        socket.emit(
            "registerPlayer",
            savedPlayerName
        );
    }
});

// --------------------------------------------------
// DESCONEXIÓN
// --------------------------------------------------

socket.on("disconnect", () => {

    serverStatus.textContent =
        "Servidor desconectado.";

    serverStatus.classList.remove("online");

    serverStatus.classList.add("offline");
});

// --------------------------------------------------
// ACTUALIZACIÓN DE JUGADORES
// --------------------------------------------------

socket.on("playersUpdated", (players) => {

    connectedPlayersContainer.classList.remove(
        "hidden"
    );

    connectedPlayersList.innerHTML = "";

    players.forEach((player) => {

        const playerElement =
            document.createElement("div");

        playerElement.className =
            "connected-player";

        playerElement.textContent =
            player.name;

        if (player.socketId === socket.id) {

            playerElement.classList.add(
                "current-player"
            );
        }

        connectedPlayersList.appendChild(
            playerElement
        );
    });

    if (players.length === 1) {

        connectedPlayersContainer.querySelector(
            ".players-count"
        ).textContent =
            "1 jugador conectado";

    } else {

        connectedPlayersContainer.querySelector(
            ".players-count"
        ).textContent =
            `${players.length} jugadores conectados`;
    }
});

// --------------------------------------------------
// BOTÓN CREAR SALA
// --------------------------------------------------

createRoomButton.addEventListener("click", () => {

    const name = playerNameInput.value.trim();

    if (!name) {

        nameStatus.textContent =
            "Primero guarda tu nombre.";

        return;
    }

    alert(
        "La creación de salas será implementada en la siguiente etapa."
    );
});

// --------------------------------------------------
// BOTÓN UNIRSE
// --------------------------------------------------

joinRoomButton.addEventListener("click", () => {

    const name = playerNameInput.value.trim();

    if (!name) {

        nameStatus.textContent =
            "Primero guarda tu nombre.";

        return;
    }

    alert(
        "El sistema para unirse a salas será implementado en la siguiente etapa."
    );
});
