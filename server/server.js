const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

const MAX_ROOMS = 3;
const MIN_PLAYERS_PER_ROOM = 2;
const MAX_PLAYERS_PER_ROOM = 6;
const ROOM_CODE_LENGTH = 6;

/*
 * Tiempo que un jugador puede permanecer desconectado
 * antes de ser eliminado definitivamente.
 *
 * 60 segundos = 1 minuto.
 */
const DISCONNECT_GRACE_PERIOD = 60 * 1000;


/*
 * ==========================================================
 * DATOS
 * ==========================================================
 *
 * connectedPlayers:
 *
 * playerId permanente -> datos del jugador
 *
 * El playerId NO cambia al recargar.
 * El socketId SÍ puede cambiar.
 */

const connectedPlayers = new Map();
const rooms = new Map();


/*
 * ==========================================================
 * EXPRESS
 * ==========================================================
 */

app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    rooms: rooms.size,
    players: connectedPlayers.size
  });
});


/*
 * ==========================================================
 * UTILIDADES
 * ==========================================================
 */

function generateId() {
  return Math.random()
    .toString(36)
    .substring(2, 12);
}


function generatePlayerId() {
  return `p_${generateId()}_${Date.now().toString(36)}`;
}


function generateRoomCode() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let code;

  do {
    code = "";

    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += characters[
        Math.floor(Math.random() * characters.length)
      ];
    }

  } while (
    [...rooms.values()].some(
      room => room.code === code
    )
  );

  return code;
}


function sanitizeName(name) {

  if (typeof name !== "string") {
    return "";
  }

  return name
    .trim()
    .replace(/\s+/g, " ")
    .substring(0, 20);
}


/*
 * Normalizamos el playerId enviado por el navegador.
 *
 * No aceptamos cualquier cosa infinita como ID.
 */
function sanitizePlayerId(playerId) {

  if (typeof playerId !== "string") {
    return "";
  }

  return playerId
    .trim()
    .substring(0, 100);
}


/*
 * Busca el jugador utilizando su playerId.
 */
function getPlayer(playerId) {
  return connectedPlayers.get(playerId) || null;
}


/*
 * Busca la sala donde está el jugador.
 */
function getRoomByPlayerId(playerId) {

  const player = getPlayer(playerId);

  if (!player || !player.roomId) {
    return null;
  }

  return rooms.get(player.roomId) || null;
}


/*
 * Busca la sala donde el jugador está esperando.
 */
function getQueueRoomByPlayerId(playerId) {

  const player = getPlayer(playerId);

  if (!player || !player.queueRoomId) {
    return null;
  }

  return rooms.get(player.queueRoomId) || null;
}


/*
 * Devuelve el socket actual del jugador.
 */
function getSocketByPlayerId(playerId) {

  const player = getPlayer(playerId);

  if (!player || !player.socketId) {
    return null;
  }

  return io.sockets.sockets.get(player.socketId) || null;
}


/*
 * Envía un evento directamente al jugador.
 */
function emitToPlayer(playerId, event, data) {

  const socket = getSocketByPlayerId(playerId);

  if (!socket) {
    return false;
  }

  socket.emit(event, data);

  return true;
}


/*
 * ==========================================================
 * ESTADO DE SALA
 * ==========================================================
 */

