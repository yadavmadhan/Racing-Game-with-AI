import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Trophy, Zap, Gauge, Timer, Ghost, MapPin } from 'lucide-react';
import './index.css';

const SERVER_URL = 'http://localhost:3001';
const TRACK_WIDTH = 300;

function App() {
  const canvasRef = useRef(null);
  const [players, setPlayers] = useState({});
  const [ghost, setGhost] = useState(null);
  const [bestLapTime, setBestLapTime] = useState(Infinity);
  const [trackData, setTrackData] = useState([]);
  const [socket, setSocket] = useState(null);
  const [myId, setMyId] = useState(null);
  
  const keys = useRef({ up: false, down: false, left: false, right: false });

  useEffect(() => {
    const newSocket = io(SERVER_URL);
    setSocket(newSocket);

    newSocket.on('connect', () => setMyId(newSocket.id));
    newSocket.on('trackData', (data) => setTrackData(data));

    newSocket.on('gameState', (state) => {
      setPlayers(state.players);
      setGhost(state.ghost);
      setBestLapTime(state.bestLapTime);
    });

    const handleKeyDown = (e) => {
      if (e.key === 'ArrowUp' || e.key === 'w') keys.current.up = true;
      if (e.key === 'ArrowDown' || e.key === 's') keys.current.down = true;
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.current.right = true;
      newSocket.emit('playerInput', keys.current);
    };

    const handleKeyUp = (e) => {
      if (e.key === 'ArrowUp' || e.key === 'w') keys.current.up = false;
      if (e.key === 'ArrowDown' || e.key === 's') keys.current.down = false;
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.current.right = false;
      newSocket.emit('playerInput', keys.current);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      newSocket.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    let animationFrameId;

    const render = () => {
      ctx.fillStyle = 'rgba(11, 13, 23, 1)'; // Solid background to clear trails 
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      let offsetX = 0;
      let offsetY = 0;
      if (myId && players[myId]) {
        offsetX = canvas.width / 2 - players[myId].x;
        offsetY = canvas.height / 2 - players[myId].y;
      } else if (trackData.length > 0) {
         offsetX = canvas.width / 2 - trackData[0].x;
         offsetY = canvas.height / 2 - trackData[0].y;
      }

      ctx.save();
      ctx.translate(offsetX, offsetY);

      // --- Draw Procedural Track ---
      if (trackData.length > 0) {
         ctx.lineJoin = 'round';
         ctx.lineCap = 'round';
         
         // 1. Draw Road Surface
         ctx.beginPath();
         ctx.moveTo(trackData[0].x, trackData[0].y);
         for (let i = 1; i < trackData.length; i++) {
            ctx.lineTo(trackData[i].x, trackData[i].y);
         }
         ctx.closePath();
         ctx.lineWidth = TRACK_WIDTH;
         ctx.strokeStyle = '#1a1c29'; // Dark asphalt
         ctx.stroke();

         // 2. Draw Outer Neon Border
         ctx.lineWidth = TRACK_WIDTH + 10;
         ctx.strokeStyle = 'rgba(0, 255, 255, 0.3)';
         ctx.stroke();
         
         ctx.lineWidth = TRACK_WIDTH + 2;
         ctx.strokeStyle = '#00ffff';
         ctx.shadowColor = '#00ffff';
         ctx.shadowBlur = 20;
         ctx.stroke();
         ctx.shadowBlur = 0;

         // 3. Draw Inner Neon Border
         ctx.lineWidth = TRACK_WIDTH - 2;
         ctx.strokeStyle = '#1a1c29'; // Cover inner fill so it looks like bounds
         ctx.stroke();
         
         ctx.lineWidth = TRACK_WIDTH - 10;
         ctx.strokeStyle = '#0b0d17'; // Match background
         ctx.stroke();

         // Restore central road surface to cover the inner stroke mess
         ctx.lineWidth = TRACK_WIDTH;
         ctx.strokeStyle = '#1a1c29'; 
         ctx.beginPath();
         ctx.moveTo(trackData[0].x, trackData[0].y);
         for (let i = 1; i < trackData.length; i++) {
            ctx.lineTo(trackData[i].x, trackData[i].y);
         }
         ctx.closePath();
         ctx.stroke();

          // 4. Draw Start & Finish Lines
          if (trackData.length > 0) {
             const startPt = trackData[0];
             const endPt = trackData[trackData.length - 1];
             
             // Draw START banner
             ctx.save();
             ctx.translate(startPt.x, startPt.y);
             ctx.fillStyle = '#00ff00';
             ctx.font = 'bold 40px Outfit';
             ctx.textAlign = 'center';
             ctx.fillText('START', 0, -TRACK_WIDTH/2 - 20);
             ctx.restore();

             // Draw FINISH banner
             ctx.save();
             ctx.translate(endPt.x, endPt.y);
             ctx.fillStyle = '#ff00ff';
             ctx.font = 'bold 50px Outfit';
             ctx.textAlign = 'center';
             ctx.shadowColor = '#ff00ff';
             ctx.shadowBlur = 20;
             ctx.fillText('FINISH LINE', 0, -TRACK_WIDTH/2 - 40);
             
             // Draw Checkered Pattern
             ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
             const finishLineHeight = TRACK_WIDTH;
             for (let y = -finishLineHeight/2; y < finishLineHeight/2; y += 20) {
                ctx.fillRect(-20, y, 20, 20);
                ctx.fillRect(0, y + 20, 20, 20);
             }
             ctx.restore();
          }
          
          // Draw Route Markers (Breadcrumbs)
          trackData.forEach((pt, idx) => {
             if (idx % 2 === 0) {
                ctx.fillStyle = 'rgba(0, 255, 255, 0.3)';
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
                ctx.fill();
             }
          });
       }

       // --- Draw Ghost ---
       // (Ghost logic removed for sprint)

       // --- Draw Players ---
       Object.entries(players).forEach(([id, p]) => {
         ctx.save();
         ctx.translate(p.x, p.y);
         ctx.rotate(p.angle);
         ctx.shadowColor = p.color;
         ctx.shadowBlur = 15;

         ctx.fillStyle = id === myId ? '#ffffff' : '#dddddd';
         ctx.beginPath();
         ctx.moveTo(15, 0); 
         ctx.lineTo(-10, 10); 
         ctx.lineTo(-10, -10); 
         ctx.closePath();
         ctx.fill();
         
         ctx.fillStyle = p.color;
         ctx.fillRect(-5, -3, 10, 6);

         if (p.inputs && p.inputs.up && !p.isFinished) {
            ctx.fillStyle = '#ffaa00';
            ctx.shadowColor = '#ff5500';
            ctx.beginPath();
            ctx.moveTo(-10, -5);
            ctx.lineTo(-20 - Math.random() * 10, 0);
            ctx.lineTo(-10, 5);
            ctx.closePath();
            ctx.fill();
         }

         ctx.restore();
         
         if (p.isFinished) {
            ctx.fillStyle = '#00ff00';
            ctx.font = 'bold 14px Outfit';
            ctx.textAlign = 'center';
            ctx.fillText('FINISHED!', p.x, p.y - 45);
         }

         ctx.fillStyle = id === myId ? '#ffffff' : p.isBot ? '#00ffff' : '#ffaa00';
         ctx.font = 'bold 12px Outfit';
         ctx.textAlign = 'center';
         const label = id === myId ? 'YOU' : p.isBot ? `AI BOT` : `PLAYER`;
         ctx.fillText(`${label}`, p.x, p.y - 25);

         // --- Directional Navigator (Only for local player) ---
         if (id === myId && !p.isFinished && trackData.length > 0) {
            const nextCp = p.currentCheckpoint + 1;
            if (nextCp < trackData.length) {
               const target = trackData[nextCp];
               const dx = target.x - p.x;
               const dy = target.y - p.y;
               const angleToTarget = Math.atan2(dy, dx);
               
               ctx.save();
               ctx.translate(p.x, p.y);
               ctx.rotate(angleToTarget);
               
               // Floating Arrow
               ctx.translate(60, 0); 
               ctx.fillStyle = '#00ffff';
               ctx.shadowColor = '#00ffff';
               ctx.shadowBlur = 10;
               ctx.beginPath();
               ctx.moveTo(15, 0);
               ctx.lineTo(-5, 8);
               ctx.lineTo(-5, -8);
               ctx.closePath();
               ctx.fill();
               ctx.restore();
            }
         }
       });

       // --- Draw Off-screen Indicators ---
       Object.entries(players).forEach(([id, p]) => {
          if (id === myId || p.isFinished) return;
          
          const dx = p.x - players[myId]?.x || 0;
          const dy = p.y - players[myId]?.y || 0;
          const dist = Math.hypot(dx, dy);
          
          if (dist > Math.min(canvas.width, canvas.height) * 0.4) {
             ctx.save();
             ctx.translate(canvas.width / 2, canvas.height / 2);
             const angle = Math.atan2(dy, dx);
             const rx = Math.cos(angle) * (Math.min(canvas.width, canvas.height) * 0.4);
             const ry = Math.sin(angle) * (Math.min(canvas.width, canvas.height) * 0.4);
             
             ctx.translate(rx, ry);
             ctx.rotate(angle);
             
             ctx.fillStyle = p.color;
             ctx.beginPath();
             ctx.moveTo(10, 0);
             ctx.lineTo(-10, 7);
             ctx.lineTo(-10, -7);
             ctx.closePath();
             ctx.fill();
             
             ctx.restore();
          }
       });

       ctx.restore();

       // --- Draw Minimap ---
       const mapSize = 220;
       const mapPadding = 20;
       ctx.save();
       ctx.translate(canvas.width - mapSize - mapPadding, canvas.height - mapSize - mapPadding);
       
       ctx.fillStyle = 'rgba(11, 13, 23, 0.8)';
       ctx.strokeStyle = 'rgba(0, 255, 255, 0.3)';
       ctx.lineWidth = 2;
       ctx.beginPath();
       ctx.roundRect(0, 0, mapSize, mapSize, 10);
       ctx.fill();
       ctx.stroke();
       
       const scale = 0.01; // Smaller scale for long sprint track
       ctx.translate(mapSize / 4, mapSize / 2);
       
       if (trackData.length > 0) {
          ctx.beginPath();
          ctx.moveTo(trackData[0].x * scale, trackData[0].y * scale);
          for (let i = 1; i < trackData.length; i++) {
             ctx.lineTo(trackData[i].x * scale, trackData[i].y * scale);
          }
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
          ctx.lineWidth = 8;
          ctx.stroke();

          // Start & End on Minimap
          ctx.fillStyle = '#00ff00';
          ctx.fillRect(trackData[0].x * scale - 3, trackData[0].y * scale - 3, 6, 6);
          ctx.fillStyle = '#ff00ff';
          ctx.fillRect(trackData[trackData.length-1].x * scale - 5, trackData[trackData.length-1].y * scale - 5, 10, 10);
       }
       
       Object.entries(players).forEach(([id, p]) => {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x * scale, p.y * scale, id === myId ? 4 : 2, 0, Math.PI * 2);
          ctx.fill();
          if (id === myId) {
             ctx.strokeStyle = '#fff';
             ctx.lineWidth = 1;
             ctx.stroke();
          }
       });
       
       ctx.restore();

       animationFrameId = window.requestAnimationFrame(render);
    };

    render();

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [players, trackData, myId]);

  return (
    <div className="game-container">
      <canvas ref={canvasRef}></canvas>
      
      {myId && players[myId]?.isFinished && (
         <div className="victory-overlay" style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            background: 'rgba(11, 13, 23, 0.9)',
            padding: '3rem',
            borderRadius: '24px',
            border: '2px solid var(--accent)',
            textAlign: 'center',
            zIndex: 100,
            backdropFilter: 'blur(10px)'
         }}>
            <Trophy size={64} color="gold" style={{marginBottom: '1rem'}} />
            <h1 style={{fontSize: '3rem', marginBottom: '1rem'}}>RACE FINISHED!</h1>
            <p style={{fontSize: '1.5rem'}}>Your Time: <span style={{color: '#00ffff'}}>{(players[myId].finishTime / 1000).toFixed(3)}s</span></p>
            <button 
               onClick={() => window.location.reload()} 
               className="btn btn-primary"
               style={{marginTop: '2rem'}}
            >
               Race Again
            </button>
         </div>
      )}

      <div className="ui-layer">
        <div className="header">
          <div>
            <h1 className="title">Sprint Grand Prix</h1>
            <p className="subtitle">Start → Finish Line Race</p>
          </div>
          
          <div className="glass-panel leaderboard" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            
            {myId && players[myId] && !players[myId].isFinished && (
               <div style={{ borderBottom: '1px solid var(--glass-border)', paddingBottom: '15px' }}>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#00ffff' }}>
                     <MapPin size={18} /> 
                     Distance to Goal
                  </h3>
                  <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>
                     {Math.round(Math.hypot(
                        (trackData[trackData.length - 1]?.x || 0) - players[myId].x,
                        (trackData[trackData.length - 1]?.y || 0) - players[myId].y
                     ) / 10)}m
                  </div>
               </div>
            )}
            
            <div>
               <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Timer size={18} style={{color: 'var(--accent)'}}/> 
                  Best Time
               </h3>
               <div style={{ fontSize: '1.5rem', fontWeight: 800, color: bestLapTime !== Infinity ? '#ff00ff' : 'var(--text-secondary)' }}>
                  {bestLapTime === Infinity ? '--:--.---' : `${(bestLapTime / 1000).toFixed(3)}s`}
               </div>
            </div>

            <div>
               <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Trophy size={18} style={{color: 'gold'}}/> 
                  Racers (Live Timer)
               </h3>
               {Object.entries(players).map(([id, p], index) => (
                 <div key={id} className="player-row" style={{ 
                    fontWeight: id === myId ? 'bold' : 'normal',
                    padding: '8px',
                    background: id === myId ? 'rgba(255,255,255,0.1)' : 'transparent',
                    borderRadius: '8px'
                 }}>
                   <span className="player-color" style={{ backgroundColor: p.color }}></span>
                   <div style={{ display: 'flex', flexDirection: 'column' }}>
                     <span>{id === myId ? 'YOU' : p.isBot ? `AI BOT ${index}` : `Player ${index + 1}`}</span>
                     <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                       {p.lapCount > 0 ? `Lap ${p.lapCount}` : 'Outlap'}
                     </span>
                   </div>
                   <div style={{marginLeft: 'auto', textAlign: 'right'}}>
                     <div style={{ fontVariantNumeric: 'tabular-nums', color: '#00ffff' }}>
                        {((p.currentTime || 0) / 1000).toFixed(2)}s
                     </div>
                   </div>
                 </div>
               ))}
             </div>

          </div>
        </div>

        <div className="glass-panel controls-hint">
           <p style={{marginBottom: '10px', color: '#ff00ff', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '5px'}}>
             <MapPin size={16} />
             Follow the checkpoints to complete a lap!
           </p>
           <p>Use <span className="key">W</span><span className="key">A</span><span className="key">S</span><span className="key">D</span> or Arrows to drive.</p>
        </div>
      </div>
    </div>
  );
}

export default App;
