const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.json());

const publicPath = path.join(__dirname, "..", "public");

app.use(express.static(publicPath));


/*
 * ========================================
 * CONFIGURACIÓN
 * ========================================
 */

const MAX_ROOMS = 3;

const MIN_PLAYERS_PER_ROOM = 2;
const MAX_PLAYERS_PER_ROOM = 6;

const ROOM_CODE_LENGTH = 6;


/*
 * ========================================
 * JUGADORES
 * ========================================
 *
 * socket.id -> jugador
 */

const connectedPlayers = new Map();


/*
 * ========================================
 * SALAS
 * ========================================
 *
 * roomId -> sala
 */

const rooms = new Map();


/*
 * ========================================
 * RUTAS
 * ========================================
 */

app.get("/", (req, res) => {

    res.sendFile(
        path.join(publicPath, "index.html")
    );
});


app.get("/health", (req, res) => {

    res.json({

        ok: true,

        project:
            "Adivina Quien Coso Soy",

        server:
            "online",

        connectedPlayers:
            connectedPlayers.size,

        rooms:
            rooms.size,

        maxRooms:
            MAX_ROOMS
    });
});


/*
 * ========================================
 * SOCKET.IO
 * ========================================
 */

io.on("connection", (socket) => {

    console.log(
        `Nueva conexión: ${socket.id}`
    );


    /*
     * ------------------------------------
     * REGISTRAR JUGADOR
     * ------------------------------------
     */

    socket.on(
        "registerPlayer",
        (playerName) => {

            if (
                typeof playerName !==
                "string"
            ) {
                return;
            }

            const name =
                playerName.trim();

            if (
                !name ||
                name.length < 2 ||
                name.length > 20
            ) {
                return;
            }


            /*
             * Si ya estaba registrado,
             * actualizamos su nombre.
             */

            const existingPlayer =
                connectedPlayers.get(
                    socket.id
                );


            connectedPlayers.set(
                socket.id,
                {
                    socketId:
                        socket.id,

                    name:
                        name,

                    roomId:
                        existingPlayer
                            ? existingPlayer.roomId
                            : null
                }
            );


            console.log(
                `Jugador registrado: ${name} (${socket.id})`
            );


            sendRoomList();
        }
    );


    /*
     * ------------------------------------
     * SOLICITAR LISTA DE SALAS
     * ------------------------------------
     */

    socket.on(
        "requestRoomList",
        () => {

            sendRoomList();
        }
    );


    /*
     * ------------------------------------
     * CREAR SALA
     * ------------------------------------
     */

    socket.on(
        "createRoom",
        (roomData) => {

            const player =
                connectedPlayers.get(
                    socket.id
                );


            if (!player) {

                sendError(
                    socket,
                    "Primero debes guardar tu nombre."
                );

                return;
            }


            /*
             * No permitimos crear otra sala
             * mientras el jugador ya está
             * dentro de una.
             */

            if (player.roomId) {

                sendError(
                    socket,
                    "Ya estás dentro de una sala."
                );

                return;
            }


            /*
             * Límite de salas normales.
             */

            if (
                rooms.size >=
                MAX_ROOMS
            ) {

                sendError(
                    socket,
                    "No hay salas disponibles."
                );

                return;
            }


            if (
                !roomData ||
                typeof roomData !==
                "object"
            ) {

                sendError(
                    socket,
                    "Datos de sala inválidos."
                );

                return;
            }


            const roomName =
                typeof roomData.name ===
                "string"
                    ? roomData.name.trim()
                    : "";


            const roomType =
                roomData.type ===
                "private"
                    ? "private"
                    : "public";


            const maxPlayers =
                Number(
                    roomData.maxPlayers
                );


            /*
             * Validar nombre.
             */

            if (
                roomName.length < 1 ||
                roomName.length > 30
            ) {

                sendError(
                    socket,
                    "El nombre de la sala debe tener entre 1 y 30 caracteres."
                );

                return;
            }


            /*
             * Validar cantidad máxima.
             */

            if (
                !Number.isInteger(
                    maxPlayers
                ) ||
                maxPlayers <
                    MIN_PLAYERS_PER_ROOM ||
                maxPlayers >
                    MAX_PLAYERS_PER_ROOM
            ) {

                sendError(
                    socket,
                    "La sala debe permitir entre 2 y 6 jugadores."
                );

                return;
            }


            /*
             * Crear código único.
             */

            const code =
                generateRoomCode();


            /*
             * Crear identificador interno.
             */

            const roomId =
                generateRoomId();


            const room = {

                id:
                    roomId,

                code:
                    code,

                name:
                    roomName,

                type:
                    roomType,

                maxPlayers:
                    maxPlayers,

                hostId:
                    socket.id,

                players:
                    [socket.id],

                createdAt:
                    Date.now()
            };


            rooms.set(
                roomId,
                room
            );


            /*
             * Asociar jugador a la sala.
             */

            player.roomId =
                roomId;


            socket.join(roomId);


            console.log(
                `Sala creada: ${roomName} (${code})`
            );


            sendRoomState(
                room
            );

            sendRoomList();
        }
    );


    /*
     * ------------------------------------
     * UNIRSE A SALA PÚBLICA
     * ------------------------------------
     */

    socket.on(
        "joinPublicRoom",
        (roomId) => {

            const player =
                connectedPlayers.get(
                    socket.id
                );


            if (!player) {

                sendError(
                    socket,
                    "Primero debes guardar tu nombre."
                );

                return;
            }


            if (player.roomId) {

                sendError(
                    socket,
                    "Ya estás dentro de una sala."
                );

                return;
            }


            const room =
                rooms.get(roomId);


            if (!room) {

                sendError(
                    socket,
                    "La sala ya no existe."
                );

                sendRoomList();

                return;
            }


            if (
                room.type !==
                "public"
            ) {

                sendError(
                    socket,
                    "Esta sala es privada."
                );

                return;
            }


            if (
                room.players.length >=
                room.maxPlayers
            ) {

                sendError(
                    socket,
                    "La sala está llena."
                );

                sendRoomList();

                return;
            }


            addPlayerToRoom(
                socket,
                player,
                room
            );
        }
    );


    /*
     * ------------------------------------
     * UNIRSE CON CÓDIGO
     * ------------------------------------
     */

    socket.on(
        "joinPrivateRoom",
        (roomCode) => {

            const player =
                connectedPlayers.get(
                    socket.id
                );


            if (!player) {

                sendError(
                    socket,
                    "Primero debes guardar tu nombre."
                );

                return;
            }


            if (player.roomId) {

                sendError(
                    socket,
                    "Ya estás dentro de una sala."
                );

                return;
            }


            if (
                typeof roomCode !==
                "string"
            ) {

                sendError(
                    socket,
                    "Código inválido."
                );

                return;
            }


            const code =
                roomCode
                    .trim()
                    .toUpperCase();


            const room =
                findRoomByCode(code);


            if (!room) {

                sendError(
                    socket,
                    "No existe una sala con ese código."
                );

                return;
            }


            if (
                room.type !==
                "private"
            ) {

                sendError(
                    socket,
                    "Esta sala no requiere código."
                );

                return;
            }


            if (
                room.players.length >=
                room.maxPlayers
            ) {

                sendError(
                    socket,
                    "La sala está llena."
                );

                return;
            }


            addPlayerToRoom(
                socket,
                player,
                room
            );
        }
    );


    /*
     * ------------------------------------
     * SALIR DE SALA
     * ------------------------------------
     */

    socket.on(
        "leaveRoom",
        () => {

            const player =
                connectedPlayers.get(
                    socket.id
                );


            if (!player) {
                return;
            }


            if (!player.roomId) {
                return;
            }


            leaveRoom(
                socket.id
            );
        }
    );


    /*
     * ------------------------------------
     * CERRAR SALA
     * ------------------------------------
     */

    socket.on(
        "closeRoom",
        () => {

            const player =
                connectedPlayers.get(
                    socket.id
                );


            if (!player) {
                return;
            }


            if (!player.roomId) {

                sendError(
                    socket,
                    "No estás dentro de una sala."
                );

                return;
            }


            const room =
                rooms.get(
                    player.roomId
                );


            if (!room) {

                player.roomId =
                    null;

                return;
            }


            /*
             * Solo el host puede
             * cerrar la sala.
             */

            if (
                room.hostId !==
                socket.id
            ) {

                sendError(
                    socket,
                    "Solo el anfitrión puede cerrar la sala."
                );

                return;
            }


            closeRoom(
                room.id
            );
        }
    );


    /*
     * ------------------------------------
     * DESCONECTAR
     * ------------------------------------
     */

    socket.on(
        "disconnect",
        () => {

            const player =
                connectedPlayers.get(
                    socket.id
                );


            if (player) {

                console.log(
                    `Jugador desconectado: ${player.name} (${socket.id})`
                );


                /*
                 * Si estaba dentro de una
                 * sala, lo eliminamos.
                 */

                if (player.roomId) {

                    leaveRoom(
                        socket.id,
                        true
                    );
                }


                connectedPlayers.delete(
                    socket.id
                );

            } else {

                console.log(
                    `Conexión desconectada: ${socket.id}`
                );
            }


            sendRoomList();
        }
    );
});


