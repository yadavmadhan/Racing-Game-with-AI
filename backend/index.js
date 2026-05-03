const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

// --- Procedural Track Generation (Linear Sprint) ---
function generateTrack() {
  const points = [];
  const numPoints = 30;
  const segmentLength = 800;
  
  let currentX = 0;
  let currentY = 0;
  let currentAngle = 0;

  for (let i = 0; i < numPoints; i++) {
    points.push({ x: currentX, y: currentY });
    
    // Create a winding path that generally goes "forward" (East)
    const angleChange = (Math.random() - 0.5) * 1.5; // Curves
    currentAngle += angleChange;
    
    // Clamp angle to keep it going generally East
    if (currentAngle > Math.PI / 3) currentAngle = Math.PI / 3;
    if (currentAngle < -Math.PI / 3) currentAngle = -Math.PI / 3;

    currentX += Math.cos(currentAngle) * segmentLength;
    currentY += Math.sin(currentAngle) * segmentLength;
  }
  return points;
}

const trackData = generateTrack();
const TRACK_WIDTH = 350;

// Calculate spawn angle (from point 0 to point 1)
const dx = trackData[1].x - trackData[0].x;
const dy = trackData[1].y - trackData[0].y;
const spawnAngle = Math.atan2(dy, dx);

// --- Game State ---
const players = {};
const GAME_TICK_RATE = 30; 
const ACCELERATION = 0.5;
const MAX_SPEED = 18; 
const FRICTION = 0.95;
const TURN_SPEED = 0.1;

// AI Settings
const NUM_BOTS = 3;

function spawnBot(id) {
  players[id] = {
    x: trackData[0].x,
    y: trackData[0].y,
    angle: spawnAngle,
    speed: 0,
    inputs: { up: false, down: false, left: false, right: false },
    color: `hsl(${Math.random() * 360}, 80%, 60%)`,
    lapStartTime: 0,
    raceStartTime: Date.now(),
    currentLapRecording: [],
    lapCount: 0,
    currentCheckpoint: 0,
    isBot: true
  };
}

// Spawn initial bots
for (let i = 0; i < NUM_BOTS; i++) {
  spawnBot(`BOT_${i + 1}`);
}

// Time Trial / Ghost Data
let bestLapTime = Infinity;
let bestGhostRecording = []; 
let ghostPlayFrame = 0;

io.on("connection", (socket) => {
  console.log("Player connected:", socket.id);

  players[socket.id] = {
    x: trackData[0].x,
    y: trackData[0].y,
    angle: spawnAngle,
    speed: 0,
    inputs: { up: false, down: false, left: false, right: false },
    color: `hsl(${Math.random() * 360}, 100%, 50%)`,
    lapStartTime: 0,
    raceStartTime: Date.now(),
    currentLapRecording: [],
    lapCount: 0,
    currentCheckpoint: 0, 
    isBot: false
  };

  socket.emit("trackData", trackData);

  socket.on("disconnect", () => {
    delete players[socket.id];
  });

  socket.on("playerInput", (inputs) => {
    if (players[socket.id]) {
      players[socket.id].inputs = inputs;
    }
  });
});

// Game Loop
setInterval(() => {
  const now = Date.now();
  for (let id in players) {
    let p = players[id];

    // --- AI Logic ---
    if (p.isBot && !p.isFinished) {
       const nextCpIndex = (p.currentCheckpoint + 1) % trackData.length;
       const target = trackData[nextCpIndex];
       const dx = target.x - p.x;
       const dy = target.y - p.y;
       const targetAngle = Math.atan2(dy, dx);
       
       // Calculate shortest angle difference
       let angleDiff = targetAngle - p.angle;
       while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
       while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

       p.inputs.left = angleDiff < -0.1;
       p.inputs.right = angleDiff > 0.1;
       p.inputs.up = true; // Always accelerating
    }

    if (!p.isFinished) {
       if (p.inputs.up) p.speed += ACCELERATION;
       if (p.inputs.down) p.speed -= ACCELERATION;
    }

    if (Math.abs(p.speed) > 0.1) {
      const turnDir = p.speed > 0 ? 1 : -1;
      if (p.inputs.left) p.angle -= TURN_SPEED * turnDir;
      if (p.inputs.right) p.angle += TURN_SPEED * turnDir;
    }

    p.speed *= FRICTION;
    if (p.speed > MAX_SPEED) p.speed = MAX_SPEED;
    if (p.speed < -MAX_SPEED / 2) p.speed = -MAX_SPEED / 2;

    p.x += Math.cos(p.angle) * p.speed;
    p.y += Math.sin(p.angle) * p.speed;

    // Update current time if not finished
    if (!p.isFinished) {
       p.currentTime = now - p.raceStartTime;
    }

    // --- Checkpoint & Sprint Logic ---
    if (!p.isFinished) {
      const nextCheckpoint = p.currentCheckpoint + 1;
      if (nextCheckpoint < trackData.length) {
        const target = trackData[nextCheckpoint];
        const dist = Math.hypot(p.x - target.x, p.y - target.y);

        if (dist < TRACK_WIDTH * 1.5) {
          p.currentCheckpoint = nextCheckpoint;
          
          // Check if reached the end
          if (nextCheckpoint === trackData.length - 1) {
            p.isFinished = true;
            p.finishTime = p.currentTime;
            p.speed = 0; // Stop at finish
            console.log(`Player ${id} finished in ${p.finishTime}ms`);
            io.emit("raceFinished", { id, finishTime: p.finishTime });
          }
        }
      }
    }
  }

  let ghostState = null;
  if (bestGhostRecording.length > 0) {
     ghostState = bestGhostRecording[ghostPlayFrame % bestGhostRecording.length];
     ghostPlayFrame++;
  }

  io.emit("gameState", { players, ghost: ghostState, bestLapTime });

}, 1000 / GAME_TICK_RATE);

server.listen(3001, () => {
  console.log("Backend server running on http://localhost:3001");
});
