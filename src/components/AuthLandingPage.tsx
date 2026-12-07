import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
} from 'lucide-react';
import promoMainstageImg from '../assets/images/promo_mainstage_lasers_1796432517698.jpg';
import promoStageTrussImg from '../assets/images/promo_stage_truss_1796581198067.jpg';
import promoConsoleImg from '../assets/images/promo_console_arena_1796432519170.jpg';
import promoPyroCryoImg from '../assets/images/promo_pyro_cryo_finale_1796579952652.jpg';
import promoHardwareImg from '../assets/images/promo_hardware_dj_rig_1796579951259.jpg';
import promoLedWallsImg from '../assets/images/promo_led_video_walls_1796581198218.jpg';
import promoTimecodeImg from '../assets/images/promo_timecode_previs_1796579951656.jpg';
import { triggerBackgroundMusicUnlock } from '../audio/backgroundMusic';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import {
  MIN_PASSWORD_LENGTH,
  formatSupabaseAuthError,
  validateAuthForm,
  type AuthFormMode,
} from '../lib/supabaseConfig';
import { APP_THEMES, getAppTheme, type AppThemeId } from '../theme/appTheme';
import { AUTH_COPY } from './authCopy';

interface AuthLandingPageProps {
  appTheme: AppThemeId;
  onChangeAppTheme: (theme: AppThemeId) => void;
}

const HERO_SCENE_IMAGES = [
  promoMainstageImg,
  promoStageTrussImg,
  promoConsoleImg,
  promoPyroCryoImg,
];

const CAPABILITY_IMAGES = [
  promoHardwareImg,
  promoLedWallsImg,
  promoTimecodeImg,
];

