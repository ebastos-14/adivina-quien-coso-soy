const socket = io();

let playerName = localStorage.getItem("cosoPlayerName") || "";
let currentRoom = null;
let currentView = "home";

const views = {
  home: document.getElementById("homeView"),
  create: document.getElementById("createView"),
  roomList: document.getElementById("roomListView"),
  privateJoin: document.getElementById("privateJoinView"),
  room: document.getElementById("roomView"),
  game: document.getElementById("gameView")
};


/* ==========================================================
   ELEMENTOS
========================================================== */

const playerNameInput = document.getElementById("playerName");
const savedNameText = document.getElementById("savedName");

const saveNameButton = document.getElementById("saveNameButton");

const createRoomButton = document.getElementById("createRoomButton");
const joinRoomButton = document.getElementById("joinRoomButton");

const backFromCreateButton =
  document.getElementById("backFromCreateButton");

const confirmCreateButton =
  document.getElementById("confirmCreateButton");

const roomNameInput =
  document.getElementById("roomName");

const roomTypeSelect =
  document.getElementById("roomType");

const maxPlayersSelect =
  document.getElementById("maxPlayers");

const backFromListButton =
  document.getElementById("backFromListButton");

const privateRoomCodeInput =
  document.getElementById("privateRoomCode");

const backFromPrivateButton =
  document.getElementById("backFromPrivateButton");

const confirmPrivateJoinButton =
  document.getElementById("confirmPrivateJoinButton");

const roomTitle =
  document.getElementById("roomTitle");

const roomStatus =
  document.getElementById("roomStatus");

const roomCode =
  document.getElementById("roomCode");

const playerCount =
  document.getElementById("playerCount");

const roomStateLabel =
  document.getElementById("roomStateLabel");

const queueSection =
  document.getElementById("queueSection");

const queueCount =
  document.getElementById("queueCount");

const queueList =
  document.getElementById("queueList");

const playersTableBody =
  document.getElementById("playersTableBody");

const hostControls =
  document.getElementById("hostControls");

const guestControls =
  document.getElementById("guestControls");

const startGameButton =
  document.getElementById("startGameButton");

const closeRoomButton =
  document.getElementById("closeRoomButton");

const leaveRoomButton =
  document.getElementById("leaveRoomButton");

const roomList =
  document.getElementById("roomList");

const gameRound =
  document.getElementById("gameRound");

const gameTurnPlayer =
  document.getElementById("gameTurnPlayer");

const gamePlayersList =
  document.getElementById("gamePlayersList");

const toast =
  document.getElementById("toast");


/* ==========================================================
   UTILIDADES
========================================================== */

function showView(viewName) {

  Object.values(views).forEach(view => {
    view.classList.remove("active");
  });

  const target = views[viewName];

  if (!target) {
    return;
  }

  target.classList.add("active");

  currentView = viewName;
}


function showToast(message) {

  toast.textContent = message;

  toast.classList.add("visible");

  clearTimeout(showToast.timeout);

  showToast.timeout = setTimeout(() => {
    toast.classList.remove("visible");
  }, 2500);
}


function escapeHtml(text) {

  const div = document.createElement("div");

  div.textContent = text;

  return div.innerHTML;
}


function ensureRegistered() {

  if (!playerName) {
    showToast("Primero guarda tu nombre.");
    return false;
  }

  socket.emit("registerPlayer", {
    name: playerName
  });

  return true;
}


/* ==========================================================
   NOMBRE
========================================================== */

function updateSavedName() {

  playerNameInput.value = playerName;

  if (playerName) {

    savedNameText.textContent =
      `Nombre guardado: ${playerName}`;

  } else {

    savedNameText.textContent =
      "No hay nombre guardado.";

  }
}


saveNameButton.addEventListener("click", () => {

  const name = playerNameInput.value.trim();

  if (!name) {

    showToast("Escribe un nombre.");

    return;
  }

  if (name.length > 20) {

    showToast("El nombre no puede superar 20 caracteres.");

    return;
  }

  playerName = name;

  localStorage.setItem(
    "cosoPlayerName",
    playerName
  );

  updateSavedName();

  socket.emit("registerPlayer", {
    name: playerName
  });

  showToast("Nombre guardado.");

});


