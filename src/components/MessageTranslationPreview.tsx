import React, { useEffect, useMemo, useState } from 'react';
import { Languages, Sparkles } from 'lucide-react';
import {
  LanguageCode,
  WORLD_LANGUAGES,
  normalizeLanguageCode,
  pickLang,
} from '../context/LanguageContext';
import {
  getCachedAnnouncementTranslation,
  requestSingleAnnouncementTranslation,
} from '../utils/announcements';

interface MessageTranslationPreviewProps {
  targetLang: LanguageCode;
  uiLang: LanguageCode;
  compact?: boolean;
}

const SAMPLE_PRESETS: Partial<Record<LanguageCode, string>> = {
  vi: 'Chào bạn! Mình vừa gửi tệp dự án mới, nhớ kiểm tra trước 3 giờ chiều nhé.',
  en: 'Hey! I just sent the updated project files — please check them before 3 PM.',
  'zh-CN': '嗨！我刚发了最新的项目文件，请在下午3点前查收。',
  'zh-TW': '嗨！我剛傳了最新的專案檔案，請在下午3點前確認。',
  ja: 'こんにちは！最新のプロジェクトファイルを送ったので、午後3時までに確認してください。',
  ko: '안녕하세요! 최신 프로젝트 파일을 보냈으니 오후 3시 전까지 확인해 주세요.',
  fr: 'Salut ! Je viens d’envoyer les nouveaux fichiers du projet, vérifie-les avant 15h.',
  de: 'Hallo! Ich habe die neuen Projektdateien gesendet – bitte vor 15 Uhr prüfen.',
  es: '¡Hola! Acabo de enviar los nuevos archivos del proyecto, revísalos antes de las 3 PM.',
  pt: 'Oi! Acabei de enviar os novos arquivos do projeto, confira antes das 15h.',
  ru: 'Привет! Я отправил обновлённые файлы проекта — проверь до 15:00.',
  ar: 'مرحباً! لقد أرسلت ملفات المشروع المحدّثة للتو، يرجى مراجعتها قبل الساعة 3 مساءً.',
  hi: 'नमस्ते! मैंने अभी नई प्रोजेक्ट फ़ाइलें भेजी हैं, कृपया दोपहर 3 बजे से पहले देख लें।',
  id: 'Hai! Saya baru mengirim file proyek terbaru, tolong cek sebelum jam 3 sore ya.',
  th: 'สวัสดี! ฉันเพิ่งส่งไฟล์โปรเจกต์ล่าสุดไป อย่าลืมตรวจสอบก่อนบ่าย 3 โมงนะ',
  it: 'Ciao! Ho appena inviato i nuovi file del progetto, controllali prima delle 15:00.',
  nl: 'Hoi! Ik heb net de nieuwe projectbestanden gestuurd, bekijk ze voor 15:00 uur.',
  tr: 'Selam! Güncel proje dosyalarını az önce gönderdim, saat 15:00’ten önce kontrol et lütfen.',
  pl: 'Cześć! Właśnie wysłałem nowe pliki projektu — sprawdź je przed 15:00.',
  uk: 'Привіт! Я щойно надіслав оновлені файли проєкту — перевір до 15:00.',
  fa: 'سلام! فایل‌های جدید پروژه را فرستادم، لطفاً تا ساعت ۳ بعدازظهر بررسی کن.',
  he: 'היי! שלחתי עכשיו את קבצי הפרויקט המעודכנים, בבקשה תבדוק לפני 15:00.',
  ur: 'سلام! میں نے ابھی پروجیکٹ کی نئی فائلیں بھیجی ہیں، براہ کرم 3 بجے سے پہلے دیکھ لیں۔',
  bn: 'হাই! আমি এইমাত্র নতুন প্রজেক্ট ফাইল পাঠিয়েছি, অনুগ্রহ করে বিকেল ৩টার আগে দেখো।',
  ms: 'Hai! Saya baru hantar fail projek terkini, sila semak sebelum pukul 3 petang.',
  fil: 'Kumusta! Kakapadala ko lang ng bagong project files, paki-check bago mag-3 PM.',
  sw: 'Habari! Nimetuma faili mpya za mradi, tafadhali kagua kabla ya saa 9 alasiri.',
  el: 'Γεια! Μόλις έστειλα τα νέα αρχεία του έργου, δες τα πριν τις 15:00.',
  cs: 'Ahoj! Právě jsem poslal nové soubory projektu, zkontroluj je prosím do 15:00.',
  sv: 'Hej! Jag skickade precis de nya projektfilerna, kolla dem före kl. 15:00.',
  da: 'Hej! Jeg har lige sendt de nye projektfiler — tjek dem inden kl. 15:00.',
  no: 'Hei! Jeg sendte nettopp de nye prosjektfilene — sjekk dem før kl. 15:00.',
  fi: 'Hei! Lähetin juuri uudet projektitiedostot — tarkista ne ennen klo 15:00.',
};