function getRoomState(room) {

  const players = room.players
    .map(playerId => {

      const player =
        connectedPlayers.get(playerId);

      if (!player) {
        return null;
      }

      return {
        id: player.id,

        name: player.name,

        order:
          room.players.indexOf(playerId) + 1,

        isHost:
          playerId === room.hostId,

        connected:
          !!player.socketId,

        currentGamePoints:
          player.currentGamePoints || 0,

        totalPoints:
          player.totalPoints || 0
      };

    })
    .filter(Boolean);


  const queue = room.queue
    .map(playerId => {

      const player =
        connectedPlayers.get(playerId);

      if (!player) {
        return null;
      }

      return {
        id: player.id,

        name: player.name,

        order:
          room.queue.indexOf(playerId) + 1,

        connected:
          !!player.socketId
      };

    })
    .filter(Boolean);


  return {

    id: room.id,

    code: room.code,

    name: room.name,

    type: room.type,

    maxPlayers: room.maxPlayers,

    state: room.state,

    hostId: room.hostId,

    players,

    playerCount: players.length,

    queue,

    queueCount: queue.length,

    game: room.game
      ? {
          state: room.game.state,

          round: room.game.round,

          turnIndex: room.game.turnIndex,

          turnPlayerId:
            room.game.turnPlayerId,

          turnStartedAt:
            room.game.turnStartedAt,

          guessingUnlockedAt:
            room.game.guessingUnlockedAt
        }
      : null
  };
}


/*
 * Envía el estado actualizado a todos los jugadores
 * conectados de la sala.
 */
function emitRoomState(room) {

  const state =
    getRoomState(room);

  room.players.forEach(playerId => {

    emitToPlayer(
      playerId,
      "roomState",
      state
    );

  });
}


/*
 * ==========================================================
 * COLA
 * ==========================================================
 */

function removeFromQueue(room, playerId) {

  const index =
    room.queue.indexOf(playerId);

  if (index === -1) {
    return false;
  }

  room.queue.splice(index, 1);

  const player =
    connectedPlayers.get(playerId);

  if (player) {
    player.queueRoomId = null;
  }

  return true;
}


/*
 * ==========================================================
 * JUGADORES
 * ==========================================================
 */

function removePlayerFromRoom(
  room,
  playerId
) {

  const index =
    room.players.indexOf(playerId);

  if (index === -1) {
    return false;
  }

  room.players.splice(index, 1);

  const player =
    connectedPlayers.get(playerId);

  if (player) {

    player.roomId = null;

    player.queueRoomId = null;

    player.currentGamePoints = 0;

    player.totalPoints = 0;
  }

  return true;
}


/*
 * ==========================================================
 * CERRAR SALA
 * ==========================================================
 */

function closeRoom(room) {

  const affectedPlayers = [
    ...room.players,
    ...room.queue
  ];


  affectedPlayers.forEach(playerId => {

    const player =
      connectedPlayers.get(playerId);

    if (player) {

      player.roomId = null;

      player.queueRoomId = null;

      player.currentGamePoints = 0;

      player.totalPoints = 0;

      player.disconnectTimer = null;
    }


    const socket =
      getSocketByPlayerId(playerId);


    if (socket) {

      socket.leave(room.id);

      socket.emit("roomClosed");

    }

  });


  rooms.delete(room.id);

  console.log(
    `Sala cerrada: ${room.name}`
  );
}


/*
 * ==========================================================
 * ELIMINAR JUGADOR DESPUÉS DEL TIEMPO DE GRACIA
 * ==========================================================
 */

function permanentlyRemoveDisconnectedPlayer(
  playerId
) {

  const player =
    connectedPlayers.get(playerId);

  if (!player) {
    return;
  }


  /*
   * Si volvió a conectarse antes de que terminara
   * el tiempo, no hacemos nada.
   */
  if (player.socketId) {
    return;
  }


  const room =
    getRoomByPlayerId(playerId);


  const queueRoom =
    getQueueRoomByPlayerId(playerId);


  if (room) {

    /*
     * Si era el host y sigue desconectado,
     * cerramos la sala.
     */
    if (room.hostId === playerId) {

      console.log(
        `El anfitrión ${player.name} no volvió. Cerrando sala.`
      );

      closeRoom(room);

    } else {

      removePlayerFromRoom(
        room,
        playerId
      );

      emitRoomState(room);

    }

  }


  if (queueRoom) {

    removeFromQueue(
      queueRoom,
      playerId
    );

    emitRoomState(queueRoom);

  }


  connectedPlayers.delete(playerId);

  console.log(
    `Jugador eliminado por desconexión: ${player.name}`
  );
}


