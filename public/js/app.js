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

// --------------------------------------------------
// NOMBRE DEL JUGADOR
// --------------------------------------------------

const savedName = localStorage.getItem("adivinaCosoSoy_playerName");

if (savedName) {
    playerNameInput.value = savedName;

    nameStatus.textContent = `Nombre guardado: ${savedName}`;
}

// --------------------------------------------------
// GUARDAR NOMBRE
// --------------------------------------------------

saveNameButton.addEventListener("click", () => {

    const name = playerNameInput.value.trim();

    if (!name) {
        nameStatus.textContent = "Escribe un nombre.";
        return;
    }

    if (name.length < 2) {
        nameStatus.textContent = "El nombre debe tener al menos 2 caracteres.";
        return;
    }

    localStorage.setItem(
        "adivinaCosoSoy_playerName",
        name
    );

    nameStatus.textContent = `Nombre guardado: ${name}`;
});

// --------------------------------------------------
// SOCKET.IO
// --------------------------------------------------

socket.on("connect", () => {

    serverStatus.textContent = "Servidor conectado.";

    serverStatus.style.color = "#72d572";
});

socket.on("disconnect", () => {

    serverStatus.textContent = "Servidor desconectado.";

    serverStatus.style.color = "#ff6b6b";
});

// --------------------------------------------------
// BOTONES TEMPORALES
// --------------------------------------------------

createRoomButton.addEventListener("click", () => {

    const name = playerNameInput.value.trim();

    if (!name) {
        nameStatus.textContent = "Primero guarda tu nombre.";
        return;
    }

    alert("El sistema de creación de salas se añadirá en la siguiente fase.");
});

joinRoomButton.addEventListener("click", () => {

    const name = playerNameInput.value.trim();

    if (!name) {
        nameStatus.textContent = "Primero guarda tu nombre.";
        return;
    }

    alert("El sistema para unirse a salas se añadirá en la siguiente fase.");
});
