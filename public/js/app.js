const socket = io();


/*
 * ========================================
 * ELEMENTOS
 * ========================================
 */

const homeView =
    document.getElementById(
        "homeView"
    );

const createRoomView =
    document.getElementById(
        "createRoomView"
    );

const roomListView =
    document.getElementById(
        "roomListView"
    );

const privateRoomView =
    document.getElementById(
        "privateRoomView"
    );

const roomView =
    document.getElementById(
        "roomView"
    );


const playerNameInput =
    document.getElementById(
        "playerName"
    );

const saveNameButton =
    document.getElementById(
        "saveNameButton"
    );

const nameStatus =
    document.getElementById(
        "nameStatus"
    );

const serverStatus =
    document.getElementById(
        "serverStatus"
    );


const createRoomButton =
    document.getElementById(
        "createRoomButton"
    );

const joinRoomButton =
    document.getElementById(
        "joinRoomButton"
    );


const roomNameInput =
    document.getElementById(
        "roomName"
    );

const roomTypeSelect =
    document.getElementById(
        "roomType"
    );

const maxPlayersSelect =
    document.getElementById(
        "maxPlayers"
    );


const confirmCreateRoomButton =
    document.getElementById(
        "confirmCreateRoomButton"
    );

const cancelCreateRoomButton =
    document.getElementById(
        "cancelCreateRoomButton"
    );


const roomList =
    document.getElementById(
        "roomList"
    );


const privateRoomButton =
    document.getElementById(
        "privateRoomButton"
    );

const backFromRoomsButton =
    document.getElementById(
        "backFromRoomsButton"
    );


const roomCodeInput =
    document.getElementById(
        "roomCodeInput"
    );

const confirmPrivateRoomButton =
    document.getElementById(
        "confirmPrivateRoomButton"
    );

const cancelPrivateRoomButton =
    document.getElementById(
        "cancelPrivateRoomButton"
    );


const currentRoomName =
    document.getElementById(
        "currentRoomName"
    );

const currentRoomCode =
    document.getElementById(
        "currentRoomCode"
    );

const currentRoomType =
    document.getElementById(
        "currentRoomType"
    );

const currentRoomPlayers =
    document.getElementById(
        "currentRoomPlayers"
    );


const roomPlayersList =
    document.getElementById(
        "roomPlayersList"
    );


const closeRoomButton =
    document.getElementById(
        "closeRoomButton"
    );

const leaveRoomButton =
    document.getElementById(
        "leaveRoomButton"
    );


/*
 * ========================================
 * STORAGE
 * ========================================
 */

const STORAGE_KEY =
    "adivinaCosoSoy_playerName";


/*
 * ========================================
 * ESTADO LOCAL
 * ========================================
 */

let currentRoom = null;


/*
 * ========================================
 * CARGAR NOMBRE
 * ========================================
 */

const savedName =
    localStorage.getItem(
        STORAGE_KEY
    );


if (savedName) {

    playerNameInput.value =
        savedName;
}


/*
 * ========================================
 * CAMBIO DE VISTAS
 * ========================================
 */

function showView(
    view
) {

    const views = [

        homeView,
        createRoomView,
        roomListView,
        privateRoomView,
        roomView

    ];


    views.forEach(
        (item) => {

            item.classList.add(
                "hidden"
            );
        }
    );


    view.classList.remove(
        "hidden"
    );
}


/*
 * ========================================
 * GUARDAR NOMBRE
 * ========================================
 */

saveNameButton.addEventListener(
    "click",
    savePlayerName
);


playerNameInput.addEventListener(
    "keydown",
    (event) => {

        if (
            event.key ===
            "Enter"
        ) {

            savePlayerName();
        }
    }
);