/*
 * ==========================================================
 * DESCONEXIÓN
 * ==========================================================
 */

function handleDisconnect(playerId) {

  const player =
    connectedPlayers.get(playerId);

  if (!player) {
    return;
  }


  /*
   * Marcamos al jugador como desconectado,
   * pero NO lo eliminamos inmediatamente.
   */

  player.socketId = null;

  player.disconnectedAt =
    Date.now();


  /*
   * Cancelamos un timer anterior por seguridad.
   */

  if (player.disconnectTimer) {
    clearTimeout(
      player.disconnectTimer
    );
  }


  /*
   * Le damos 60 segundos para volver.
   */

  player.disconnectTimer =
    setTimeout(() => {

      permanentlyRemoveDisconnectedPlayer(
        playerId
      );

    }, DISCONNECT_GRACE_PERIOD);


  const room =
    getRoomByPlayerId(playerId);


  const queueRoom =
    getQueueRoomByPlayerId(playerId);


  if (room) {

    emitRoomState(room);

    /*
     * Si estaba jugando, NO modificamos:
     * - ronda
     * - turno
     * - puntos
     * - posición
     */

  }


  if (
    queueRoom &&
    queueRoom !== room
  ) {

    emitRoomState(queueRoom);

  }


  console.log(
    `Jugador desconectado temporalmente: ${player.name}`
  );
}


/*
 * ==========================================================
 * SOCKET.IO
 * ==========================================================
 */

