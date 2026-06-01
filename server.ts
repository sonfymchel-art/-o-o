import express from "express";
import path from "path";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";

// Game State Types
type RoomState = "lobby" | "playing" | "recap" | "finished";
type RoundAnswers = {
  isim: string;
  sehir: string;
  hayvan: string;
  bitki: string;
  esya: string;
};
type Player = {
  id: string;
  name: string;
  score: number;
  currentAnswers: RoundAnswers;
  isReady: boolean;
  connected: boolean;
};
type GameRoom = {
  id: string;
  hostId: string;
  players: Record<string, Player>;
  state: RoomState;
  currentRound: number;
  totalRounds: number;
  letters: string[];
  currentLetter: string;
  roundEndTime: number;
  roundResults: Record<number, Record<string, RoundAnswers & { scores: Record<keyof RoundAnswers, number>; total: number }>>;
};

const rooms: Record<string, GameRoom> = {};
const playerRoomMap = new Map<string, string>(); // socket.id -> room.id

const LETTERS = "ABCÇDEFGHİJKLMNOÖPRSŞTUÜVYZ".split("");

import { checkWordValid } from './src/lib/validation';

const calculateScores = async (room: GameRoom) => {
  const roundIdx = room.currentRound;
  room.roundResults[roundIdx] = {};
  
  const letter = room.currentLetter.toLocaleLowerCase('tr-TR');
  const categories: (keyof RoundAnswers)[] = ["isim", "sehir", "hayvan", "bitki", "esya"];
  
  // Track frequencies per category to find duplicates
  const answerFrequencies: Record<string, Record<string, number>> = {
    isim: {}, sehir: {}, hayvan: {}, bitki: {}, esya: {}
  };

  const currentPlayers = Object.keys(room.players);

  // Validate terms and find valid answers
  const validAnswers: Record<string, Record<keyof RoundAnswers, boolean>> = {};

  for (const pid of currentPlayers) {
    const player = room.players[pid];
    room.roundResults[roundIdx][pid] = { 
      ...player.currentAnswers, 
      scores: { isim: 0, sehir: 0, hayvan: 0, bitki: 0, esya: 0 }, 
      isValid: { isim: false, sehir: false, hayvan: false, bitki: false, esya: false },
      total: 0 
    };
    validAnswers[pid] = { isim: false, sehir: false, hayvan: false, bitki: false, esya: false };
    
    for (const cat of categories) {
      let ans = player.currentAnswers[cat];
      const valid = await checkWordValid(ans, cat, letter);
      validAnswers[pid][cat] = valid;
      room.roundResults[roundIdx][pid].isValid[cat] = valid;

      const ansKey = ans.trim().toLocaleLowerCase('tr-TR');
      if (valid) {
        answerFrequencies[cat][ansKey] = (answerFrequencies[cat][ansKey] || 0) + 1;
      }
    }
  }

  // Score
  for (const pid of currentPlayers) {
    let roundTotal = 0;
    const player = room.players[pid];
    
    categories.forEach((cat) => {
      let ansKey = player.currentAnswers[cat].trim().toLocaleLowerCase('tr-TR');
      let score = 0;
      
      if (validAnswers[pid][cat]) {
        if (answerFrequencies[cat][ansKey] === 1) {
          score = 10;
        } else if (answerFrequencies[cat][ansKey] > 1) {
          score = 5;
        }
      }
      room.roundResults[roundIdx][pid].scores[cat] = score;
      roundTotal += score;
    });
    
    room.roundResults[roundIdx][pid].total = roundTotal;
    player.score += roundTotal;
  }
};