/*
 * ========================================
 * FUNCIONES DE SALAS
 * ========================================
 */


/*
 * Agregar jugador a una sala.
 */

function addPlayerToRoom(
    socket,
    player,
    room
) {

    if (
        room.players.includes(
            socket.id
        )
    ) {
        return;
    }


    if (
        room.players.length >=
        room.maxPlayers
    ) {

        sendError(
            socket,
            "La sala está llena."
        );

        return;
    }


    room.players.push(
        socket.id
    );


    player.roomId =
        room.id;


    socket.join(
        room.id
    );


    console.log(
        `${player.name} entró a la sala ${room.name}`
    );


    sendRoomState(
        room
    );

    sendRoomList();
}


/*
 * Eliminar jugador de una sala.
 *
 * silent = true cuando el jugador
 * se desconectó completamente.
 */

function leaveRoom(
    socketId,
    silent = false
) {

    const player =
        connectedPlayers.get(
            socketId
        );


    if (!player) {
        return;
    }


    const roomId =
        player.roomId;


    if (!roomId) {
        return;
    }


    const room =
        rooms.get(roomId);


    /*
     * Primero quitamos la referencia
     * de la sala al jugador.
     */

    player.roomId =
        null;


    /*
     * Si la sala ya no existe,
     * simplemente avisamos al cliente
     * si sigue conectado.
     */

    if (!room) {

        if (!silent) {

            const socket =
                io.sockets.sockets.get(
                    socketId
                );


            if (socket) {

                socket.emit(
                    "leftRoom"
                );
            }
        }

        return;
    }


    /*
     * Eliminar jugador de la sala.
     */

    room.players =
        room.players.filter(
            (id) =>
                id !== socketId
        );


    const socket =
        io.sockets.sockets.get(
            socketId
        );


    if (socket) {

        socket.leave(
            roomId
        );
    }


    /*
     * Si el host sale, cerramos
     * la sala.
     *
     * Esto será reemplazado más adelante
     * cuando implementemos la gestión
     * completa del host.
     */

    if (
        room.hostId ===
        socketId
    ) {

        closeRoom(
            room.id
        );

        return;
    }


    /*
     * Avisar al jugador que salió
     * solamente si sigue conectado.
     */

    if (
        !silent &&
        socket
    ) {

        socket.emit(
            "leftRoom"
        );
    }


    /*
     * Si la sala queda vacía,
     * también se elimina.
     */

    if (
        room.players.length === 0
    ) {

        rooms.delete(
            room.id
        );

        sendRoomList();

        return;
    }


    /*
     * Actualizar al resto de jugadores.
     */

    sendRoomState(
        room
    );

    sendRoomList();
}


