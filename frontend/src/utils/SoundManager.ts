import { createAudioPlayer, setAudioModeAsync } from "expo-audio";

type SoundKey =
  | "click" | "coin" | "chip"
  | "win" | "big_win" | "lose"
  | "card_deal" | "cannon" | "spin" | "reel_stop"
  | "roulette_ball" | "fish_catch";

const SOURCES: Record<SoundKey, any> = {
  click:         require("../../assets/sounds/click.wav"),
  coin:          require("../../assets/sounds/coin.wav"),
  chip:          require("../../assets/sounds/chip.wav"),
  win:           require("../../assets/sounds/win.wav"),
  big_win:       require("../../assets/sounds/big_win.wav"),
  lose:          require("../../assets/sounds/lose.wav"),
  card_deal:     require("../../assets/sounds/card_deal.wav"),
  cannon:        require("../../assets/sounds/cannon.wav"),
  spin:          require("../../assets/sounds/spin.wav"),
  reel_stop:     require("../../assets/sounds/reel_stop.wav"),
  roulette_ball: require("../../assets/sounds/roulette_ball.wav"),
  fish_catch:    require("../../assets/sounds/fish_catch.wav"),
};

const BG_SOURCE = require("../../assets/sounds/bg_casino.wav");

let _muted = false;
let _audioModeSet = false;
let _bgPlayer: ReturnType<typeof createAudioPlayer> | null = null;

const SoundManager = {
  async init() {
    if (_audioModeSet) return;
    _audioModeSet = true;
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
    } catch {}
    // Start looping background music
    try {
      if (!_bgPlayer) {
        _bgPlayer = createAudioPlayer(BG_SOURCE);
        _bgPlayer.loop = true;
        _bgPlayer.volume = 0.22;
        if (!_muted) {
          _bgPlayer.play();
        }
      }
    } catch {}
  },

  setMuted(v: boolean) {
    _muted = v;
    if (_bgPlayer) {
      try {
        if (v) {
          _bgPlayer.pause();
        } else {
          _bgPlayer.play();
        }
      } catch {}
    }
  },

  isMuted() {
    return _muted;
  },

  play(key: SoundKey) {
    if (_muted) return;
    try {
      const player = createAudioPlayer(SOURCES[key]);
      player.play();
      // Auto-cleanup after sound duration + buffer
      setTimeout(() => {
        try { player.remove(); } catch {}
      }, 5000);
    } catch {}
  },

  playClick:        () => SoundManager.play("click"),
  playCoin:         () => SoundManager.play("coin"),
  playChip:         () => SoundManager.play("chip"),
  playWin:          () => SoundManager.play("win"),
  playBigWin:       () => SoundManager.play("big_win"),
  playLose:         () => SoundManager.play("lose"),
  playCardDeal:     () => SoundManager.play("card_deal"),
  playCannon:       () => SoundManager.play("cannon"),
  playSpinStart:    () => SoundManager.play("spin"),
  playReelStop:     () => SoundManager.play("reel_stop"),
  playRouletteBall: () => SoundManager.play("roulette_ball"),
  playFishCatch:    () => SoundManager.play("fish_catch"),
};

export default SoundManager;
