import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { io, Socket } from 'socket.io-client';
import { Users, Play, Copy, Trophy, Clock, ChevronRight, Share, CheckCircle2, AlertCircle, Mic, MicOff } from 'lucide-react';
import { cn } from '../lib/utils';
import { GameRoom, RoundAnswers } from '../types';
import { Logo } from './Logo';

let socket: Socket;

const CATEGORIES: (keyof RoundAnswers)[] = ["isim", "sehir", "hayvan", "bitki", "esya"];
const LABELS: Record<keyof RoundAnswers, string> = { isim: "İsim", sehir: "Şehir", hayvan: "Hayvan", bitki: "Bitki", esya: "Eşya" };

export default function OnlineMode({ onBack }: { onBack: () => void }) {
  const [playerName, setPlayerName] = useState("");
  const [roomIdInput, setRoomIdInput] = useState("");
  const [roundsInput, setRoundsInput] = useState(5);
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [error, setError] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);

  const [currentAnswers, setCurrentAnswers] = useState<RoundAnswers>({ isim: "", sehir: "", hayvan: "", bitki: "", esya: "" });
  const [isCopied, setIsCopied] = useState(false);

  // WebRTC Voice Chat state
  const [micEnabled, setMicEnabled] = useState(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Record<string, RTCPeerConnection>>({});
  const audioRefs = useRef<Record<string, HTMLAudioElement>>({});

  const [speakingPlayers, setSpeakingPlayers] = useState<Record<string, boolean>>({});

  useEffect(() => {
    socket = io({ path: '/socket.io' });

    socket.on("room_update", (updatedRoom: GameRoom) => {
      setRoom(updatedRoom);
      const player = updatedRoom.players[socket.id];
      if (updatedRoom.state === "playing" && player && !player.isReady) {
        if (Object.values(currentAnswers).every(a => a === "")) {
             setCurrentAnswers(player.currentAnswers);
        }
      }
    });

    socket.on("webrtc_signal", async ({ from, signal, type }) => {
      let peer = peersRef.current[from];
      if (!peer) {
        peer = createPeer(from);
      }
      if (type === "offer") {
        await peer.setRemoteDescription(new RTCSessionDescription(signal));
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socket.emit("webrtc_signal", { to: from, signal: answer, type: "answer" });
      } else if (type === "answer") {
        await peer.setRemoteDescription(new RTCSessionDescription(signal));
      } else if (type === "candidate") {
        await peer.addIceCandidate(new RTCIceCandidate(signal));
      }
    });

    return () => {
      socket.disconnect();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(t => t.stop());
      }
      Object.values(peersRef.current).forEach(p => p.close());
    };
  }, []);

  const createPeer = (targetSocketId: string) => {
    const peer = new RTCPeerConnection({
        iceServers: [
            { urls: "stun:stun.l.google.com:19302" }
        ]
    });
    
    if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => {
            peer.addTrack(track, localStreamRef.current!);
        });
    }

    peer.onicecandidate = (e) => {
        if (e.candidate) {
            socket.emit("webrtc_signal", { to: targetSocketId, signal: e.candidate, type: "candidate" });
        }
    };

    peer.ontrack = (e) => {
        const stream = e.streams[0];
        if (!audioRefs.current[targetSocketId]) {
            const audio = new Audio();
            audio.autoplay = true;
            audioRefs.current[targetSocketId] = audio;
            document.body.appendChild(audio);
            
            try {
              const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
              const source = audioCtx.createMediaStreamSource(stream);
              const analyzer = audioCtx.createAnalyser();
              analyzer.fftSize = 256;
              source.connect(analyzer);
              
              const bufferLength = analyzer.frequencyBinCount;
              const dataArray = new Uint8Array(bufferLength);
              
              const checkAudioLevel = () => {
                if (peersRef.current[targetSocketId]) {
                   analyzer.getByteFrequencyData(dataArray);
                   let sum = 0;
                   for(let i = 0; i < bufferLength; i++) {
                     sum += dataArray[i];
                   }
                   const avg = sum / bufferLength;
                   setSpeakingPlayers(prev => {
                     const isSpeaking = avg > 10;
                     if (prev[targetSocketId] !== isSpeaking) {
                        return { ...prev, [targetSocketId]: isSpeaking };
                     }
                     return prev;
                   });
                   requestAnimationFrame(checkAudioLevel);
                } else {
                   setSpeakingPlayers(prev => {
                     if (prev[targetSocketId]) {
                         return { ...prev, [targetSocketId]: false };
                     }
                     return prev;
                   });
                }
              };
              checkAudioLevel();
            } catch (err) {
              console.log("Audio analyzer error", err);
            }
        }
        audioRefs.current[targetSocketId].srcObject = stream;
    };

    peersRef.current[targetSocketId] = peer;
    return peer;
  };

  const toggleMic = async () => {
    if (micEnabled) {
      if (localStreamRef.current) {
         localStreamRef.current.getTracks().forEach(t => t.stop());
         localStreamRef.current = null;
      }
      setMicEnabled(false);
      // Recreate peers without audio tracks could be complex. Realistically, we just disable the stream.
      // Easiest is to mute tracks:
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
        setMicEnabled(true);

        try {
          const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyzer = audioCtx.createAnalyser();
          analyzer.fftSize = 256;
          source.connect(analyzer);
          
          const bufferLength = analyzer.frequencyBinCount;
          const dataArray = new Uint8Array(bufferLength);
          
          const checkAudioLevel = () => {
            if (localStreamRef.current) {
               analyzer.getByteFrequencyData(dataArray);
               let sum = 0;
               for(let i = 0; i < bufferLength; i++) {
                 sum += dataArray[i];
               }
               const avg = sum / bufferLength;
               setSpeakingPlayers(prev => {
                 const isSpeaking = avg > 15;
                 if (prev[socket.id] !== isSpeaking) {
                    return { ...prev, [socket.id]: isSpeaking };
                 }
                 return prev;
               });
               requestAnimationFrame(checkAudioLevel);
            } else {
               setSpeakingPlayers(prev => {
                 if (prev[socket.id]) {
                   return { ...prev, [socket.id]: false };
                 }
                 return prev;
               });
            }
          };
          checkAudioLevel();
        } catch(e) { console.log(e); }
        
        // Negotiate with everyone in the room
        if (room) {
           Object.keys(room.players).forEach(async (playerId) => {
              if (playerId !== socket.id) {
                 const peer = createPeer(playerId);
                 const offer = await peer.createOffer();
                 await peer.setLocalDescription(offer);
                 socket.emit("webrtc_signal", { to: playerId, signal: offer, type: "offer" });
              }
           });
        }
      } catch (err) {
        console.error("Mic error", err);
        alert("Mikrofon erişimi sağlanamadı.");
      }
    }
  };

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (room && room.state === "playing") {
      const updateTimer = () => {
        const remaining = Math.max(0, Math.floor((room.roundEndTime - Date.now()) / 1000));
        setTimeLeft(remaining);
      };
      
      updateTimer();
      timer = setInterval(updateTimer, 1000);
    }
    return () => clearInterval(timer);
  }, [room?.state, room?.roundEndTime]);

  // Provide partial updates to server? Not strictly needed unless someone disconnects mid-typing
  // Actually, we can just send it on submit.

  const createRoom = () => {
    if (!playerName.trim()) return setError("İsim gereklidir.");
    setError("");
    socket.emit("create_room", { playerName, totalRounds: roundsInput }, (res: any) => {
      if (!res.success) setError(res.message);
    });
  };

  const joinRoom = () => {
    if (!playerName.trim()) return setError("İsim gereklidir.");
    if (!roomIdInput.trim()) return setError("Oda kodu gereklidir.");
    setError("");
    socket.emit("join_room", { roomId: roomIdInput.toUpperCase(), playerName }, (res: any) => {
      if (!res.success) setError(res.message);
    });
  };

  const startGame = () => {
    socket.emit("start_game");
  };

  const submitAnswers = () => {
    socket.emit("submit_answers", currentAnswers);
  };

  const nextRound = () => socket.emit("next_round");
  const playAgain = () => socket.emit("play_again");

  const copyRoomId = () => {
    if (!room) return;
    navigator.clipboard.writeText(room.id);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  if (!room) {
    return (
      <div className="min-h-screen p-4 md:p-8 flex items-center justify-center">
        <div className="w-full max-w-md">
          <div className="flex justify-between items-center mb-8">
             <h2 className="text-2xl font-black tracking-tight text-[#2D3436] uppercase">ONLİNE <span className="text-[#6C5CE7]">MOD</span></h2>
             <button onClick={onBack} className="text-sm font-bold bg-white text-slate-600 hover:text-slate-800 border-2 border-slate-200 px-4 py-2 rounded-xl transition-all uppercase">Geri Dön</button>
          </div>

          <div className="bg-white/90 border-4 border-white p-6 md:p-8 rounded-[32px] backdrop-blur-sm shadow-xl">
            {error && (
              <div className="bg-red-50 text-red-600 p-3 rounded-2xl text-sm mb-6 flex items-center gap-2 font-bold border-2 border-red-200">
                <AlertCircle size={16} /> {error}
              </div>
            )}
            
            <div className="space-y-4 mb-8">
              <label className="block">
                 <span className="text-sm font-black text-slate-500 uppercase ml-2 mb-1 block">Senin Adın</span>
                 <input 
                   type="text" 
                   value={playerName} 
                   onChange={e => setPlayerName(e.target.value)} 
                   placeholder="Oyuncu İsmi..." 
                   className="w-full bg-[#F3F4F6] border-4 border-transparent focus:border-[#6C5CE7] focus:bg-white p-4 rounded-2xl font-bold transition-all outline-none text-slate-800"
                   maxLength={15}
                 />
              </label>
            </div>

            <button onClick={createRoom} className="w-full bg-[#55EFC4] text-[#00624d] font-black py-4 rounded-2xl transition-all shadow-md flex justify-center items-center gap-2 mb-6 text-lg uppercase border-b-4 border-[#00b894] hover:brightness-105 active:border-b-0 active:translate-y-1">
              Yeni Oda Kur
            </button>

            <div className="relative flex items-center py-2 mb-6">
               <div className="flex-grow border-t-2 border-slate-200 border-dashed"></div>
               <span className="shrink-0 px-4 text-slate-400 text-xs font-black uppercase">VEYA ODAYA KATIL</span>
               <div className="flex-grow border-t-2 border-slate-200 border-dashed"></div>
            </div>

            <div className="flex gap-3">
              <input 
                 type="text" 
                 value={roomIdInput} 
                 onChange={e => setRoomIdInput(e.target.value.toUpperCase())} 
                 placeholder="Oda Kodu" 
                 className="flex-1 bg-[#F3F4F6] border-4 border-transparent focus:border-[#6C5CE7] focus:bg-white p-4 rounded-2xl font-bold transition-all outline-none text-slate-800 font-mono tracking-widest uppercase text-center"
                 maxLength={6}
              />
              <button onClick={joinRoom} className="bg-[#6C5CE7] text-white font-black px-6 rounded-2xl border-b-4 border-[#4834d4] hover:brightness-105 active:border-b-0 active:translate-y-1 transition-all uppercase">
                Katıl
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isHost = room.hostId === socket.id;
  const myPlayer = room.players[socket.id];
  const sortedPlayers = Object.values(room.players).sort((a,b) => b.score - a.score);

  return (
    <div className="min-h-screen p-4 md:p-8 w-full max-w-4xl mx-auto flex flex-col">
       <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-4">
             <Logo size="sm" />
             <div className="bg-white/90 px-4 py-2 rounded-2xl shadow-md border-2 border-white flex flex-col items-center">
                 <span className="text-[10px] uppercase font-bold text-slate-400">Oda Kodu</span>
                 <span className="text-xl font-black text-[#6C5CE7] leading-none">{room.id}</span>
             </div>
             <button onClick={copyRoomId} className="flex items-center gap-2 text-xs bg-white text-slate-600 hover:text-[#6C5CE7] border-2 border-slate-100 hover:border-[#A29BFE] font-bold px-3 py-2 rounded-xl transition-all shadow-sm">
               {isCopied ? <CheckCircle2 size={16} className="text-[#55EFC4]"/> : <Copy size={16} />}
               <span className="uppercase">{isCopied ? "Kopyalandı" : "Kopyala"}</span>
             </button>
             
             <button 
               onClick={toggleMic}
               className={cn("hidden md:flex items-center gap-2 px-3 py-2 rounded-xl font-bold text-xs uppercase transition-all shadow-sm border-2", 
                 micEnabled ? "bg-[#55EFC4] text-[#00624d] border-[#00b894]" : "bg-white text-slate-400 border-slate-200"
               )}>
               {micEnabled ? <Mic size={16}/> : <MicOff size={16}/>}
               <span>Ses {micEnabled ? "Açık" : "Kapalı"}</span>
             </button>
          </div>
          <button onClick={() => window.location.reload()} className="bg-[#FF7675] hover:bg-[#ff5e5d] text-white font-black py-2 md:py-3 px-4 md:px-6 rounded-xl shadow-md border-b-4 border-[#d63031] active:border-b-0 active:translate-y-1 transition-all uppercase text-xs md:text-sm">
            Çıkış Yap
          </button>
       </div>

       {room.state === "lobby" && (
         <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex-1 flex flex-col items-center max-w-lg w-full mx-auto">
            <div className="w-full bg-white/90 border-4 border-white rounded-[32px] p-6 shadow-xl backdrop-blur-sm mb-6 flex flex-col">
              <div className="flex justify-between items-center mb-4 px-2">
                <h3 className="text-lg font-black text-[#6C5CE7] flex items-center gap-2 uppercase">
                  <Users size={24} /> Oyuncular
                </h3>
                <span className="bg-[#A29BFE] text-white px-3 py-1 rounded-full font-bold text-sm shadow-sm">{Object.keys(room.players).length} / 20</span>
              </div>
              
              <div className="flex-1 space-y-2 mb-6 max-h-[300px] overflow-y-auto pr-2">
                {Object.values(room.players).map((p) => (
                  <div key={p.id} className="flex justify-between items-center bg-[#F0EEFF] px-4 py-3 rounded-2xl border-2 border-[#A29BFE]">
                    <span className="font-bold flex items-center gap-3">
                      <div className={cn("w-3 h-3 rounded-full border-2 border-white shadow-sm", p.connected ? "bg-[#55EFC4]" : "bg-[#FF7675]")}></div>
                      <span className="text-slate-700">{p.name} {p.id === room.hostId && "👑"} {speakingPlayers[p.id] && <span className="ml-1 text-yellow-500 animate-pulse">⭐</span>}</span>
                    </span>
                  </div>
                ))}
              </div>

              {isHost ? (
                <button
                  onClick={startGame}
                  disabled={Object.keys(room.players).length < 2}
                  className="w-full bg-[#55EFC4] text-[#00624d] font-black py-4 rounded-2xl border-b-4 border-[#00b894] hover:brightness-105 disabled:opacity-50 disabled:grayscale transition-all shadow-md flex items-center justify-center gap-2 text-lg uppercase mt-2 active:border-b-0 active:translate-y-1"
                >
                  Oyunu Başlat <Play size={20} fill="currentColor" />
                </button>
              ) : (
                <div className="text-center p-4 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl mt-2">
                  <p className="text-slate-500 font-bold text-sm uppercase">Kurucunun oyunu başlatması bekleniyor...</p>
                </div>
              )}
            </div>
            {!isHost && Object.keys(room.players).length < 2 && (
              <p className="text-[#FF7675] font-bold text-sm bg-white/50 px-4 py-2 rounded-xl backdrop-blur flex items-center justify-center gap-2 border-2 border-white"><AlertCircle className="w-5 h-5"/> En az 2 oyuncu gerekiyor.</p>
            )}
         </motion.div>
       )}

       {room.state === "playing" && (
          <motion.div key="active-turn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex-1 flex flex-col gap-6 mx-auto w-full max-w-3xl">
            {Object.values(room.players).some(p => speakingPlayers[p.id]) && (
              <div className="flex gap-2 flex-wrap justify-center mb-[-10px] mt-[-10px] z-10 relative">
                {Object.values(room.players).map(p => speakingPlayers[p.id] ? (
                  <div key={p.id} className="bg-white px-3 py-1.5 rounded-full shadow-sm text-xs font-bold text-slate-700 flex items-center gap-2 border-2 border-slate-100">
                    <span className="text-yellow-500 animate-pulse">⭐</span> {p.name}
                  </div>
                ) : null)}
              </div>
            )}
            <div className="flex flex-col md:flex-row gap-6">
              <div className="flex-1 bg-white rounded-[32px] p-6 shadow-xl flex flex-col items-center justify-center border-4 border-white relative overflow-hidden min-h-[160px]">
                <div className="absolute -left-6 -top-6 w-32 h-32 bg-[#FAB1A0] opacity-20 rounded-full"></div>
                <div className="relative z-10 text-center">
                  <span className="block text-sm font-black text-[#FF7675] uppercase tracking-widest mb-2">Aktif Harf</span>
                  <span className="text-7xl md:text-8xl font-black text-[#2D3436] leading-none">{room.currentLetter}</span>
                </div>
              </div>

              <div className="w-full md:w-48 bg-[#FF7675] rounded-[32px] p-6 shadow-xl flex flex-col items-center justify-center border-4 border-white text-white min-h-[160px]">
                <span className="text-xs font-black uppercase opacity-90 mb-2">Kalan Süre</span>
                <span className="text-6xl md:text-7xl font-black leading-none">{timeLeft}</span>
                <div className="bg-white/20 px-3 py-1 mt-3 rounded-full text-[10px] font-black uppercase tracking-widest">Tur {room.currentRound + 1}/{room.totalRounds}</div>
              </div>
            </div>

            <div className="bg-white/95 rounded-[32px] p-6 md:p-8 shadow-xl border-4 border-white grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
              {CATEGORIES.map((cat, i) => (
                <div key={cat} className="space-y-1">
                  <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest ml-2">{LABELS[cat]}</label>
                  <input
                    type="text"
                    value={currentAnswers[cat]}
                    onChange={(e) => setCurrentAnswers({...currentAnswers, [cat]: e.target.value.toUpperCase()})}
                    disabled={myPlayer?.isReady}
                    className="w-full bg-[#F3F4F6] border-4 border-transparent focus:border-[#6C5CE7] focus:bg-white p-3 md:p-4 rounded-2xl font-bold transition-all outline-none text-slate-800 disabled:opacity-50 text-lg sm:text-base"
                    placeholder={`${room.currentLetter} ile başlayan...`}
                    autoFocus={i === 0 && !myPlayer?.isReady}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck="false"
                  />
                </div>
              ))}
              <div className="flex items-end pt-4 sm:pt-0 sm:col-span-2 md:col-span-1 md:col-start-2">
                <button 
                  onClick={submitAnswers} 
                  disabled={myPlayer?.isReady}
                  className={cn(
                    "w-full h-14 md:h-[60px] font-black text-white text-lg rounded-2xl transition-all shadow-md uppercase active:border-b-0 active:translate-y-1",
                    myPlayer?.isReady 
                      ? "bg-slate-300 border-b-4 border-slate-400 cursor-not-allowed" 
                      : "bg-[#6C5CE7] border-b-4 border-[#4834d4] hover:brightness-105"
                  )}
                >
                   {myPlayer?.isReady ? "Bekleniyor..." : "Tamamladım! ✅"}
                </button>
              </div>
            </div>
          </motion.div>
       )}

       {room.state === "recap" && (
         <motion.div key="recap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex-1 max-w-5xl w-full mx-auto">
            <div className="bg-white/90 border-4 border-white rounded-[32px] p-6 md:p-8 backdrop-blur-sm shadow-xl flex flex-col">
              <div className="text-center mb-6">
                <span className="inline-block bg-[#F0EEFF] text-[#6C5CE7] font-black px-4 py-1.5 rounded-full text-sm tracking-widest mb-2 border-2 border-[#A29BFE]">TUR {room.currentRound + 1} ÖZETİ</span>
                <h2 className="text-4xl font-black text-[#2D3436] uppercase">{room.currentLetter} HARFİ</h2>
              </div>
              
              <div className="overflow-x-auto pb-4 max-h-[50vh] md:max-h-none">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead className="bg-[#f8f9fa] sticky top-0 sm:static shadow-sm sm:shadow-none z-10">
                    <tr className="border-b-4 border-slate-200 text-slate-400 uppercase text-xs font-black tracking-widest">
                      <th className="py-4 px-4 rounded-tl-xl">Oyuncu</th>
                      {CATEGORIES.map(c => (
                        <th key={c} className="py-4 px-4 text-center">{LABELS[c]}</th>
                      ))}
                      <th className="py-4 px-4 text-right text-[#FF7675] rounded-tr-xl">Puan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedPlayers.map(p => {
                      const pData = room.roundResults[room.currentRound]?.[p.id];
                      if (!pData) return null;
                      return (
                        <tr key={p.id} className={cn("border-b-2 border-slate-100 hover:bg-slate-50 transition-colors", p.id === socket.id ? "bg-indigo-50/40" : "")}>
                          <td className="py-4 px-4 font-bold text-slate-700">
                            {p.name}
                            {!p.connected && <span className="ml-2 text-[10px] bg-red-100 text-red-500 px-1.5 py-0.5 rounded font-black uppercase">Koptu</span>}
                            {speakingPlayers[p.id] && <span className="ml-2 text-yellow-500 animate-pulse text-sm">⭐</span>}
                          </td>
                          {CATEGORIES.map(c => {
                            const val = pData[c] || "-";
                            const valid = pData.isValid?.[c] ?? true;
                            return (
                              <td key={c} className="py-4 px-4 text-center">
                                <div className={cn("font-bold truncate max-w-[120px] mx-auto", valid ? "text-slate-800" : "text-red-500 line-through opacity-70", !val && "no-underline opacity-100 uppercase text-slate-300 text-xs tracking-widest")}>{val || "BOŞ"}</div>
                                {pData.scores[c] > 0 ? (
                                  <div className={cn("text-[11px] font-black mt-1", pData.scores[c] === 10 ? "text-[#00b894]" : "text-[#FDCB6E]")}>+{pData.scores[c]}</div>
                                ) : (
                                  <div className="text-[11px] font-bold mt-1 text-slate-400">+0</div>
                                )}
                              </td>
                            )
                          })}
                          <td className="py-4 px-4 text-right">
                            <span className="font-black text-xl text-[#00b894]">+{pData.total}</span>
                            <span className="text-xs font-bold text-slate-400 ml-2">({p.score})</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-8 flex justify-end">
                {isHost ? (
                    <button onClick={nextRound} className="bg-[#6C5CE7] text-white font-black py-4 px-8 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 border-b-4 border-[#4834d4] hover:brightness-105 active:border-b-0 active:translate-y-1 uppercase text-lg">
                    {room.currentRound < room.totalRounds - 1 ? "Sonraki Tur" : "Sonuçları Gör"} <ChevronRight size={24} />
                    </button>
                ) : (
                    <div className="bg-slate-50 border-2 border-dashed border-slate-200 px-6 py-4 rounded-2xl text-slate-500 font-bold uppercase text-sm">Kurucunun devam etmesi bekleniyor...</div>
                )}
              </div>
            </div>
         </motion.div>
       )}

       {room.state === "finished" && (
         <motion.div key="finished" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex-1 max-w-2xl w-full mx-auto">
             <div className="bg-white/90 border-4 border-white rounded-[32px] p-8 backdrop-blur-sm shadow-xl text-center">
                <div className="w-24 h-24 bg-[#FFEAA7] rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner border-4 border-white relative">
                  <div className="absolute inset-0 bg-yellow-400 rounded-full animate-ping opacity-20"></div>
                  <Trophy size={48} className="text-[#FD4556] relative z-10" />
                </div>
                <h2 className="text-4xl md:text-5xl font-black mb-2 text-[#2D3436] uppercase tracking-tight">Oyun Bitti!</h2>
                
                <div className="space-y-3 mt-8 mb-8 text-left">
                  {sortedPlayers.map((p, i) => (
                    <div key={p.id} className={cn(
                      "flex items-center justify-between p-4 rounded-2xl relative overflow-hidden",
                      i === 0 ? "bg-[#F0EEFF] border-2 border-[#A29BFE]" : "bg-[#F3F4F6] border-2 border-transparent"
                    )}>
                      {i === 0 && <div className="absolute top-0 left-0 w-2 h-full bg-[#6C5CE7]"></div>}
                      <span className="font-bold flex items-center gap-3">
                        <span className={cn("inline-block w-8 text-center text-lg font-black", i === 0 ? "text-[#6C5CE7]" : "text-slate-400")}>#{i + 1}</span>
                        <span className={i === 0 ? "text-slate-800 text-lg" : "text-slate-600"}>{p.name} {i === 0 && "👑"} {speakingPlayers[p.id] && <span className="ml-2 text-yellow-500 animate-pulse text-sm">⭐</span>}</span>
                      </span>
                      <span className={cn("font-black text-2xl", i === 0 ? "text-[#FF7675]" : "text-slate-500")}>
                        {p.score}<span className="text-[10px] font-black ml-1 uppercase text-slate-400">PTS</span>
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  {isHost && (
                      <button onClick={playAgain} className="flex-1 bg-[#55EFC4] text-[#00624d] font-black py-4 px-6 rounded-2xl transition-all shadow-md uppercase border-b-4 border-[#00b894] hover:brightness-105 active:border-b-0 active:translate-y-1 text-lg">
                        Yeniden Oyna
                      </button>
                  )}
                  <button onClick={() => window.location.reload()} className="flex-1 bg-white text-slate-600 border-4 border-slate-200 hover:border-slate-300 font-black py-4 px-6 rounded-2xl transition-all uppercase text-lg">
                    Menüye Dön
                  </button>
                </div>
             </div>
         </motion.div>
       )}
    </div>
  );
}