/* ==========================================================
   INICIO
========================================================== */

createRoomButton.addEventListener("click", () => {

  if (!ensureRegistered()) {
    return;
  }

  showView("create");

});


joinRoomButton.addEventListener("click", () => {

  if (!ensureRegistered()) {
    return;
  }

  showView("roomList");

  socket.emit("requestRoomList");

});


/* ==========================================================
   CREAR SALA
========================================================== */

backFromCreateButton.addEventListener("click", () => {

  showView("home");

});


confirmCreateButton.addEventListener("click", () => {

  if (!playerName) {

    showToast("Primero guarda tu nombre.");

    return;
  }

  const name =
    roomNameInput.value.trim();

  if (!name) {

    showToast("Escribe un nombre para la sala.");

    return;
  }

  const type =
    roomTypeSelect.value;

  const maxPlayers =
    Number(maxPlayersSelect.value);

  socket.emit("createRoom", {
    name,
    type,
    maxPlayers
  });

});


/* ==========================================================
   LISTA DE SALAS
========================================================== */

backFromListButton.addEventListener("click", () => {

  showView("home");

});


function renderRoomList(rooms) {

  roomList.innerHTML = "";

  if (!rooms.length) {

    roomList.innerHTML = `
      <p class="empty-message">
        No hay salas disponibles.
      </p>
    `;

    return;
  }

  rooms.forEach(room => {

    const item =
      document.createElement("div");

    item.className = "room-list-item";

    const isFull =
      room.playerCount >= room.maxPlayers;

    const isPlaying =
      room.state !== "lobby";

    item.innerHTML = `
      <div class="room-list-info">

        <strong>
          ${escapeHtml(room.name)}
        </strong>

        <span>
          ${room.playerCount}/${room.maxPlayers} jugadores
        </span>

        <span>
          ${room.type === "private"
            ? "Privada"
            : "Pública"}
        </span>

        ${
          room.queueCount > 0
            ? `<span>${room.queueCount} esperando</span>`
            : ""
        }

      </div>

      <button
        class="primary-button room-join-button"
        data-room-id="${room.id}"
        ${isFull || isPlaying ? "disabled" : ""}
      >
        ${
          isPlaying
            ? "En partida"
            : isFull
              ? "Llena"
              : "Solicitar entrada"
        }
      </button>
    `;

    roomList.appendChild(item);

  });

  roomList
    .querySelectorAll(".room-join-button")
    .forEach(button => {

      button.addEventListener("click", () => {

        const roomId =
          button.dataset.roomId;

        socket.emit("joinPublicRoom", {
          roomId
        });

      });

    });

}


/* ==========================================================
   UNIRSE A PRIVADA
========================================================== */

backFromPrivateButton.addEventListener("click", () => {

  showView("roomList");

});


confirmPrivateJoinButton.addEventListener("click", () => {

  const code =
    privateRoomCodeInput.value.trim().toUpperCase();

  if (!code) {

    showToast("Escribe el código de la sala.");

    return;
  }

  socket.emit("joinPrivateRoom", {
    code
  });

});


/* ==========================================================
   ROOM STATE
========================================================== */

socket.on("roomState", room => {

  currentRoom = room;

  /*
   * Si ya comenzó la partida, mostramos
   * directamente la vista de juego.
   */
  if (
    room.state === "playing" &&
    room.players.some(player => player.id === socket.id)
  ) {

    renderGame(room);

    showView("game");

    return;
  }

  /*
   * Solo mostramos la sala si realmente
   * pertenecemos a ella.
   */
  if (
    room.players.some(player => player.id === socket.id)
  ) {

    renderRoom(room);

    showView("room");

  }

});