const REPLY_PRESETS: Partial<Record<LanguageCode, string>> = {
  vi: 'Đã nhận được rồi, cảm ơn bạn nhiều nhé!',
  en: 'Got it, thank you so much!',
  'zh-CN': '已收到，非常感谢！',
  'zh-TW': '已收到，非常感謝！',
  ja: '受け取りました、ありがとうございます！',
  ko: '잘 받았습니다, 정말 감사합니다!',
  fr: 'Bien reçu, merci beaucoup !',
  de: 'Erhalten, vielen Dank!',
  es: '¡Recibido, muchas gracias!',
  pt: 'Recebido, muito obrigado!',
  ru: 'Получил, большое спасибо!',
  ar: 'تم الاستلام، شكراً جزيلاً!',
  hi: 'मिल गया, बहुत-बहुत धन्यवाद!',
  id: 'Sudah diterima, terima kasih banyak!',
  th: 'ได้รับแล้ว ขอบคุณมากเลยนะ!',
  it: 'Ricevuto, grazie mille!',
  nl: 'Ontvangen, heel erg bedankt!',
  tr: 'Aldım, çok teşekkür ederim!',
  pl: 'Otrzymano, dziękuję bardzo!',
  uk: 'Отримав, щиро дякую!',
};

// Looping GIF-like step phases (0 = incoming original, 1 = translating shimmer, 2 = translated result)
export const MessageTranslationPreview: React.FC<MessageTranslationPreviewProps> = ({
  targetLang,
  uiLang,
  compact = false,
}) => {
  const normalizedTarget = normalizeLanguageCode(targetLang);
  const targetInfo = useMemo(
    () => WORLD_LANGUAGES.find((l) => l.code === normalizedTarget) || WORLD_LANGUAGES[0],
    [normalizedTarget]
  );

  // Pick a distinct foreign source language so the translation morph is always visually meaningful
  const sourceLang: LanguageCode = normalizedTarget === 'en' ? 'ja' : 'en';
  const sourceInfo = useMemo(
    () => WORLD_LANGUAGES.find((l) => l.code === sourceLang) || WORLD_LANGUAGES[1],
    [sourceLang]
  );
  const sourceText = SAMPLE_PRESETS[sourceLang] || SAMPLE_PRESETS.en!;
  const replyText = REPLY_PRESETS[normalizedTarget] || REPLY_PRESETS.en!;

  const presetTargetText = SAMPLE_PRESETS[normalizedTarget];
  const [liveTranslatedText, setLiveTranslatedText] = useState<string>(
    presetTargetText || getCachedAnnouncementTranslation(sourceText, normalizedTarget) || sourceText
  );

  // GIF-style animation cycle: 0 (0-1.3s), 1 (1.3-2.1s), 2 (2.1-5.2s)
  const [phase, setPhase] = useState<0 | 1 | 2>(2);

  useEffect(() => {
    if (presetTargetText) {
      setLiveTranslatedText(presetTargetText);
      return;
    }
    const cached = getCachedAnnouncementTranslation(sourceText, normalizedTarget);
    if (cached) {
      setLiveTranslatedText(cached);
      return;
    }
    let cancelled = false;
    requestSingleAnnouncementTranslation(sourceText, normalizedTarget)
      .then((res) => {
        if (!cancelled && res) setLiveTranslatedText(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [normalizedTarget, presetTargetText, sourceText]);

  // Restart & continuously loop the animated GIF-like sequence whenever targetLang changes
  useEffect(() => {
    let t1: number | undefined;
    let t2: number | undefined;
    let loopInterval: number | undefined;

    const runCycle = () => {
      setPhase(0);
      t1 = window.setTimeout(() => setPhase(1), 1200);
      t2 = window.setTimeout(() => setPhase(2), 2050);
    };

    runCycle();
    loopInterval = window.setInterval(runCycle, 5400);

    return () => {
      if (t1) window.clearTimeout(t1);
      if (t2) window.clearTimeout(t2);
      if (loopInterval) window.clearInterval(loopInterval);
    };
  }, [normalizedTarget]);

  const pick = (vi: string, en: string, zh?: string) => pickLang(uiLang, vi, en, zh);

  return (
    <div
      translate="no"
      className="notranslate rounded-xl bg-slate-950/90 border border-slate-800/90 overflow-hidden shadow-inner"
    >
      {/* Mini Chat Header */}
      <div className="px-3 py-2 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-[11px] font-bold text-slate-950 shrink-0">
            A
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-white leading-tight truncate flex items-center gap-1.5">
              <span>Alex Rivera</span>
              <span className="text-[10px] font-normal text-slate-400">
                {sourceInfo.flag} → {targetInfo.flag}
              </span>
            </div>
            <div className="text-[10px] text-emerald-400/90 leading-tight truncate">
              {pick('Xem trước bản dịch trực tiếp', 'Live translation preview', '实时翻译预览')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>GIF</span>
        </div>
      </div>

      {/* Animated Chat Feed Stage */}
      <div className={`${compact ? 'p-2.5 space-y-2' : 'p-3 space-y-2.5'} bg-gradient-to-b from-slate-950 to-slate-900/70`}>
        {/* Incoming message that morphs from original -> translating -> translated */}
        <div className="flex items-end gap-2">
          <div className="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-200 shrink-0">
            A
          </div>
          <div
            className={`max-w-[88%] rounded-2xl rounded-bl-sm px-3 py-2 border transition-all duration-300 ${
              phase === 2
                ? 'bg-slate-800/95 border-emerald-500/35 shadow-sm shadow-emerald-500/5'
                : phase === 1
                ? 'bg-slate-800/80 border-sky-500/40'
                : 'bg-slate-800/90 border-slate-700/80'
            }`}
          >
            {/* Status line inside animated preview */}
            <div className="flex items-center justify-between gap-3 mb-1">
              <span className="text-[10px] font-semibold flex items-center gap-1">
                {phase === 0 && (
                  <span className="text-slate-400">
                    {sourceInfo.flag} {pick('Tin nhắn gốc', 'Original message', '原始消息')}
                  </span>
                )}
                {phase === 1 && (
                  <span className="text-sky-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 animate-spin" />
                    {pick('Đang dịch sang', 'Translating to', '正在翻译为')} {targetInfo.flag} {targetInfo.name}...
                  </span>
                )}
                {phase === 2 && (
                  <span className="text-emerald-300 flex items-center gap-1">
                    <Languages className="w-3 h-3" />
                    {pick('Đã dịch sang', 'Translated to', '已翻译为')} {targetInfo.flag} {targetInfo.name}
                  </span>
                )}
              </span>
            </div>

            {/* Text Content with smooth fade */}
            <div
              className={`text-xs leading-relaxed transition-opacity duration-200 ${
                phase === 1 ? 'opacity-65 text-slate-300 animate-pulse' : 'opacity-100 text-slate-100'
              }`}
            >
              {phase === 2 ? liveTranslatedText : sourceText}
            </div>

            {phase === 2 && (
              <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                <span className="truncate opacity-75">{sourceInfo.flag} {sourceText.slice(0, 28)}...</span>
                <span className="text-emerald-300/90 underline underline-offset-2 shrink-0">
                  {pick('Xem bản gốc', 'View original', '查看原文')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Outgoing sample reply in target language */}
        <div className="flex justify-end">
          <div className="max-w-[80%] rounded-2xl rounded-br-sm px-3 py-1.5 bg-emerald-600/90 text-white text-[11px] font-medium shadow-sm">
            {replyText}
          </div>
        </div>
      </div>

      {/* Looping GIF-style Progress Indicator */}
      <div className="px-3 py-1.5 bg-slate-950 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span className="truncate">
          {pick('Hiển thị tin nhắn bằng:', 'Display messages in:', '消息显示语言：')}{' '}
          <strong className="text-emerald-300">
            {targetInfo.flag} {targetInfo.name}
          </strong>
        </span>
        <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
          <span className={`w-1.5 h-1.5 rounded-full transition-colors ${phase === 0 ? 'bg-slate-200' : 'bg-slate-700'}`} />
          <span className={`w-1.5 h-1.5 rounded-full transition-colors ${phase === 1 ? 'bg-sky-400' : 'bg-slate-700'}`} />
          <span className={`w-1.5 h-1.5 rounded-full transition-colors ${phase === 2 ? 'bg-emerald-400' : 'bg-slate-700'}`} />
        </div>
      </div>
    </div>
  );
};
