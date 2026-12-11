const path = require("path");
const fs = require("fs");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

const MAX_ROOMS = 3;
const MIN_PLAYERS_PER_ROOM = 2;
const MAX_PLAYERS_PER_ROOM = 6;
const ROOM_CODE_LENGTH = 6;
const DISCONNECT_GRACE_PERIOD = 60 * 1000;

const CATEGORIES_DIR = path.join(__dirname, "..", "categories");

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));
app.use("/images", express.static(path.join(__dirname, "..", "images")));


// ======================================================
// DATOS EN MEMORIA
// ======================================================

const connectedPlayers = new Map();
const rooms = new Map();


// ======================================================
// CATEGORÍAS
// ======================================================

function loadCategories() {
    const categories = [];

    if (!fs.existsSync(CATEGORIES_DIR)) {
        console.warn("No existe la carpeta categories.");
        return categories;
    }

    const files = fs.readdirSync(CATEGORIES_DIR);

    for (const file of files) {
        if (!file.endsWith(".json")) continue;

        // El template nunca se considera una categoría jugable.
        if (file.startsWith("_")) continue;

        const filePath = path.join(CATEGORIES_DIR, file);

        try {
            const raw = fs.readFileSync(filePath, "utf8");
            const data = JSON.parse(raw);

            if (!data.id || !data.name || !data.characters) {
                console.warn(`Categoría ignorada: ${file}`);
                continue;
            }

            const characterIds = Object.keys(data.characters);

            if (characterIds.length === 0) {
                console.warn(`Categoría sin personajes: ${file}`);
                continue;
            }

            if (characterIds.length > 15) {
                console.warn(
                    `La categoría ${data.id} tiene más de 15 personajes.`
                );
            }

            categories.push({
                id: String(data.id),
                name: String(data.name),
                characters: data.characters
            });

        } catch (error) {
            console.error(`Error leyendo ${file}:`, error.message);
        }
    }

    categories.sort((a, b) => a.name.localeCompare(b.name));

    return categories;
}

function getCategories() {
    return loadCategories();
}

function getCategoryById(categoryId) {
    return getCategories().find(
        category => category.id === String(categoryId)
    );
}


// ======================================================
// UTILIDADES
// ======================================================

function generateId(prefix = "") {
    return (
        prefix +
        Math.random().toString(36).substring(2, 10) +
        Date.now().toString(36)
    );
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
        [...rooms.values()].some(room => room.code === code)
    );

    return code;
}

function getPlayer(playerId) {
    return connectedPlayers.get(playerId);
}

function getRoomForPlayer(playerId) {
    const player = getPlayer(playerId);

    if (!player || !player.roomId) {
        return null;
    }

    return rooms.get(player.roomId) || null;
}

function isHost(playerId, room) {
    return room && room.hostId === playerId;
}

function emitRoomState(room) {
    if (!room) return;

    const state = getRoomState(room);

    for (const playerId of room.players) {
        const player = getPlayer(playerId);

        if (
            player &&
            player.socketId &&
            io.sockets.sockets.has(player.socketId)
        ) {
            io.to(player.socketId).emit("roomState", state);
        }
    }

    for (const playerId of room.queue) {
        const player = getPlayer(playerId);

        if (
            player &&
            player.socketId &&
            io.sockets.sockets.has(player.socketId)
        ) {
            io.to(player.socketId).emit("roomState", state);
        }
    }
}


// ======================================================
// ESTADO PÚBLICO DE LA SALA
// ======================================================