function renderRoom(room) {

  roomTitle.textContent =
    room.name;

  roomCode.textContent =
    room.code;

  playerCount.textContent =
    `${room.playerCount}/${room.maxPlayers}`;

  const stateText =
    room.state === "playing"
      ? "Partida"
      : "Lobby";

  roomStatus.textContent =
    stateText;

  roomStateLabel.textContent =
    stateText;


  /*
   * Cola:
   * solamente la mostramos al anfitrión.
   */

  const isHost =
    room.hostId === socket.id;

  if (isHost) {

    queueSection.classList.remove("hidden");

    renderQueue(room.queue);

  } else {

    queueSection.classList.add("hidden");

  }


  /*
   * Tabla de jugadores.
   */

  renderPlayers(room.players, isHost);


  /*
   * Controles del host.
   */

  if (isHost && room.state === "lobby") {

    hostControls.classList.remove("hidden");

    guestControls.classList.add("hidden");

    /*
     * Se puede iniciar únicamente con
     * el mínimo de jugadores.
     */

    startGameButton.disabled =
      room.playerCount < 2;

  } else {

    hostControls.classList.add("hidden");

  }


  /*
   * Controles del invitado.
   */

  if (!isHost && room.state === "lobby") {

    guestControls.classList.remove("hidden");

  } else {

    guestControls.classList.add("hidden");

  }

}


function renderQueue(queue) {

  queueCount.textContent =
    queue.length;

  queueList.innerHTML = "";

  if (!queue.length) {

    queueList.innerHTML = `
      <p class="empty-message">
        No hay solicitudes pendientes.
      </p>
    `;

    return;
  }

  queue.forEach(player => {

    const item =
      document.createElement("div");

    item.className =
      "queue-item";

    item.innerHTML = `
      <div class="queue-player-name">
        ${escapeHtml(player.name)}
      </div>

      <div class="queue-actions">

        <button
          class="accept-button"
          data-player-id="${player.id}"
        >
          Aceptar
        </button>

        <button
          class="reject-button"
          data-player-id="${player.id}"
        >
          Rechazar
        </button>

      </div>
    `;

    queueList.appendChild(item);

  });


  queueList
    .querySelectorAll(".accept-button")
    .forEach(button => {

      button.addEventListener("click", () => {

        socket.emit("acceptJoinRequest", {
          playerId: button.dataset.playerId
        });

      });

    });


  queueList
    .querySelectorAll(".reject-button")
    .forEach(button => {

      button.addEventListener("click", () => {

        socket.emit("rejectJoinRequest", {
          playerId: button.dataset.playerId
        });

      });

    });

}


function renderPlayers(players, isHost) {

  playersTableBody.innerHTML = "";

  players.forEach(player => {

    const row =
      document.createElement("tr");

    let action = "";

    if (isHost && player.id !== socket.id) {

      action = `
        <button
          class="kick-button"
          data-player-id="${player.id}"
        >
          Expulsar
        </button>
      `;

    } else if (player.id === socket.id) {

      action = `
        <span class="you-label">
          Tú
        </span>
      `;

    }

    row.innerHTML = `
      <td>
        <div class="player-name-cell">

          <span>
            ${escapeHtml(player.name)}
          </span>

          ${
            player.isHost
              ? `<span class="host-badge">HOST</span>`
              : ""
          }

        </div>
      </td>

      <td>
        ${player.currentGamePoints}
      </td>

      <td>
        ${player.totalPoints}
      </td>

      <td>
        ${action}
      </td>
    `;

    playersTableBody.appendChild(row);

  });


  playersTableBody
    .querySelectorAll(".kick-button")
    .forEach(button => {

      button.addEventListener("click", () => {

        const playerId =
          button.dataset.playerId;

        const confirmed =
          confirm(
            "¿Quieres expulsar a este jugador de la sala?"
          );

        if (!confirmed) {
          return;
        }

        socket.emit("kickPlayer", {
          playerId
        });

      });

    });

}


/* ==========================================================
   INICIAR PARTIDA
========================================================== */

startGameButton.addEventListener("click", () => {

  if (!currentRoom) {
    return;
  }

  if (currentRoom.hostId !== socket.id) {

    showToast(
      "Solo el anfitrión puede iniciar la partida."
    );

    return;
  }

  if (currentRoom.playerCount < 2) {

    showToast(
      "Se necesitan al menos 2 jugadores."
    );

    return;
  }

  socket.emit("startGame");

});


