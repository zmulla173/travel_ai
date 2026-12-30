import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  Compass,
  Copy,
  ExternalLink,
  Loader2,
  Mic,
  RefreshCw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { listUserMemory } from '../../features/account/profileRepository';
import { fetchChatLimits, streamChatReply } from '../../features/chat/chatApi';
import {
  createChatSession,
  listChatMessages,
  saveChatMessage,
  updateChatSession,
  updateMessageFeedback,
} from '../../features/chat/chatRepository';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import {
  ChatMessage,
  ChatSession,
  ChatUsageSnapshot,
  MessageFeedback,
} from '../../types/chat';
import { KnowledgeCitation } from '../../types/knowledge';
import {
  BrowserSpeechRecognition,
  VoiceState,
  diagnoseVoiceEnvironment,
  getFriendlyVoiceError,
  getSpeechLocale,
  getSpeechRecognitionCtor,
  isSpeechOutputSupported,
  isVoiceInputSupported,
  stripMarkdownForSpeech,
} from '../../lib/voice';
import { LanguageSelector } from '../common/LanguageSelector';
import {
  AiOrbitThinking,
  AnimatedAiInputFrame,
  EASE_LUXURY,
  StaggerGrid,
  StaggerItem,
  TiltGlowCard,
  Tooltip,
  useTypingPlaceholder,
} from '../motion/MotionPrimitives';
import { SafeMessageText } from './SafeMessageText';

interface AssistantViewProps {
  activeChatId: string | null;
  newChatNonce: number;
  sessions: ChatSession[];
  initialPrompt?: string;
  autoSubmitInitialPrompt?: boolean;
  onConsumeInitialPrompt?: () => void;
  onSelectChatId: (chatId: string | null) => void;
  onSessionCreated: (session: ChatSession) => void;
  onOpenPlanner: (destinationHint: string) => void;
  onOpenAuth: (mode?: 'signin' | 'register') => void;
  onUsageUpdate?: (snapshot: ChatUsageSnapshot | null) => void;
}

const WAVE_BAR_DELAYS = ['0ms', '140ms', '280ms', '90ms'];

