import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Users, Play, Plus, Trash2, Trophy, Clock, ChevronRight, User, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { RoundAnswers } from '../types';
import { Logo } from './Logo';

const LETTERS = "ABCÇDEFGHİJKLMNOÖPRSŞTUÜVYZ".split("");
const CATEGORIES: (keyof RoundAnswers)[] = ["isim", "sehir", "hayvan", "bitki", "esya"];
const LABELS: Record<keyof RoundAnswers, string> = { isim: "İsim", sehir: "Şehir", hayvan: "Hayvan", bitki: "Bitki", esya: "Eşya" };

export default function LocalMode({ onBack }: { onBack: () => void }) {
  const [setupStep, setSetupStep] = useState<"players" | "playing" | "round_recap" | "finished">("players");
  const [players, setPlayers] = useState<string[]>(["Oyuncu 1", "Oyuncu 2"]);
  const [newPlayer, setNewPlayer] = useState("");
  
  const [letters, setLetters] = useState<string[]>([]);
  const [currentRound, setCurrentRound] = useState(0);
  const [totalRounds, setTotalRounds] = useState(5);

  const [currentPlayerIdx, setCurrentPlayerIdx] = useState(0);
  const [isTurnActive, setIsTurnActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(60);
  
  const [currentAnswers, setCurrentAnswers] = useState<RoundAnswers>({ isim: "", sehir: "", hayvan: "", bitki: "", esya: "" });
  
  // round -> player -> answers & score
  const [gameHistory, setGameHistory] = useState<Record<number, Record<string, RoundAnswers & { score: number, scores: Record<keyof RoundAnswers, number>, isValid?: Record<keyof RoundAnswers, boolean> }>>>({});
  const [totalScores, setTotalScores] = useState<Record<string, number>>({});

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isTurnActive && timeLeft > 0) {
      timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
    } else if (isTurnActive && timeLeft === 0) {
      endTurn();
    }
    return () => clearTimeout(timer);
  }, [isTurnActive, timeLeft]);

  const removePlayer = (idx: number) => {
    if (players.length <= 2) return;
    setPlayers(players.filter((_, i) => i !== idx));
  };

  const startGame = () => {
    if (players.length < 2) return;
    const shuffled = [...LETTERS].sort(() => Math.random() - 0.5);
    setLetters(shuffled.slice(0, totalRounds));
    setCurrentRound(0);
    setCurrentPlayerIdx(0);
    setSetupStep("playing");
    setTotalScores(Object.fromEntries(players.map(p => [p, 0])));
    setGameHistory({});
  };

  const startTurn = () => {
    setCurrentAnswers({ isim: "", sehir: "", hayvan: "", bitki: "", esya: "" });
    setTimeLeft(60);
    setIsTurnActive(true);
  };

  const evaluateRoundAsync = async () => {
    const { checkWordValid } = await import('../lib/validation');
    
    setIsTurnActive(false);
    const currentLetter = letters[currentRound].toLocaleLowerCase('tr-TR');
    
    // We already have gameHistory in scope. 
    // It contains the answers for players 0 to N-1 (since state updates for them already committed).
    // The current player (last player) answers are in currentAnswers.
    const lastPlayerAnswers = { ...currentAnswers, score: 0, scores: { isim: 0, sehir: 0, hayvan: 0, bitki: 0, esya: 0 } };
    
    const curRoundData = { ...(gameHistory[currentRound] || {}) };
    curRoundData[players[currentPlayerIdx]] = lastPlayerAnswers;
    
    let freqs: Record<string, Record<string, number>> = { isim: {}, sehir: {}, hayvan: {}, bitki: {}, esya: {} };
    let validAnswersMap: Record<string, Record<string, boolean>> = {};
    
    for (const p of players) {
      validAnswersMap[p] = { isim: false, sehir: false, hayvan: false, bitki: false, esya: false };
      for (const c of CATEGORIES) {
        // Ensure player data exists in curRoundData to avoid undefined access
        const pData = curRoundData[p] || { isim: "", sehir: "", hayvan: "", bitki: "", esya: "" };
        let ans = pData[c] || "";
        const valid = await checkWordValid(ans, c, currentLetter);
        validAnswersMap[p][c] = valid;

        if (valid) {
          let ansKey = ans.trim().toLocaleLowerCase('tr-TR');
          freqs[c][ansKey] = (freqs[c][ansKey] || 0) + 1;
        }
      }
    }

    // Now compute scores
    let updatedTotalScores = { ...totalScores };
    for (const p of players) {
      let playerTotal = 0;
      let playerScores = { isim: 0, sehir: 0, hayvan: 0, bitki: 0, esya: 0 };
      for (const c of CATEGORIES) {
        const pData = curRoundData[p] || { isim: "", sehir: "", hayvan: "", bitki: "", esya: "" };
        let ansKey = pData[c].trim().toLocaleLowerCase('tr-TR');
        if (validAnswersMap[p][c]) {
          if (freqs[c][ansKey] === 1) playerScores[c] = 10;
          else if (freqs[c][ansKey] > 1) playerScores[c] = 5;
        }
        playerTotal += playerScores[c];
      }
      curRoundData[p] = { ...curRoundData[p], score: playerTotal, scores: playerScores, isValid: validAnswersMap[p] };
      updatedTotalScores[p] = (updatedTotalScores[p] || 0) + playerTotal;
    }

    setTotalScores(updatedTotalScores);
    setGameHistory(prev => ({ ...prev, [currentRound]: curRoundData }));
    
    setSetupStep("round_recap");
  };

  const endTurn = () => {
    setIsTurnActive(false);
    
    if (currentPlayerIdx < players.length - 1) {
      // For non-last players, save their answers easily
      setGameHistory(prev => ({
        ...prev,
        [currentRound]: {
          ...(prev[currentRound] || {}),
          [players[currentPlayerIdx]]: { ...currentAnswers, score: 0, scores: { isim: 0, sehir: 0, hayvan: 0, bitki: 0, esya: 0 } }
        }
      }));
      setCurrentPlayerIdx(currentPlayerIdx + 1);
    } else {
      evaluateRoundAsync();
    }
  };

  const nextRound = () => {
    if (currentRound < totalRounds - 1) {
      setCurrentRound(currentRound + 1);
      setCurrentPlayerIdx(0);
      setSetupStep("playing");
    } else {
      setSetupStep("finished");
    }
  };

  return (
    <div className="min-h-screen p-4 md:p-8 w-full max-w-4xl mx-auto flex flex-col">
      <div className="flex justify-between items-center mb-8">
         <Logo size="sm" />
         <button onClick={onBack} className="text-sm font-bold bg-white text-slate-600 hover:text-slate-800 border-2 border-slate-200 px-4 py-2 rounded-xl transition-all uppercase">
            Menüye Dön
         </button>
      </div>

      <AnimatePresence mode="wait">
        {setupStep === "players" && (
          <motion.div key="setup" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex-1 flex flex-col items-center mt-4">
             <div className="w-full max-w-md bg-white/90 border-4 border-white rounded-[32px] p-6 md:p-8 backdrop-blur-sm shadow-xl flex flex-col">
              <h3 className="text-xl font-black mb-6 flex items-center justify-between text-[#2D3436] uppercase">
                Oyuncular <span className="bg-[#FFEAA7] text-[#D35400] px-3 py-1 rounded-full text-xs shadow-sm">{players.length} Kişi</span>
              </h3>
              
              <div className="space-y-3 mb-6">
                {players.map((p, i) => (
                  <div key={i} className="flex justify-between items-center bg-[#F3F4F6] px-4 py-3 rounded-2xl">
                    <span className="font-bold text-slate-700">{p}</span>
                    {players.length > 2 && (
                       <button onClick={() => removePlayer(i)} className="text-[#FF7675] hover:text-red-600 transition-colors p-2 bg-white rounded-xl shadow-sm border-2 border-white">
                         <Trash2 size={16} />
                       </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex gap-2 mb-6">
                <input
                  type="text"
                  placeholder="Yeni Oyuncu"
                  value={newPlayer}
                  onChange={e => setNewPlayer(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && newPlayer.trim()) {
                      setPlayers([...players, newPlayer.trim()]);
                      setNewPlayer("");
                    }
                  }}
                  className="flex-1 bg-[#F3F4F6] border-4 border-transparent focus:border-[#6C5CE7] focus:bg-white p-4 rounded-2xl font-bold transition-all outline-none text-slate-800"
                  maxLength={15}
                />
                <button
                  onClick={() => {
                    if (newPlayer.trim()) {
                       setPlayers([...players, newPlayer.trim()]);
                       setNewPlayer("");
                    }
                  }}
                  className="bg-[#6C5CE7] text-white px-5 rounded-2xl border-b-4 border-[#4834d4] hover:brightness-105 transition-all shadow-sm flex items-center justify-center active:border-b-0 active:translate-y-1"
                >
                  <Plus size={24} strokeWidth={3} />
                </button>
              </div>

              <div className="mb-8 border-t-2 border-slate-100 pt-6">
                <div className="flex justify-between items-center px-2">
                  <label className="text-slate-500 font-bold uppercase text-xs tracking-widest">Tur Sayısı</label>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setTotalRounds(Math.max(1, totalRounds - 1))} className="w-8 h-8 rounded-full bg-slate-100 font-black text-slate-600 hover:bg-slate-200">-</button>
                    <span className="w-8 text-center font-black text-lg text-slate-800">{totalRounds}</span>
                    <button onClick={() => setTotalRounds(Math.min(30, totalRounds + 1))} className="w-8 h-8 rounded-full bg-slate-100 font-black text-slate-600 hover:bg-slate-200">+</button>
                  </div>
                </div>
              </div>

              <button
                onClick={startGame}
                disabled={players.length < 2}
                className="w-full bg-[#55EFC4] text-[#00624d] font-black py-4 rounded-2xl border-b-4 border-[#00b894] hover:brightness-105 disabled:opacity-50 disabled:grayscale transition-all shadow-md flex items-center justify-center gap-2 text-lg uppercase active:border-b-0 active:translate-y-1"
              >
                Oyunu Başlat <Play size={20} fill="currentColor" />
              </button>
            </div>
          </motion.div>
        )}

        {setupStep === "playing" && !isTurnActive && (
          <motion.div key="pass-turn" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex-1 flex flex-col items-center justify-center">
            <div className="bg-white/90 border-4 border-white rounded-[32px] p-8 md:p-10 backdrop-blur-sm shadow-xl text-center max-w-sm w-full">
               <div className="w-24 h-24 bg-[#F0EEFF] border-4 border-[#A29BFE] rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner relative">
                 <User size={40} className="text-[#6C5CE7]" />
                 <span className="absolute -top-3 -right-3 bg-[#FF7675] text-white text-xs font-black px-3 py-1 rounded-full uppercase shadow-sm">Sıra Sende</span>
               </div>
               <h3 className="text-slate-400 font-black mb-1 tracking-widest uppercase text-sm">Tur {currentRound + 1} / {totalRounds}</h3>
               <h2 className="text-3xl font-black mb-2 text-[#2D3436] uppercase">{players[currentPlayerIdx]}</h2>
               <p className="text-slate-500 mb-8 max-w-[250px] mx-auto text-sm font-bold">
                 Cihazı bu oyuncuya verin. Hazır olduğunda başlatın.
               </p>
               
               <div className="bg-[#F3F4F6] rounded-3xl p-6 mb-8 text-center border-4 border-slate-100 flex flex-col relative overflow-hidden">
                 <span className="text-slate-400 uppercase text-xs font-black tracking-widest mb-1 relative z-10">BU TURUN HARFİ</span>
                 <span className="text-7xl font-black text-[#FF7675] relative z-10 leading-tight">{letters[currentRound]}</span>
               </div>

               <button
                  onClick={startTurn}
                  className="w-full bg-[#6C5CE7] text-white font-black py-4 rounded-2xl border-b-4 border-[#4834d4] hover:brightness-105 transition-all shadow-md uppercase text-xl active:border-b-0 active:translate-y-1"
                >
                  Hazırım, Başla!
                </button>
            </div>
          </motion.div>
        )}

        {setupStep === "playing" && isTurnActive && (
          <motion.div key="active-turn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex-1 flex flex-col gap-4 max-w-3xl mx-auto w-full">
            <div className="flex flex-col md:flex-row gap-4 mb-2">
              <div className="flex-1 bg-white rounded-[32px] p-6 shadow-xl flex items-center justify-between border-4 border-white">
                <div>
                  <span className="block text-xs font-black text-[#55EFC4] uppercase tracking-widest bg-[#E6FDF6] px-2 py-1 rounded-md inline-block mb-1 border border-[#55EFC4]/30">Şu An Oynayan</span>
                  <span className="block text-2xl font-black text-[#2D3436] uppercase">{players[currentPlayerIdx]}</span>
                </div>
                <div className="text-center bg-[#F3F4F6] px-6 py-2 rounded-2xl border-2 border-slate-200">
                  <span className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">Harf</span>
                  <span className="text-4xl font-black text-[#6C5CE7]">{letters[currentRound]}</span>
                </div>
              </div>

              <div className="w-full md:w-48 bg-[#FF7675] rounded-[32px] p-6 shadow-xl flex flex-col items-center justify-center border-4 border-white text-white">
                <span className="text-xs font-black uppercase opacity-90 mb-1">Kalan Süre</span>
                <span className={cn("text-5xl font-black", timeLeft <= 10 ? "animate-pulse text-[#FFEAA7]" : "")}>{timeLeft}</span>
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
                    className="w-full bg-[#F3F4F6] border-4 border-transparent focus:border-[#6C5CE7] focus:bg-white p-3 md:p-4 rounded-2xl font-bold transition-all outline-none text-slate-800"
                    placeholder={`${letters[currentRound]} ile başlayan...`}
                    autoFocus={i === 0}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck="false"
                  />
                </div>
              ))}
              <div className="flex items-end pt-4 sm:pt-0 sm:col-span-2 md:col-span-1 md:col-start-2">
                <button onClick={endTurn} className="w-full h-14 md:h-[60px] bg-[#55EFC4] text-[#00624d] font-black text-lg rounded-2xl border-b-4 border-[#00b894] hover:brightness-105 active:border-b-0 active:translate-y-1 transition-all shadow-md uppercase">
                   Sirayı Bitir
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {setupStep === "round_recap" && (
          <motion.div key="recap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex-1 max-w-5xl w-full mx-auto">
            <div className="bg-white/90 border-4 border-white rounded-[32px] p-6 md:p-8 backdrop-blur-sm shadow-xl flex flex-col">
              <div className="text-center mb-6">
                <span className="inline-block bg-[#F0EEFF] text-[#6C5CE7] font-black px-4 py-1.5 rounded-full text-sm tracking-widest mb-2 border-2 border-[#A29BFE]">TUR {currentRound + 1} ÖZETİ</span>
                <h2 className="text-4xl font-black text-[#2D3436] uppercase">{letters[currentRound]} HARFİ</h2>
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
                    {players.map(p => {
                      const pData = gameHistory[currentRound]?.[p];
                      if (!pData) return null;
                      return (
                        <tr key={p} className="border-b-2 border-slate-100 hover:bg-slate-50 transition-colors">
                          <td className="py-4 px-4 font-bold text-slate-700">{p}</td>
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
                            <span className="font-black text-xl text-[#00b894]">+{pData.score}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-8 flex justify-end">
                <button
                  onClick={nextRound}
                  className="bg-[#6C5CE7] text-white font-black py-4 px-8 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 border-b-4 border-[#4834d4] hover:brightness-105 active:border-b-0 active:translate-y-1 uppercase text-lg"
                >
                  Sonraki Tur <ChevronRight size={24} />
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {setupStep === "finished" && (
           <motion.div key="finished" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex-1 max-w-2xl w-full mx-auto">
             <div className="bg-white/90 border-4 border-white rounded-[32px] p-8 backdrop-blur-sm shadow-xl text-center">
                <div className="w-24 h-24 bg-[#FFEAA7] rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner border-4 border-white relative">
                  <div className="absolute inset-0 bg-yellow-400 rounded-full animate-ping opacity-20"></div>
                  <Trophy size={48} className="text-[#FD4556] relative z-10" />
                </div>
                <h2 className="text-4xl md:text-5xl font-black mb-2 text-[#2D3436] uppercase tracking-tight">Oyun Bitti!</h2>
                <p className="text-slate-500 font-bold mb-8 uppercase text-sm tracking-wide">İşte final tablosu</p>

                <div className="space-y-3 mb-10 text-left">
                  {Object.entries(totalScores).sort(([,a], [,b]) => b - a).map(([name, score], i) => (
                    <div key={name} className={cn(
                      "flex items-center justify-between p-4 rounded-2xl relative overflow-hidden",
                      i === 0 ? "bg-[#F0EEFF] border-2 border-[#A29BFE]" : "bg-[#F3F4F6] border-2 border-transparent"
                    )}>
                      {i === 0 && <div className="absolute top-0 left-0 w-2 h-full bg-[#6C5CE7]"></div>}
                      <span className="font-bold flex items-center gap-3">
                        <span className={cn("inline-block w-8 text-center text-lg font-black", i === 0 ? "text-[#6C5CE7]" : "text-slate-400")}>#{i + 1}</span>
                        <span className={i === 0 ? "text-slate-800 text-lg" : "text-slate-600"}>{name} {i === 0 && "👑"}</span>
                      </span>
                      <span className={cn("font-black text-2xl", i === 0 ? "text-[#FF7675]" : "text-slate-500")}>
                        {score}<span className="text-[10px] font-black ml-1 uppercase text-slate-400">PTS</span>
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <button onClick={() => setSetupStep("players")} className="flex-1 bg-[#55EFC4] text-[#00624d] font-black py-4 px-6 rounded-2xl transition-all shadow-md uppercase border-b-4 border-[#00b894] hover:brightness-105 active:border-b-0 active:translate-y-1 text-lg">
                    Yeni Oyun
                  </button>
                  <button onClick={onBack} className="flex-1 bg-white text-slate-600 border-4 border-slate-200 hover:border-slate-300 font-black py-4 px-6 rounded-2xl transition-all uppercase text-lg">
                    Menü
                  </button>
                </div>
             </div>
           </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
