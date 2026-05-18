// // const express = require("express");
// // const app = express();
// // const http = require("http");
// // const { Server } = require("socket.io");
// // const server = http.createServer(app);
// // const io = new Server(server, {
// //   cors: {
// //     origin: "http://localhost:5173",
// //   },
// // });
// // const connectedUsers={};

// // io.on("connection", (socket) => {
// //   socket.on("setup", (userId) => {
// //     if(!userId)console.log("The UserId not found");
// //     console.log("user is connected with th server and socket id =,", socket.id);
// //     socket.join(socket.id);
// //   });
  
// //   //call user
// //   socket.on("call-user",(recieverId,callerId,offer)=>{
// //     socket.to(recieverId).emit("incomming-call",{
// //       offer,
// //       callerId
// //     })
// //   })

// //   //answer call 
// //   socket.on("answer-call",(recieverId,answer)=>{
// //     socket.to(recieverId).emit("call-answered",{
// //       answer
// //     })
// //   })
// //   //ice-candidate
// //   socket.on("ice-candiadte",(recieverId,candidate)=>{
// //     socket.to(recieverId).emit("ice-candidate",candidate)
// //   })
// //   //end-call
// //   socket.on("end-call",(recieverId)=>{
// //     socket.to(recieverId).emit("call-ended")
// //   })
// //   socket.on("reject-call",(recieverId)=>{
// //     socket.to(recieverId).emit("call-rejected")
// //   })
// // });
// // server.listen(3000, () => {
// //   console.log("App is running on this port: ", 3000);
// // });

// const express = require("express");
// const app = express();
// const http = require("http");
// const { Server } = require("socket.io");
// const server = http.createServer(app);

// const io = new Server(server, {
//   cors: { origin: "http://localhost:5173" },
// });

// // ── In-memory store for missed calls ────────────────────────────────────────
// // missedCalls[userId] = [ { callerId, callerSocketId, timestamp } ]
// // In your chat app: replace this with a MongoDB model
// const missedCalls = {};

// // ── Track active call attempts (for timeout cleanup on server side) ──────────
// // activeCallAttempts[callerSocketId] = { receiverId, timer }
// const activeCallAttempts = {};

// io.on("connection", (socket) => {

//   // ── SETUP: user registers with their userId ────────────────────────────────
//   // userId here = socket.id for demo
//   // In chat app: userId = MongoDB User._id
//   socket.on("setup", (userId) => {
//     if (!userId) return console.log("UserId not found");
//     socket.userId = userId; // store on socket for later use
//     socket.join(socket.id);
//     console.log("User connected, socket.id =", socket.id);

//     // Send any missed calls to this user when they connect
//     if (missedCalls[socket.id] && missedCalls[socket.id].length > 0) {
//       socket.emit("missed-calls", missedCalls[socket.id]);
//       // Clear after delivering
//       missedCalls[socket.id] = [];
//     }
//   });

//   // ── CALL USER ──────────────────────────────────────────────────────────────
//   socket.on("call-user", (receiverId, callerId, offer) => {
//     // Store the active call attempt so we can clean up on timeout
//     activeCallAttempts[callerId] = { receiverId };

//     socket.to(receiverId).emit("incomming-call", { offer, callerId });
//     console.log(`Call from ${callerId} → ${receiverId}`);
//   });

//   // ── CALLER CANCELLED (timeout or manual cancel) ───────────────────────────
//   // Caller frontend emits this after 60s or when user presses cancel
//   socket.on("call-cancelled", (receiverId, callerId) => {
//     // Notify receiver that caller gave up (dismiss ringing UI)
//     socket.to(receiverId).emit("call-cancelled");

//     // Store as missed call for receiver
//     if (!missedCalls[receiverId]) missedCalls[receiverId] = [];
//     missedCalls[receiverId].push({
//       callerId,
//       timestamp: new Date().toISOString(),
//       type: "missed",
//     });

//     // Cleanup active attempt
//     delete activeCallAttempts[callerId];
//     console.log(`Call cancelled by ${callerId}, stored as missed for ${receiverId}`);
//   });