export const AuthLandingPage: React.FC<AuthLandingPageProps> = ({
  appTheme,
  onChangeAppTheme,
}) => {
  const { language, setLanguage } = useI18n();
  const { signUp, signIn } = useAuth();

  const copy = AUTH_COPY[language] ?? AUTH_COPY.en;
  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isAr = language === 'ar';

  const [mode, setMode] = useState<AuthFormMode>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: 'email' | 'password'; message: string } | null>(
    null
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  const [activeScene, setActiveScene] = useState(0);
  const [autoCyclePaused, setAutoCyclePaused] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (autoCyclePaused) return undefined;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined;
    }
    const id = window.setInterval(() => {
      setActiveScene((prev) => (prev + 1) % HERO_SCENE_IMAGES.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [autoCyclePaused]);

  const switchMode = (nextMode: AuthFormMode, focusEmail = false) => {
    setMode(nextMode);
    setFieldError(null);
    setFormError(null);
    setConfirmationEmail(null);
    setPassword('');
    if (focusEmail) {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      window.setTimeout(() => {
        emailInputRef.current?.focus();
      }, 60);
    }
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    triggerBackgroundMusicUnlock();
    if (submitting) return;

    setFieldError(null);
    setFormError(null);
    setConfirmationEmail(null);

    const validation = validateAuthForm(mode, email, password, language);
    if (!validation.valid && validation.field && validation.message) {
      setFieldError({ field: validation.field, message: validation.message });
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const res = await signUp(email, password);
        if (!res.ok) {
          setFormError(formatSupabaseAuthError(res.errorCode, language));
          return;
        }
        if (res.outcome === 'confirm_email') {
          setConfirmationEmail(email.trim());
          setPassword('');
          return;
        }
        // Authenticated session is immediately set in AuthContext -> opens Builder
        setPassword('');
      } else {
        const res = await signIn(email, password);
        if (!res.ok) {
          setFormError(formatSupabaseAuthError(res.errorCode, language));
          return;
        }
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const markImageBroken = (key: string) => {
    setBrokenImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  const borderColor = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.11)';
  const subtleBorder = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const bodyText = isLight ? 'text-slate-700' : 'text-slate-300';
  const headingText = isLight ? 'text-slate-950' : 'text-white';
  const inputSurface = isLight
    ? 'bg-slate-50 text-slate-950 placeholder:text-slate-400 border-slate-300 focus:border-sky-600'
    : 'bg-[#060911] text-slate-100 placeholder:text-slate-500 border-white/15 focus:border-cyan-400';

  const currentSceneMeta = copy.scenes[activeScene] ?? copy.scenes[0];
  const passwordMeetsLength = password.length >= MIN_PASSWORD_LENGTH;

  return (
    <div
      ref={scrollContainerRef}
      data-testid="auth-landing-page"
      className="w-full h-dvh overflow-y-auto overflow-x-hidden console-scroll select-text"
      style={{
        backgroundColor: theme.bgHex,
        color: isLight ? '#0f172a' : '#f1f5f9',
      }}
    >
      {/* Clean Single-Row 3-Zone Top Navigation Bar */}
      <header
        className="sticky top-0 z-30 w-full border-b backdrop-blur-md safe-area-header"
        style={{
          backgroundColor: isLight ? 'rgba(248, 250, 252, 0.92)' : 'rgba(8, 11, 18, 0.88)',
          borderColor,
        }}
      >
        <div className="max-w-7xl mx-auto h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            dir="ltr"
            className={`font-display text-xl font-bold tracking-wider whitespace-nowrap shrink-0 ${headingText}`}
          >
            CDB<span style={{ color: theme.accentHex }}>PRO</span>
          </a>

          {/* Zone 2: Clean single-line text links */}
          <nav
            aria-label="Landing Navigation"
            className={`hidden md:flex items-center gap-7 text-sm font-medium ${mutedText}`}
          >
            <button
              type="button"
              onClick={() => scrollToSection('showcase')}
              className="hover:underline underline-offset-4 hover:text-current transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navShowcase}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="hover:underline underline-offset-4 hover:text-current transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navCapabilities}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:underline underline-offset-4 hover:text-current transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navWorkflow}
            </button>
          </nav>

          {/* Zone 3: Language Switch + Quick Auth Mode Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="group"
              aria-label="Language"
              className={`flex items-center p-0.5 rounded-lg border ${
                isLight ? 'bg-slate-100 border-slate-300' : 'bg-white/5 border-white/12'
              }`}
            >
              {SUPPORTED_LANGUAGES.map((item) => {
                const active = language === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLanguage(item.code)}
                    aria-pressed={active}
                    aria-label={item.nativeName}
                    className={`px-2 h-7 rounded-md text-[11px] font-display font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? ''
                        : isLight
                        ? 'text-slate-600 hover:text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    style={
                      active
                        ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                        : undefined
                    }
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup', true)}
              className={`hidden sm:inline-flex items-center justify-center px-3.5 h-8 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'border-white/15 text-slate-100 hover:bg-white/10'
              }`}
            >
              {mode === 'signup' ? copy.navLogin : copy.navSignup}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Hero: Product Showcase + Primary Sign Up / Log In Form */}
      <main id="top" className="relative">
        {/* Subtle radial atmospheric accent behind hero without neon clutter */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-30"
          style={{
            background: isLight
              ? `radial-gradient(ellipse 70% 55% at 28% 12%, ${theme.accentHex}22, transparent 70%)`
              : `radial-gradient(ellipse 68% 55% at 25% 10%, ${theme.accentHex}2a, transparent 72%)`,
          }}
        />

            <section
          id="showcase"
          className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-10 sm:pt-9 sm:pb-14 lg:min-h-[calc(100dvh-3.5rem)] flex flex-col justify-center"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6 lg:gap-10">
            {/* Left Column: Intro Editorial + Interactive Stage Preview */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-4 sm:gap-5 min-w-0">
              <div className="space-y-2.5 sm:space-y-3">
                <p
                  className={`flex flex-wrap items-center gap-2 text-xs sm:text-[13px] font-medium ${mutedText}`}
                >
                  <span style={{ color: theme.accentHex }} className="font-semibold">
                    {copy.kickerLeft}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{copy.kickerRight}</span>
                </p>

                <h1
                  className={`font-display font-bold tracking-tight [text-wrap:balance] max-w-2xl ${headingText}`}
                  style={{
                    fontSize: 'clamp(1.95rem, 3.35vw, 3.1rem)',
                    lineHeight: isAr ? 1.24 : 1.08,
                  }}
                >
                  {copy.heroTitle}
                </h1>

                <p className={`text-sm sm:text-[15px] leading-relaxed max-w-xl ${bodyText}`}>
                  {copy.heroSubtitle}
                </p>
              </div>

              {/* Focal 16:9 Stage Visual Showcase */}
              <div className="space-y-2.5">
                <div
                  className="relative w-full aspect-[16/9] max-h-[210px] sm:max-h-[360px] rounded-xl overflow-hidden border"
                  style={{
                    borderColor,
                    backgroundColor: theme.panelHex,
                  }}
                >
                  {HERO_SCENE_IMAGES.map((src, idx) => {
                    const key = `hero-${idx}`;
                    const isActive = idx === activeScene;
                    const scene = copy.scenes[idx] ?? copy.scenes[0];
                    if (brokenImages[key]) {
                      return isActive ? (
                        <div
                          key={key}
                          className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center"
                          style={{
                            background: `linear-gradient(135deg, ${theme.panelHex} 0%, ${theme.accentHex}25 100%)`,
                          }}
                        >
                          <span className="font-display text-lg font-bold text-white">
                            {scene.title}
                          </span>
                          <span className="mt-1 text-xs text-slate-300 max-w-md">
                            {scene.caption}
                          </span>
                        </div>
                      ) : null;
                    }
                    return (
                      <img
                        key={key}
                        src={src}
                        alt={scene.title}
                        referrerPolicy="no-referrer"
                        onError={() => markImageBroken(key)}
                        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
                          isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
                        }`}
                      />
                    );
                  })}

                  {/* Measured contrast scrim */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                        {currentSceneMeta.title}
                      </p>
                      <p className="text-xs text-slate-200/90 mt-0.5 line-clamp-1">
                        {currentSceneMeta.caption}
                      </p>
                    </div>

                    {/* Interactive Scene Selector Buttons */}
                    <div
                      role="group"
                      dir="ltr"
                      aria-label="Stage Preview Scenes"
                      className="flex items-center gap-1 p-1 rounded-lg bg-black/60 backdrop-blur-sm border border-white/15 shrink-0 self-start sm:self-auto"
                    >
                      {copy.scenes.map((scene, idx) => {
                        const active = idx === activeScene;
                        return (
                          <button
                            key={scene.index}
                            type="button"
                            onClick={() => {
                              setActiveScene(idx);
                              setAutoCyclePaused(true);
                            }}
                            aria-pressed={active}
                            aria-label={scene.title}
                            className={`px-2 py-1 rounded-md text-[11px] font-mono-tabular font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? ''
                                : 'text-slate-300 hover:text-white hover:bg-white/10'
                            }`}
                            style={
                              active
                                ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                                : undefined
                            }
                          >
                            {scene.index}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Unboxed Quantitative Specs Strip */}
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t"
                style={{ borderColor: subtleBorder }}
              >
                {copy.stats.map((stat) => (
                  <div key={stat.label} className="min-w-0">
                    <div
                      dir="ltr"
                      className={`font-mono-tabular text-lg sm:text-xl font-semibold tracking-tight ${
                        isAr ? 'text-right' : 'text-left'
                      } ${headingText}`}
                    >
                      {stat.value}
                    </div>
                    <div className={`text-xs mt-0.5 truncate ${mutedText}`}>{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Primary Sign Up / Log In Card */}
            <div className="lg:col-span-5 flex flex-col justify-center">
              <div
                className="w-full rounded-xl border p-6 sm:p-8 flex flex-col gap-5"
                style={{
                  backgroundColor: theme.panelHex,
                  borderColor,
                }}
              >
                {/* Segmented Mode Switcher: Sign Up (Default) | Log In */}
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className={`grid grid-cols-2 gap-1 p-1 rounded-lg ${
                    isLight ? 'bg-slate-100' : 'bg-[#060911]'
                  }`}
                >
                  <button
                    type="button"
                    role="tab"
                    id="tab-signup"
                    aria-selected={mode === 'signup'}
                    aria-controls="auth-panel"
                    onClick={() => switchMode('signup')}
                    className={`h-10 rounded-md text-xs sm:text-sm font-display font-bold tracking-wide transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                      mode === 'signup'
                        ? 'shadow-sm'
                        : isLight
                        ? 'text-slate-600 hover:text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    style={
                      mode === 'signup'
                        ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                        : undefined
                    }
                  >
                    {copy.tabSignUp}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="tab-login"
                    aria-selected={mode === 'login'}
                    aria-controls="auth-panel"
                    onClick={() => switchMode('login')}
                    className={`h-10 rounded-md text-xs sm:text-sm font-display font-bold tracking-wide transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                      mode === 'login'
                        ? 'shadow-sm'
                        : isLight
                        ? 'text-slate-600 hover:text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    style={
                      mode === 'login'
                        ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                        : undefined
                    }
                  >
                    {copy.tabLogIn}
                  </button>
                </div>

                {/* Form Panel */}
                <div
                  id="auth-panel"
                  role="tabpanel"
                  aria-labelledby={mode === 'signup' ? 'tab-signup' : 'tab-login'}
                  className="flex flex-col gap-5"
                >
                  <div>
                    <h2 className={`font-display text-xl sm:text-2xl font-bold tracking-tight ${headingText}`}>
                      {mode === 'signup' ? copy.signUpHeading : copy.logInHeading}
                    </h2>
                    <p className={`mt-1 text-xs sm:text-sm leading-relaxed ${mutedText}`}>
                      {mode === 'signup' ? copy.signUpSubheading : copy.logInSubheading}
                    </p>
                  </div>

                {/* Email Confirmation Success State */}
                {confirmationEmail && (
                  <div
                    role="status"
                    className={`p-4 rounded-lg border text-xs sm:text-sm space-y-2.5 ${
                      isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-emerald-500/10 border-emerald-400/35 text-emerald-100'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                      <div className="space-y-1 min-w-0">
                        <p className="font-semibold">{copy.confirmEmailTitle}</p>
                        <p className="text-xs opacity-90 leading-relaxed">
                          {copy.confirmEmailBody}
                        </p>
                        <p dir="ltr" className="text-xs font-mono-tabular font-medium truncate">
                          {confirmationEmail}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchMode('login', true)}
                      className="text-xs font-semibold underline underline-offset-4 cursor-pointer hover:opacity-80"
                      style={{ color: isLight ? '#047857' : '#6ee7b7' }}
                    >
                      {copy.confirmEmailAction}
                    </button>
                  </div>
                )}

                {/* Form-level Error Alert */}
                {formError && (
                  <div
                    role="alert"
                    className={`p-3.5 rounded-lg border text-xs leading-relaxed flex items-start gap-2.5 ${
                      isLight
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-rose-500/12 border-rose-400/40 text-rose-200'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Email & Password Form */}
                <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="auth-email"
                      className={`text-xs font-semibold ${bodyText}`}
                    >
                      {copy.emailLabel}
                    </label>
                    <input
                      ref={emailInputRef}
                      id="auth-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      dir="ltr"
                      required
                      disabled={submitting}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldError?.field === 'email') setFieldError(null);
                        if (formError) setFormError(null);
                      }}
                      placeholder={copy.emailPlaceholder}
                      aria-invalid={fieldError?.field === 'email'}
                      aria-describedby={fieldError?.field === 'email' ? 'auth-email-error' : undefined}
                      className={`w-full h-11 px-3.5 rounded-lg border text-sm outline-none transition-colors ${inputSurface} ${
                        fieldError?.field === 'email' ? 'border-rose-400 focus:border-rose-400' : ''
                      } ${isAr ? 'text-right placeholder:text-right' : 'text-left'}`}
                    />
                    {fieldError?.field === 'email' && (
                      <p
                        id="auth-email-error"
                        role="alert"
                        className={`text-xs flex items-center gap-1.5 ${
                          isLight ? 'text-rose-700' : 'text-rose-300'
                        }`}
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldError.message}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="auth-password"
                      className={`text-xs font-semibold ${bodyText}`}
                    >
                      {copy.passwordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        minLength={mode === 'signup' ? MIN_PASSWORD_LENGTH : undefined}
                        disabled={submitting}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (fieldError?.field === 'password') setFieldError(null);
                          if (formError) setFormError(null);
                        }}
                        placeholder={
                          mode === 'signup'
                            ? copy.passwordPlaceholderSignUp
                            : copy.passwordPlaceholderLogIn
                        }
                        aria-invalid={fieldError?.field === 'password'}
                        aria-describedby={
                          fieldError?.field === 'password'
                            ? 'auth-password-error'
                            : mode === 'signup'
                            ? 'auth-password-hint'
                            : undefined
                        }
                        className={`w-full h-11 rounded-lg border text-sm outline-none transition-colors ${
                          isAr ? 'pr-3.5 pl-11 text-right' : 'pl-3.5 pr-11 text-left'
                        } ${inputSurface} ${
                          fieldError?.field === 'password'
                            ? 'border-rose-400 focus:border-rose-400'
                            : ''
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? copy.hidePasswordLabel : copy.showPasswordLabel}
                        title={showPassword ? copy.hidePasswordLabel : copy.showPasswordLabel}
                        className={`absolute top-1/2 -translate-y-1/2 ${
                          isAr ? 'left-1' : 'right-1'
                        } w-9 h-9 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                          isLight
                            ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70'
                            : 'text-slate-400 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4 shrink-0" />
                        ) : (
                          <Eye className="w-4 h-4 shrink-0" />
                        )}
                      </button>
                    </div>

                    {fieldError?.field === 'password' ? (
                      <p
                        id="auth-password-error"
                        role="alert"
                        className={`text-xs flex items-center gap-1.5 ${
                          isLight ? 'text-rose-700' : 'text-rose-300'
                        }`}
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldError.message}</span>
                      </p>
                    ) : (
                      mode === 'signup' && (
                        <p
                          id="auth-password-hint"
                          className={`text-xs flex items-center gap-1.5 ${
                            passwordMeetsLength
                              ? isLight
                                ? 'text-emerald-700'
                                : 'text-emerald-300'
                              : mutedText
                          }`}
                        >
                          {passwordMeetsLength && (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {passwordMeetsLength ? copy.passwordReady : copy.passwordHint}
                          </span>
                        </p>
                      )
                    )}
                  </div>

                  {/* Primary Submit CTA */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-1 w-full h-11 px-4 rounded-lg font-display text-sm font-bold tracking-wide flex items-center justify-center gap-2 transition-opacity hover:opacity-92 disabled:opacity-65 cursor-pointer disabled:cursor-wait whitespace-nowrap"
                    style={{
                      backgroundColor: theme.accentHex,
                      color: theme.accentFgHex,
                    }}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>{mode === 'signup' ? copy.signUpBusy : copy.logInBusy}</span>
                      </>
                    ) : (
                      <>
                        <span>{mode === 'signup' ? copy.signUpCta : copy.logInCta}</span>
                        <ArrowRight className={`w-4 h-4 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
                      </>
                    )}
                  </button>
                </form>

                {/* Inline Mode Switch Link */}
                <div
                  className="pt-4 border-t flex items-center justify-center gap-1.5 text-xs sm:text-sm"
                  style={{ borderColor: subtleBorder }}
                >
                  <span className={mutedText}>
                    {mode === 'signup' ? copy.switchToLoginPrompt : copy.switchToSignUpPrompt}
                  </span>
                  <button
                    type="button"
                    onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup', true)}
                    className="font-semibold underline underline-offset-4 hover:opacity-85 cursor-pointer whitespace-nowrap"
                    style={{ color: theme.accentHex }}
                  >
                    {mode === 'signup' ? copy.switchToLoginAction : copy.switchToSignUpAction}
                  </button>
                </div>

                {/* Quiet unboxed security footnote */}
                <p className={`text-[11px] text-center ${mutedText}`}>{copy.formFootnote}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Below-the-Fold Asymmetric Capabilities Section */}
        <section
          id="capabilities"
          className="border-t py-14 sm:py-20"
          style={{ borderColor: subtleBorder }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className={`font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance] ${headingText}`}>
                {copy.capabilitiesTitle}
              </h2>
              <p className={`text-sm sm:text-[15px] leading-relaxed ${mutedText}`}>
                {copy.capabilitiesSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {copy.capabilities.map((cap, idx) => {
                const key = `cap-${idx}`;
                const spanClass = idx === 0 ? 'lg:col-span-6' : 'lg:col-span-3';
                return (
                  <article
                    key={cap.num}
                    className={`${spanClass} rounded-xl border overflow-hidden flex flex-col justify-between`}
                    style={{
                      backgroundColor: theme.panelHex,
                      borderColor,
                    }}
                  >
                    <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:h-64 overflow-hidden bg-black/40">
                      {brokenImages[key] ? (
                        <div
                          className="w-full h-full flex items-center justify-center p-4 text-center"
                          style={{
                            background: `linear-gradient(135deg, ${theme.panelAltHex}, ${theme.accentHex}20)`,
                          }}
                        >
                          <span className="font-display text-sm font-semibold">{cap.title}</span>
                        </div>
                      ) : (
                        <img
                          src={CAPABILITY_IMAGES[idx]}
                          alt={cap.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => markImageBroken(key)}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <h3 className={`font-display text-base sm:text-lg font-bold ${headingText}`}>
                          <span
                            className="font-mono-tabular me-1.5"
                            style={{ color: theme.accentHex }}
                          >
                            {cap.num}
                          </span>{' '}
                          {cap.title}
                        </h3>
                        <p className={`text-xs sm:text-sm leading-relaxed ${bodyText}`}>
                          {cap.body}
                        </p>
                      </div>
                      <p className={`text-[11px] pt-2 border-t ${mutedText}`} style={{ borderColor: subtleBorder }}>
                        {cap.detail}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Three-Step Workflow Strip */}
        <section
          id="workflow"
          className="border-t py-14 sm:py-16"
          style={{ borderColor: subtleBorder }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <h2 className={`font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance] ${headingText}`}>
              {copy.workflowTitle}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
              {copy.workflowSteps.map((step) => (
                <div
                  key={step.num}
                  className="pt-4 border-t space-y-2"
                  style={{ borderColor }}
                >
                  <div
                    dir="ltr"
                    className={`font-mono-tabular text-xs font-semibold ${
                      isAr ? 'text-right' : 'text-left'
                    }`}
                    style={{ color: theme.accentHex }}
                  >
                    {step.num}
                  </div>
                  <h3 className={`font-display text-lg font-bold ${headingText}`}>{step.title}</h3>
                  <p className={`text-sm leading-relaxed ${mutedText}`}>{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Studio Footer */}
      <footer
        className="border-t py-8 safe-area-bottom"
        style={{
          backgroundColor: theme.panelHex,
          borderColor,
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className={`text-xs ${mutedText}`}>{copy.footerRights}</div>

          {/* 5 Studio Theme Swatches */}
          <div role="group" aria-label={copy.footerThemeLabel} className="flex items-center gap-2">
            <span className={`text-xs ${mutedText}`}>{copy.footerThemeLabel}</span>
            {APP_THEMES.map((item) => {
              const active = item.id === appTheme;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeAppTheme(item.id)}
                  aria-pressed={active}
                  aria-label={isAr ? item.labelAr : item.label}
                  title={isAr ? item.labelAr : item.label}
                  className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                    active ? 'scale-110' : 'opacity-75 hover:opacity-100 hover:scale-105'
                  }`}
                  style={{
                    background: item.swatch,
                    border: '1px solid rgba(255,255,255,0.45)',
                    boxShadow: active ? `0 0 0 2px ${item.accentHex}` : undefined,
                  }}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => switchMode('signup', true)}
            className="text-xs font-display font-bold underline underline-offset-4 cursor-pointer whitespace-nowrap"
            style={{ color: theme.accentHex }}
          >
            {copy.footerCta}
          </button>
        </div>
      </footer>
    </div>
  );
};