async function startServer() {
  const app = express();
  const server = createServer(app);
  const io = new Server(server, { cors: { origin: "*" } });
  const PORT = process.env.PORT || 3000;

  // Socket logic
  io.on("connection", (socket) => {
    console.log("Player connected:", socket.id);

    socket.on("create_room", ({ playerName, totalRounds = 5 }, callback) => {
      const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
      
      const newPlayer: Player = {
        id: socket.id,
        name: playerName,
        score: 0,
        currentAnswers: { isim: "", sehir: "", hayvan: "", bitki: "", esya: "" },
        isReady: false,
        connected: true
      };

      rooms[roomId] = {
        id: roomId,
        hostId: socket.id,
        players: { [socket.id]: newPlayer },
        state: "lobby",
        currentRound: 0,
        totalRounds: Math.min(30, Math.max(1, totalRounds)),
        letters: [],
        currentLetter: "",
        roundEndTime: 0,
        roundResults: {}
      };

      playerRoomMap.set(socket.id, roomId);
      socket.join(roomId);
      callback({ success: true, roomId });
      io.to(roomId).emit("room_update", rooms[roomId]);
    });

    socket.on("join_room", ({ roomId, playerName }, callback) => {
      const room = rooms[roomId];
      if (!room) {
        return callback({ success: false, message: "Oda bulunamadı." });
      }
      if (Object.keys(room.players).length >= 20) {
        return callback({ success: false, message: "Oda dolu (Maks 20)." });
      }
      if (room.state !== "lobby") {
        return callback({ success: false, message: "Oyun zaten başladı." });
      }

      const newPlayer: Player = {
        id: socket.id,
        name: playerName,
        score: 0,
        currentAnswers: { isim: "", sehir: "", hayvan: "", bitki: "", esya: "" },
        isReady: false,
        connected: true
      };

      room.players[socket.id] = newPlayer;
      playerRoomMap.set(socket.id, roomId);
      socket.join(roomId);
      callback({ success: true, roomId });
      io.to(roomId).emit("room_update", room);
    });

    socket.on("start_game", () => {
      const roomId = playerRoomMap.get(socket.id);
      if (!roomId) return;
      const room = rooms[roomId];
      
      if (room.hostId === socket.id && room.state === "lobby") {
        // Init letters
        const shuffled = [...LETTERS].sort(() => Math.random() - 0.5);
        room.letters = shuffled.slice(0, room.totalRounds);
        room.currentRound = 0;
        
        startGameRound(roomId);
      }
    });

    const startGameRound = (roomId: string) => {
      const room = rooms[roomId];
      if (!room) return;

      room.state = "playing";
      room.currentLetter = room.letters[room.currentRound];
      room.roundEndTime = Date.now() + 60000; // 60 seconds
      
      // Reset answers and ready state
      Object.keys(room.players).forEach(pid => {
        room.players[pid].currentAnswers = { isim: "", sehir: "", hayvan: "", bitki: "", esya: "" };
        room.players[pid].isReady = false;
      });

      io.to(roomId).emit("room_update", room);

      // Schedule round end
      setTimeout(() => {
        const curRoom = rooms[roomId];
        if (curRoom && curRoom.state === "playing" && curRoom.currentRound === room.currentRound) {
          endGameRound(roomId);
        }
      }, 60500); // add graceful 500ms
    };

    const endGameRound = async (roomId: string) => {
      const room = rooms[roomId];
      if (!room || room.state !== "playing") return;

      room.state = "recap";
      await calculateScores(room);
      io.to(roomId).emit("room_update", room);
    };

    socket.on("submit_answers", (answers: RoundAnswers) => {
      const roomId = playerRoomMap.get(socket.id);
      if (!roomId) return;
      const room = rooms[roomId];
      
      if (room.state === "playing") {
        room.players[socket.id].currentAnswers = answers;
        room.players[socket.id].isReady = true;

        io.to(roomId).emit("room_update", room);

        // Check if everyone is ready
        const allReady = Object.values(room.players).every(p => p.isReady || !p.connected);
        if (allReady) {
          endGameRound(roomId);
        }
      }
    });
    
    socket.on("update_answers", (answers: RoundAnswers) => {
      const roomId = playerRoomMap.get(socket.id);
      if (!roomId) return;
      const room = rooms[roomId];
      if (room.state === "playing") {
        room.players[socket.id].currentAnswers = answers;
      }
    });

    socket.on("webrtc_signal", ({ to, signal, type }) => {
      io.to(to).emit("webrtc_signal", { from: socket.id, signal, type });
    });

    socket.on("next_round", () => {
      const roomId = playerRoomMap.get(socket.id);
      if (!roomId) return;
      const room = rooms[roomId];
      
      if (room.hostId === socket.id && room.state === "recap") {
        room.currentRound++;
        if (room.currentRound >= room.totalRounds) {
          room.state = "finished";
          io.to(roomId).emit("room_update", room);
        } else {
          startGameRound(roomId);
        }
      }
    });
    
    socket.on("play_again", () => {
      const roomId = playerRoomMap.get(socket.id);
      if (!roomId) return;
      const room = rooms[roomId];
      
      if (room.hostId === socket.id && room.state === "finished") {
        room.state = "lobby";
        room.currentRound = 0;
        room.letters = [];
        room.currentLetter = "";
        room.roundResults = {};
        Object.keys(room.players).forEach(pid => {
          room.players[pid].score = 0;
          room.players[pid].isReady = false;
        });
        io.to(roomId).emit("room_update", room);
      }
    });

    const handleDisconnect = () => {
      const roomId = playerRoomMap.get(socket.id);
      if (roomId) {
        const room = rooms[roomId];
        if (room) {
          if (room.players[socket.id]) {
            room.players[socket.id].connected = false;
          }
          // If lobby, just remove
          if (room.state === "lobby") {
             delete room.players[socket.id];
             if (Object.keys(room.players).length === 0) {
               delete rooms[roomId];
             } else if (room.hostId === socket.id) {
               room.hostId = Object.keys(room.players)[0];
             }
          }
          io.to(roomId).emit("room_update", room);
        }
        playerRoomMap.delete(socket.id);
      }
    };

    socket.on("disconnect", handleDisconnect);
    socket.on("leave_room", handleDisconnect);
  });

  // Default API route
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    // @ts-ignore
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // Support Express v4 syntax
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Bind to 0.0.0.0
  server.listen(PORT, "0.0.0.0" as any, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