io.on("connection", socket => {

  console.log(
    "Socket conectado:",
    socket.id
  );


  /*
   * ========================================================
   * REGISTRAR / RECUPERAR JUGADOR
   * ========================================================
   */

  socket.on("registerPlayer", data => {

    const name =
      sanitizeName(data?.name);

    let playerId =
      sanitizePlayerId(
        data?.playerId
      );


    if (!name) {

      socket.emit(
        "errorMessage",
        {
          message:
            "Debes escribir un nombre válido."
        }
      );

      return;
    }


    /*
     * Si el navegador ya tenía un playerId,
     * intentamos recuperar ese jugador.
     */

    let player =
      playerId
        ? connectedPlayers.get(playerId)
        : null;


    /*
     * Si no existe, creamos uno nuevo.
     */

    if (!player) {

      playerId =
        generatePlayerId();


      player = {

        id: playerId,

        socketId: socket.id,

        name,

        roomId: null,

        queueRoomId: null,

        currentGamePoints: 0,

        totalPoints: 0,

        disconnectedAt: null,

        disconnectTimer: null

      };


      connectedPlayers.set(
        playerId,
        player
      );

    } else {

      /*
       * Recuperación de sesión.
       */

      if (player.disconnectTimer) {

        clearTimeout(
          player.disconnectTimer
        );

        player.disconnectTimer = null;

      }


      /*
       * Si existía otro socket asociado,
       * lo desconectamos para evitar dos conexiones
       * simultáneas con la misma identidad.
       */

      if (
        player.socketId &&
        player.socketId !== socket.id
      ) {

        const oldSocket =
          io.sockets.sockets.get(
            player.socketId
          );

        if (oldSocket) {

          oldSocket.emit(
            "sessionReplaced"
          );

          oldSocket.disconnect(true);

        }

      }


      player.socketId =
        socket.id;

      player.disconnectedAt =
        null;


      /*
       * Actualizamos el nombre.
       */

      player.name = name;
    }


    socket.data.playerId =
      playerId;


    /*
     * Unimos el socket a la sala actual
     * si el jugador estaba dentro.
     */

    if (player.roomId) {

      const room =
        rooms.get(player.roomId);

      if (room) {

        socket.join(room.id);

      } else {

        player.roomId = null;

      }

    }


    /*
     * Si estaba esperando en cola.
     */

    if (player.queueRoomId) {

      const queueRoom =
        rooms.get(
          player.queueRoomId
        );

      if (!queueRoom) {

        player.queueRoomId = null;

      }

    }


    socket.emit(
      "playerRegistered",
      {
        name: player.name,
        playerId: player.id,
        reconnected:
          !!player.roomId ||
          !!player.queueRoomId
      }
    );


    /*
     * Si recuperó una sala, enviamos inmediatamente
     * el estado completo.
     */

    if (player.roomId) {

      const room =
        rooms.get(player.roomId);

      if (room) {

        emitRoomState(room);

      }

    }


    console.log(
      `Jugador registrado: ${player.name} (${player.id})`
    );

  });


  /*
   * ========================================================
   * LISTA DE SALAS
   * ========================================================
   */

  socket.on(
    "requestRoomList",
    () => {

      const availableRooms =
        [...rooms.values()]
          .filter(
            room =>
              room.players.length <
                room.maxPlayers &&
              room.state === "lobby"
          )
          .map(room => ({

            id: room.id,

            name: room.name,

            type: room.type,

            maxPlayers:
              room.maxPlayers,

            playerCount:
              room.players.length,

            queueCount:
              room.queue.length,

            state:
              room.state

          }));


      socket.emit(
        "roomList",
        availableRooms
      );

    }
  );


  /*
   * ========================================================
   * CREAR SALA
   * ========================================================
   */

  socket.on(
    "createRoom",
    data => {

      const playerId =
        socket.data.playerId;

      const player =
        getPlayer(playerId);


      if (!player) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Primero debes guardar tu nombre."
          }
        );

        return;
      }


      if (
        player.roomId ||
        player.queueRoomId
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Ya estás dentro de una sala o tienes una solicitud pendiente."
          }
        );

        return;
      }


      if (
        rooms.size >= MAX_ROOMS
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "No hay salas disponibles en este momento."
          }
        );

        return;
      }


      const roomName =
        typeof data?.name === "string" &&
        data.name.trim()
          ? data.name
              .trim()
              .substring(0, 30)
          : `Sala de ${player.name}`;


      const type =
        data?.type === "private"
          ? "private"
          : "public";


      let maxPlayers =
        Number(data?.maxPlayers);


      if (
        !Number.isInteger(maxPlayers)
      ) {

        maxPlayers =
          MAX_PLAYERS_PER_ROOM;

      }


      maxPlayers =
        Math.max(
          MIN_PLAYERS_PER_ROOM,
          Math.min(
            MAX_PLAYERS_PER_ROOM,
            maxPlayers
          )
        );


      const roomId =
        generateId();


      const room = {

        id: roomId,

        code:
          generateRoomCode(),

        name:
          roomName,

        type,

        maxPlayers,

        state:
          "lobby",

        hostId:
          player.id,

        players: [
          player.id
        ],

        queue: [],

        createdAt:
          Date.now(),

        game:
          null

      };


      rooms.set(
        roomId,
        room
      );


      player.roomId =
        roomId;

      player.queueRoomId =
        null;

      player.currentGamePoints =
        0;

      player.totalPoints =
        0;


      socket.join(
        roomId
      );


      socket.emit(
        "roomCreated",
        {
          room:
            getRoomState(room)
        }
      );


      emitRoomState(room);

    }
  );


  /*
   * ========================================================
   * UNIRSE A SALA PÚBLICA
   * ========================================================
   */

  socket.on(
    "joinPublicRoom",
    data => {

      const playerId =
        socket.data.playerId;

      const player =
        getPlayer(playerId);


      if (!player) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Primero debes guardar tu nombre."
          }
        );

        return;
      }


      if (
        player.roomId ||
        player.queueRoomId
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Ya estás dentro de una sala o tienes una solicitud pendiente."
          }
        );

        return;
      }


      const room =
        rooms.get(
          data?.roomId
        );


      if (!room) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La sala ya no existe."
          }
        );

        return;
      }


      if (
        room.type !== "public"
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Esta sala es privada."
          }
        );

        return;
      }


      if (
        room.state !== "lobby"
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La partida ya comenzó."
          }
        );

        return;
      }


      if (
        room.players.length >=
        room.maxPlayers
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La sala está llena."
          }
        );

        return;
      }


      if (
        room.queue.includes(
          player.id
        )
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Ya tienes una solicitud pendiente."
          }
        );

        return;
      }


      room.queue.push(
        player.id
      );


      player.queueRoomId =
        room.id;


      socket.emit(
        "joinRequestSent",
        {
          roomId:
            room.id,

          roomName:
            room.name
        }
      );


      emitToPlayer(
        room.hostId,
        "queueUpdated"
      );


      emitRoomState(room);

    }
  );


  /*
   * ========================================================
   * UNIRSE A SALA PRIVADA
   * ========================================================
   */

  socket.on(
    "joinPrivateRoom",
    data => {

      const playerId =
        socket.data.playerId;

      const player =
        getPlayer(playerId);


      if (!player) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Primero debes guardar tu nombre."
          }
        );

        return;
      }


      if (
        player.roomId ||
        player.queueRoomId
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Ya estás dentro de una sala o tienes una solicitud pendiente."
          }
        );

        return;
      }


      const code =
        String(
          data?.code || ""
        )
          .trim()
          .toUpperCase();


      const room =
        [...rooms.values()]
          .find(
            currentRoom =>
              currentRoom.code === code
          );


      if (!room) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Código de sala incorrecto."
          }
        );

        return;
      }


      if (
        room.type !== "private"
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Esta sala no es privada."
          }
        );

        return;
      }


      if (
        room.state !== "lobby"
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La partida ya comenzó."
          }
        );

        return;
      }


      if (
        room.players.length >=
        room.maxPlayers
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La sala está llena."
          }
        );

        return;
      }


      if (
        room.queue.includes(
          player.id
        )
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Ya tienes una solicitud pendiente."
          }
        );

        return;
      }


      room.queue.push(
        player.id
      );


      player.queueRoomId =
        room.id;


      socket.emit(
        "joinRequestSent",
        {
          roomId:
            room.id,

          roomName:
            room.name
        }
      );


      emitToPlayer(
        room.hostId,
        "queueUpdated"
      );


      emitRoomState(room);

    }
  );


  /*
   * ========================================================
   * CANCELAR SOLICITUD
   * ========================================================
   */

  socket.on(
    "cancelJoinRequest",
    () => {

      const playerId =
        socket.data.playerId;

      const player =
        getPlayer(playerId);


      if (
        !player?.queueRoomId
      ) {

        return;

      }


      const room =
        rooms.get(
          player.queueRoomId
        );


      if (!room) {

        player.queueRoomId =
          null;

        return;

      }


      removeFromQueue(
        room,
        player.id
      );


      socket.emit(
        "joinRequestCancelled"
      );


      emitToPlayer(
        room.hostId,
        "queueUpdated"
      );


      emitRoomState(room);

    }
  );


  /*
   * ========================================================
   * ACEPTAR SOLICITUD
   * ========================================================
   */

  socket.on(
    "acceptJoinRequest",
    data => {

      const hostId =
        socket.data.playerId;

      const host =
        getPlayer(hostId);


      if (!host?.roomId) {
        return;
      }


      const room =
        rooms.get(
          host.roomId
        );


      if (!room) {
        return;
      }


      if (
        room.hostId !==
        host.id
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Solo el anfitrión puede aceptar solicitudes."
          }
        );

        return;
      }


      if (
        room.state !== "lobby"
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "No puedes aceptar jugadores durante una partida."
          }
        );

        return;
      }


      const targetId =
        sanitizePlayerId(
          data?.playerId
        );


      if (
        !room.queue.includes(
          targetId
        )
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La solicitud ya no existe."
          }
        );

        return;
      }


      if (
        room.players.length >=
        room.maxPlayers
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La sala está llena."
          }
        );

        return;
      }


      const targetPlayer =
        getPlayer(targetId);


      if (!targetPlayer) {
        return;
      }


      removeFromQueue(
        room,
        targetId
      );


      room.players.push(
        targetId
      );


      targetPlayer.roomId =
        room.id;

      targetPlayer.currentGamePoints =
        0;

      targetPlayer.totalPoints =
        0;


      const targetSocket =
        getSocketByPlayerId(
          targetId
        );


      if (targetSocket) {

        targetSocket.join(
          room.id
        );


        targetSocket.emit(
          "joinRequestAccepted",
          {
            roomId:
              room.id
          }
        );

      }


      emitRoomState(room);

    }
  );


  /*
   * ========================================================
   * RECHAZAR SOLICITUD
   * ========================================================
   */

  socket.on(
    "rejectJoinRequest",
    data => {

      const hostId =
        socket.data.playerId;

      const host =
        getPlayer(hostId);


      if (!host?.roomId) {
        return;
      }


      const room =
        rooms.get(
          host.roomId
        );


      if (!room) {
        return;
      }


      if (
        room.hostId !==
        host.id
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Solo el anfitrión puede rechazar solicitudes."
          }
        );

        return;
      }


      const targetId =
        sanitizePlayerId(
          data?.playerId
        );


      if (
        !room.queue.includes(
          targetId
        )
      ) {

        return;
      }


      removeFromQueue(
        room,
        targetId
      );


      emitToPlayer(
        targetId,
        "joinRequestRejected",
        {
          roomId:
            room.id
        }
      );


      emitRoomState(room);

    }
  );


  /*
   * ========================================================
   * EXPULSAR JUGADOR
   * ========================================================
   */

  socket.on(
    "kickPlayer",
    data => {

      const hostId =
        socket.data.playerId;

      const host =
        getPlayer(hostId);


      if (!host?.roomId) {
        return;
      }


      const room =
        rooms.get(
          host.roomId
        );


      if (!room) {
        return;
      }


      if (
        room.hostId !==
        host.id
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Solo el anfitrión puede expulsar jugadores."
          }
        );

        return;
      }


      if (
        room.state !== "lobby"
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "No puedes expulsar jugadores durante una partida."
          }
        );

        return;
      }


      const targetId =
        sanitizePlayerId(
          data?.playerId
        );


      if (
        !room.players.includes(
          targetId
        )
      ) {

        return;
      }


      if (
        targetId ===
        room.hostId
      ) {

        return;
      }


      removePlayerFromRoom(
        room,
        targetId
      );


      const targetSocket =
        getSocketByPlayerId(
          targetId
        );


      if (targetSocket) {

        targetSocket.leave(
          room.id
        );


        targetSocket.emit(
          "kickedFromRoom"
        );

      }


      emitRoomState(room);

    }
  );


  /*
   * ========================================================
   * INICIAR PARTIDA
   * ========================================================
   */

  socket.on(
    "startGame",
    () => {

      const playerId =
        socket.data.playerId;

      const player =
        getPlayer(playerId);


      if (!player) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Jugador no registrado."
          }
        );

        return;
      }


      if (!player.roomId) {

        socket.emit(
          "errorMessage",
          {
            message:
              "No estás dentro de una sala."
          }
        );

        return;
      }


      const room =
        rooms.get(
          player.roomId
        );


      if (!room) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La sala ya no existe."
          }
        );

        return;
      }


      if (
        room.hostId !==
        player.id
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Solo el anfitrión puede iniciar la partida."
          }
        );

        return;
      }


      if (
        room.state !== "lobby"
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "La partida ya está iniciada."
          }
        );

        return;
      }


      if (
        room.players.length <
        MIN_PLAYERS_PER_ROOM
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              `Se necesitan al menos ${MIN_PLAYERS_PER_ROOM} jugadores.`
          }
        );

        return;
      }


      /*
       * El orden actual de players es el orden
       * oficial de los turnos.
       */

      room.state =
        "playing";


      room.game = {

        state:
          "playing",

        round:
          1,

        turnIndex:
          0,

        turnPlayerId:
          room.players[0],

        turnStartedAt:
          Date.now(),

        guessingUnlockedAt:
          null

      };


      /*
       * Reiniciamos solamente los puntos
       * de la partida actual.
       *
       * El total permanece.
       */

      room.players.forEach(
        playerId => {

          const currentPlayer =
            getPlayer(playerId);

          if (currentPlayer) {

            currentPlayer.currentGamePoints =
              0;

          }

        }
      );


      emitRoomState(room);


      room.players.forEach(
        playerId => {

          emitToPlayer(
            playerId,
            "gameStarted",
            {
              room:
                getRoomState(room)
            }
          );

        }
      );


      console.log(
        `Partida iniciada en ${room.name}.`
      );

    }
  );


  /*
   * ========================================================
   * SALIR DE SALA
   * ========================================================
   */

  socket.on(
    "leaveRoom",
    () => {

      const playerId =
        socket.data.playerId;

      const player =
        getPlayer(playerId);


      if (!player) {
        return;
      }


      /*
       * Si estaba en cola, cancela la solicitud.
       */

      if (
        player.queueRoomId &&
        !player.roomId
      ) {

        const room =
          rooms.get(
            player.queueRoomId
          );


        if (room) {

          removeFromQueue(
            room,
            player.id
          );


          socket.emit(
            "leftQueue"
          );


          emitRoomState(room);

        }


        return;
      }


      const room =
        getRoomByPlayerId(
          player.id
        );


      if (!room) {
        return;
      }


      /*
       * El host debe cerrar la sala.
       */

      if (
        room.hostId ===
        player.id
      ) {

        socket.emit(
          "hostMustCloseRoom"
        );

        return;
      }


      /*
       * Un invitado sí puede salir.
       */

      removePlayerFromRoom(
        room,
        player.id
      );


      socket.leave(
        room.id
      );


      socket.emit(
        "leftRoom"
      );


      if (
        room.players.length === 0
      ) {

        closeRoom(room);

        return;
      }


      /*
       * El host siempre debe seguir existiendo.
       */

      if (
        !room.players.includes(
          room.hostId
        )
      ) {

        closeRoom(room);

        return;
      }


      emitRoomState(room);

    }
  );


  /*
   * ========================================================
   * CERRAR SALA
   * ========================================================
   */

  socket.on(
    "closeRoom",
    () => {

      const playerId =
        socket.data.playerId;

      const player =
        getPlayer(playerId);


      if (!player?.roomId) {
        return;
      }


      const room =
        rooms.get(
          player.roomId
        );


      if (!room) {
        return;
      }


      if (
        room.hostId !==
        player.id
      ) {

        socket.emit(
          "errorMessage",
          {
            message:
              "Solo el anfitrión puede cerrar la sala."
          }
        );

        return;
      }


      closeRoom(room);

    }
  );


  /*
   * ========================================================
   * DESCONEXIÓN DEL SOCKET
   * ========================================================
   */

  socket.on(
    "disconnect",
    () => {

      const playerId =
        socket.data.playerId;


      if (!playerId) {
        return;
      }


      const player =
        getPlayer(playerId);


      /*
       * Si el jugador ya reconectó con otro socket,
       * esta desconexión corresponde al socket antiguo.
       */

      if (
        player &&
        player.socketId === socket.id
      ) {

        handleDisconnect(
          playerId
        );

      }


      console.log(
        "Socket desconectado:",
        socket.id
      );

    }
  );

});


/*
 * ==========================================================
 * SERVIDOR
 * ==========================================================
 */

server.listen(
  PORT,
  () => {

    console.log(
      `Servidor ejecutándose en el puerto ${PORT}`
    );

  }
);