/*
 * Cerrar una sala.
 */

function closeRoom(
    roomId
) {

    const room =
        rooms.get(roomId);


    if (!room) {
        return;
    }


    /*
     * Copiamos los jugadores antes
     * de modificar sus referencias.
     */

    const playerIds =
        [...room.players];


    for (
        const socketId
        of playerIds
    ) {

        const player =
            connectedPlayers.get(
                socketId
            );


        if (player) {

            player.roomId =
                null;
        }


        const socket =
            io.sockets.sockets.get(
                socketId
            );


        if (socket) {

            socket.leave(
                roomId
            );


            socket.emit(
                "roomClosed"
            );
        }
    }


    rooms.delete(
        roomId
    );


    console.log(
        `Sala cerrada: ${room.name}`
    );


    sendRoomList();
}


/*
 * ========================================
 * INFORMACIÓN DE SALA
 * ========================================
 */

function sendRoomState(
    room
) {

    const players =
        room.players
            .map(
                (socketId) =>
                    connectedPlayers.get(
                        socketId
                    )
            )
            .filter(Boolean)
            .map(
                (player) => ({

                    socketId:
                        player.socketId,

                    name:
                        player.name,

                    isHost:
                        player.socketId ===
                        room.hostId
                })
            );


    const publicRoomData = {

        id:
            room.id,

        code:
            room.code,

        name:
            room.name,

        type:
            room.type,

        maxPlayers:
            room.maxPlayers,

        hostId:
            room.hostId,

        players:
            players
    };


    io.to(
        room.id
    ).emit(
        "roomState",
        publicRoomData
    );
}


