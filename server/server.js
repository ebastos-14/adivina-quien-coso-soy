const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// --------------------------------------------------
// CONFIGURACIÓN
// --------------------------------------------------

app.use(express.json());

const publicPath = path.join(__dirname, "..", "public");

app.use(express.static(publicPath));

// --------------------------------------------------
// INFORMACIÓN TEMPORAL DE CONEXIONES
// --------------------------------------------------

const connectedPlayers = new Map();

// --------------------------------------------------
// RUTA PRINCIPAL
// --------------------------------------------------

app.get("/", (req, res) => {
    res.sendFile(path.join(publicPath, "index.html"));
});

// --------------------------------------------------
// COMPROBACIÓN DEL SERVIDOR
// --------------------------------------------------

app.get("/health", (req, res) => {
    res.json({
        ok: true,
        project: "Adivina Quien Coso Soy",
        server: "online",
        connectedPlayers: connectedPlayers.size
    });
});

// --------------------------------------------------
// SOCKET.IO
// --------------------------------------------------

io.on("connection", (socket) => {

    console.log(`Nueva conexión: ${socket.id}`);

    // ----------------------------------------------
    // REGISTRAR JUGADOR
    // ----------------------------------------------

    socket.on("registerPlayer", (playerName) => {

        if (typeof playerName !== "string") {
            return;
        }

        const name = playerName.trim();

        if (!name || name.length > 20) {
            return;
        }

        connectedPlayers.set(socket.id, {
            socketId: socket.id,
            name: name
        });

        console.log(
            `Jugador registrado: ${name} (${socket.id})`
        );

        broadcastPlayers();
    });

    // ----------------------------------------------
    // DESCONEXIÓN
    // ----------------------------------------------

    socket.on("disconnect", () => {

        const player = connectedPlayers.get(socket.id);

        if (player) {

            console.log(
                `Jugador desconectado: ${player.name} (${socket.id})`
            );

            connectedPlayers.delete(socket.id);

            broadcastPlayers();
        } else {

            console.log(
                `Conexión desconectada: ${socket.id}`
            );
        }
    });
});

// --------------------------------------------------
// ENVIAR LISTA DE JUGADORES
// --------------------------------------------------

function broadcastPlayers() {

    const players = Array.from(
        connectedPlayers.values()
    ).map((player) => ({
        socketId: player.socketId,
        name: player.name
    }));

    io.emit("playersUpdated", players);
}

// --------------------------------------------------
// INICIAR SERVIDOR
// --------------------------------------------------

server.listen(PORT, () => {

    console.log("----------------------------------------");
    console.log("Adivina Quien Coso Soy");
    console.log("----------------------------------------");
    console.log(`Servidor iniciado en el puerto ${PORT}`);
    console.log("----------------------------------------");

});
