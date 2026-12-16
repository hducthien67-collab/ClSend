import React, { useEffect, useState } from 'react';
import { doc, updateDoc } from '../supabase/firestoreCompat';
import { db } from '../supabase/config';
import { useOptionalAuth } from '../context/AuthContext';
import { isDevUser } from '../utils/devModeration';
import { isFirestoreQuotaCooldownActive, markFirestoreWriteError } from '../utils/firestoreQuota';
import { LanguageCode, normalizeLanguageCode, pickLang } from '../context/LanguageContext';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  getCachedAnnouncementTranslation,
  requestSingleAnnouncementTranslation,
  saveCachedAnnouncementTranslation,
} from '../utils/announcements';
import { unwrapSecureBase64Message } from '../utils/base64Security';
import { renderClickableText } from '../utils/textFormat';

const persistedAnnouncementTranslationKeys = new Set<string>();

interface AutoTranslatedAnnouncementTextProps {
  messageId?: string;
  roomId: string;
  rawText: string;
  sourceLang?: string;
  translations?: Record<string, string>;
  currentLang: LanguageCode;
  uiLang?: LanguageCode;
  isMe?: boolean;
  isDevMessage?: boolean;
  compact?: boolean;
  allowFirestorePersist?: boolean;
  blockExternalShare?: boolean;
}

export const AutoTranslatedAnnouncementText: React.FC<AutoTranslatedAnnouncementTextProps> = ({
  messageId,
  roomId,
  rawText,
  sourceLang,
  translations,
  currentLang,
  uiLang,
  isMe = false,
  isDevMessage = false,
  compact = false,
  allowFirestorePersist = true,
  blockExternalShare = false,
}) => {
  const auth = useOptionalAuth();
  const canPersistTranslation = Boolean(auth?.currentUser?.email && isDevUser(auth.currentUser.email));
  const normalizedLang = normalizeLanguageCode(currentLang);
  const labelLang = normalizeLanguageCode(uiLang || currentLang);
  const originalText = unwrapSecureBase64Message(rawText || '').trim();

  const directFirestoreTranslation = allowFirestorePersist ? translations?.[normalizedLang] : undefined;
  const cachedTranslation = !directFirestoreTranslation
    ? getCachedAnnouncementTranslation(originalText, normalizedLang)
    : null;

  const [fetchedTranslation, setFetchedTranslation] = useState<string | null>(
    directFirestoreTranslation || cachedTranslation || null
  );
  const [isTranslating, setIsTranslating] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  // Sync if Firestore snapshot delivers precomputed translations
  useEffect(() => {
    if (directFirestoreTranslation) {
      saveCachedAnnouncementTranslation(originalText, normalizedLang, directFirestoreTranslation);
      setFetchedTranslation(directFirestoreTranslation);
      setIsTranslating(false);
    } else {
      const cached = getCachedAnnouncementTranslation(originalText, normalizedLang);
      setFetchedTranslation(cached);
    }
  }, [directFirestoreTranslation, originalText, normalizedLang]);

  // Reset original toggle when switching languages
  useEffect(() => {
    setShowOriginal(false);
  }, [normalizedLang]);

  // Automatically fetch translation for ANY of the 33 languages with zero commands
  useEffect(() => {
    if (!originalText) return;
    // Skip translation for strings without letters (pure numbers, emojis, symbols)
    if (!/\p{L}/u.test(originalText)) return;
    if (directFirestoreTranslation) return;

    const cached = getCachedAnnouncementTranslation(originalText, normalizedLang);
    if (cached) {
      setFetchedTranslation(cached);
      setIsTranslating(false);
      return;
    }

    let cancelled = false;
    setIsTranslating(true);
    requestSingleAnnouncementTranslation(originalText, normalizedLang)
      .then((translated) => {
        if (cancelled) return;
        setIsTranslating(false);
        if (translated) {
          saveCachedAnnouncementTranslation(originalText, normalizedLang, translated);
          setFetchedTranslation(translated);
          // Persist back to Firestore ONLY by Dev users (avoid N-viewer write fan-out)
          const persistKey = `${roomId}:${messageId}:${normalizedLang}`;
          if (
            allowFirestorePersist &&
            canPersistTranslation &&
            messageId &&
            (roomId === PUBLIC_ANNOUNCEMENT_ROOM_ID || isDevMessage) &&
            !messageId.startsWith('temp-') &&
            !persistedAnnouncementTranslationKeys.has(persistKey) &&
            !isFirestoreQuotaCooldownActive()
          ) {
            persistedAnnouncementTranslationKeys.add(persistKey);
            updateDoc(doc(db, 'rooms', roomId, 'messages', messageId), {
              [`translations.${normalizedLang}`]: translated,
            }).catch((err) => {
              markFirestoreWriteError(err);
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setIsTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [originalText, normalizedLang, directFirestoreTranslation, sourceLang, messageId, roomId, isDevMessage, allowFirestorePersist, canPersistTranslation]);

  const activeTranslated = directFirestoreTranslation || fetchedTranslation;
  const hasDistinctTranslation = Boolean(
    activeTranslated &&
      originalText &&
      activeTranslated.trim() !== originalText.trim()
  );

  const displayedText = showOriginal
    ? originalText
    : activeTranslated || originalText;

  return (
    <div className="space-y-1">
      <div
        className={`${
          compact ? 'text-xs' : 'text-xs sm:text-[13px]'
        } leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-w-full chat-message-text ${
          blockExternalShare
            ? 'select-none'
            : 'select-text cursor-text [user-select:text] selection:bg-emerald-500 selection:text-slate-950'
        }`}
        data-chat-message="true"
      >
        {renderClickableText(displayedText, isMe)}
      </div>

      {hasDistinctTranslation && !isTranslating && (
        <div className="flex items-center justify-end pt-0.5 text-[10px] text-slate-400/90 select-none">
          <button
            type="button"
            onClick={() => setShowOriginal((prev) => !prev)}
            className="text-emerald-300/90 hover:text-emerald-200 underline underline-offset-2 cursor-pointer"
          >
            {showOriginal
              ? pickLang(labelLang, 'Xem bản dịch', 'Show translation', '查看译文')
              : pickLang(labelLang, 'Xem bản gốc', 'View original', '查看原文')}
          </button>
        </div>
      )}
    </div>
  );
};