export function AssistantView({
  activeChatId,
  newChatNonce,
  sessions,
  initialPrompt,
  autoSubmitInitialPrompt = false,
  onConsumeInitialPrompt,
  onSelectChatId,
  onSessionCreated,
  onOpenPlanner,
  onOpenAuth,
  onUsageUpdate,
}: AssistantViewProps) {
  const { user, profile, isVerified } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const canPersist = Boolean(user && isVerified && profile);

  const [usage, setUsage] = useState<ChatUsageSnapshot | null>(null);
  const [memoryNotes, setMemoryNotes] = useState<string[]>([]);

  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [composerFocused, setComposerFocused] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [voiceInputAvailable] = useState(() => isVoiceInputSupported());
  const [speechOutputAvailable] = useState(() => isSpeechOutputSupported());
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const voiceBaseInputRef = useRef('');
  const preVoiceInputRef = useRef('');
  const cancelledVoiceRef = useRef(false);
  const stopSafetyTimerRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const skipNextLoadForIdRef = useRef<string | null>(null);
  const lastInitialPromptRef = useRef<string>('');
  const lastFailedPromptRef = useRef<string | null>(null);
  const lastFailedUserMsgIdRef = useRef<string | null>(null);

  const speechLocale = getSpeechLocale(language, language);

  const clearStopTimer = useCallback(() => {
    if (stopSafetyTimerRef.current !== null) {
      window.clearTimeout(stopSafetyTimerRef.current);
      stopSafetyTimerRef.current = null;
    }
  }, []);

  const stopVoiceOutput = useCallback(() => {
    if (isSpeechOutputSupported()) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
  }, []);

  const stopVoiceInput = useCallback(
    (keepProcessingBriefly = false) => {
      clearStopTimer();
      const rec = recognitionRef.current;
      if (!rec) {
        setVoiceState((prev) => (prev === 'error' ? prev : 'idle'));
        return;
      }
      if (keepProcessingBriefly) {
        setVoiceState('processing');
        stopSafetyTimerRef.current = window.setTimeout(() => {
          recognitionRef.current = null;
          setVoiceState((prev) => (prev === 'processing' ? 'idle' : prev));
          composerRef.current?.focus();
        }, 700);
      } else {
        setVoiceState('idle');
      }
      try {
        rec.stop();
      } catch {
        recognitionRef.current = null;
        setVoiceState('idle');
      }
    },
    [clearStopTimer],
  );

  const cancelVoiceInput = useCallback(() => {
    clearStopTimer();
    cancelledVoiceRef.current = true;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.abort();
      } catch {
        // Ignore abort exceptions on inactive recognizers
      }
    }
    setInput(preVoiceInputRef.current);
    setVoiceError(null);
    setVoiceState('idle');
    composerRef.current?.focus();
  }, [clearStopTimer]);

  useEffect(() => {
    return () => {
      clearStopTimer();
      cancelledVoiceRef.current = true;
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      if (isSpeechOutputSupported()) {
        window.speechSynthesis.cancel();
      }
    };
  }, [clearStopTimer]);

  // Auto-grow composer textarea smoothly up to 160px
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  // Reset active chat view when "New Chat" is triggered from sidebar
  useEffect(() => {
    if (newChatNonce === 0) return;
    abortRef.current?.abort();
    stopVoiceInput(false);
    stopVoiceOutput();
    setStreaming(false);
    setMessages([]);
    setStreamError(null);
    setVoiceError(null);
    setHistoryError(null);
    lastFailedPromptRef.current = null;
    lastFailedUserMsgIdRef.current = null;
    composerRef.current?.focus();
  }, [newChatNonce, stopVoiceInput, stopVoiceOutput]);

  // Load messages when activeChatId changes (unless we just created it mid-send)
  useEffect(() => {
    if (!activeChatId) {
      if (!streaming) {
        setMessages([]);
      }
      return;
    }
    if (skipNextLoadForIdRef.current === activeChatId) {
      skipNextLoadForIdRef.current = null;
      return;
    }
    if (!user) return;
    let active = true;
    setLoadingMessages(true);
    setHistoryError(null);
    setStreamError(null);

    const matchedSession = sessions.find((s) => s.id === activeChatId);
    if (matchedSession && matchedSession.language && matchedSession.language !== 'auto') {
      setLanguage(matchedSession.language);
    }

    listChatMessages(user.uid, activeChatId)
      .then((loaded) => {
        if (active) setMessages(loaded);
      })
      .catch((error) => {
        if (active) setHistoryError(getFriendlyFirestoreMessage(error));
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });

    return () => {
      active = false;
    };
  }, [activeChatId, user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, streaming]);

  const refreshLimits = useCallback(async () => {
    const snapshot = await fetchChatLimits();
    if (snapshot) {
      setUsage(snapshot);
      onUsageUpdate?.(snapshot);
    }
  }, [onUsageUpdate]);

  useEffect(() => {
    void refreshLimits();
  }, [refreshLimits, user?.uid, isVerified]);

  useEffect(() => {
    if (!canPersist || !user || !profile?.memoryEnabled) {
      setMemoryNotes([]);
      return;
    }
    let cancelled = false;
    listUserMemory(user.uid)
      .then((items) => {
        if (!cancelled) {
          setMemoryNotes(items.map((m) => `${m.category} (${m.key}): ${m.value}`));
        }
      })
      .catch(() => {
        if (!cancelled) setMemoryNotes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [canPersist, user, profile?.memoryEnabled]);

  const handleStartVoiceInput = async () => {
    if (voiceState === 'listening') {
      stopVoiceInput(true);
      return;
    }
    if (voiceState === 'processing') {
      return;
    }

    setVoiceError(null);
    const diag = await diagnoseVoiceEnvironment();
    if (!diag.ok) {
      setVoiceState('error');
      setVoiceError(diag.message || 'Voice input is unavailable right now. Please type below.');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceState('error');
      setVoiceError(
        'Voice input is unavailable in this browser. Try Chrome, Edge, or Safari, or type your message below.',
      );
      return;
    }

    stopVoiceOutput();
    cancelledVoiceRef.current = false;
    preVoiceInputRef.current = input;
    voiceBaseInputRef.current = input.trim();

    try {
      const recognition = new Ctor();
      recognition.lang = speechLocale;
      recognition.interimResults = true;
      recognition.continuous = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        if (cancelledVoiceRef.current) return;
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalPart += `${piece} `;
          } else {
            interimPart += piece;
          }
        }
        const combined = [voiceBaseInputRef.current, finalPart.trim(), interimPart.trim()]
          .filter(Boolean)
          .join(' ')
          .slice(0, 2000);
        setInput(combined);
      };

      recognition.onerror = (event) => {
        clearStopTimer();
        recognitionRef.current = null;
        if (cancelledVoiceRef.current || event.error === 'aborted') {
          setVoiceState('idle');
          return;
        }
        setVoiceError(getFriendlyVoiceError(event.error, recognition.lang));
        setVoiceState('error');
      };

      recognition.onend = () => {
        clearStopTimer();
        recognitionRef.current = null;
        if (cancelledVoiceRef.current) {
          cancelledVoiceRef.current = false;
          setVoiceState('idle');
          return;
        }
        setVoiceState((prev) => (prev === 'error' ? 'error' : 'idle'));
        composerRef.current?.focus();
      };

      recognitionRef.current = recognition;
      recognition.start();
      setVoiceState('listening');
    } catch {
      recognitionRef.current = null;
      setVoiceState('error');
      setVoiceError(
        'Could not start voice recording in this browser. Please allow microphone access or type your message.',
      );
    }
  };

  const handleToggleSpeakReply = (msg: ChatMessage) => {
    if (!isSpeechOutputSupported()) return;
    if (speakingMsgId === msg.id) {
      stopVoiceOutput();
      return;
    }

    stopVoiceOutput();
    const textToRead = stripMarkdownForSpeech(msg.content);
    if (!textToRead) return;

    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = getSpeechLocale(msg.language, language);
    utterance.rate = 0.98;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);

    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleCopyReply = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msg.id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const handleFeedback = async (msg: ChatMessage, rating: MessageFeedback) => {
    const nextRating: MessageFeedback = msg.feedback === rating ? 'none' : rating;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedback: nextRating } : m)),
    );
    if (canPersist && activeChatId && !msg.id.startsWith('temp-')) {
      try {
        await updateMessageFeedback(activeChatId, msg.id, nextRating);
      } catch (error) {
        setHistoryError(getFriendlyFirestoreMessage(error));
      }
    }
  };

  const handleSend = useCallback(
    async (promptOverride?: string) => {
      const text = (promptOverride ?? input).trim();
      if (!text || streaming) return;

      stopVoiceInput(false);
      stopVoiceOutput();
      setVoiceError(null);
      setVoiceState('idle');
      setInput('');
      setStreamError(null);
      setHistoryError(null);
      lastFailedPromptRef.current = null;
      lastFailedUserMsgIdRef.current = null;

      const priorHistory = messages
        .filter((m) => m.content.trim().length > 0)
        .slice(-16)
        .map((m) => ({ role: m.role, content: m.content }));

      const tempUserId = `temp-user-${Date.now()}`;
      const tempAssistantId = `temp-ai-${Date.now() + 1}`;

      setMessages((prev) => [
        ...prev,
        {
          id: tempUserId,
          ownerId: user?.uid || 'guest',
          chatId: activeChatId || 'session',
          role: 'user',
          content: text,
          language,
          feedback: 'none',
        },
        {
          id: tempAssistantId,
          ownerId: user?.uid || 'guest',
          chatId: activeChatId || 'session',
          role: 'assistant',
          content: '',
          language,
          feedback: 'none',
        },
      ]);

      setStreaming(true);
      const controller = new AbortController();
      abortRef.current = controller;

      let sessionId = activeChatId;
      let savedUserMsg: ChatMessage | null = null;

      if (canPersist && user) {
        try {
          if (!sessionId) {
            const title = text.slice(0, 60) + (text.length > 60 ? '...' : '');
            const created = await createChatSession(user.uid, title, language);
            sessionId = created.id;
            skipNextLoadForIdRef.current = created.id;
            onSelectChatId(created.id);
            onSessionCreated(created);
          } else {
            const current = sessions.find((s) => s.id === sessionId);
            if (current) {
              await updateChatSession(sessionId, { title: current.title, language });
            }
          }
          savedUserMsg = await saveChatMessage(user.uid, sessionId, {
            role: 'user',
            content: text,
            language,
          });
          setMessages((prev) =>
            prev.map((m) => (m.id === tempUserId ? savedUserMsg! : m)),
          );
        } catch (error) {
          setHistoryError(`Chat could not be saved: ${getFriendlyFirestoreMessage(error)}`);
        }
      }

      let accumulated = '';
      let receivedCitations: KnowledgeCitation[] = [];
      await streamChatReply({
        message: text,
        history: priorHistory,
        language,
        currency: profile?.currency || 'INR',
        memoryNotes,
        signal: controller.signal,
        onMeta: (nextUsage) => {
          setUsage(nextUsage);
          onUsageUpdate?.(nextUsage);
        },
        onCitations: (citations) => {
          receivedCitations = citations;
          setMessages((prev) =>
            prev.map((m) => (m.id === tempAssistantId ? { ...m, citations } : m)),
          );
        },
        onDelta: (delta) => {
          accumulated += delta;
          setMessages((prev) =>
            prev.map((m) => (m.id === tempAssistantId ? { ...m, content: accumulated } : m)),
          );
        },
        onDone: async (nextUsage) => {
          if (nextUsage) {
            setUsage(nextUsage);
            onUsageUpdate?.(nextUsage);
          }
          lastFailedPromptRef.current = null;
          lastFailedUserMsgIdRef.current = null;
          setStreaming(false);
          if (canPersist && user && sessionId && accumulated.trim()) {
            try {
              const savedAiMsg = await saveChatMessage(user.uid, sessionId, {
                role: 'assistant',
                content: accumulated,
                language,
              });
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...savedAiMsg, citations: receivedCitations }
                    : m,
                ),
              );
            } catch (error) {
              setHistoryError(`Reply could not be saved: ${getFriendlyFirestoreMessage(error)}`);
            }
          }
        },
        onError: (errMsg, nextUsage) => {
          if (nextUsage) {
            setUsage(nextUsage);
            onUsageUpdate?.(nextUsage);
          }
          lastFailedPromptRef.current = text;
          lastFailedUserMsgIdRef.current = savedUserMsg?.id || tempUserId;
          setStreamError(errMsg);
          setStreaming(false);
          setMessages((prev) =>
            prev.filter((m) => !(m.id === tempAssistantId && m.content.trim().length === 0)),
          );
        },
      });
    },
    [
      activeChatId,
      canPersist,
      input,
      language,
      memoryNotes,
      messages,
      onSelectChatId,
      onSessionCreated,
      onUsageUpdate,
      profile?.currency,
      sessions,
      stopVoiceInput,
      stopVoiceOutput,
      streaming,
      user,
    ],
  );

  const handleRetryFailedPrompt = useCallback(() => {
    const failedText = lastFailedPromptRef.current;
    if (!failedText || streaming) return;
    const failedMsgId = lastFailedUserMsgIdRef.current;
    if (failedMsgId && failedMsgId.startsWith('temp-')) {
      setMessages((prev) => prev.filter((m) => m.id !== failedMsgId));
    }
    void handleSend(failedText);
  }, [handleSend, streaming]);

  // Consume initial prompt forwarded from Welcome Hero
  useEffect(() => {
    const clean = initialPrompt?.trim();
    if (!clean || lastInitialPromptRef.current === clean) return;
    lastInitialPromptRef.current = clean;
    onConsumeInitialPrompt?.();
    if (autoSubmitInitialPrompt) {
      void handleSend(clean);
    } else {
      setInput(clean);
      composerRef.current?.focus();
    }
  }, [autoSubmitInitialPrompt, handleSend, initialPrompt, onConsumeInitialPrompt]);

  const quotaExhausted = Boolean(usage && usage.remaining <= 0);
  const placeholderPhrases = React.useMemo(
    () => [t.chat.composerPlaceholder, t.hero.askPlaceholder],
    [t.chat.composerPlaceholder, t.hero.askPlaceholder],
  );
  const composerTypingPlaceholder = useTypingPlaceholder(
    placeholderPhrases,
    !quotaExhausted && !input && !composerFocused && !streaming && voiceState !== 'listening',
  );
  const hasDraft = input.trim().length > 0;
  const isListening = voiceState === 'listening';
  const isProcessingVoice = voiceState === 'processing';

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-transparent">
      {/* Scrollable Conversation Thread */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto py-6 sm:py-10 space-y-6">
          {historyError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-700/20 text-xs text-red-900 dark:text-red-200"
            >
              {historyError}
            </div>
          )}

          {loadingMessages ? (
            <div aria-label="Loading conversation" className="space-y-5 py-6">
              <div className="flex justify-end">
                <div className="h-11 w-52 rounded-2xl bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
              </div>
              <div className="space-y-2.5 max-w-xl">
                <div className="h-4 w-24 rounded bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
                <div className="h-4 w-full rounded bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
                <div className="h-4 w-5/6 rounded bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
                <div className="h-4 w-2/3 rounded bg-[#F4F3EF] dark:bg-[#11100E]/86 taverse-skeleton-shimmer" />
              </div>
            </div>
          ) : messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, ease: EASE_LUXURY }}
              className="py-8 sm:py-14 flex flex-col items-center text-center space-y-8"
            >
              <div className="space-y-2.5 max-w-lg">
                <motion.div
                  whileHover={{ rotate: 18, scale: 1.06 }}
                  transition={{ duration: 0.25, ease: EASE_LUXURY }}
                  className="w-10 h-10 rounded-xl bg-[#F4F3EF] dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 flex items-center justify-center mx-auto text-[#9A6D2E] dark:text-[#D6AD65] shadow-xs"
                >
                  <Compass className="w-5 h-5" />
                </motion.div>
                <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#18181B] dark:text-[#F3EFE8] text-balance">
                  {t.chat.welcomeTitle}
                </h1>
                <p className="text-sm text-[#52525B] dark:text-[#A6A19A] leading-relaxed">
                  {t.chat.welcomeSubtitle}
                </p>
              </div>

              <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl text-left">
                {t.chat.starterPrompts.map((item) => (
                  <StaggerItem key={item.title}>
                    <TiltGlowCard
                      tiltMaxDeg={2.5}
                      className="rounded-xl bg-white dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 h-full"
                    >
                      <button
                        type="button"
                        disabled={quotaExhausted}
                        onClick={() => void handleSend(item.prompt)}
                        className="w-full h-full min-h-[44px] p-4 text-left disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] space-y-1 transition-transform active:scale-[0.985]"
                      >
                        <div className="text-xs font-semibold text-[#18181B] dark:text-[#F3EFE8] flex items-center justify-between gap-2">
                          <span>{item.title}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#9A6D2E] dark:text-[#D6AD65] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                        </div>
                        <div className="text-xs text-[#52525B] dark:text-[#A6A19A] leading-relaxed">
                          {item.prompt}
                        </div>
                      </button>
                    </TiltGlowCard>
                  </StaggerItem>
                ))}
              </StaggerGrid>
            </motion.div>
          ) : (
            messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, ease: EASE_LUXURY }}
                    className="flex justify-end"
                  >
                    <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 bg-[#F0EFE9]/88 dark:bg-[#161411]/80 backdrop-blur-md border border-[#18181B]/8 dark:border-[#D6AD65]/20 text-[#18181B] dark:text-[#F3EFE8] text-[15px] leading-relaxed">
                      <SafeMessageText content={msg.content} />
                    </div>
                  </motion.div>
                );
              }

              return (
                <motion.article
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: EASE_LUXURY }}
                  className="space-y-2.5"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#52525B] dark:text-[#A6A19A]">
                    <span className="w-5 h-5 rounded-md bg-[#F4F3EF] dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 inline-flex items-center justify-center text-[#9A6D2E] dark:text-[#D6AD65]">
                      <Compass className="w-3.5 h-3.5" />
                    </span>
                    <span>Taverse</span>
                  </div>

                  <AnimatePresence mode="wait">
                    {!msg.content && streaming ? (
                      <motion.div
                        key="thinking"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                      >
                        <AiOrbitThinking label={t.chat.thinking} />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="content"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.28, ease: EASE_LUXURY }}
                        className="rounded-2xl bg-white/78 dark:bg-[#11100E]/74 backdrop-blur-md border border-[#18181B]/8 dark:border-[#D6AD65]/16 px-4 py-3.5"
                      >
                        <SafeMessageText content={msg.content} />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {msg.citations && msg.citations.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: EASE_LUXURY }}
                      className="rounded-xl bg-[#F4F3EF]/82 dark:bg-[#11100E]/78 backdrop-blur-md border border-[#18181B]/10 dark:border-[#D6AD65]/18 px-3.5 py-2.5 space-y-1.5"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#9A6D2E] dark:text-[#D6AD65]">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{t.chat.approvedSources}</span>
                      </div>
                      <ul className="space-y-1 text-xs text-[#52525B] dark:text-[#A6A19A]">
                        {msg.citations.map((c) => (
                          <li key={`${c.docId}-${c.index}`} className="leading-snug">
                            <span className="font-semibold text-[#18181B] dark:text-[#F3EFE8] tabular-nums">
                              [{c.index}]
                            </span>{' '}
                            <span className="font-medium text-[#18181B] dark:text-[#F3EFE8]">
                              {c.title}
                            </span>
                            {c.heading && c.heading !== c.title ? ` — ${c.heading}` : ''}
                            <span>
                              {' '}
                              ({c.sourceName}
                              {c.reviewDate ? ` · Reviewed ${c.reviewDate}` : ''})
                            </span>
                            {c.sourceUrl && c.sourceUrl.startsWith('https://') && (
                              <a
                                href={c.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 ml-1.5 font-medium text-[#9A6D2E] dark:text-[#D6AD65] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
                              >
                                <span>Link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                  )}

                  {msg.content.trim().length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-[#71717A]">
                      <Tooltip label={copiedMsgId === msg.id ? t.chat.copied : t.chat.copy}>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.93 }}
                          onClick={() => void handleCopyReply(msg)}
                          aria-label={t.chat.copy}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-md hover:bg-[#F4F3EF] dark:hover:bg-[#161411] hover:text-[#18181B] dark:hover:text-[#F3EFE8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                {t.chat.copied}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{t.chat.copy}</span>
                            </>
                          )}
                        </motion.button>
                      </Tooltip>

                      <Tooltip label={t.chat.helpful}>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.85 }}
                          onClick={() => void handleFeedback(msg, 'up')}
                          aria-label={t.chat.helpful}
                          className={`p-2 rounded-md hover:bg-[#F4F3EF] dark:hover:bg-[#161411] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] ${
                            msg.feedback === 'up'
                              ? 'text-[#18181B] dark:text-[#F3EFE8]'
                              : 'hover:text-[#18181B] dark:hover:text-[#F3EFE8]'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </motion.button>
                      </Tooltip>

                      <Tooltip label={t.chat.notHelpful}>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.85 }}
                          onClick={() => void handleFeedback(msg, 'down')}
                          aria-label={t.chat.notHelpful}
                          className={`p-2 rounded-md hover:bg-[#F4F3EF] dark:hover:bg-[#161411] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] ${
                            msg.feedback === 'down'
                              ? 'text-red-700 dark:text-red-400'
                              : 'hover:text-red-700 dark:hover:text-red-400'
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </motion.button>
                      </Tooltip>

                      {speechOutputAvailable && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          onClick={() => handleToggleSpeakReply(msg)}
                          aria-label={
                            speakingMsgId === msg.id ? t.chat.stopReading : t.chat.listen
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-md hover:bg-[#F4F3EF] dark:hover:bg-[#161411] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] ${
                            speakingMsgId === msg.id
                              ? 'text-[#9A6D2E] dark:text-[#D6AD65] font-medium'
                              : 'hover:text-[#18181B] dark:hover:text-[#F3EFE8]'
                          }`}
                        >
                          {speakingMsgId === msg.id ? (
                            <>
                              <Square className="w-3 h-3" />
                              <span>{t.chat.stopReading}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>{t.chat.listen}</span>
                            </>
                          )}
                        </motion.button>
                      )}

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => onOpenPlanner('')}
                        className="group/plan inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-md hover:bg-[#F4F3EF] dark:hover:bg-[#161411] hover:text-[#18181B] dark:hover:text-[#F3EFE8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                      >
                        <span>{t.chat.openInPlanner}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover/plan:translate-x-0.5 group-hover/plan:-translate-y-0.5" />
                      </motion.button>

                      <span aria-hidden="true" className="mx-1">·</span>
                      <span>
                        {msg.citations && msg.citations.length > 0
                          ? `Cited ${msg.citations.length} source${msg.citations.length === 1 ? '' : 's'}`
                          : 'Approved travel guide'}
                      </span>
                    </div>
                  )}
                </motion.article>
              );
            })
          )}

          <AnimatePresence>
            {streamError && (
              <motion.div
                role="alert"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22 }}
                className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-700/25 text-xs text-red-900 dark:text-red-200 leading-relaxed flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <AlertCircle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>{streamError}</span>
                </div>
                {lastFailedPromptRef.current && !streaming && (
                  <button
                    type="button"
                    onClick={handleRetryFailedPrompt}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 dark:bg-red-500/20 dark:hover:bg-red-500/30 text-white dark:text-red-100 border border-transparent dark:border-red-400/30 text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={endRef} />
        </div>
      </div>

      {/* Bottom Floating Composer Dock */}
      <div className="shrink-0 px-3 sm:px-6 pb-3 pt-2 bg-gradient-to-t from-[#FCFCFA]/72 via-[#FCFCFA]/28 to-transparent dark:from-[#080807]/68 dark:via-[#080807]/26">
        <div className="max-w-3xl mx-auto space-y-2">
          {!canPersist && !user && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#F4F3EF] dark:bg-[#11100E]/86 border border-[#18181B]/8 dark:border-[#D6AD65]/14 text-xs text-[#52525B] dark:text-[#A6A19A]">
              <span>{t.chat.guestNotice}</span>
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="font-medium text-[#9A6D2E] dark:text-[#D6AD65] hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] rounded"
              >
                {t.common.signIn}
              </button>
            </div>
          )}

          {/* Suggestion Chips Above Composer */}
          {!streaming && !quotaExhausted && !isListening && (
            <div
              aria-label="Quick travel suggestions"
              className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
            >
              {t.chat.suggestionChips.map((chip) => (
                <motion.button
                  key={chip.label}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => void handleSend(chip.prompt)}
                  className="shrink-0 min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#F4F3EF]/90 dark:bg-[#11100E]/75 backdrop-blur-sm border border-[#18181B]/10 dark:border-[#D6AD65]/22 text-xs font-medium text-[#18181B]/85 dark:text-[#C8C2B8] hover:border-[#9A6D2E]/70 dark:hover:border-[#D6AD65]/60 hover:text-[#9A6D2E] dark:hover:text-[#F6D18A] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6AD65]"
                >
                  {chip.label}
                </motion.button>
              ))}
            </div>
          )}

          {/* Voice Status / Error Feedback */}
          <AnimatePresence>
            {(isListening || isProcessingVoice) && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.18 }}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#F4F3EF] dark:bg-[#11100E]/86 border border-[#C5A46D]/60 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isListening ? (
                    <>
                      <span className="relative flex h-3 w-3 shrink-0" aria-hidden="true">
                        <span className="taverse-mic-ring absolute inset-0 rounded-full bg-red-600/60" />
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600" />
                      </span>
                      <div className="flex items-center gap-0.5 h-4 shrink-0" aria-hidden="true">
                        {WAVE_BAR_DELAYS.map((delay, idx) => (
                          <span
                            key={idx}
                            style={{ animationDelay: delay }}
                            className="taverse-wave-bar w-0.5 h-3.5 rounded-full bg-[#9A6D2E] dark:bg-[#D6AD65]"
                          />
                        ))}
                      </div>
                      <span className="font-medium text-[#18181B] dark:text-[#F3EFE8] truncate">
                        {t.chat.listeningLabel} ({speechLocale}) — {t.chat.tapStopReview}
                      </span>
                    </>
                  ) : (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9A6D2E] dark:text-[#D6AD65] shrink-0" />
                      <span className="font-medium text-[#18181B] dark:text-[#F3EFE8]">
                        {t.chat.processingLabel}
                      </span>
                    </>
                  )}
                </div>

                {isListening && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => stopVoiceInput(true)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#18181B] dark:bg-[#D6AD65] text-white dark:text-[#080807] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                    >
                      <Square className="w-3 h-3" />
                      <span>{t.chat.stop}</span>
                    </button>
                    <button
                      type="button"
                      onClick={cancelVoiceInput}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#18181B]/15 dark:border-[#D6AD65]/28 bg-white dark:bg-[#080807] text-xs font-medium text-[#52525B] dark:text-[#A6A19A] hover:text-[#18181B] dark:hover:text-[#F3EFE8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                    >
                      {t.chat.cancel}
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {voiceError && (
              <motion.div
                role="alert"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.18 }}
                className="flex items-start justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-700/25 text-xs text-amber-950 dark:text-amber-200"
              >
                <div className="flex items-start gap-2 leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>{voiceError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVoiceError(null);
                    setVoiceState('idle');
                  }}
                  aria-label={t.common.close}
                  className="p-1 rounded-lg hover:bg-amber-900/10 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatedAiInputFrame
            focused={composerFocused || isListening}
            className="rounded-3xl"
            surfaceClassName="bg-white/92 dark:bg-[#11100E]/84 backdrop-blur-xl border border-[#18181B]/10 dark:border-[#D6AD65]/24"
            haloClassName="from-[#D6AD65]/18 via-[#9A6D2E]/10 to-[#F6D18A]/18"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="rounded-3xl p-3 sm:p-3.5 space-y-2.5"
            >
              <textarea
                ref={composerRef}
                rows={1}
                maxLength={2000}
                value={input}
                disabled={streaming || quotaExhausted}
                onFocus={() => setComposerFocused(true)}
                onBlur={() => setComposerFocused(false)}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                aria-label={t.chat.composerPlaceholder}
                placeholder={
                  quotaExhausted
                    ? t.chat.quotaReached
                    : composerTypingPlaceholder || t.chat.composerPlaceholder
                }
                className="w-full resize-none bg-transparent text-sm sm:text-[15px] leading-relaxed text-[#18181B] dark:text-[#F3EFE8] placeholder:text-[#71717A] focus:outline-none disabled:opacity-60 px-1.5 py-1 min-h-[36px]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2 text-xs text-[#52525B] dark:text-[#A6A19A]">
                  <LanguageSelector compact align="left" placement="top" />

                  <span className="tabular-nums text-[11px] text-[#71717A] whitespace-nowrap">
                    {usage ? `${usage.remaining}/${usage.limit} left` : ''}
                    {canPersist && profile?.memoryEnabled && memoryNotes.length > 0
                      ? ` · ${memoryNotes.length} notes`
                      : ''}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {!streaming && (
                    <div className="relative inline-flex items-center">
                      {isListening && (
                        <span
                          aria-hidden="true"
                          className="taverse-mic-ring pointer-events-none absolute inset-0 rounded-xl border-2 border-red-500/70"
                        />
                      )}
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        disabled={quotaExhausted || isProcessingVoice}
                        onClick={() => void handleStartVoiceInput()}
                        aria-label={
                          isListening
                            ? `${t.chat.stop} voice recording`
                            : `${t.chat.speak} (${speechLocale})`
                        }
                        title={
                          voiceInputAvailable
                            ? `${t.chat.speak} (${speechLocale})`
                            : 'Check browser voice availability'
                        }
                        className={`relative min-h-[44px] min-w-[44px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] ${
                          isListening
                            ? 'bg-red-700 text-white border-red-700'
                            : voiceState === 'error'
                            ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-700/40'
                            : 'bg-[#F4F3EF] dark:bg-[#080807] text-[#18181B] dark:text-[#F3EFE8] border-[#18181B]/10 dark:border-[#D6AD65]/18 hover:border-[#9A6D2E]'
                        }`}
                      >
                        {isProcessingVoice ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : isListening ? (
                          <Square className="w-3.5 h-3.5" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                        <span className="hidden sm:inline">
                          {isListening
                            ? t.chat.stop
                            : isProcessingVoice
                            ? t.chat.processingLabel
                            : t.chat.speak}
                        </span>
                      </motion.button>
                    </div>
                  )}

                  {streaming ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={handleStopStream}
                      aria-label={t.chat.stop}
                      className="min-h-[44px] min-w-[44px] rounded-full bg-[#18181B] dark:bg-[#F3EFE8] text-white dark:text-[#080807] inline-flex items-center justify-center hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
                    >
                      <Square className="w-3.5 h-3.5" />
                    </motion.button>
                  ) : (
                    <motion.button
                      type="submit"
                      disabled={!hasDraft || quotaExhausted}
                      animate={{
                        scale: hasDraft && !quotaExhausted ? 1.03 : 1,
                      }}
                      whileHover={hasDraft && !quotaExhausted ? { scale: 1.07, y: -1 } : undefined}
                      whileTap={hasDraft && !quotaExhausted ? { scale: 0.92 } : undefined}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      aria-label={t.chat.send}
                      className={`min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] ${
                        hasDraft && !quotaExhausted
                          ? 'bg-[#18181B] dark:bg-[#D6AD65] text-white dark:text-[#080807] shadow-[0_0_14px_rgba(197,164,109,0.45)]'
                          : 'bg-[#18181B] dark:bg-[#F3EFE8] text-white dark:text-[#080807] opacity-35'
                      }`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </motion.button>
                  )}
                </div>
              </div>
            </form>
          </AnimatedAiInputFrame>

          <p className="text-[11px] text-[#71717A] text-center">{t.chat.disclaimer}</p>
        </div>
      </div>
    </div>
  );
}
