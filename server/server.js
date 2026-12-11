const express = require("express");
const http = require("http");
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

app.use(express.static("public"));

app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        connectedPlayers: connectedPlayers.size,
        rooms: rooms.size,
        maxRooms: MAX_ROOMS
    });
});

function generateRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    let code;

    do {
        code = "";

        for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
            code += chars[Math.floor(Math.random() * chars.length)];
        }
    } while (findRoomByCode(code));

    return code;
}

function findRoomByCode(code) {
    if (!code) return null;

    const normalizedCode = code.toUpperCase();

    for (const room of rooms.values()) {
        if (room.code === normalizedCode) {
            return room;
        }
    }

    return null;
}

function getRoomPlayerData(room) {
    return room.players
        .map((socketId, index) => {
            const player = connectedPlayers.get(socketId);

            if (!player) {
                return null;
            }

            return {
                id: socketId,
                name: player.name,
                order: index + 1,
                isHost: socketId === room.hostId,
                currentGamePoints: player.currentGamePoints || 0,
                totalPoints: player.totalPoints || 0
            };
        })
        .filter(Boolean);
}

function getRoomState(room) {
    return {
        id: room.id,
        code: room.code,
        name: room.name,
        type: room.type,
        maxPlayers: room.maxPlayers,
        hostId: room.hostId,
        players: getRoomPlayerData(room),
        playerCount: room.players.length
    };
}

function sendRoomState(room) {
    if (!room) return;

    io.to(room.id).emit("roomState", getRoomState(room));
}

function sendRoomList() {
    const publicRooms = [];

    for (const room of rooms.values()) {
        if (room.type !== "public") continue;

        publicRooms.push({
            id: room.id,
            name: room.name,
            hostId: room.hostId,
            playerCount: room.players.length,
            maxPlayers: room.maxPlayers,
            type: room.type
        });
    }

    io.emit("roomList", publicRooms);
}

function removeSocketFromRoom(socketId, room) {
    const index = room.players.indexOf(socketId);

    if (index !== -1) {
        room.players.splice(index, 1);
    }
}

function closeRoom(roomId) {
    const room = rooms.get(roomId);

    if (!room) return;

    for (const socketId of room.players) {
        const player = connectedPlayers.get(socketId);

        if (player) {
            player.roomId = null;
            player.currentGamePoints = 0;
            player.totalPoints = 0;
        }

        const playerSocket = io.sockets.sockets.get(socketId);

        if (playerSocket) {
            playerSocket.leave(room.id);
            playerSocket.emit("roomClosed");
        }
    }

    rooms.delete(roomId);

    sendRoomList();
}

function leaveRoom(socketId, silent = false) {
    const player = connectedPlayers.get(socketId);

    if (!player || !player.roomId) {
        return;
    }

    const room = rooms.get(player.roomId);

    if (!room) {
        player.roomId = null;
        return;
    }

    const wasHost = room.hostId === socketId;

    if (wasHost) {
        closeRoom(room.id);
        return;
    }

    removeSocketFromRoom(socketId, room);

    player.roomId = null;
    player.currentGamePoints = 0;
    player.totalPoints = 0;

    const socket = io.sockets.sockets.get(socketId);

    if (socket) {
        socket.leave(room.id);

        if (!silent) {
            socket.emit("leftRoom");
        }
    }

    sendRoomState(room);
    sendRoomList();
}