/*
 * Enviar lista de salas públicas.
 */

function sendRoomList() {

    const publicRooms =
        Array.from(
            rooms.values()
        )
        .filter(
            (room) =>
                room.type ===
                "public"
        )
        .map(
            (room) => ({

                id:
                    room.id,

                name:
                    room.name,

                maxPlayers:
                    room.maxPlayers,

                currentPlayers:
                    room.players.length
            })
        );


    io.emit(
        "roomList",
        publicRooms
    );
}


/*
 * ========================================
 * UTILIDADES
 * ========================================
 */

function sendError(
    socket,
    message
) {

    socket.emit(
        "serverError",
        {
            message:
                message
        }
    );
}


/*
 * Código de sala.
 */

function generateRoomCode() {

    const characters =
        "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";


    let code;


    do {

        code = "";


        for (
            let i = 0;
            i < ROOM_CODE_LENGTH;
            i++
        ) {

            const index =
                Math.floor(
                    Math.random() *
                    characters.length
                );


            code +=
                characters[index];
        }

    } while (
        findRoomByCode(code)
    );


    return code;
}


/*
 * ID interno de sala.
 */

function generateRoomId() {

    let id;


    do {

        id =
            Math.random()
                .toString(36)
                .substring(
                    2,
                    10
                );

    } while (
        rooms.has(id)
    );


    return id;
}


/*
 * Buscar sala por código.
 */

function findRoomByCode(
    code
) {

    return Array.from(
        rooms.values()
    ).find(
        (room) =>
            room.code === code
    );
}


/*
 * ========================================
 * INICIAR SERVIDOR
 * ========================================
 */

server.listen(
    PORT,
    () => {

        console.log(
            "----------------------------------------"
        );

        console.log(
            "Adivina Quien Coso Soy"
        );

        console.log(
            "----------------------------------------"
        );

        console.log(
            `Servidor iniciado en el puerto ${PORT}`
        );

        console.log(
            `Máximo de salas normales: ${MAX_ROOMS}`
        );

        console.log(
            `Jugadores por sala: ${MIN_PLAYERS_PER_ROOM}-${MAX_PLAYERS_PER_ROOM}`
        );

        console.log(
            "----------------------------------------"
        );
    }
);