function getRoomState(room) {
    const players = room.players.map((playerId, index) => {
        const player = getPlayer(playerId);

        return {
            id: playerId,
            name: player ? player.name : "Jugador",
            order: index + 1,
            isHost: room.hostId === playerId,
            connected: !!(
                player &&
                player.socketId &&
                io.sockets.sockets.has(player.socketId)
            ),
            currentGamePoints: player
                ? player.currentGamePoints
                : 0,
            totalPoints: player
                ? player.totalPoints
                : 0
        };
    });

    const queue = room.queue.map(playerId => {
        const player = getPlayer(playerId);

        return {
            id: playerId,
            name: player ? player.name : "Jugador",
            connected: !!(
                player &&
                player.socketId &&
                io.sockets.sockets.has(player.socketId)
            )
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
        queue,

        category: room.category
            ? {
                id: room.category.id,
                name: room.category.name,
                characterCount: Object.keys(
                    room.category.characters
                ).length
            }
            : null,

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


// ======================================================
// CREAR SALA
// ======================================================

function createRoom(player, data) {
    if (rooms.size >= MAX_ROOMS) {
        return {
            success: false,
            message: "No hay salas disponibles."
        };
    }

    if (player.roomId) {
        return {
            success: false,
            message: "Ya estás dentro de una sala."
        };
    }

    const maxPlayers = Math.min(
        Math.max(
            Number(data.maxPlayers) || MIN_PLAYERS_PER_ROOM,
            MIN_PLAYERS_PER_ROOM
        ),
        MAX_PLAYERS_PER_ROOM
    );

    const roomId = generateId("room_");

    const room = {
        id: roomId,
        code: generateRoomCode(),
        name: String(data.name || "Sala").trim().substring(0, 30),
        type: data.type === "private" ? "private" : "public",

        maxPlayers,

        state: "lobby",

        hostId: player.id,

        players: [player.id],
        queue: [],

        category: null,

        createdAt: Date.now(),

        game: null
    };

    rooms.set(roomId, room);

    player.roomId = roomId;
    player.queueRoomId = null;

    return {
        success: true,
        room
    };
}


// ======================================================
// SOCKET.IO
// ======================================================

io.on("connection", socket => {

    console.log("Socket conectado:", socket.id);


    // ==================================================
    // REGISTRAR / RECONECTAR JUGADOR
    // ==================================================

    socket.on("registerPlayer", data => {

        const name = String(data?.name || "").trim();
        let playerId = String(data?.playerId || "").trim();

        if (!name) {
            socket.emit("serverError", {
                message: "Debes introducir un nombre."
            });
            return;
        }

        if (!playerId) {
            playerId = generateId("player_");
        }

        let player = connectedPlayers.get(playerId);

        let reconnected = false;

        if (player) {

            reconnected = true;

            if (
                player.socketId &&
                player.socketId !== socket.id
            ) {
                const oldSocketId = player.socketId;

                if (io.sockets.sockets.has(oldSocketId)) {
                    io.to(oldSocketId).emit("sessionReplaced");
                }
            }

            if (player.disconnectTimer) {
                clearTimeout(player.disconnectTimer);
                player.disconnectTimer = null;
            }

            player.socketId = socket.id;
            player.disconnectedAt = null;
            player.name = name;

        } else {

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

            connectedPlayers.set(playerId, player);
        }

        socket.data.playerId = playerId;

        socket.emit("playerRegistered", {
            playerId,
            name: player.name,
            reconnected
        });

        const room = getRoomForPlayer(playerId);

        if (room) {
            emitRoomState(room);
        }

        console.log(
            `Jugador registrado: ${player.name} (${playerId})`
        );
    });


    // ==================================================
    // LISTA DE SALAS
    // ==================================================

    socket.on("requestRoomList", () => {

        const roomsList = [...rooms.values()].map(room => ({
            id: room.id,
            name: room.name,
            type: room.type,
            maxPlayers: room.maxPlayers,
            currentPlayers: room.players.length,
            state: room.state,
            category: room.category
                ? room.category.name
                : null
        }));

        socket.emit("roomList", {
            rooms: roomsList,
            maxRooms: MAX_ROOMS,
            usedRooms: rooms.size,
            freeRooms: MAX_ROOMS - rooms.size
        });
    });


    // ==================================================
    // LISTA DE CATEGORÍAS
    // ==================================================

    socket.on("requestCategories", () => {

        const categories = getCategories().map(category => ({
            id: category.id,
            name: category.name,
            characterCount: Object.keys(
                category.characters
            ).length
        }));

        socket.emit("categoriesList", categories);
    });


    // ==================================================
    // CREAR SALA
    // ==================================================

    socket.on("createRoom", data => {

        const playerId = socket.data.playerId;
        const player = getPlayer(playerId);

        if (!player) {
            socket.emit("serverError", {
                message: "Primero debes registrarte."
            });
            return;
        }

        const result = createRoom(player, data || {});

        if (!result.success) {
            socket.emit("serverError", {
                message: result.message
            });
            return;
        }

        const room = result.room;

        socket.emit("roomCreated", {
            room: getRoomState(room)
        });

        emitRoomState(room);
    });


    // ==================================================
    // SELECCIONAR CATEGORÍA
    // ==================================================

    socket.on("selectCategory", data => {

        const playerId = socket.data.playerId;
        const player = getPlayer(playerId);

        if (!player) return;

        const room = getRoomForPlayer(playerId);

        if (!room) {
            socket.emit("serverError", {
                message: "No estás dentro de una sala."
            });
            return;
        }

        if (!isHost(playerId, room)) {
            socket.emit("serverError", {
                message: "Solo el anfitrión puede cambiar la categoría."
            });
            return;
        }

        if (room.state !== "lobby") {
            socket.emit("serverError", {
                message: "No puedes cambiar la categoría durante una partida."
            });
            return;
        }

        const categoryId = String(data?.categoryId || "").trim();

        if (!categoryId) {
            socket.emit("serverError", {
                message: "Categoría inválida."
            });
            return;
        }

        const category = getCategoryById(categoryId);

        if (!category) {
            socket.emit("serverError", {
                message: "La categoría seleccionada no existe."
            });
            return;
        }

        const characterCount = Object.keys(
            category.characters
        ).length;

        if (characterCount < 1) {
            socket.emit("serverError", {
                message: "La categoría no tiene personajes."
            });
            return;
        }

        if (characterCount > 15) {
            socket.emit("serverError", {
                message: "La categoría tiene más de 15 personajes."
            });
            return;
        }

        room.category = {
            id: category.id,
            name: category.name,
            characters: category.characters
        };

        emitRoomState(room);
    });


    // ==================================================
    // UNIRSE A SALA PÚBLICA
    // ==================================================

    socket.on("joinPublicRoom", data => {

        const playerId = socket.data.playerId;
        const player = getPlayer(playerId);

        if (!player) return;

        if (player.roomId || player.queueRoomId) {
            socket.emit("serverError", {
                message: "Ya estás dentro de una sala o en una cola."
            });
            return;
        }

        const room = rooms.get(String(data?.roomId || ""));

        if (!room) {
            socket.emit("serverError", {
                message: "La sala no existe."
            });
            return;
        }

        if (room.type !== "public") {
            socket.emit("serverError", {
                message: "Esta sala es privada."
            });
            return;
        }

        if (room.state !== "lobby") {
            socket.emit("serverError", {
                message: "La partida ya comenzó."
            });
            return;
        }

        if (room.players.length >= room.maxPlayers) {
            socket.emit("serverError", {
                message: "La sala está llena."
            });
            return;
        }

        if (!room.queue.includes(playerId)) {
            room.queue.push(playerId);
        }

        player.queueRoomId = room.id;

        emitRoomState(room);

        socket.emit("joinRequestSent", {
            roomId: room.id
        });
    });


    // ==================================================
    // UNIRSE A SALA PRIVADA
    // ==================================================

    socket.on("joinPrivateRoom", data => {

        const playerId = socket.data.playerId;
        const player = getPlayer(playerId);

        if (!player) return;

        if (player.roomId || player.queueRoomId) {
            socket.emit("serverError", {
                message: "Ya estás dentro de una sala o en una cola."
            });
            return;
        }

        const code = String(data?.code || "")
            .trim()
            .toUpperCase();

        const room = [...rooms.values()].find(
            room => room.code === code
        );

        if (!room) {
            socket.emit("serverError", {
                message: "Código incorrecto."
            });
            return;
        }

        if (room.type !== "private") {
            socket.emit("serverError", {
                message: "Esta sala no es privada."
            });
            return;
        }

        if (room.state !== "lobby") {
            socket.emit("serverError", {
                message: "La partida ya comenzó."
            });
            return;
        }

        if (room.players.length >= room.maxPlayers) {
            socket.emit("serverError", {
                message: "La sala está llena."
            });
            return;
        }

        if (!room.queue.includes(playerId)) {
            room.queue.push(playerId);
        }

        player.queueRoomId = room.id;

        emitRoomState(room);

        socket.emit("joinRequestSent", {
            roomId: room.id
        });
    });


    // ==================================================
    // CANCELAR SOLICITUD
    // ==================================================

    socket.on("cancelJoinRequest", () => {

        const playerId = socket.data.playerId;
        const player = getPlayer(playerId);

        if (!player || !player.queueRoomId) return;

        const room = rooms.get(player.queueRoomId);

        if (room) {
            room.queue = room.queue.filter(
                id => id !== playerId
            );

            emitRoomState(room);
        }

        player.queueRoomId = null;
    });


    // ==================================================
    // ACEPTAR SOLICITUD
    // ==================================================

    socket.on("acceptJoinRequest", data => {

        const hostId = socket.data.playerId;
        const host = getPlayer(hostId);

        if (!host) return;

        const room = getRoomForPlayer(hostId);

        if (!room) return;

        if (!isHost(hostId, room)) {
            socket.emit("serverError", {
                message: "Solo el anfitrión puede aceptar jugadores."
            });
            return;
        }

        if (room.state !== "lobby") {
            socket.emit("serverError", {
                message: "La partida ya comenzó."
            });
            return;
        }

        const playerId = String(data?.playerId || "");

        if (!room.queue.includes(playerId)) {
            return;
        }

        if (room.players.length >= room.maxPlayers) {
            socket.emit("serverError", {
                message: "La sala ya está llena."
            });
            return;
        }

        const player = getPlayer(playerId);

        if (!player) {
            room.queue = room.queue.filter(
                id => id !== playerId
            );

            emitRoomState(room);
            return;
        }

        room.queue = room.queue.filter(
            id => id !== playerId
        );

        player.queueRoomId = null;
        player.roomId = room.id;

        room.players.push(playerId);

        emitRoomState(room);
    });


    // ==================================================
    // RECHAZAR SOLICITUD
    // ==================================================

    socket.on("rejectJoinRequest", data => {

        const hostId = socket.data.playerId;
        const room = getRoomForPlayer(hostId);

        if (!room) return;

        if (!isHost(hostId, room)) {
            socket.emit("serverError", {
                message: "Solo el anfitrión puede rechazar jugadores."
            });
            return;
        }

        const playerId = String(data?.playerId || "");

        room.queue = room.queue.filter(
            id => id !== playerId
        );

        const player = getPlayer(playerId);

        if (player && player.queueRoomId === room.id) {
            player.queueRoomId = null;
        }

        emitRoomState(room);
    });


    // ==================================================
    // EXPULSAR
    // ==================================================

    socket.on("kickPlayer", data => {

        const hostId = socket.data.playerId;
        const room = getRoomForPlayer(hostId);

        if (!room) return;

        if (!isHost(hostId, room)) {
            socket.emit("serverError", {
                message: "Solo el anfitrión puede expulsar jugadores."
            });
            return;
        }

        const playerId = String(data?.playerId || "");

        if (playerId === hostId) {
            return;
        }

        if (!room.players.includes(playerId)) {
            return;
        }

        room.players = room.players.filter(
            id => id !== playerId
        );

        const player = getPlayer(playerId);

        if (player) {
            player.roomId = null;
            player.queueRoomId = null;
            player.currentGamePoints = 0;
            player.totalPoints = 0;

            if (player.socketId) {
                io.to(player.socketId).emit("kickedFromRoom");
            }
        }

        emitRoomState(room);
    });


    // ==================================================
    // SALIR DE SALA
    // ==================================================

    socket.on("leaveRoom", () => {

        const playerId = socket.data.playerId;
        const player = getPlayer(playerId);

        if (!player) return;

        const room = getRoomForPlayer(playerId);

        if (!room) {
            player.roomId = null;
            player.queueRoomId = null;

            socket.emit("leftRoom");
            return;
        }

        if (room.hostId === playerId) {
            socket.emit("serverError", {
                message: "El anfitrión debe cerrar la sala."
            });
            return;
        }

        room.players = room.players.filter(
            id => id !== playerId
        );

        room.queue = room.queue.filter(
            id => id !== playerId
        );

        player.roomId = null;
        player.queueRoomId = null;

        player.currentGamePoints = 0;
        player.totalPoints = 0;

        socket.emit("leftRoom");

        emitRoomState(room);
    });


    // ==================================================
    // CERRAR SALA
    // ==================================================

    socket.on("closeRoom", () => {

        const playerId = socket.data.playerId;
        const room = getRoomForPlayer(playerId);

        if (!room) return;

        if (!isHost(playerId, room)) {
            socket.emit("serverError", {
                message: "Solo el anfitrión puede cerrar la sala."
            });
            return;
        }

        for (const id of room.players) {
            const player = getPlayer(id);

            if (!player) continue;

            player.roomId = null;
            player.queueRoomId = null;
            player.currentGamePoints = 0;
            player.totalPoints = 0;

            if (player.socketId) {
                io.to(player.socketId).emit("roomClosed");
            }
        }

        for (const id of room.queue) {
            const player = getPlayer(id);

            if (!player) continue;

            player.roomId = null;
            player.queueRoomId = null;

            if (player.socketId) {
                io.to(player.socketId).emit("roomClosed");
            }
        }

        rooms.delete(room.id);
    });


    // ==================================================
    // INICIAR PARTIDA
    // ==================================================

    socket.on("startGame", () => {

        const playerId = socket.data.playerId;
        const room = getRoomForPlayer(playerId);

        if (!room) {
            socket.emit("serverError", {
                message: "No estás dentro de una sala."
            });
            return;
        }

        if (!isHost(playerId, room)) {
            socket.emit("serverError", {
                message: "Solo el anfitrión puede iniciar la partida."
            });
            return;
        }

        if (room.state !== "lobby") {
            socket.emit("serverError", {
                message: "La partida ya comenzó."
            });
            return;
        }

        if (room.players.length < MIN_PLAYERS_PER_ROOM) {
            socket.emit("serverError", {
                message: `Se necesitan al menos ${MIN_PLAYERS_PER_ROOM} jugadores.`
            });
            return;
        }

        if (!room.category) {
            socket.emit("serverError", {
                message: "Debes seleccionar una categoría."
            });
            return;
        }

        room.state = "playing";

        room.game = {
            state: "playing",

            round: 1,

            turnIndex: 0,

            turnPlayerId: room.players[0],

            turnStartedAt: Date.now(),

            guessingUnlockedAt: null
        };

        for (const id of room.players) {
            const player = getPlayer(id);

            if (player) {
                player.currentGamePoints = 0;
            }
        }

        emitRoomState(room);

        for (const id of room.players) {
            const player = getPlayer(id);

            if (
                player &&
                player.socketId &&
                io.sockets.sockets.has(player.socketId)
            ) {
                io.to(player.socketId).emit("gameStarted", {
                    category: {
                        id: room.category.id,
                        name: room.category.name,
                        characterCount: Object.keys(
                            room.category.characters
                        ).length
                    }
                });
            }
        }
    });


    // ==================================================
    // DESCONEXIÓN
    // ==================================================

    socket.on("disconnect", () => {

        const playerId = socket.data.playerId;

        if (!playerId) {
            console.log("Socket desconectado:", socket.id);
            return;
        }

        const player = getPlayer(playerId);

        if (!player) return;

        // Si ya se reconectó con otro socket,
        // esta desconexión corresponde al socket antiguo.
        if (player.socketId !== socket.id) {
            return;
        }

        player.socketId = null;
        player.disconnectedAt = Date.now();

        const room = getRoomForPlayer(playerId);

        if (room) {
            emitRoomState(room);
        }

        player.disconnectTimer = setTimeout(() => {

            const currentPlayer = getPlayer(playerId);

            if (!currentPlayer) return;

            if (currentPlayer.socketId) {
                return;
            }

            const currentRoom = getRoomForPlayer(playerId);

            if (currentRoom) {

                if (currentRoom.hostId === playerId) {

                    for (const id of currentRoom.players) {
                        const otherPlayer = getPlayer(id);

                        if (otherPlayer) {
                            otherPlayer.roomId = null;
                            otherPlayer.queueRoomId = null;
                            otherPlayer.currentGamePoints = 0;
                            otherPlayer.totalPoints = 0;

                            if (otherPlayer.socketId) {
                                io.to(otherPlayer.socketId).emit(
                                    "roomClosed"
                                );
                            }
                        }
                    }

                    for (const id of currentRoom.queue) {
                        const queuePlayer = getPlayer(id);

                        if (queuePlayer) {
                            queuePlayer.roomId = null;
                            queuePlayer.queueRoomId = null;

                            if (queuePlayer.socketId) {
                                io.to(queuePlayer.socketId).emit(
                                    "roomClosed"
                                );
                            }
                        }
                    }

                    rooms.delete(currentRoom.id);

                } else {

                    currentRoom.players =
                        currentRoom.players.filter(
                            id => id !== playerId
                        );

                    currentRoom.queue =
                        currentRoom.queue.filter(
                            id => id !== playerId
                        );

                    emitRoomState(currentRoom);
                }
            }

            connectedPlayers.delete(playerId);

        }, DISCONNECT_GRACE_PERIOD);

        console.log(
            `Jugador desconectado temporalmente: ${player.name}`
        );
    });
});


// ======================================================
// INICIAR SERVIDOR
// ======================================================

server.listen(PORT, () => {
    console.log(`Servidor ejecutándose en puerto ${PORT}`);
    console.log(`Categorías disponibles: ${getCategories().length}`);
});