socket.on("gameStarted", data => {

  if (!data?.room) {
    return;
  }

  currentRoom = data.room;

  renderGame(currentRoom);

  showView("game");

});


/* ==========================================================
   VISTA DE PARTIDA
========================================================== */

function renderGame(room) {

  if (!room) {
    return;
  }

  gameRound.textContent =
    room.game?.round ?? 1;


  const turnPlayer =
    room.players.find(
      player =>
        player.id === room.game?.turnPlayerId
    );


  gameTurnPlayer.textContent =
    turnPlayer
      ? turnPlayer.name
      : "-";


  gamePlayersList.innerHTML = "";


  room.players.forEach(player => {

    const playerCard =
      document.createElement("div");

    playerCard.className =
      "game-player-card";


    const isTurn =
      player.id === room.game?.turnPlayerId;


    const isMe =
      player.id === socket.id;


    if (isTurn) {
      playerCard.classList.add("active-turn");
    }


    playerCard.innerHTML = `
      <div class="game-player-name">

        ${escapeHtml(player.name)}

        ${
          isMe
            ? `<span class="you-label">Tú</span>`
            : ""
        }

      </div>

      ${
        isTurn
          ? `<div class="turn-label">TURNO</div>`
          : ""
      }

    `;


    gamePlayersList.appendChild(playerCard);

  });

}


/* ==========================================================
   SALIR / CERRAR
========================================================== */

leaveRoomButton.addEventListener("click", () => {

  socket.emit("leaveRoom");

});


closeRoomButton.addEventListener("click", () => {

  const confirmed =
    confirm(
      "¿Seguro que quieres cerrar la sala?"
    );

  if (!confirmed) {
    return;
  }

  socket.emit("closeRoom");

});


/* ==========================================================
   SOLICITUDES / RESPUESTAS
========================================================== */

socket.on("playerRegistered", data => {

  if (data?.name) {

    playerName = data.name;

    localStorage.setItem(
      "cosoPlayerName",
      playerName
    );

    updateSavedName();

  }

});


socket.on("roomCreated", data => {

  if (!data?.room) {
    return;
  }

  currentRoom = data.room;

  renderRoom(currentRoom);

  showView("room");

});


socket.on("joinRequestSent", data => {

  showToast(
    "Solicitud enviada al anfitrión."
  );

  /*
   * Volvemos a la pantalla inicial mientras
   * esperamos la decisión del anfitrión.
   *
   * El servidor mantiene la solicitud activa.
   */

  showView("home");

});


socket.on("joinRequestAccepted", () => {

  showToast(
    "Tu solicitud fue aceptada."
  );

});


socket.on("joinRequestRejected", () => {

  showToast(
    "El anfitrión rechazó tu solicitud."
  );

  showView("home");

});


socket.on("joinRequestCancelled", () => {

  showToast(
    "Solicitud cancelada."
  );

});


socket.on("queueUpdated", () => {

  if (currentRoom) {

    socket.emit("requestRoomList");

  }

});


socket.on("kickedFromRoom", () => {

  currentRoom = null;

  showToast(
    "Has sido expulsado de la sala."
  );

  showView("home");

});


socket.on("leftRoom", () => {

  currentRoom = null;

  showView("home");

});


socket.on("hostMustCloseRoom", () => {

  showToast(
    "Como anfitrión debes cerrar la sala."
  );

});


socket.on("roomClosed", () => {

  currentRoom = null;

  showToast(
    "La sala fue cerrada."
  );

  showView("home");

});


socket.on("leftQueue", () => {

  showToast(
    "Saliste de la cola."
  );

});


socket.on("roomList", rooms => {

  renderRoomList(rooms);

});


socket.on("errorMessage", data => {

  showToast(
    data?.message || "Ha ocurrido un error."
  );

});


/* ==========================================================
   INICIO
========================================================== */

updateSavedName();

showView("home");
