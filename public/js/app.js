const socket = io();

const playerNameInput =
    document.getElementById("playerName");

const saveNameButton =
    document.getElementById("saveNameButton");

const nameStatus =
    document.getElementById("nameStatus");

const createRoomButton =
    document.getElementById("createRoomButton");

const joinRoomButton =
    document.getElementById("joinRoomButton");

const serverStatus =
    document.getElementById("serverStatus");

const STORAGE_KEY =
    "adivinaCosoSoy_playerName";


/*
 * Cargar nombre guardado
 */

const savedName =
    localStorage.getItem(STORAGE_KEY);

if (savedName) {
    playerNameInput.value = savedName;
}


/*
 * Guardar nombre
 */

saveNameButton.addEventListener(
    "click",
    savePlayerName
);


playerNameInput.addEventListener(
    "keydown",
    (event) => {

        if (event.key === "Enter") {
            savePlayerName();
        }

    }
);


function savePlayerName() {

    const name =
        playerNameInput.value.trim();

    if (!name) {

        nameStatus.textContent =
            "Escribe un nombre.";

        nameStatus.style.color =
            "#ff4d4d";

        return;
    }

    if (name.length < 2) {

        nameStatus.textContent =
            "El nombre debe tener al menos 2 caracteres.";

        nameStatus.style.color =
            "#ff4d4d";

        return;
    }

    if (name.length > 20) {

        nameStatus.textContent =
            "El nombre no puede superar los 20 caracteres.";

        nameStatus.style.color =
            "#ff4d4d";

        return;
    }

    localStorage.setItem(
        STORAGE_KEY,
        name
    );

    nameStatus.textContent =
        "Nombre guardado.";

    nameStatus.style.color =
        "#4caf50";

    registerPlayer();
}


/*
 * Registrar jugador en el servidor
 */

function registerPlayer() {

    const name =
        localStorage.getItem(STORAGE_KEY);

    if (!name) {
        return;
    }

    socket.emit(
        "registerPlayer",
        name
    );
}


/*
 * Conexión con el servidor
 */

socket.on(
    "connect",
    () => {

        serverStatus.textContent =
            "Servidor conectado";

        serverStatus.style.color =
            "#4caf50";

        registerPlayer();
    }
);


socket.on(
    "disconnect",
    () => {

        serverStatus.textContent =
            "Servidor desconectado";

        serverStatus.style.color =
            "#ff4d4d";
    }
);


/*
 * Crear sala
 */

createRoomButton.addEventListener(
    "click",
    () => {

        alert(
            "El sistema de salas se implementará en el siguiente paso."
        );
    }
);


/*
 * Unirse a sala
 */

joinRoomButton.addEventListener(
    "click",
    () => {

        alert(
            "El sistema de salas se implementará en el siguiente paso."
        );
    }
);
