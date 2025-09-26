import { useEffect, useRef, useState } from "react";
import { useHologram } from "@/hooks/use-hologram";
import { Volume2, VolumeX, Play, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SmartTTSPlayerProps {
  messageId: string;
  audioUrl?: string; // URL приходит через WebSocket
  onStart?: () => void;
  onEnd?: () => void;
  showControls?: boolean;
  isGeneratingTTS?: boolean; // Показать индикатор генерации TTS
}

export default function SmartTTSPlayer({ 
  messageId,
  audioUrl,
  onStart,
  onEnd,
  showControls = true,
  isGeneratingTTS = false
}: SmartTTSPlayerProps) {
  console.log(`🎵 SmartTTSPlayer render for ${messageId}:`, { audioUrl, showControls });
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasPlayedOnce, setHasPlayedOnce] = useState(false);
  
  const { 
    autoPlayEnabled, 
    currentSpeakingMessageId,
    volume,
    setCurrentSpeakingMessage,
    setSpeakingState,
    requestAudioPermission 
  } = useHologram();

  // Конвертируем относительный путь в абсолютный URL
  const absoluteAudioUrl = audioUrl ? (audioUrl.startsWith('http') ? audioUrl : `${window.location.origin}${audioUrl}`) : undefined;

  // Воспроизведение аудио с обработкой разрешений браузера
  const playAudio = async (forcePlay = false) => {
    if (!audioRef.current || !absoluteAudioUrl) {
      console.log("❌ Cannot play: missing audio element or URL", { hasAudioRef: !!audioRef.current, audioUrl, absoluteAudioUrl });
      return false;
    }

    try {
      // Устанавливаем состояние сразу для отзывчивости UI
      setIsPlaying(true);
      setCurrentSpeakingMessage(messageId);
      
      // Устанавливаем громкость
      audioRef.current.volume = volume;
      
      console.log("🎵 Starting TTS playback for message:", messageId, "URL:", absoluteAudioUrl);
      
      // Если это принудительное воспроизведение (клик кнопки), пропускаем проверки разрешений
      if (forcePlay || hasPlayedOnce) {
        onStart?.();
        await audioRef.current.play();
        console.log("🔊 TTS playback started successfully for message:", messageId);
        
        if (!hasPlayedOnce) {
          setHasPlayedOnce(true);
        }
        
        return true;
      }

      // Проверки только для автовоспроизведения
      // Проверяем доступность аудио файла
      console.log("🔍 Testing audio file accessibility for autoplay:", absoluteAudioUrl);
      const testResponse = await fetch(absoluteAudioUrl);
      if (!testResponse.ok) {
        console.error("❌ Audio file not accessible:", testResponse.status, testResponse.statusText);
        setIsPlaying(false);
        setCurrentSpeakingMessage(null);
        return false;
      }
      console.log("✅ Audio file accessible, size:", testResponse.headers.get('content-length'));

      // Запрашиваем разрешение для автовоспроизведения
      const hasPermission = await requestAudioPermission();
      if (!hasPermission) {
        console.log("🔔 Audio permission required - showing manual controls");
        setIsPlaying(false);
        setCurrentSpeakingMessage(null);
        return false;
      }

      onStart?.();
      await audioRef.current.play();
      console.log("🔊 TTS autoplay started successfully for message:", messageId);
      
      if (!hasPlayedOnce) {
        setHasPlayedOnce(true);
      }
      
      return true;
      
    } catch (error) {
      console.error("❌ TTS playback failed for message:", messageId);
      console.error("❌ Error details:", error);
      console.error("❌ Audio URL was:", absoluteAudioUrl);
      console.error("❌ Audio element state:", {
        readyState: audioRef.current?.readyState,
        networkState: audioRef.current?.networkState,
        error: audioRef.current?.error
      });
      
      setIsPlaying(false);
      setCurrentSpeakingMessage(null);
      onEnd?.();
      return false;
    }
  };

  // Пауза воспроизведения
  const pauseAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      setCurrentSpeakingMessage(null);
      setSpeakingState(false);
      onEnd?.();
      console.log("⏸️ TTS playback paused for message:", messageId);
    }
  };

  // Обработка окончания воспроизведения
  const handleAudioEnd = () => {
    setIsPlaying(false);
    setCurrentSpeakingMessage(null);
    setSpeakingState(false);
    onEnd?.();
    console.log("✅ TTS playback completed for message:", messageId);
  };

  // Обработка ошибки воспроизведения
  const handleAudioError = (event: any) => {
    const audio = event.target;
    console.error("❌ TTS audio error for message:", messageId);
    console.error("❌ Audio error details:", {
      error: audio?.error,
      errorCode: audio?.error?.code,
      errorMessage: audio?.error?.message,
      src: audio?.src,
      readyState: audio?.readyState,
      networkState: audio?.networkState
    });
    
    // Сбрасываем состояние воспроизведения при ошибке
    setIsPlaying(false);
    setCurrentSpeakingMessage(null);
    setSpeakingState(false);
    onEnd?.();
    
    // Сбрасываем hasPlayedOnce, чтобы можно было попробовать снова
    setHasPlayedOnce(false);
  };

  // Автоматическое воспроизведение при получении аудио
  useEffect(() => {
    if (audioUrl && autoPlayEnabled && !isPlaying) {
      // Небольшая задержка для загрузки аудио
      const timer = setTimeout(() => {
        playAudio();
      }, 200);
      
      return () => clearTimeout(timer);
    }
  }, [audioUrl, autoPlayEnabled]);

  // Прерывание воспроизведения, если начинает говорить другое сообщение
  useEffect(() => {
    if (currentSpeakingMessageId && currentSpeakingMessageId !== messageId && isPlaying) {
      pauseAudio();
    }
  }, [currentSpeakingMessageId, messageId]);

  // Обработка изменения громкости
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const isCurrentlyPlaying = isPlaying && currentSpeakingMessageId === messageId;
  const canShowPlayButton = absoluteAudioUrl; // Только показываем кнопку Play если есть аудио файл

  return (
    <div className="flex items-center space-x-2" data-testid={`smart-tts-player-${messageId}`}>
      {absoluteAudioUrl && (
        <audio
          ref={audioRef}
          src={absoluteAudioUrl}
          onEnded={handleAudioEnd}
          onError={handleAudioError}
          preload="metadata"
          style={{ display: 'none' }}
          data-testid={`tts-audio-${messageId}`}
        />
      )}
      
      {/* Индикатор воспроизведения */}
      {isCurrentlyPlaying && (
        <div className="inline-flex items-center text-xs text-orange-400" data-testid={`tts-playing-${messageId}`}>
          <div className="flex space-x-1 mr-2">
            <div className="w-1 h-3 bg-orange-400 animate-pulse"></div>
            <div className="w-1 h-3 bg-orange-400 animate-pulse animation-delay-75"></div>
            <div className="w-1 h-3 bg-orange-400 animate-pulse animation-delay-150"></div>
          </div>
          <span>ИИ говорит</span>
        </div>
      )}
      
      {/* Кнопки управления - только если есть аудио */}
      {showControls && canShowPlayButton && (
        <div className="flex items-center space-x-1">
          {/* Кнопка воспроизведения/паузы */}
          {canShowPlayButton && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                console.log(`🎵 Button clicked for message ${messageId}:`, { 
                  isCurrentlyPlaying, 
                  audioUrl, 
                  absoluteAudioUrl,
                  hasAudioRef: !!audioRef.current 
                });
                isCurrentlyPlaying ? pauseAudio() : playAudio(true);
              }}
              className="h-6 w-6 p-0 text-orange-400 hover:text-orange-300 hover:bg-orange-900/20"
              data-testid={`button-tts-toggle-${messageId}`}
            >
              {isCurrentlyPlaying ? (
                <Pause className="h-3 w-3" />
              ) : (
                <Play className="h-3 w-3" />
              )}
            </Button>
          )}
          
          {/* Индикатор звука */}
          <div className="flex items-center">
            {volume > 0 ? (
              <Volume2 className="h-3 w-3 text-orange-400/70" />
            ) : (
              <VolumeX className="h-3 w-3 text-orange-400/50" />
            )}
          </div>
        </div>
      )}
      
      {/* Загрузка аудио - только для новых сообщений */}
      {!audioUrl && isGeneratingTTS && (
        <div className="inline-flex items-center text-xs text-orange-400/70" data-testid={`tts-loading-${messageId}`}>
          <div className="w-3 h-3 border border-orange-400/30 border-t-orange-400 rounded-full animate-spin mr-1"></div>
          <span>Генерирую речь...</span>
        </div>
      )}
    </div>
  );
}