//   // ── ANSWER CALL ────────────────────────────────────────────────────────────
//   socket.on("answer-call", (receiverId, answer) => {
//     socket.to(receiverId).emit("call-answered", { answer });
//     // Clean up active attempt since call was answered
//     delete activeCallAttempts[receiverId];
//   });

//   // ── ICE CANDIDATE ──────────────────────────────────────────────────────────
//   socket.on("ice-candidate", (receiverId, candidate) => {
//     socket.to(receiverId).emit("ice-candidate", candidate);
//   });

//   // ── END CALL ───────────────────────────────────────────────────────────────
//   socket.on("end-call", (receiverId) => {
//     socket.to(receiverId).emit("call-ended");
//   });

//   // ── REJECT CALL ────────────────────────────────────────────────────────────
//   socket.on("reject-call", (receiverId) => {
//     socket.to(receiverId).emit("call-rejected");
//   });

//   // ── DISCONNECT ─────────────────────────────────────────────────────────────
//   socket.on("disconnect", () => {
//     console.log("User disconnected:", socket.id);
//     // Clean up any active call attempt from this socket
//     delete activeCallAttempts[socket.id];
//   });
// });

// server.listen(3000, () => {
//   console.log("App is running on port: 3000");
// });

const express = require("express");
const app = express();
const http = require("http");
const { Server } = require("socket.io");
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "http://localhost:5173" },
});

// missedCalls[socketId] = [ { callerId, timestamp } ]
const missedCalls = {};

io.on("connection", (socket) => {

  // ── SETUP ──────────────────────────────────────────────────────────────────
  socket.on("setup", (userId) => {
    if (!userId) return console.log("UserId not found");
    socket.join(socket.id);
    console.log("User connected, socket.id =", socket.id);

    // Deliver any missed calls that arrived while offline
    if (missedCalls[socket.id]?.length > 0) {
      // FIX #5: use "missed-calls" (plural) to match frontend listener
      socket.emit("missed-calls", missedCalls[socket.id]);
      missedCalls[socket.id] = [];
    }
  });

  // ── CALL USER ──────────────────────────────────────────────────────────────
  socket.on("call-user", (receiverId, callerId, offer) => {
    socket.to(receiverId).emit("incomming-call", { offer, callerId });
    console.log(`Call from ${callerId} → ${receiverId}`);
  });

  // ── CALLER CANCELLED ───────────────────────────────────────────────────────
  socket.on("call-cancelled", (receiverId, callerId) => {
    socket.to(receiverId).emit("call-cancelled");

    if (!missedCalls[receiverId]) missedCalls[receiverId] = [];
    missedCalls[receiverId].push({
      callerId,
      timestamp: new Date().toISOString(),
    });
    console.log(`Call cancelled by ${callerId}, stored as missed for ${receiverId}`);
  });

  // ── ANSWER CALL ────────────────────────────────────────────────────────────
  // FIX #9: emit the raw answer directly (not wrapped in { answer })
  // so client can use it with new RTCSessionDescription(answer) directly.
  // We keep backward-compat by letting client unwrap with `data?.answer ?? data`
  socket.on("answer-call", (receiverId, answer) => {
    socket.to(receiverId).emit("call-answered", answer);
  });

  // ── ICE CANDIDATE ──────────────────────────────────────────────────────────
  socket.on("ice-candidate", (receiverId, candidate) => {
    socket.to(receiverId).emit("ice-candidate", candidate);
  });

  // ── END CALL ───────────────────────────────────────────────────────────────
  socket.on("end-call", (receiverId) => {
    socket.to(receiverId).emit("call-ended");
  });

  // ── REJECT CALL ────────────────────────────────────────────────────────────
  socket.on("reject-call", (receiverId) => {
    socket.to(receiverId).emit("call-rejected");
  });

  // ── DISCONNECT ─────────────────────────────────────────────────────────────
  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

server.listen(3000, () => {
  console.log("Server running on port 3000");
});