function savePlayerName() {

    const name =
        playerNameInput.value.trim();


    if (!name) {

        showNameError(
            "Escribe un nombre."
        );

        return;
    }


    if (
        name.length < 2
    ) {

        showNameError(
            "El nombre debe tener al menos 2 caracteres."
        );

        return;
    }


    if (
        name.length > 20
    ) {

        showNameError(
            "El nombre no puede superar los 20 caracteres."
        );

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


function showNameError(
    message
) {

    nameStatus.textContent =
        message;

    nameStatus.style.color =
        "#ff4d4d";
}


/*
 * ========================================
 * REGISTRAR JUGADOR
 * ========================================
 */

function registerPlayer() {

    const name =
        localStorage.getItem(
            STORAGE_KEY
        );


    if (!name) {
        return;
    }


    socket.emit(
        "registerPlayer",
        name
    );
}


/*
 * ========================================
 * CONEXIÓN
 * ========================================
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
 * ========================================
 * CREAR SALA
 * ========================================
 */

createRoomButton.addEventListener(
    "click",
    () => {

        const name =
            localStorage.getItem(
                STORAGE_KEY
            );


        if (!name) {

            showNameError(
                "Primero debes guardar tu nombre."
            );

            return;
        }


        roomNameInput.value =
            `${name}'s Sala`;


        showView(
            createRoomView
        );
    }
);


cancelCreateRoomButton.addEventListener(
    "click",
    () => {

        showView(
            homeView
        );
    }
);


confirmCreateRoomButton.addEventListener(
    "click",
    () => {

        const roomName =
            roomNameInput.value.trim();


        const roomType =
            roomTypeSelect.value;


        const maxPlayers =
            Number(
                maxPlayersSelect.value
            );


        if (
            !roomName
        ) {

            alert(
                "Escribe un nombre para la sala."
            );

            return;
        }


        socket.emit(
            "createRoom",
            {
                name:
                    roomName,

                type:
                    roomType,

                maxPlayers:
                    maxPlayers
            }
        );
    }
);


/*
 * ========================================
 * UNIRSE A SALA
 * ========================================
 */

joinRoomButton.addEventListener(
    "click",
    () => {

        const name =
            localStorage.getItem(
                STORAGE_KEY
            );


        if (!name) {

            showNameError(
                "Primero debes guardar tu nombre."
            );

            return;
        }


        showView(
            roomListView
        );


        requestRoomList();
    }
);


function requestRoomList() {

    socket.emit(
        "requestRoomList"
    );
}


/*
 * ========================================
 * LISTA DE SALAS
 * ========================================
 */

socket.on(
    "roomList",
    (rooms) => {

        renderRoomList(
            rooms
        );
    }
);


function renderRoomList(
    rooms
) {

    roomList.innerHTML = "";


    if (
        !rooms ||
        rooms.length === 0
    ) {

        const empty =
            document.createElement(
                "p"
            );


        empty.className =
            "empty-message";


        empty.textContent =
            "No hay salas públicas disponibles.";


        roomList.appendChild(
            empty
        );


        return;
    }


    rooms.forEach(
        (room) => {

            const card =
                document.createElement(
                    "div"
                );


            card.className =
                "room-list-item";


            const information =
                document.createElement(
                    "div"
                );


            const title =
                document.createElement(
                    "strong"
                );


            title.textContent =
                room.name;


            const players =
                document.createElement(
                    "span"
                );


            players.textContent =
                `${room.currentPlayers}/${room.maxPlayers} jugadores`;


            information.appendChild(
                title
            );

            information.appendChild(
                players
            );


            const button =
                document.createElement(
                    "button"
                );


            button.className =
                "primary-button";


            button.textContent =
                "Unirse";


            button.addEventListener(
                "click",
                () => {

                    socket.emit(
                        "joinPublicRoom",
                        room.id
                    );
                }
            );


            card.appendChild(
                information
            );

            card.appendChild(
                button
            );


            roomList.appendChild(
                card
            );
        }
    );
}


/*
 * ========================================
 * SALA PRIVADA
 * ========================================
 */

privateRoomButton.addEventListener(
    "click",
    () => {

        roomCodeInput.value = "";

        showView(
            privateRoomView
        );

        roomCodeInput.focus();
    }
);


backFromRoomsButton.addEventListener(
    "click",
    () => {

        showView(
            homeView
        );
    }
);


cancelPrivateRoomButton.addEventListener(
    "click",
    () => {

        showView(
            roomListView
        );
    }
);


confirmPrivateRoomButton.addEventListener(
    "click",
    () => {

        const code =
            roomCodeInput.value
                .trim()
                .toUpperCase();


        if (
            code.length !== 6
        ) {

            alert(
                "El código debe tener 6 caracteres."
            );

            return;
        }


        socket.emit(
            "joinPrivateRoom",
            code
        );
    }
);


roomCodeInput.addEventListener(
    "keydown",
    (event) => {

        if (
            event.key ===
            "Enter"
        ) {

            confirmPrivateRoomButton.click();
        }
    }
);


/*
 * ========================================
 * ESTADO DE SALA
 * ========================================
 */

socket.on(
    "roomState",
    (room) => {

        currentRoom =
            room;


        renderRoom(
            room
        );


        showView(
            roomView
        );
    }
);


function renderRoom(
    room
) {

    currentRoomName.textContent =
        room.name;


    currentRoomCode.textContent =
        room.code;


    currentRoomType.textContent =
        room.type === "private"
            ? "Privada"
            : "Pública";


    currentRoomPlayers.textContent =
        `${room.players.length}/${room.maxPlayers}`;


    roomPlayersList.innerHTML =
        "";


    room.players.forEach(
        (player) => {

            const item =
                document.createElement(
                    "div"
                );


            item.className =
                "room-player";


            const name =
                document.createElement(
                    "span"
                );


            name.textContent =
                player.name;


            if (
                player.isHost
            ) {

                const host =
                    document.createElement(
                        "span"
                    );


                host.className =
                    "host-label";


                host.textContent =
                    "HOST";


                item.appendChild(
                    name
                );

                item.appendChild(
                    host
                );

            } else {

                item.appendChild(
                    name
                );
            }


            roomPlayersList.appendChild(
                item
            );
        }
    );


    const mySocketId =
        socket.id;


    const amHost =
        room.hostId ===
        mySocketId;



    if (amHost) {
    
        closeRoomButton.classList.remove(
            "hidden"
        );
    
        leaveRoomButton.classList.add(
            "hidden"
        );
    
    } else {
        
        closeRoomButton.classList.add(
            "hidden"
        );
    
        leaveRoomButton.classList.remove(
            "hidden"
        );
    }
}


/*
 * ========================================
 * SALIR
 * ========================================
 */

leaveRoomButton.addEventListener(
    "click",
    () => {

        socket.emit(
            "leaveRoom"
        );
    }
);


/*
 * ========================================
 * CERRAR
 * ========================================
 */

closeRoomButton.addEventListener(
    "click",
    () => {

        const confirmed =
            confirm(
                "¿Seguro que quieres cerrar la sala?"
            );


        if (!confirmed) {
            return;
        }


        socket.emit(
            "closeRoom"
        );
    }
);


/*
 * ========================================
 * SALA CERRADA
 * ========================================
 */

socket.on(
    "roomClosed",
    () => {

        currentRoom =
            null;


        currentRoomName.textContent =
            "Sala";

        currentRoomCode.textContent =
            "------";

        currentRoomType.textContent =
            "----";

        currentRoomPlayers.textContent =
            "0/0";

        roomPlayersList.innerHTML =
            "";


        showView(
            homeView
        );


        requestRoomList();
    }
);


/*
 * ========================================
 * JUGADOR SALIÓ DE LA SALA
 * ========================================
 */

socket.on(
    "leftRoom",
    () => {

        currentRoom =
            null;


        currentRoomName.textContent =
            "Sala";

        currentRoomCode.textContent =
            "------";

        currentRoomType.textContent =
            "----";

        currentRoomPlayers.textContent =
            "0/0";

        roomPlayersList.innerHTML =
            "";


        showView(
            homeView
        );


        requestRoomList();
    }
);


/*
 * ========================================
 * ERRORES
 * ========================================
 */

socket.on(
    "serverError",
    (data) => {

        if (
            !data ||
            !data.message
        ) {
            return;
        }


        alert(
            data.message
        );
    }
);