io.on("connection", (socket) => {
    console.log(`Jugador conectado: ${socket.id}`);

    socket.on("registerPlayer", ({ name }) => {
        if (typeof name !== "string") {
            socket.emit("serverError", "Nombre inválido.");
            return;
        }

        const cleanName = name.trim();

        if (cleanName.length < 2 || cleanName.length > 20) {
            socket.emit(
                "serverError",
                "El nombre debe tener entre 2 y 20 caracteres."
            );
            return;
        }

        connectedPlayers.set(socket.id, {
            socketId: socket.id,
            name: cleanName,
            roomId: null,
            currentGamePoints: 0,
            totalPoints: 0
        });

        socket.emit("playerRegistered", {
            name: cleanName
        });

        sendRoomList();
    });

    socket.on("requestRoomList", () => {
        sendRoomList();
    });

    socket.on("createRoom", ({ name, type, maxPlayers }) => {
        const player = connectedPlayers.get(socket.id);

        if (!player) {
            socket.emit(
                "serverError",
                "Primero debes guardar tu nombre."
            );
            return;
        }

        if (player.roomId) {
            socket.emit(
                "serverError",
                "Ya estás dentro de una sala."
            );
            return;
        }

        if (rooms.size >= MAX_ROOMS) {
            socket.emit(
                "serverError",
                "No hay salas disponibles."
            );
            return;
        }

        if (typeof name !== "string") {
            socket.emit(
                "serverError",
                "Nombre de sala inválido."
            );
            return;
        }

        const cleanName = name.trim();

        if (cleanName.length < 2 || cleanName.length > 30) {
            socket.emit(
                "serverError",
                "El nombre de la sala debe tener entre 2 y 30 caracteres."
            );
            return;
        }

        if (type !== "public" && type !== "private") {
            socket.emit(
                "serverError",
                "Tipo de sala inválido."
            );
            return;
        }

        const parsedMaxPlayers = Number(maxPlayers);

        if (
            !Number.isInteger(parsedMaxPlayers) ||
            parsedMaxPlayers < MIN_PLAYERS_PER_ROOM ||
            parsedMaxPlayers > MAX_PLAYERS_PER_ROOM
        ) {
            socket.emit(
                "serverError",
                "La sala debe tener entre 2 y 6 jugadores."
            );
            return;
        }

        const roomId = `room_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 8)}`;

        const room = {
            id: roomId,
            code: generateRoomCode(),
            name: cleanName,
            type,
            maxPlayers: parsedMaxPlayers,
            hostId: socket.id,
            players: [socket.id],
            createdAt: Date.now()
        };

        rooms.set(room.id, room);

        player.roomId = room.id;
        player.currentGamePoints = 0;
        player.totalPoints = 0;

        socket.join(room.id);

        sendRoomState(room);
        sendRoomList();
    });

    socket.on("joinPublicRoom", ({ roomId }) => {
        const player = connectedPlayers.get(socket.id);

        if (!player) {
            socket.emit(
                "serverError",
                "Primero debes guardar tu nombre."
            );
            return;
        }

        if (player.roomId) {
            socket.emit(
                "serverError",
                "Ya estás dentro de una sala."
            );
            return;
        }

        const room = rooms.get(roomId);

        if (!room) {
            socket.emit(
                "serverError",
                "La sala ya no existe."
            );
            sendRoomList();
            return;
        }

        if (room.type !== "public") {
            socket.emit(
                "serverError",
                "Esta sala no es pública."
            );
            return;
        }

        if (room.players.length >= room.maxPlayers) {
            socket.emit(
                "serverError",
                "La sala está llena."
            );
            return;
        }

        room.players.push(socket.id);

        player.roomId = room.id;
        player.currentGamePoints = 0;
        player.totalPoints = 0;

        socket.join(room.id);

        sendRoomState(room);
        sendRoomList();
    });

    socket.on("joinPrivateRoom", ({ code }) => {
        const player = connectedPlayers.get(socket.id);

        if (!player) {
            socket.emit(
                "serverError",
                "Primero debes guardar tu nombre."
            );
            return;
        }

        if (player.roomId) {
            socket.emit(
                "serverError",
                "Ya estás dentro de una sala."
            );
            return;
        }

        if (typeof code !== "string") {
            socket.emit(
                "serverError",
                "Código inválido."
            );
            return;
        }

        const room = findRoomByCode(code.trim());

        if (!room) {
            socket.emit(
                "serverError",
                "No existe una sala con ese código."
            );
            return;
        }

        if (room.type !== "private") {
            socket.emit(
                "serverError",
                "Esta sala no es privada."
            );
            return;
        }

        if (room.players.length >= room.maxPlayers) {
            socket.emit(
                "serverError",
                "La sala está llena."
            );
            return;
        }

        room.players.push(socket.id);

        player.roomId = room.id;
        player.currentGamePoints = 0;
        player.totalPoints = 0;

        socket.join(room.id);

        sendRoomState(room);
        sendRoomList();
    });

    socket.on("leaveRoom", () => {
        const player = connectedPlayers.get(socket.id);

        if (!player || !player.roomId) {
            return;
        }

        const room = rooms.get(player.roomId);

        if (!room) {
            player.roomId = null;
            socket.emit("leftRoom");
            return;
        }

        if (room.hostId === socket.id) {
            socket.emit(
                "serverError",
                "El anfitrión debe cerrar la sala."
            );
            return;
        }

        leaveRoom(socket.id);
    });

    socket.on("closeRoom", () => {
        const player = connectedPlayers.get(socket.id);

        if (!player || !player.roomId) {
            return;
        }

        const room = rooms.get(player.roomId);

        if (!room) {
            player.roomId = null;
            return;
        }

        if (room.hostId !== socket.id) {
            socket.emit(
                "serverError",
                "Solo el anfitrión puede cerrar la sala."
            );
            return;
        }

        closeRoom(room.id);
    });

    socket.on("disconnect", () => {
        console.log(`Jugador desconectado: ${socket.id}`);

        const player = connectedPlayers.get(socket.id);

        if (player && player.roomId) {
            leaveRoom(socket.id, true);
        }

        connectedPlayers.delete(socket.id);

        sendRoomList();
    });
});

server.listen(PORT, () => {
    console.log(`Servidor iniciado en el puerto ${PORT}`);
});
