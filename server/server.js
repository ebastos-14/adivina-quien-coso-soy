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

const connectedPlayers = new Map();
const rooms = new Map();

app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    rooms: rooms.size,
    players: connectedPlayers.size
  });
});

function generateId() {
  return Math.random().toString(36).substring(2, 10);
}

function generateRoomCode() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let code;

  do {
    code = "";

    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += characters[Math.floor(Math.random() * characters.length)];
    }
  } while ([...rooms.values()].some(room => room.code === code));

  return code;
}

function sanitizeName(name) {
  if (typeof name !== "string") return "";

  return name
    .trim()
    .replace(/\s+/g, " ")
    .substring(0, 20);
}

function getRoomBySocket(socketId) {
  const player = connectedPlayers.get(socketId);

  if (!player || !player.roomId) {
    return null;
  }

  return rooms.get(player.roomId) || null;
}

function getQueueRoomBySocket(socketId) {
  const player = connectedPlayers.get(socketId);

  if (!player || !player.queueRoomId) {
    return null;
  }

  return rooms.get(player.queueRoomId) || null;
}

function getRoomState(room) {
  const players = room.players.map((socketId, index) => {
    const player = connectedPlayers.get(socketId);

    return {
      id: socketId,
      name: player?.name || "Jugador",
      order: index + 1,
      isHost: socketId === room.hostId,
      currentGamePoints: player?.currentGamePoints || 0,
      totalPoints: player?.totalPoints || 0
    };
  });

  const queue = room.queue.map((socketId, index) => {
    const player = connectedPlayers.get(socketId);

    return {
      id: socketId,
      name: player?.name || "Jugador",
      order: index + 1
    };
  });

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
          turnPlayerId: room.game.turnPlayerId,
          turnStartedAt: room.game.turnStartedAt,
          guessingUnlockedAt: room.game.guessingUnlockedAt
        }
      : null
  };
}

function emitRoomState(room) {
  const state = getRoomState(room);

  room.players.forEach(socketId => {
    io.to(socketId).emit("roomState", state);
  });
}

function removeFromQueue(room, socketId) {
  const index = room.queue.indexOf(socketId);

  if (index === -1) {
    return false;
  }

  room.queue.splice(index, 1);

  const player = connectedPlayers.get(socketId);

  if (player) {
    player.queueRoomId = null;
  }

  return true;
}

function removePlayerFromRoom(room, socketId) {
  const index = room.players.indexOf(socketId);

  if (index === -1) {
    return false;
  }

  room.players.splice(index, 1);

  const player = connectedPlayers.get(socketId);

  if (player) {
    player.roomId = null;
    player.currentGamePoints = 0;
    player.totalPoints = 0;
  }

  return true;
}

function closeRoom(room) {
  const affectedPlayers = [...room.players, ...room.queue];

  affectedPlayers.forEach(socketId => {
    const player = connectedPlayers.get(socketId);

    if (player) {
      player.roomId = null;
      player.queueRoomId = null;
      player.currentGamePoints = 0;
      player.totalPoints = 0;
    }

    const socket = io.sockets.sockets.get(socketId);

    if (socket) {
      socket.leave(room.id);
      socket.emit("roomClosed");
    }
  });

  rooms.delete(room.id);
}

function leaveRoom(socketId, force = false) {
  const player = connectedPlayers.get(socketId);

  if (!player) {
    return;
  }

  const socket = io.sockets.sockets.get(socketId);

  /*
   * Si estaba esperando en cola, simplemente cancela la solicitud.
   */
  if (player.queueRoomId && !player.roomId) {
    const queueRoom = rooms.get(player.queueRoomId);

    if (queueRoom) {
      removeFromQueue(queueRoom, socketId);

      if (queueRoom.hostId) {
        io.to(queueRoom.hostId).emit("queueUpdated");
        emitRoomState(queueRoom);
      }
    }

    if (socket && !force) {
      socket.emit("leftQueue");
    }

    return;
  }

  const room = getRoomBySocket(socketId);

  if (!room) {
    return;
  }

  /*
   * El anfitrión no puede salir normalmente.
   * Debe cerrar la sala.
   */
  if (room.hostId === socketId && !force) {
    if (socket) {
      socket.emit("hostMustCloseRoom");
    }

    return;
  }

  removePlayerFromRoom(room, socketId);

  if (socket) {
    socket.leave(room.id);

    if (!force) {
      socket.emit("leftRoom");
    }
  }

  /*
   * Si ya no quedan jugadores, eliminamos la sala.
   */
  if (room.players.length === 0) {
    closeRoom(room);
    return;
  }

  /*
   * Si por alguna razón el host desapareció,
   * cerramos la sala en lugar de transferir el host.
   */
  if (!room.players.includes(room.hostId)) {
    closeRoom(room);
    return;
  }

  emitRoomState(room);
}

