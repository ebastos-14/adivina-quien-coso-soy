const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// --------------------------------------------------
// CONFIGURACIÓN BÁSICA
// --------------------------------------------------

app.use(express.json());

const publicPath = path.join(__dirname, "..", "public");
app.use(express.static(publicPath));

// --------------------------------------------------
// RUTA PRINCIPAL
// --------------------------------------------------

app.get("/", (req, res) => {
    res.sendFile(path.join(publicPath, "index.html"));
});

// --------------------------------------------------
// RUTA DE COMPROBACIÓN DEL SERVIDOR
// --------------------------------------------------

app.get("/health", (req, res) => {
    res.json({
        ok: true,
        project: "Adivina Quien Coso Soy",
        server: "online"
    });
});

// --------------------------------------------------
// SOCKET.IO
// --------------------------------------------------

io.on("connection", (socket) => {
    console.log(`Jugador conectado: ${socket.id}`);

    socket.on("disconnect", () => {
        console.log(`Jugador desconectado: ${socket.id}`);
    });
});

// --------------------------------------------------
// INICIAR SERVIDOR
// --------------------------------------------------

server.listen(PORT, () => {
    console.log("----------------------------------------");
    console.log("Adivina Quien Coso Soy");
    console.log(`Servidor iniciado en el puerto ${PORT}`);
    console.log("----------------------------------------");
});
