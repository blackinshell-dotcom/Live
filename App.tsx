/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, Bell, Volume2, Clock, Settings2, Music, Timer, Zap, FileAudio, Upload, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const DEFAULT_INTERVAL_MINUTES = 30;

type SoundType = 'cyber' | 'classic' | 'pulse' | 'digital' | 'ping' | 'chime' | 'custom';

interface SoundOption {
  id: SoundType;
  name: string;
  type?: OscillatorType;
  freq?: number;
  decay?: number;
  modFreq?: number;
}

const SOUND_OPTIONS: SoundOption[] = [
  { id: 'cyber', name: 'Cyber Echo', type: 'sine', freq: 523.25, decay: 1.5, modFreq: 5 },
  { id: 'classic', name: 'Classic Beep', type: 'sine', freq: 880, decay: 0.5 },
  { id: 'pulse', name: 'Deep Pulse', type: 'triangle', freq: 220, decay: 0.8 },
  { id: 'digital', name: 'Digital Alert', type: 'square', freq: 440, decay: 0.3 },
  { id: 'ping', name: 'High Ping', type: 'sine', freq: 1760, decay: 0.4 },
  { id: 'chime', name: 'Soft Chime', type: 'sine', freq: 660, decay: 1.2 },
];

export default function App() {
  const [isRunning, setIsRunning] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState(DEFAULT_INTERVAL_MINUTES);
  const [intervalSeconds, setIntervalSeconds] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DEFAULT_INTERVAL_MINUTES * 60);
  const [showSettings, setShowSettings] = useState(false);
  const [lastBeepTime, setLastBeepTime] = useState<Date | null>(null);
  const [selectedSound, setSelectedSound] = useState<SoundType>('cyber');
  
  // Custom Audio State
  const [customAudioBuffer, setCustomAudioBuffer] = useState<AudioBuffer | null>(null);
  const [customFileName, setCustomFileName] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const audioContextRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const totalIntervalSeconds = intervalMinutes * 60 + intervalSeconds;

  // Initialize Audio Context on first user interaction
  const initAudio = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
    return audioContextRef.current;
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const ctx = initAudio();
      const arrayBuffer = await file.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      setCustomAudioBuffer(audioBuffer);
      setCustomFileName(file.name);
      setSelectedSound('custom');
    } catch (error) {
      console.error("Error decoding audio file:", error);
      alert("Could not load audio file. Please try a standard format like MP3 or WAV.");
    } finally {
      setIsUploading(false);
    }
  };

  const playBeep = useCallback((soundId?: SoundType) => {
    const ctx = initAudio();
    if (!ctx) return;

    const currentSoundId = soundId || selectedSound;

    if (currentSoundId === 'custom' && customAudioBuffer) {
      const source = ctx.createBufferSource();
      const gainNode = ctx.createGain();
      source.buffer = customAudioBuffer;
      gainNode.gain.setValueAtTime(0.5, ctx.currentTime);
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      source.start();
    } else {
      const sound = SOUND_OPTIONS.find(s => s.id === currentSoundId) || SOUND_OPTIONS[0];
      if (!sound.type || !sound.freq || !sound.decay) return;

      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();

      oscillator.type = sound.type;
      oscillator.frequency.setValueAtTime(sound.freq, ctx.currentTime);

      if (sound.modFreq) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(sound.modFreq, ctx.currentTime);
        lfoGain.gain.setValueAtTime(sound.freq * 0.1, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(oscillator.frequency);
        lfo.start();
        lfo.stop(ctx.currentTime + sound.decay);
      }

      gainNode.gain.setValueAtTime(0, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + sound.decay);

      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);

      oscillator.start();
      oscillator.stop(ctx.currentTime + sound.decay);
    }
    
    if (!soundId) {
      setLastBeepTime(new Date());
    }
  }, [initAudio, selectedSound, customAudioBuffer]);

  const toggleTimer = () => {
    initAudio();
    if (!isRunning && totalIntervalSeconds <= 0) return;
    setIsRunning(!isRunning);
  };

  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            playBeep();
            return totalIntervalSeconds;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, totalIntervalSeconds, playBeep]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleMinutesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value) || 0;
    const clamped = Math.max(0, Math.min(999, val));
    setIntervalMinutes(clamped);
    if (!isRunning) {
      setTimeLeft(clamped * 60 + intervalSeconds);
    }
  };

  const handleSecondsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value) || 0;
    const clamped = Math.max(0, Math.min(59, val));
    setIntervalSeconds(clamped);
    if (!isRunning) {
      setTimeLeft(intervalMinutes * 60 + clamped);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#ffffff] font-sans flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md bg-[#0f0f0f] rounded-[40px] shadow-2xl border border-white/5 overflow-hidden relative"
      >
        {/* Subtle Background Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-1/2 bg-accent/5 blur-[120px] pointer-events-none" />

        {/* Header */}
        <div className="p-10 pb-4 flex justify-between items-center relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Zap className="w-4 h-4 text-accent fill-accent/20" />
              <h1 className="text-xl font-bold tracking-tight uppercase">Interval Beeper</h1>
            </div>
            <p className="text-xs text-white/30 uppercase tracking-widest font-bold">Stealth Mode Active</p>
          </div>
          <button 
            onClick={() => setShowSettings(!showSettings)}
            className="p-3 bg-white/5 hover:bg-white/10 rounded-2xl transition-all border border-white/5"
          >
            <Settings2 className={`w-5 h-5 transition-transform duration-500 ${showSettings ? 'rotate-180 text-accent' : 'text-white/60'}`} />
          </button>
        </div>

        {/* Main Display */}
        <div className="px-10 py-10 flex flex-col items-center justify-center relative z-10">
          <div className="relative mb-12">
            {/* Progress Ring */}
            <svg className="w-72 h-72 -rotate-90 drop-shadow-[0_0_15px_rgba(0,230,230,0.1)]">
              <circle
                cx="144"
                cy="144"
                r="130"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                className="text-white/5"
              />
              <motion.circle
                cx="144"
                cy="144"
                r="130"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeDasharray="816"
                animate={{ 
                  strokeDashoffset: totalIntervalSeconds > 0 ? 816 - (816 * timeLeft) / totalIntervalSeconds : 816
                }}
                transition={{ duration: 1, ease: "linear" }}
                className="text-accent"
                strokeLinecap="round"
              />
            </svg>
            
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-7xl font-extralight tabular-nums tracking-tighter text-white drop-shadow-sm">
                {formatTime(timeLeft)}
              </span>
              <div className="flex items-center gap-2 mt-4">
                <div className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-accent animate-pulse' : 'bg-white/10'}`} />
                <span className="text-[10px] uppercase tracking-[0.3em] text-white/30 font-bold">
                  {isRunning ? 'System Active' : 'Standby'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-4 w-full">
            <button
              onClick={toggleTimer}
              disabled={totalIntervalSeconds <= 0}
              className={`flex-1 py-5 rounded-[24px] font-bold uppercase tracking-widest text-xs flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-20 disabled:scale-100 border ${
                isRunning 
                  ? 'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20' 
                  : 'bg-accent text-black border-accent/80 hover:bg-accent/90'
              }`}
            >
              {isRunning ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>Terminate</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Initiate</span>
                </>
              )}
            </button>
            
            <button
              onClick={() => playBeep()}
              className="px-8 py-5 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white rounded-[24px] transition-all active:scale-95 border border-white/5"
              title="Test Current Sound"
            >
              <Volume2 className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Settings Panel */}
        <AnimatePresence>
          {showSettings && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="px-10 pb-10 border-t border-white/5 overflow-hidden relative z-10"
            >
              <div className="pt-8 space-y-10">
                {/* Manual Time Input */}
                <div className="space-y-5">
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-white/30 font-bold">
                    <Timer className="w-3 h-3" />
                    <span>Temporal Interval</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex-1 space-y-2">
                      <input
                        type="number"
                        value={intervalMinutes}
                        onChange={handleMinutesChange}
                        className="w-full bg-white/5 border border-white/5 rounded-2xl px-4 py-4 text-center text-2xl font-light text-white focus:ring-1 focus:ring-accent/50 outline-none transition-all"
                        placeholder="0"
                      />
                      <span className="text-[9px] text-center block text-white/20 uppercase tracking-widest font-bold">Minutes</span>
                    </div>
                    <span className="text-3xl font-thin text-white/10">:</span>
                    <div className="flex-1 space-y-2">
                      <input
                        type="number"
                        value={intervalSeconds}
                        onChange={handleSecondsChange}
                        className="w-full bg-white/5 border border-white/5 rounded-2xl px-4 py-4 text-center text-2xl font-light text-white focus:ring-1 focus:ring-accent/50 outline-none transition-all"
                        placeholder="0"
                      />
                      <span className="text-[9px] text-center block text-white/20 uppercase tracking-widest font-bold">Seconds</span>
                    </div>
                  </div>
                </div>

                {/* Custom Sound Upload */}
                <div className="space-y-5">
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-white/30 font-bold">
                    <FileAudio className="w-3 h-3" />
                    <span>Custom Audio File</span>
                  </div>
                  
                  <div className="relative">
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept="audio/*"
                      className="hidden"
                    />
                    
                    {customAudioBuffer ? (
                      <div className="flex items-center gap-3 p-4 bg-accent/10 border border-accent/20 rounded-2xl">
                        <div className="w-10 h-10 rounded-xl bg-accent/20 flex items-center justify-center text-accent">
                          <Music className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold truncate text-white/90">{customFileName}</p>
                          <p className="text-[10px] uppercase tracking-wider text-accent/60 font-bold">Custom File Loaded</p>
                        </div>
                        <button 
                          onClick={() => {
                            setCustomAudioBuffer(null);
                            setCustomFileName(null);
                            if (selectedSound === 'custom') setSelectedSound('cyber');
                          }}
                          className="p-2 hover:bg-red-500/20 text-red-500/60 hover:text-red-500 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                        className="w-full flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed border-white/5 hover:border-accent/30 hover:bg-accent/5 rounded-[32px] transition-all group"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center text-white/20 group-hover:text-accent group-hover:bg-accent/10 transition-all">
                          {isUploading ? <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" /> : <Upload className="w-6 h-6" />}
                        </div>
                        <div className="text-center">
                          <p className="text-sm font-bold text-white/40 group-hover:text-white/60 transition-colors">
                            {isUploading ? 'Decoding Audio...' : 'Upload Custom Sound'}
                          </p>
                          <p className="text-[10px] uppercase tracking-widest text-white/20 mt-1 font-bold">MP3, WAV, OGG supported</p>
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                {/* Sound Selection */}
                <div className="space-y-5">
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-white/30 font-bold">
                    <Music className="w-3 h-3" />
                    <span>Acoustic Profile</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {/* Custom Sound Option */}
                    {customAudioBuffer && (
                      <button
                        onClick={() => {
                          setSelectedSound('custom');
                          playBeep('custom');
                        }}
                        className={`flex items-center justify-between px-5 py-4 rounded-2xl border transition-all group ${
                          selectedSound === 'custom'
                            ? 'bg-accent text-black border-accent/80'
                            : 'bg-white/5 text-white/40 border-white/5 hover:border-white/20 hover:text-white/60'
                        }`}
                      >
                        <span className="text-sm font-bold uppercase tracking-wider">Custom: {customFileName?.split('.')[0]}</span>
                        {selectedSound === 'custom' ? (
                          <Bell className="w-4 h-4" />
                        ) : (
                          <div className="w-1.5 h-1.5 rounded-full bg-accent/30 group-hover:bg-accent/50" />
                        )}
                      </button>
                    )}

                    {SOUND_OPTIONS.map((sound) => (
                      <button
                        key={sound.id}
                        onClick={() => {
                          setSelectedSound(sound.id);
                          playBeep(sound.id);
                        }}
                        className={`flex items-center justify-between px-5 py-4 rounded-2xl border transition-all group ${
                          selectedSound === sound.id
                            ? 'bg-accent text-black border-accent/80'
                            : 'bg-white/5 text-white/40 border-white/5 hover:border-white/20 hover:text-white/60'
                        }`}
                      >
                        <span className="text-sm font-bold uppercase tracking-wider">{sound.name}</span>
                        {selectedSound === sound.id ? (
                          <Bell className="w-4 h-4" />
                        ) : (
                          <div className="w-1.5 h-1.5 rounded-full bg-white/10 group-hover:bg-white/30" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between p-5 bg-white/[0.03] rounded-3xl border border-white/5">
                  <div className="flex items-center gap-3">
                    <Clock className="w-4 h-4 text-white/20" />
                    <span className="text-[10px] uppercase tracking-widest font-bold text-white/40">Last Transmission</span>
                  </div>
                  <span className="text-xs font-mono text-accent/80">
                    {lastBeepTime ? lastBeepTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--:--'}
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer Info */}
        <div className="px-10 py-6 bg-white/[0.02] flex items-center justify-center gap-3 text-[9px] uppercase tracking-[0.4em] text-white/10 font-bold border-t border-white/5">
          <div className="w-1 h-1 rounded-full bg-accent/50" />
          <span>Continuous Loop Protocol Enabled</span>
          <div className="w-1 h-1 rounded-full bg-accent/50" />
        </div>
      </motion.div>
    </div>
  );
}