io.on("connection", socket => {
  console.log("Jugador conectado:", socket.id);

  socket.on("registerPlayer", data => {
    const name = sanitizeName(data?.name);

    if (!name) {
      socket.emit("errorMessage", {
        message: "Debes escribir un nombre válido."
      });

      return;
    }

    connectedPlayers.set(socket.id, {
      socketId: socket.id,
      name,
      roomId: null,
      queueRoomId: null,
      currentGamePoints: 0,
      totalPoints: 0
    });

    socket.emit("playerRegistered", {
      name
    });
  });

  socket.on("requestRoomList", () => {
    const availableRooms = [...rooms.values()]
      .filter(room => room.players.length < room.maxPlayers)
      .map(room => ({
        id: room.id,
        name: room.name,
        type: room.type,
        maxPlayers: room.maxPlayers,
        playerCount: room.players.length,
        queueCount: room.queue.length,
        state: room.state
      }));

    socket.emit("roomList", availableRooms);
  });

  socket.on("createRoom", data => {
    const player = connectedPlayers.get(socket.id);

    if (!player) {
      socket.emit("errorMessage", {
        message: "Primero debes guardar tu nombre."
      });

      return;
    }

    if (player.roomId || player.queueRoomId) {
      socket.emit("errorMessage", {
        message: "Ya estás dentro de una sala o tienes una solicitud pendiente."
      });

      return;
    }

    if (rooms.size >= MAX_ROOMS) {
      socket.emit("errorMessage", {
        message: "No hay salas disponibles en este momento."
      });

      return;
    }

    const roomName =
      typeof data?.name === "string" && data.name.trim()
        ? data.name.trim().substring(0, 30)
        : `Sala de ${player.name}`;

    const type = data?.type === "private"
      ? "private"
      : "public";

    let maxPlayers = Number(data?.maxPlayers);

    if (!Number.isInteger(maxPlayers)) {
      maxPlayers = 6;
    }

    maxPlayers = Math.max(
      MIN_PLAYERS_PER_ROOM,
      Math.min(MAX_PLAYERS_PER_ROOM, maxPlayers)
    );

    const roomId = generateId();

    const room = {
      id: roomId,
      code: generateRoomCode(),
      name: roomName,
      type,
      maxPlayers,

      state: "lobby",

      hostId: socket.id,

      players: [socket.id],
      queue: [],

      createdAt: Date.now(),

      game: null
    };

    rooms.set(roomId, room);

    player.roomId = roomId;
    player.queueRoomId = null;
    player.currentGamePoints = 0;
    player.totalPoints = 0;

    socket.join(roomId);

    socket.emit("roomCreated", {
      room: getRoomState(room)
    });

    emitRoomState(room);
  });

  socket.on("joinPublicRoom", data => {
    const player = connectedPlayers.get(socket.id);

    if (!player) {
      socket.emit("errorMessage", {
        message: "Primero debes guardar tu nombre."
      });

      return;
    }

    if (player.roomId || player.queueRoomId) {
      socket.emit("errorMessage", {
        message: "Ya estás dentro de una sala o tienes una solicitud pendiente."
      });

      return;
    }

    const room = rooms.get(data?.roomId);

    if (!room) {
      socket.emit("errorMessage", {
        message: "La sala ya no existe."
      });

      return;
    }

    if (room.type !== "public") {
      socket.emit("errorMessage", {
        message: "Esta sala es privada."
      });

      return;
    }

    if (room.state !== "lobby") {
      socket.emit("errorMessage", {
        message: "La partida ya comenzó."
      });

      return;
    }

    if (room.players.length >= room.maxPlayers) {
      socket.emit("errorMessage", {
        message: "La sala está llena."
      });

      return;
    }

    if (room.queue.includes(socket.id)) {
      socket.emit("errorMessage", {
        message: "Ya tienes una solicitud pendiente."
      });

      return;
    }

    room.queue.push(socket.id);
    player.queueRoomId = room.id;

    socket.emit("joinRequestSent", {
      roomId: room.id,
      roomName: room.name
    });

    io.to(room.hostId).emit("queueUpdated");
    emitRoomState(room);
  });

  socket.on("joinPrivateRoom", data => {
    const player = connectedPlayers.get(socket.id);

    if (!player) {
      socket.emit("errorMessage", {
        message: "Primero debes guardar tu nombre."
      });

      return;
    }

    if (player.roomId || player.queueRoomId) {
      socket.emit("errorMessage", {
        message: "Ya estás dentro de una sala o tienes una solicitud pendiente."
      });

      return;
    }

    const room = [...rooms.values()].find(
      currentRoom => currentRoom.code === String(data?.code || "").toUpperCase()
    );

    if (!room) {
      socket.emit("errorMessage", {
        message: "Código de sala incorrecto."
      });

      return;
    }

    if (room.type !== "private") {
      socket.emit("errorMessage", {
        message: "Esta sala no es privada."
      });

      return;
    }

    if (room.state !== "lobby") {
      socket.emit("errorMessage", {
        message: "La partida ya comenzó."
      });

      return;
    }

    if (room.players.length >= room.maxPlayers) {
      socket.emit("errorMessage", {
        message: "La sala está llena."
      });

      return;
    }

    if (room.queue.includes(socket.id)) {
      socket.emit("errorMessage", {
        message: "Ya tienes una solicitud pendiente."
      });

      return;
    }

    room.queue.push(socket.id);
    player.queueRoomId = room.id;

    socket.emit("joinRequestSent", {
      roomId: room.id,
      roomName: room.name
    });

    io.to(room.hostId).emit("queueUpdated");
    emitRoomState(room);
  });

  socket.on("cancelJoinRequest", () => {
    const player = connectedPlayers.get(socket.id);

    if (!player?.queueRoomId) {
      return;
    }

    const room = rooms.get(player.queueRoomId);

    if (!room) {
      player.queueRoomId = null;
      return;
    }

    removeFromQueue(room, socket.id);

    socket.emit("joinRequestCancelled");

    io.to(room.hostId).emit("queueUpdated");
    emitRoomState(room);
  });

  socket.on("acceptJoinRequest", data => {
    const host = connectedPlayers.get(socket.id);

    if (!host?.roomId) {
      return;
    }

    const room = rooms.get(host.roomId);

    if (!room) {
      return;
    }

    if (room.hostId !== socket.id) {
      socket.emit("errorMessage", {
        message: "Solo el anfitrión puede aceptar solicitudes."
      });

      return;
    }

    if (room.state !== "lobby") {
      socket.emit("errorMessage", {
        message: "No puedes aceptar jugadores durante una partida."
      });

      return;
    }

    const targetId = data?.playerId;

    if (!room.queue.includes(targetId)) {
      socket.emit("errorMessage", {
        message: "La solicitud ya no existe."
      });

      return;
    }

    if (room.players.length >= room.maxPlayers) {
      socket.emit("errorMessage", {
        message: "La sala está llena."
      });

      return;
    }

    removeFromQueue(room, targetId);

    room.players.push(targetId);

    const targetPlayer = connectedPlayers.get(targetId);

    if (targetPlayer) {
      targetPlayer.roomId = room.id;
      targetPlayer.currentGamePoints = 0;
      targetPlayer.totalPoints = 0;
    }

    const targetSocket = io.sockets.sockets.get(targetId);

    if (targetSocket) {
      targetSocket.join(room.id);

      targetSocket.emit("joinRequestAccepted", {
        roomId: room.id
      });
    }

    emitRoomState(room);
  });

  socket.on("rejectJoinRequest", data => {
    const host = connectedPlayers.get(socket.id);

    if (!host?.roomId) {
      return;
    }

    const room = rooms.get(host.roomId);

    if (!room) {
      return;
    }

    if (room.hostId !== socket.id) {
      socket.emit("errorMessage", {
        message: "Solo el anfitrión puede rechazar solicitudes."
      });

      return;
    }

    const targetId = data?.playerId;

    if (!room.queue.includes(targetId)) {
      return;
    }

    removeFromQueue(room, targetId);

    const targetSocket = io.sockets.sockets.get(targetId);

    if (targetSocket) {
      targetSocket.emit("joinRequestRejected", {
        roomId: room.id
      });
    }

    emitRoomState(room);
  });

  socket.on("kickPlayer", data => {
    const host = connectedPlayers.get(socket.id);

    if (!host?.roomId) {
      return;
    }

    const room = rooms.get(host.roomId);

    if (!room) {
      return;
    }

    if (room.hostId !== socket.id) {
      socket.emit("errorMessage", {
        message: "Solo el anfitrión puede expulsar jugadores."
      });

      return;
    }

    if (room.state !== "lobby") {
      socket.emit("errorMessage", {
        message: "No puedes expulsar jugadores durante una partida."
      });

      return;
    }

    const targetId = data?.playerId;

    if (!room.players.includes(targetId)) {
      return;
    }

    if (targetId === room.hostId) {
      return;
    }

    removePlayerFromRoom(room, targetId);

    const targetSocket = io.sockets.sockets.get(targetId);

    if (targetSocket) {
      targetSocket.leave(room.id);

      targetSocket.emit("kickedFromRoom");
    }

    emitRoomState(room);
  });

  /*
   * ==========================================================
   * INICIAR PARTIDA
   * ==========================================================
   */

  socket.on("startGame", () => {
    const player = connectedPlayers.get(socket.id);

    if (!player) {
      socket.emit("errorMessage", {
        message: "Jugador no registrado."
      });

      return;
    }

    if (!player.roomId) {
      socket.emit("errorMessage", {
        message: "No estás dentro de una sala."
      });

      return;
    }

    const room = rooms.get(player.roomId);

    if (!room) {
      socket.emit("errorMessage", {
        message: "La sala ya no existe."
      });

      return;
    }

    if (room.hostId !== socket.id) {
      socket.emit("errorMessage", {
        message: "Solo el anfitrión puede iniciar la partida."
      });

      return;
    }

    if (room.state !== "lobby") {
      socket.emit("errorMessage", {
        message: "La partida ya está iniciada."
      });

      return;
    }

    if (room.players.length < MIN_PLAYERS_PER_ROOM) {
      socket.emit("errorMessage", {
        message: `Se necesitan al menos ${MIN_PLAYERS_PER_ROOM} jugadores.`
      });

      return;
    }

    /*
     * El orden actual de room.players es el orden de turnos.
     */
    room.state = "playing";

    room.game = {
      state: "playing",

      round: 1,

      turnIndex: 0,

      turnPlayerId: room.players[0],

      turnStartedAt: Date.now(),

      guessingUnlockedAt: null
    };

    /*
     * Reiniciamos los puntos de la partida actual.
     * El total acumulado NO se toca.
     */
    room.players.forEach(socketId => {
      const currentPlayer = connectedPlayers.get(socketId);

      if (currentPlayer) {
        currentPlayer.currentGamePoints = 0;
      }
    });

    emitRoomState(room);

    io.to(room.id).emit("gameStarted", {
      room: getRoomState(room)
    });

    console.log(
      `Partida iniciada en ${room.name}. Primer turno: ${connectedPlayers.get(room.game.turnPlayerId)?.name}`
    );
  });

  socket.on("leaveRoom", () => {
    leaveRoom(socket.id);
  });

  socket.on("closeRoom", () => {
    const player = connectedPlayers.get(socket.id);

    if (!player?.roomId) {
      return;
    }

    const room = rooms.get(player.roomId);

    if (!room) {
      return;
    }

    if (room.hostId !== socket.id) {
      socket.emit("errorMessage", {
        message: "Solo el anfitrión puede cerrar la sala."
      });

      return;
    }

    closeRoom(room);
  });

  socket.on("disconnect", () => {
    console.log("Jugador desconectado:", socket.id);

    leaveRoom(socket.id, true);

    connectedPlayers.delete(socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`Servidor ejecutándose en el puerto ${PORT}`);
});
