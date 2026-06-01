export type RoomState = "lobby" | "playing" | "recap" | "finished";

export type RoundAnswers = {
  isim: string;
  sehir: string;
  hayvan: string;
  bitki: string;
  esya: string;
};

export type Player = {
  id: string;
  name: string;
  score: number;
  currentAnswers: RoundAnswers;
  isReady: boolean;
  connected: boolean;
};

export type GameRoom = {
  id: string;
  hostId: string;
  players: Record<string, Player>;
  state: RoomState;
  currentRound: number;
  totalRounds: number;
  letters: string[];
  currentLetter: string;
  roundEndTime: number;
  roundResults: Record<number, Record<string, RoundAnswers & { scores: Record<keyof RoundAnswers, number>; total: number; isValid: Record<keyof RoundAnswers, boolean> }>>;
};

export type ScreenState = "menu" | "online_setup" | "online_game" | "local_setup" | "local_game";

