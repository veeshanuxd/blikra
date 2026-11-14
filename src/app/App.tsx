import React, { useState, useEffect, useRef, useMemo } from 'react';
import { HashRouter as Router, useNavigate, useLocation } from 'react-router';
import { Button } from './components/ui/button';
import { Card } from './components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Textarea } from './components/ui/textarea';
import { Label } from './components/ui/label';
import { ChevronLeft, Upload, Camera, Settings, Share, Grid3X3, Compass, BookOpen, BarChart3, CheckCircle, Lightbulb, Target, Users, Award, GraduationCap, Bell, Plus, ChevronRight, Zap, Star, Eye, Trash2 } from 'lucide-react';
import { 
  ScoreCard, 
  GenreChip, 
  LearningCard, 
  UploadBox, 
  AnalysisProgress, 
  OverallScore, 
  DrillCard, 
  SettingsToggle, 
  CritiqueCard,
  CritiqueLead, 
  OverlayButton,
  ThemeToggle,
  ExportCard,
  EmptyState,
  ErrorState,
  RadialScore,
  SegmentedTabs,
  SidePanelOverlays,
  ProgressInsightCard,
  StreakTracker,
  MiniTimelineChart,
  UserProfile,
  AdaptiveFeedback,
  LiveShootMode,
  LiveSessionCard,
  GenreModuleCard,
  GenreSelector,
  GenreBadge,
  DualScoreMeter,
  CommunityFeedbackCard,
  CommunityPostCard,
  ShareToCommunityDialog,
  EXIFInsightPanel,
  MicroLessonCard,
  BadgeCard,
  CertificationPathCard,
  ReflectionPromptCard,
  CertificatePreview,
  BottomTabBar,
  StatusBar,
  AnimatedScore,
  QuickActionCard,
  CritiqueRadarChart,
  CritiqueBarChart,
  IntentStep,
  GlossaryProvider
} from './components/blikra';
import type { Critique, ExifFacts, ExperienceLevel, GpsFacts, UserProfile as PhotographerProfile } from '../critique/types';
import { emptyExif } from '../critique/types';
import { composeIntent, requestCritique } from './api';
import { prepareImage } from './prepare-image';
import { readPhotoFacts } from './read-exif';
import { deleteCritique, loadHistory, saveCritique, type StoredCritique } from '../storage/history';
import { loadProfile, saveProfile } from '../storage/profile';
import { localDateString } from '../storage/streak';
import { deriveProgress, displayExif, focalBuckets, formatExifLine, weakestPillar } from './progress';
import { ImageWithFallback } from './components/figma/ImageWithFallback';

const SAMPLE_PHOTO = "https://images.unsplash.com/photo-1632776088367-d0709928731e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080";

type PendingShot = { previewUrl: string; base64: string; mimeType: string; exif: ExifFacts; gps: GpsFacts | null; capturedAt: string | null };

type Screen = 'splash' | 'onboarding' | 'home' | 'home-empty' | 'intent' | 'loading' | 'loading-error' | 'upload-error' | 'result-a' | 'result-b' | 'details-a' | 'details-b' | 'overlays-a' | 'overlays-b' | 'learning' | 'learning-empty' | 'practice' | 'practice-empty' | 'settings' | 'export' | 'export-error' | 'missing-exif' | 'progress' | 'live-shoot' | 'live-session' | 'community' | 'community-post' | 'share-community' | 'learning-journey' | 'certification-path';

// Screens that should show the bottom tab bar
const TAB_BAR_SCREENS = new Set<Screen>(['home', 'home-empty', 'community', 'learning-journey', 'progress', 'settings', 'learning', 'practice', 'certification-path']);
// Screens that need no status bar
const NO_STATUS_BAR_SCREENS = new Set<Screen>(['splash', 'live-shoot']);

export default function App() {
  return (
    <Router>
      <MainApp />
    </Router>
  );
}

function MainApp() {
  const navigateRouter = useNavigate();
  const location = useLocation();
  const path = location.pathname.substring(1);
  const currentScreen = (path || 'splash') as Screen;

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    const handleThemeChange = () => {
      const isDark = document.documentElement.classList.contains('dark');
      setTheme(isDark ? 'dark' : 'light');
    };
    
    // Initialize theme on mount
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }

    window.addEventListener('theme-change', handleThemeChange);
    return () => window.removeEventListener('theme-change', handleThemeChange);
  }, []);

  const [profile, setProfile] = useState<PhotographerProfile>(() => loadProfile());
  const [history, setHistory] = useState<StoredCritique[]>([]);
  const [currentPhoto, setCurrentPhoto] = useState("");
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [currentEXIF, setCurrentEXIF] = useState<ExifFacts>(emptyExif());
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("blikra.gemini_api_key") || "");
  const [analysisResult, setAnalysisResult] = useState<Critique | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [loadProgress, setLoadProgress] = useState(12);
  const [loadLabel, setLoadLabel] = useState("Preparing the photograph");
  const [intentChips, setIntentChips] = useState<string[]>([]);
  const [intentNote, setIntentNote] = useState("");
  const [shareLocation, setShareLocation] = useState(false);
  const pendingShot = useRef<PendingShot | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    loadHistory()
      .then((items) => {
        if (!cancelled) setHistory(items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const progress = useMemo(() => deriveProgress(history), [history]);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const rememberProfile = (next: PhotographerProfile) => {
    const normalized = { ...next, introSeen: true };
    setProfile(normalized);
    saveProfile(normalized);
    return normalized;
  };

  const beginCritique = async (intent: string | null, nextProfile: PhotographerProfile) => {
    const shot = pendingShot.current;
    if (!shot) {
      setAnalysisError("Choose a photograph first.");
      navigate("upload-error");
      return;
    }
    const saved = rememberProfile(nextProfile);
    setAnalysisError(null);
    setLoadProgress(42);
    setLoadLabel("Looking at the frame");
    navigate("loading");
    try {
      const result = await requestCritique(
        {
          imageBase64: shot.base64,
          mimeType: shot.mimeType,
          experienceLevel: saved.experienceLevel,
          genreHint: selectedGenres.length === 1 ? selectedGenres[0] : null,
          exif: shot.exif,
          gps: shareLocation ? shot.gps : null,
          capturedAt: shot.capturedAt,
          intent,
          profile: saved,
        },
        apiKey,
      );
      setLoadProgress(100);
      setLoadLabel("Checking the score");
      setAnalysisResult(result);
      setCurrentEXIF(shot.exif);
      setSelectedGenres([result.detectedGenre]);
      const record: StoredCritique = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        localDate: localDateString(),
        imageDataUrl: settingsStates.photoStorage ? shot.previewUrl : null,
        exif: shot.exif,
        capturedAt: shot.capturedAt,
        experienceLevel: saved.experienceLevel,
        intent,
        result,
      };
      await saveCritique(record);
      setHistory((prev) => [record, ...prev]);
      setCurrentPhoto(shot.previewUrl);
      navigate("result-a");
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "I couldn't finish looking at this photograph.");
      navigate("loading-error");
    }
  };

  const openIntent = (shot: PendingShot) => {
    pendingShot.current = shot;
    setCurrentPhoto(shot.previewUrl);
    setCurrentEXIF(shot.exif);
    setShareLocation(false);
    setIntentChips([]);
    setIntentNote("");
    setAnalysisResult(null);
    navigate("intent");
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAnalysisError("That file isn't a photograph. Try a JPEG, PNG, or WebP.");
      navigate("upload-error");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setAnalysisError("That file is too large to send. Try one under 20 MB.");
      navigate("upload-error");
      return;
    }
    setLoadProgress(15);
    setLoadLabel("Reading the photograph");
    navigate("loading");
    try {
      const facts = await readPhotoFacts(file);
      setLoadLabel(facts.exif.aperture || facts.exif.iso ? "Camera data read" : "No camera data in this file");
      setLoadProgress(30);
      const image = await prepareImage(file);
      openIntent({
        previewUrl: image.dataUrl,
        base64: image.base64,
        mimeType: image.mimeType,
        exif: facts.exif,
        gps: facts.gps,
        capturedAt: facts.capturedAt,
      });
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "I couldn't read that photograph.");
      navigate("loading-error");
    }
  };

  const openRecord = (record: StoredCritique) => {
    setAnalysisResult(record.result);
    setCurrentEXIF(record.exif);
    setCurrentPhoto(record.imageDataUrl || "");
    setSelectedGenres([record.result.detectedGenre]);
    navigate("result-a");
  };

  const [previousScreen, setPreviousScreen] = useState<Screen>('home');
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [overlayStates, setOverlayStates] = useState({
    thirds: true,
    horizon: false,
    crop: false,
    lines: false
  });
  const [settingsStates, setSettingsStates] = useState({
    onDevice: true,
    analytics: false,
    photoStorage: true,
    includeOriginal: true,
    watermark: false,
    largeText: false,
    highContrast: false,
    reduceMotion: false
  });
  const [activeDetailTab, setActiveDetailTab] = useState('works');
  const [liveSessionCaptures, setLiveSessionCaptures] = useState<Array<{
    id: string;
    imageUrl: string;
    timestamp: string;
    exposureHint?: string;
    tilt?: number;
  }>>([]);
  const [selectedCommunityPost, setSelectedCommunityPost] = useState<string | null>(null);

  const [communityFeedback, setCommunityFeedback] = useState<Record<string, Array<{
    id: string;
    author: string;
    feedback: string;
    upvotes: number;
    timestamp: string;
    isUpvoted: boolean;
    isAIHighlighted: boolean;
  }>>>({
    'post-1': [
      {
        id: 'fb-1',
        author: 'Sarah Mitchell',
        feedback: 'Love the natural lighting! The golden hour really brings out warmth in the skin tones. Maybe try getting a bit closer next time to make it more intimate.',
        upvotes: 24,
        timestamp: '2 hours ago',
        isUpvoted: false,
        isAIHighlighted: true
      },
      {
        id: 'fb-2',
        author: 'James Park',
        feedback: 'Great composition following rule of thirds. The eyes are perfectly sharp which is crucial for portraits.',
        upvotes: 18,
        timestamp: '4 hours ago',
        isUpvoted: true,
        isAIHighlighted: true
      },
      {
        id: 'fb-3',
        author: 'Emma Davis',
        feedback: 'Beautiful shot! The background blur really helps the subject stand out.',
        upvotes: 12,
        timestamp: '5 hours ago',
        isUpvoted: false,
        isAIHighlighted: false
      }
    ]
  });

  // Splash screen auto-dismiss
  useEffect(() => {
    if (currentScreen === 'splash') {
      const timer = setTimeout(() => navigate('onboarding'), 2000);
      return () => clearTimeout(timer);
    }
  }, [currentScreen]);

  // Navigate with transition
  const navigate = (screen: Screen) => {
    if (screen === currentScreen) return;
    setPreviousScreen(currentScreen);
    setIsTransitioning(true);
    setTimeout(() => {
      navigateRouter('/' + screen);
      setTimeout(() => setIsTransitioning(false), 50);
    }, 150);
  };

  // Bottom tab handler
  const handleTabChange = (tab: 'home' | 'live-shoot' | 'community' | 'learn' | 'profile') => {
    switch (tab) {
      case 'home': navigate('home'); break;
      case 'live-shoot': navigate('live-shoot'); break;
      case 'community': navigate('community'); break;
      case 'learn': navigate('learning-journey'); break;
      case 'profile': navigate('progress'); break;
    }
  };

  const getActiveTab = (): 'home' | 'live-shoot' | 'community' | 'learn' | 'profile' => {
    if (['home', 'home-empty'].includes(currentScreen)) return 'home';
    if (['community', 'community-post', 'share-community'].includes(currentScreen)) return 'community';
    if (['learning-journey', 'certification-path', 'learning', 'practice'].includes(currentScreen)) return 'learn';
    if (['progress', 'settings'].includes(currentScreen)) return 'profile';
    return 'home';
  };

  // Time-based greeting
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const userProgressData = {
    name: "You",
    currentStreak: progress.currentStreak,
    longestStreak: progress.longestStreak,
    totalUploads: progress.total,
    timelineData: progress.timeline,
    weakestArea: (progress.weakest ?? "Lighting") as "Framing" | "Composition" | "Lighting" | "Exposure",
    pillarTrends: {
      framing: progress.pillars.Framing,
      composition: progress.pillars.Composition,
      lighting: progress.pillars.Lighting,
      exposure: progress.pillars.Exposure,
    },
  };

  // Learning journey data
  const microLessons = [
    { id: '1', title: 'Golden Hour Lighting', description: 'Master the warm tones of sunrise and sunset', pillar: 'Lighting' as const, duration: '5 min', status: 'completed' as const, unlockedBy: 'Lighting weakness detected' },
    { id: '2', title: 'Rule of Thirds Mastery', description: 'Place subjects for maximum visual impact', pillar: 'Composition' as const, duration: '7 min', status: 'completed' as const, unlockedBy: 'Composition score below 80' },
    { id: '3', title: 'Natural Light Portraits', description: 'Use window light for flattering portraits', pillar: 'Lighting' as const, duration: '8 min', status: 'available' as const, unlockedBy: 'Portrait critique completed' },
    { id: '4', title: 'Leading Lines Technique', description: 'Guide viewers through your composition', pillar: 'Framing' as const, duration: '6 min', status: 'available' as const, unlockedBy: 'Framing analysis unlocked' },
    { id: '5', title: 'Exposure Triangle Basics', description: 'Balance aperture, shutter, and ISO', pillar: 'Exposure' as const, duration: '10 min', status: 'locked' as const, unlockedBy: 'Complete 3 more critiques' },
    { id: '6', title: 'Backlighting Techniques', description: 'Create dramatic silhouettes and rim light', pillar: 'Lighting' as const, duration: '7 min', status: 'locked' as const, unlockedBy: 'Complete Lighting badge' }
  ];

  const badges = [
    { title: 'Lighting Explorer', description: 'Complete 10 lighting lessons', pillar: 'Lighting' as const, progress: 7, total: 10, earned: false },
    { title: 'Composition Apprentice', description: 'Complete 10 composition lessons', pillar: 'Composition' as const, progress: 4, total: 10, earned: false },
    { title: 'Framing Master', description: 'Complete 10 framing lessons', pillar: 'Framing' as const, progress: 10, total: 10, earned: true, earnedDate: 'Oct 15, 2025' },
    { title: 'Exposure Expert', description: 'Complete 10 exposure lessons', pillar: 'Exposure' as const, progress: 2, total: 10, earned: false }
  ];

  const certifications = [
    {
      name: 'Photography Fundamentals',
      description: 'Master the essential skills of photography',
      totalLessons: 40,
      completedLessons: 23,
      badgesRequired: 4,
      badgesEarned: 1,
      unlocked: false
    },
    {
      name: 'Portrait Photography Pro',
      description: 'Specialize in portrait photography techniques',
      totalLessons: 30,
      completedLessons: 12,
      badgesRequired: 3,
      badgesEarned: 0,
      unlocked: false
    }
  ];

  const communityPosts = [
    {
      id: 'post-1',
      author: 'Alex Chen',
      imageUrl: currentPhoto || SAMPLE_PHOTO,
      aiScore: 84,
      communityScore: 88,
      genre: 'Portrait' as const,
      timestamp: '6 hours ago',
      commentCount: 3
    },
    {
      id: 'post-2',
      author: 'Maria Garcia',
      imageUrl: "https://images.unsplash.com/photo-1547543542-c90f1844ff7a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxsYW5kc2NhcGUlMjBwaG90b2dyYXBoeSUyMG1vdW50YWlucyUyMHN1bnJpc2V8ZW58MXx8fHwxNzcwMzk1NTM1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      aiScore: 78,
      communityScore: 82,
      genre: 'Landscape' as const,
      timestamp: '1 day ago',
      commentCount: 7
    },
    {
      id: 'post-3',
      author: 'David Kim',
      imageUrl: "https://images.unsplash.com/photo-1704101596453-ba24698beb4a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxhcmNoaXRlY3R1cmUlMjBwaG90b2dyYXBoeSUyMG1vZGVybiUyMGJ1aWxkaW5nfGVufDF8fHx8MTc3MDM5NTUzNXww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      aiScore: 92,
      communityScore: 90,
      genre: 'Architecture' as const,
      timestamp: '2 days ago',
      commentCount: 12
    }
  ];
  
  const recentPhotos = history.map((item) => ({
    id: item.id,
    url: item.imageDataUrl || "",
    score: item.result.overallScore,
    genre: item.result.detectedGenre,
    exifLine: formatExifLine(item.exif),
    topFix: item.result.topFix,
    record: item,
  }));

  const renderScreen = () => {
    switch (currentScreen) {
      // ==================== SPLASH ====================
      case 'splash':
        return (
          <div className="relative w-full h-full min-h-screen bg-black overflow-hidden flex flex-col items-center justify-center">
            <img 
              src="/splash.jpg" 
              alt="Blikra Splash" 
              className="absolute inset-0 w-full h-full object-cover" 
            />
            <div className="absolute bottom-16 flex space-x-1.5 z-10">
              {[0, 1, 2].map(i => (
                <div key={i} className="w-2 h-2 rounded-full bg-white/40 animate-pulse" style={{ animationDelay: `${i * 200}ms` }} />
              ))}
            </div>
          </div>
        );

      // ==================== ONBOARDING ====================
      case 'onboarding':
        return (
          <div className="flex flex-col min-h-screen bg-black text-white select-none">
            <div className="flex-1 px-6 pt-12 pb-6 flex flex-col justify-between">
              
              {/* Header Info */}
              <div className="text-center space-y-2 mt-4">
                <span className="text-xs uppercase tracking-widest text-muted-foreground">Onboarding • Stage {onboardingStep + 1} of 3</span>
                {onboardingStep === 0 && (
                  <>
                    <h1 className="text-white uppercase tracking-widest text-base font-bold mt-1">Blikra</h1>
                    <p className="text-muted-foreground text-xs leading-relaxed max-w-xs mx-auto">
                      A quiet second pair of eyes. Bring a photograph, and we'll talk about what it is actually doing.
                    </p>
                  </>
                )}
                {onboardingStep === 1 && (
                  <>
                    <h1 className="text-white uppercase tracking-widest text-base font-bold mt-1">Four ways of looking</h1>
                    <p className="text-muted-foreground text-xs leading-relaxed max-w-xs mx-auto">
                      Every picture is read the same way, whether you just started or this has been your craft for years.
                    </p>
                  </>
                )}
                {onboardingStep === 2 && (
                  <>
                    <h1 className="text-white uppercase tracking-widest text-base font-bold mt-1">A path that stays</h1>
                    <p className="text-muted-foreground text-xs leading-relaxed max-w-xs mx-auto">
                      Small lessons come from the pictures you actually make, not from a syllabus.
                    </p>
                  </>
                )}
              </div>

              {/* Vector Abstract Graphic */}
              <div className="my-8 flex items-center justify-center">
                {onboardingStep === 0 && (
                  <svg className="w-44 h-44 text-white/90 animate-fade-in-up" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="0.75">
                    <circle cx="50" cy="50" r="35" strokeDasharray="1 2" className="opacity-30" />
                    <circle cx="50" cy="50" r="26" />
                    <path d="M50 24 L63 39" />
                    <path d="M63 39 L57 66" />
                    <path d="M57 66 L37 66" />
                    <path d="M37 66 L27 45" />
                    <path d="M27 45 L38 27" />
                    <path d="M38 27 L50 24" />
                    <line x1="50" y1="6" x2="50" y2="16" className="opacity-40" />
                    <line x1="94" y1="50" x2="84" y2="50" className="opacity-40" />
                    <line x1="50" y1="94" x2="50" y2="84" className="opacity-40" />
                    <line x1="6" y1="50" x2="16" y2="50" className="opacity-40" />
                  </svg>
                )}
                {onboardingStep === 1 && (
                  <svg className="w-44 h-44 text-white/90 animate-fade-in-up" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="0.75">
                    <line x1="33.3" y1="10" x2="33.3" y2="90" strokeDasharray="1 2" className="opacity-30" />
                    <line x1="66.6" y1="10" x2="66.6" y2="90" strokeDasharray="1 2" className="opacity-30" />
                    <line x1="10" y1="33.3" x2="90" y2="33.3" strokeDasharray="1 2" className="opacity-30" />
                    <line x1="10" y1="66.6" x2="90" y2="66.6" strokeDasharray="1 2" className="opacity-30" />
                    <path d="M10 65 Q30 50 50 60 T90 45" className="opacity-40" />
                    <line x1="10" y1="66.6" x2="90" y2="66.6" strokeWidth="0.5" className="opacity-80" />
                    <path d="M38 33.3 Q50 27 62 33.3 T38 33.3" />
                    <circle cx="50" cy="33.3" r="3.5" />
                  </svg>
                )}
                {onboardingStep === 2 && (
                  <svg className="w-44 h-44 text-white/90 animate-fade-in-up" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="0.75">
                    <path d="M15 80 C 35 80, 45 40, 65 30 S 80 15, 85 15" strokeWidth="1" />
                    <polygon points="50,42 52,48 58,48 53,52 55,58 50,54 45,58 47,52 42,48 48,48" className="opacity-50" />
                    <circle cx="15" cy="80" r="3" className="opacity-30" />
                    <circle cx="40" cy="65" r="3" className="opacity-50" />
                    <circle cx="65" cy="30" r="3" className="opacity-70" />
                    <line x1="15" y1="80" x2="40" y2="65" strokeDasharray="1 2" className="opacity-30" />
                    <line x1="40" y1="65" x2="65" y2="30" strokeDasharray="1 2" className="opacity-30" />
                  </svg>
                )}
              </div>

              {/* Slide Custom Interactive Features */}
              <div className="flex-1 flex flex-col justify-center max-w-xs mx-auto w-full">
                {onboardingStep === 0 && (
                  <div className="space-y-3">
                    <div className="p-3 border border-white/5 bg-white/[0.02]">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">What you were hoping for</h4>
                      <p className="text-xs text-muted-foreground mt-1">Tell me the feeling or the idea. Or skip it. The picture still gets an honest look.</p>
                    </div>
                    <div className="p-3 border border-white/5 bg-white/[0.02]">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">Seeing, not gear</h4>
                      <p className="text-xs text-muted-foreground mt-1">The camera matters less than what the frame includes, and why.</p>
                    </div>
                  </div>
                )}
                {onboardingStep === 1 && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 border border-white/5 bg-white/[0.02] text-center">
                      <span className="text-xs font-bold uppercase tracking-widest text-white block">Framing</span>
                      <span className="text-xs text-muted-foreground mt-1 block">What's in, what's out</span>
                    </div>
                    <div className="p-3 border border-white/5 bg-white/[0.02] text-center">
                      <span className="text-xs font-bold uppercase tracking-widest text-white block">Composition</span>
                      <span className="text-xs text-muted-foreground mt-1 block">Where the eye goes</span>
                    </div>
                    <div className="p-3 border border-white/5 bg-white/[0.02] text-center">
                      <span className="text-xs font-bold uppercase tracking-widest text-white block">Lighting</span>
                      <span className="text-xs text-muted-foreground mt-1 block">How light shapes it</span>
                    </div>
                    <div className="p-3 border border-white/5 bg-white/[0.02] text-center">
                      <span className="text-xs font-bold uppercase tracking-widest text-white block">Exposure</span>
                      <span className="text-xs text-muted-foreground mt-1 block">Whether the tones hold</span>
                    </div>
                  </div>
                )}
                {onboardingStep === 2 && (
                  <div className="space-y-3">
                    <div className="p-3 border border-white/5 bg-white/[0.02]">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">One next step</h4>
                      <p className="text-xs text-muted-foreground mt-1">Each critique ends with a single thing to try on the next frame.</p>
                    </div>
                    <div className="p-3 border border-white/5 bg-white/[0.02]">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">Your pace</h4>
                      <p className="text-xs text-muted-foreground mt-1">A streak counts the days you practice, not how many files you bring.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom section */}
            <div className="px-6 pb-10 space-y-5">
              {/* Dots */}
              <div className="flex justify-center space-x-3">
                {[0, 1, 2].map((step) => (
                  <div 
                    key={step} 
                    className={`h-[1px] transition-all duration-300 ${
                      step === onboardingStep 
                        ? 'bg-white w-8' 
                        : 'bg-white/20 w-4'
                    }`} 
                  />
                ))}
              </div>
              
              <div className="flex space-x-3">
                <Button 
                  variant="ghost" 
                  className="text-muted-foreground text-xs uppercase tracking-wider rounded-none hover:bg-white/5" 
                  onClick={() => navigate('home')}
                >
                  Skip
                </Button>
                <Button 
                  className="flex-1 h-12 bg-foreground text-background font-semibold hover:bg-foreground/90 rounded-none tracking-wider uppercase text-xs"
                  onClick={() => {
                    if (onboardingStep < 2) {
                      setOnboardingStep(onboardingStep + 1);
                    } else {
                      navigate('home');
                    }
                  }}
                >
                  {onboardingStep < 2 ? 'Continue' : 'Get Started'}
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        );

      case 'home':
        return (
          <div className="px-5 pt-4 pb-8 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs uppercase tracking-widest text-muted-foreground">{getGreeting()}</span>
                <h1 className="text-foreground tracking-wider uppercase text-base font-bold mt-0.5">
                  {userProgressData.name.split(' ')[0]}
                </h1>
              </div>
              <div className="flex items-center space-x-2">
                <ThemeToggle />
                <Button variant="ghost" size="icon" className="w-9 h-9 bg-white/5 border border-white/5 hover:bg-white/10" onClick={() => navigate('settings')}>
                  <Settings className="h-4 w-4 text-foreground" />
                </Button>
              </div>
            </div>

            {/* Streak & Score Status Row */}
            <div className="grid grid-cols-3 border-y border-white/10 font-mono">
              <div className="py-3 px-1 text-center border-r border-white/10">
                <span className="block text-[9px] uppercase tracking-widest text-muted-foreground/60 mb-1">STREAK</span>
                <span className="block text-xs font-bold text-foreground tracking-widest">{userProgressData.currentStreak} DAYS</span>
              </div>
              <div className="py-3 px-1 text-center border-r border-white/10">
                <span className="block text-[9px] uppercase tracking-widest text-muted-foreground/60 mb-1">AVG SCORE</span>
                <span className="block text-xs font-bold text-foreground tracking-widest">{progress.averageScore == null ? "—" : progress.averageScore}</span>
              </div>
              <div className="py-3 px-1 text-center">
                <span className="block text-[9px] uppercase tracking-widest text-muted-foreground/60 mb-1">WEAKEST</span>
                <span className="block text-xs font-bold text-foreground tracking-widest">{progress.weakest ?? "—"}</span>
              </div>
            </div>

            {/* Hero Critique Cover */}
            {recentPhotos[0] ? (
            <div 
              className="relative aspect-[4/5] bg-neutral-900 border border-white/5 cursor-pointer overflow-hidden group"
              onClick={() => openRecord(recentPhotos[0].record)}
            >
              <ImageWithFallback 
                src={recentPhotos[0].url}
                alt="Latest critique"
                className="w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.02]"
              />
              <div className="absolute top-4 left-4 bg-black/75 border border-white/10 px-3 py-1 text-white font-mono text-xs uppercase tracking-widest">
                LATEST • {recentPhotos[0].genre}
              </div>
              
              <div className="absolute bottom-4 left-4 right-4 flex items-stretch">
                <div className="flex-1 bg-black/75 border-y border-l border-white/10 p-3 flex flex-col justify-center space-y-0.5 min-w-0">
                  <span className="font-mono text-[10px] text-white/90 tracking-widest uppercase">
                    {recentPhotos[0].exifLine ?? "No camera data"}
                  </span>
                  <span className="text-[11px] text-white/70 leading-relaxed whitespace-normal break-words">
                    "{recentPhotos[0].topFix}"
                  </span>
                </div>
                <div className="bg-white text-black font-bold text-2xl w-16 flex-shrink-0 flex items-center justify-center font-mono border-y border-r border-white/10">
                  {recentPhotos[0].score}
                </div>
              </div>
            </div>
            ) : (
              <div className="border border-white/10 p-6 space-y-2">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">First sitting</p>
                <p className="text-sm leading-relaxed text-foreground">Bring any photograph. A phone picture is enough. We'll start with what is already working, and you can tell me what you were hoping for.</p>
              </div>
            )}

            {/* Viewfinder Shutter Bar */}
            <div className="space-y-3">
              <button 
                className="w-full h-16 bg-white text-black font-semibold hover:bg-neutral-200 transition-all flex items-center justify-between px-5 uppercase tracking-wider text-xs"
                onClick={() => navigate('live-shoot')}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-5 h-5 rounded-full border-2 border-black flex items-center justify-center">
                    <div className="w-2.5 h-2.5 rounded-full bg-black" />
                  </div>
                  <span>Open Viewfinder</span>
                </div>
                <span className="font-mono text-xs text-black/50">LAUNCH CAMERA</span>
              </button>
              
              <div className="grid grid-cols-2 gap-3">
                <button 
                  className="h-14 border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] transition-all flex flex-col justify-center px-4 space-y-0.5 text-left"
                  onClick={handleUploadClick}
                >
                  <span className="text-xs font-bold uppercase tracking-wider text-white">Import File</span>
                  <span className="text-xs text-muted-foreground uppercase tracking-widest">EXIF Critique</span>
                </button>
                <button 
                  className="h-14 border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] transition-all flex flex-col justify-center px-4 space-y-0.5 text-left"
                  onClick={() => navigate('live-session')}
                >
                  <span className="text-xs font-bold uppercase tracking-wider text-white">Continuous Session</span>
                  <span className="text-xs text-muted-foreground uppercase tracking-widest">Multi-Capture</span>
                </button>
              </div>
            </div>

            {/* Learning Shortcut */}
            <button 
              className="w-full p-4 bg-white/[0.02] border border-white/5 flex items-center space-x-3 active:scale-[0.99] transition-all hover:bg-white/[0.04]"
              onClick={() => navigate('learning-journey')}
            >
              <div className="w-9 h-9 bg-foreground text-background flex items-center justify-center flex-shrink-0">
                <Award className="h-4 w-4" />
              </div>
              <div className="flex-1 text-left">
                <h4 className="text-xs font-semibold tracking-wider uppercase text-foreground">Learning Journey</h4>
                <p className="text-xs text-muted-foreground">23 lessons completed &middot; 1 badge earned</p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>

            {/* Recent Critiques Journal Feed */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Capture Journal</h2>
                <button className="text-xs uppercase tracking-wider text-white/70 hover:text-white" onClick={() => recentPhotos[0] && openRecord(recentPhotos[0].record)}>See Journal</button>
              </div>
              {recentPhotos.length <= 1 ? (
                <p className="text-xs text-muted-foreground">Each critique you keep will sit here, on this device.</p>
              ) : (
              <div className="grid grid-cols-2 gap-3">
                {recentPhotos.slice(1).map((photo) => (
                  <div 
                    key={photo.id} 
                    className="group/card relative border border-white/5 bg-white/[0.01] cursor-pointer hover:border-white/20 transition-all text-left"
                  >
                    <div 
                      className="absolute top-2 right-2 z-10 w-6 h-6 bg-black/60 hover:bg-black/90 text-white flex items-center justify-center border border-white/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCritique(photo.id).then(() => {
                          setHistory((prev) => prev.filter((item) => item.id !== photo.id));
                        });
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </div>
                    <div onClick={() => openRecord(photo.record)}>
                      <div className="aspect-[4/5] overflow-hidden bg-neutral-900">
                        <ImageWithFallback 
                          src={photo.url}
                          alt={`${photo.genre} Capture`}
                          className="w-full h-full object-cover hover:scale-105 transition-all duration-300"
                        />
                      </div>
                      <div className="p-3 space-y-1.5 font-mono">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white/40 uppercase tracking-widest text-[9px]">{photo.genre}</span>
                          <span className="text-white font-bold text-xs">{photo.score}</span>
                        </div>
                        <div className="h-[2px] bg-white/10 w-full relative">
                          <div className="absolute left-0 top-0 h-full bg-white" style={{ width: `${photo.score}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              )}
            </div>
          </div>
        );

      // ==================== HOME EMPTY ====================
      case 'home-empty':
        return (
          <div className="px-5 pt-2 pb-4 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">{getGreeting()}</p>
                <h1 className="bg-gradient-to-r from-[#2962FF] to-[#00C853] bg-clip-text text-transparent" style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  Welcome
                </h1>
              </div>
              <div className="flex items-center space-x-1">
                <ThemeToggle />
                <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('settings')}>
                  <Settings className="h-4.5 w-4.5" />
                </Button>
              </div>
            </div>
            
            <Button 
              className="w-full h-14 bg-gradient-to-r from-[#2962FF] to-[#2962FF]/80 shadow-lg shadow-primary/20 rounded-xl"
              onClick={handleUploadClick}
            >
              <Upload className="h-5 w-5 mr-2.5" />
              Upload a Photo
            </Button>
            
            <UploadBox onClick={handleUploadClick} />
            
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" className="h-11 rounded-xl border-primary/20" onClick={handleUploadClick}>
                <Camera className="h-4 w-4 mr-2" />
                Take Photo
              </Button>
              <Button variant="outline" className="h-11 rounded-xl border-accent/20" onClick={handleUploadClick}>
                Browse Files
              </Button>
            </div>
            
            <EmptyState
              icon="📷"
              title="No photos yet"
              description="Bring a photograph you've been unsure about. I'll tell you what is already working, and one thing to try next."
              actionLabel="Upload Photo"
              onAction={handleUploadClick}
            />
          </div>
        );

      case 'upload-error':
        return (
          <div className="px-5 pt-2 pb-4">
            <div className="flex items-center space-x-3 mb-6">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('home')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Upload Photo</h2>
            </div>
            <ErrorState
              title="Couldn't upload this photo"
              description={analysisError || "The file might be too large or in an unsupported format. Try a JPEG, PNG, or WebP."}
              actionLabel="Try Again"
              onRetry={handleUploadClick}
              onCancel={() => navigate('home')}
            />
          </div>
        );

      case 'intent':
        return (
          <IntentStep
            mode={profile.introSeen || history.length > 0 ? "quick" : "intro"}
            photoUrl={currentPhoto}
            intentChips={intentChips}
            intentNote={intentNote}
            experienceLevel={profile.experienceLevel}
            loves={profile.loves}
            improve={profile.improve}
            hasGps={Boolean(pendingShot.current?.gps)}
            shareLocation={shareLocation}
            onIntentChips={setIntentChips}
            onIntentNote={setIntentNote}
            onExperience={(level: ExperienceLevel) => setProfile((prev: PhotographerProfile) => ({ ...prev, experienceLevel: level }))}
            onLoves={(loves: string[]) => setProfile((prev: PhotographerProfile) => ({ ...prev, loves }))}
            onImprove={(improve: string[]) => setProfile((prev: PhotographerProfile) => ({ ...prev, improve }))}
            onShareLocation={setShareLocation}
            onContinue={() => beginCritique(composeIntent(intentChips, intentNote), profile)}
            onSkipQuestions={() => beginCritique(null, { ...profile, loves: [], lovesNote: "", improve: [], improveNote: "" })}
            onBack={() => navigate('home')}
          />
        );

      // ==================== LOADING ====================
      case 'loading':
        return (
          <div className="px-5 pt-2 pb-4 flex flex-col justify-center min-h-[700px]">
            <div className="text-center space-y-6">
              <div className="w-40 h-52 bg-muted/50 rounded-2xl mx-auto flex items-center justify-center overflow-hidden relative">
                <ImageWithFallback
                  src={currentPhoto}
                  alt="Looking at your photograph"
                  className="w-full h-full object-cover opacity-60"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-primary/20 via-transparent to-transparent animate-pulse" />
              </div>
              
              <div className="space-y-1.5">
                <h2 className="font-semibold" style={{ fontSize: '1.25rem' }}>Looking with you</h2>
                <p className="text-sm text-muted-foreground">I'm reading the frame. This usually takes a few seconds.</p>
              </div>
              
              <AnalysisProgress
                progress={loadProgress}
                currentStep={loadLabel}
                steps={[
                  { name: 'Photograph', status: loadProgress >= 30 ? 'complete' : 'in-progress' },
                  { name: 'Camera data', status: loadProgress >= 45 ? 'complete' : loadProgress >= 30 ? 'in-progress' : 'pending' },
                  { name: 'Critique', status: loadProgress >= 100 ? 'complete' : loadProgress >= 45 ? 'in-progress' : 'pending' },
                  { name: 'Score check', status: loadProgress >= 100 ? 'complete' : 'pending' }
                ]}
              />
            </div>
          </div>
        );

      case 'loading-error':
        return (
          <div className="px-5 pt-2 pb-4 flex flex-col justify-center min-h-[700px]">
            <ErrorState
              title="I couldn't finish looking"
              description={analysisError || "Something went wrong before a score could be trusted. Nothing was invented in its place."}
              actionLabel="Try again"
              onRetry={() => beginCritique(composeIntent(intentChips, intentNote), profile)}
              onCancel={() => navigate('home')}
              variant="destructive"
            />
          </div>
        );

      // ==================== RESULTS ====================
      case 'result-a':
        if (!analysisResult) {
          return (
            <div className="px-5 pt-8">
              <ErrorState title="No critique yet" description="Bring a photograph and I'll look at it with you. Nothing is scored until that look succeeds." actionLabel="Upload a photo" onRetry={handleUploadClick} onCancel={() => navigate('home')} />
            </div>
          );
        }
        return (
          <div className="pb-4">
            {/* Hero image with overlay header */}
            <div className="relative w-full h-64">
              <ImageWithFallback 
                src={currentPhoto}
                alt="Portrait to critique"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/60" />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none bg-black/30 backdrop-blur-sm text-white" onClick={() => navigate('home')}>
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none bg-black/30 backdrop-blur-sm text-white" onClick={() => navigate('share-community')}>
                  <Share className="h-4 w-4" />
                </Button>
              </div>
              {/* Genre badge on image */}
              <div className="absolute bottom-3 left-4 flex items-center space-x-2">
                <GenreChip label={selectedGenres[0] || "Portrait"} confidence={analysisResult?.genreConfidence ?? undefined} />
                <GenreBadge genre={selectedGenres[0] || "Portrait"} size="sm" showModule />
              </div>
            </div>
            
            <div className="px-5 mt-4 space-y-5 relative z-10">
              <CritiqueLead
                opening={analysisResult!.opening}
                intentReflection={analysisResult!.intentReflection}
                scene={analysisResult!.scene}
              />
              {/* Score Bar Chart */}
              <div className="flex justify-center p-3 bg-muted/10 border border-white/5">
                <CritiqueBarChart 
                  scores={analysisResult!.scores}
                  overallScore={analysisResult!.overallScore}
                  className="w-full"
                />
              </div>
              
              {/* Pillar Scores */}
              <div className="grid grid-cols-2 gap-2.5">
                <ScoreCard score={analysisResult!.scores.framing} title="Framing" />
                <ScoreCard score={analysisResult!.scores.composition} title="Composition" />
                <ScoreCard score={analysisResult!.scores.lighting} title="Lighting" />
                <ScoreCard score={analysisResult!.scores.exposure} title="Exposure" />
              </div>
              
              <GenreModuleCard
                genre={selectedGenres[0] || "Portrait"}
                metrics={analysisResult ? analysisResult.genreMetrics : []}
                contextualAdvice={analysisResult ? analysisResult.genreAdvice : ''}
              />
              
              {(() => {
                const scores = analysisResult!.scores;
                let weakestPillar: 'Framing' | 'Composition' | 'Lighting' | 'Exposure' = 'Lighting';
                let minScore = scores.lighting;
                if (scores.framing < minScore) { weakestPillar = 'Framing'; minScore = scores.framing; }
                if (scores.composition < minScore) { weakestPillar = 'Composition'; minScore = scores.composition; }
                if (scores.exposure < minScore) { weakestPillar = 'Exposure'; minScore = scores.exposure; }

                const advice = analysisResult?.topFix || "Look again at the part of the frame that isn't helping.";

                return (
                  <AdaptiveFeedback
                    weakestArea={weakestPillar}
                    currentScore={minScore}
                    targetScore={85}
                    personalizedTip={advice}
                  />
                );
              })()}
              
              <div className="space-y-2.5">
                <Button 
                  variant="leicaSolid"
                  className="w-full h-12 uppercase tracking-widest text-xs font-semibold" 
                  onClick={() => navigate('overlays-a')}
                >
                  <Grid3X3 className="h-4 w-4 mr-2" />
                  Show Visual Overlays
                </Button>
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="leica" className="h-11 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('details-a')}>
                    Details
                  </Button>
                  <Button variant="leica" className="h-11 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('share-community')}>
                    <Users className="h-3.5 w-3.5 mr-1" />
                    Share
                  </Button>
                  <Button variant="leica" className="h-11 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('export')}>
                    Export
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );

      case 'result-b':
        if (!analysisResult) {
          return (
            <div className="px-5 pt-8">
              <ErrorState title="No critique yet" description="Bring a photograph and I'll look at it with you. Nothing is scored until that look succeeds." actionLabel="Upload a photo" onRetry={handleUploadClick} onCancel={() => navigate('home')} />
            </div>
          );
        }
        return (
          <div className="pb-4">
            <div className="relative w-full h-64">
              <ImageWithFallback 
                src={currentPhoto}
                alt="Portrait to critique"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/60" />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none bg-black/30 backdrop-blur-sm text-white" onClick={() => navigate('home')}>
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none bg-black/30 backdrop-blur-sm text-white" onClick={() => navigate('share-community')}>
                  <Share className="h-4 w-4" />
                </Button>
              </div>
              {/* Genre badge on image */}
              <div className="absolute bottom-3 left-4 flex items-center space-x-2">
                <GenreChip label={selectedGenres[0] || "Portrait"} confidence={analysisResult?.genreConfidence ?? undefined} />
                <GenreBadge genre={selectedGenres[0] || "Portrait"} size="sm" showModule />
              </div>
            </div>
            
            <div className="px-5 mt-4 space-y-5 relative z-10">
              <CritiqueLead
                opening={analysisResult!.opening}
                intentReflection={analysisResult!.intentReflection}
                scene={analysisResult!.scene}
              />
              {/* Score Bar Chart */}
              <div className="flex justify-center p-3 bg-muted/10 border border-white/5">
                <CritiqueBarChart 
                  scores={analysisResult!.scores}
                  overallScore={analysisResult!.overallScore}
                  className="w-full"
                />
              </div>
              
              <div className="grid grid-cols-2 gap-2.5">
                <ScoreCard score={analysisResult!.scores.framing} title="Framing" />
                <ScoreCard score={analysisResult!.scores.composition} title="Composition" />
                <ScoreCard score={analysisResult!.scores.lighting} title="Lighting" />
                <ScoreCard score={analysisResult!.scores.exposure} title="Exposure" />
              </div>
              
              <GenreModuleCard
                genre={selectedGenres[0] || "Portrait"}
                metrics={analysisResult ? analysisResult.genreMetrics : []}
                contextualAdvice={analysisResult ? analysisResult.genreAdvice : ''}
              />
              
              {(() => {
                const scores = analysisResult!.scores;
                let weakestPillar: 'Framing' | 'Composition' | 'Lighting' | 'Exposure' = 'Lighting';
                let minScore = scores.lighting;
                if (scores.framing < minScore) { weakestPillar = 'Framing'; minScore = scores.framing; }
                if (scores.composition < minScore) { weakestPillar = 'Composition'; minScore = scores.composition; }
                if (scores.exposure < minScore) { weakestPillar = 'Exposure'; minScore = scores.exposure; }

                const advice = analysisResult?.topFix || "Look again at the part of the frame that isn't helping.";

                return (
                  <AdaptiveFeedback
                    weakestArea={weakestPillar}
                    currentScore={minScore}
                    targetScore={85}
                    personalizedTip={advice}
                  />
                );
              })()}
              
              <div className="space-y-2.5">
                <Button 
                  variant="leicaSolid"
                  className="w-full h-12 uppercase tracking-widest text-xs font-semibold" 
                  onClick={() => navigate('overlays-a')}
                >
                  Show Visual Overlays
                </Button>
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="leica" className="h-11 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('details-a')}>
                    Details
                  </Button>
                  <Button variant="leica" className="h-11 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('share-community')}>
                    <Users className="h-3.5 w-3.5 mr-1" />
                    Share
                  </Button>
                  <Button variant="leica" className="h-11 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('export')}>
                    Export
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );

      // ==================== DETAILS ====================
      case 'details-a':
        if (!analysisResult) {
          return (
            <div className="px-5 pt-8">
              <ErrorState title="No critique yet" description="Bring a photograph and I'll look at it with you. Nothing is scored until that look succeeds." actionLabel="Upload a photo" onRetry={handleUploadClick} onCancel={() => navigate('home')} />
            </div>
          );
        }
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('result-a')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Detailed Critique</h2>
            </div>
            
            <div className="w-full h-28 bg-muted/50 rounded-2xl overflow-hidden">
              <ImageWithFallback src={currentPhoto} alt="" className="w-full h-full object-cover opacity-80" />
            </div>
            
            <Tabs value={activeDetailTab} onValueChange={setActiveDetailTab} className="w-full">
              <TabsList className="grid w-full grid-cols-4 h-10 rounded-xl bg-muted/50">
                <TabsTrigger value="works" className="text-xs rounded-lg">Works</TabsTrigger>
                <TabsTrigger value="improve" className="text-xs rounded-lg">Improve</TabsTrigger>
                <TabsTrigger value="reshoot" className="text-xs rounded-lg">Reshoot</TabsTrigger>
                <TabsTrigger value="exif" className="text-xs rounded-lg">EXIF</TabsTrigger>
              </TabsList>
              
              <TabsContent value="works" className="space-y-3 mt-4">
                {analysisResult ? (
                  analysisResult.works.map((item, index) => (
                    <CritiqueCard
                      key={index}
                      title={item.title}
                      content={item.content}
                      icon={<CheckCircle className="h-5 w-5 text-[#00C853]" />}
                    />
                  ))
                ) : (
                  <>
                    <CritiqueCard
                      title="Strong Subject Focus"
                      content="The shallow depth of field effectively isolates your subject from the background, creating a professional portrait look."
                      icon={<CheckCircle className="h-5 w-5 text-[#00C853]" />}
                    />
                    <CritiqueCard
                      title="Good Eye Contact"
                      content="The subject's direct gaze creates an immediate connection with the viewer, essential for compelling portraits."
                      icon={<CheckCircle className="h-5 w-5 text-[#00C853]" />}
                    />
                    {selectedGenres.includes('Portrait') && (
                      <CritiqueCard
                        title="Eye Sharpness (Portrait Module)"
                        content="Eyes are critically sharp at 92/100. This is essential for portrait photography."
                        icon={<CheckCircle className="h-5 w-5 text-primary" />}
                      />
                    )}
                  </>
                )}
              </TabsContent>
              
              <TabsContent value="improve" className="space-y-3 mt-4">
                {analysisResult ? (
                  analysisResult.improve.map((item, index) => (
                    <CritiqueCard
                      key={index}
                      title={item.title}
                      content={item.content}
                      icon={<Lightbulb className="h-5 w-5 text-[#FF6D00]" />}
                    />
                  ))
                ) : (
                  <>
                    <CritiqueCard
                      title="Lighting Direction"
                      content="Consider repositioning your subject to avoid harsh shadows under the eyes. Soft, even lighting would enhance the portrait."
                      icon={<Lightbulb className="h-5 w-5 text-[#FF6D00]" />}
                    />
                    {selectedGenres.includes('Portrait') && (
                      <CritiqueCard
                        title="Skin Tone Accuracy (Portrait Module)"
                        content="Skin tones are slightly warm at 78/100. Consider cooling the white balance in post."
                        icon={<Lightbulb className="h-5 w-5 text-[#FF6D00]" />}
                      />
                    )}
                    <CritiqueCard
                      title="Background Elements"
                      content="Some distracting elements compete for attention. Try to simplify or reposition for a cleaner composition."
                      icon={<Lightbulb className="h-5 w-5 text-[#FF6D00]" />}
                    />
                  </>
                )}
              </TabsContent>
              
              <TabsContent value="reshoot" className="space-y-3 mt-4">
                {analysisResult ? (
                  analysisResult.reshootSteps.map((step, index) => (
                    <CritiqueCard
                      key={index}
                      title={`${index + 1}. ${step.title}`}
                      content={step.detail}
                      icon={<Target className="h-5 w-5 text-primary" />}
                    />
                  ))
                ) : (
                  <>
                    <CritiqueCard
                      title="Golden Hour Timing"
                      content="Try shooting during golden hour for warmer, more flattering natural light that eliminates harsh shadows."
                      icon={<Target className="h-5 w-5 text-primary" />}
                    />
                    {selectedGenres.includes('Portrait') && (
                      <CritiqueCard
                        title="Portrait Distance (Portrait Module)"
                        content="Move closer for an intimate portrait or step back for environmental context."
                        icon={<Target className="h-5 w-5 text-accent" />}
                      />
                    )}
                    <CritiqueCard
                      title="Reflector Usage"
                      content="Use a white reflector to bounce light into shadow areas of the face for more even illumination."
                      icon={<Target className="h-5 w-5 text-primary" />}
                    />
                  </>
                )}
              </TabsContent>
              
              <TabsContent value="exif" className="space-y-3 mt-4">
                <Card className="p-4 space-y-3 bg-muted/30 border-none rounded-xl">
                  <h4 className="text-sm font-medium">Camera Settings</h4>
                  <div className="grid grid-cols-4 gap-3 text-center">
                    {[
                      { label: 'Aperture', value: currentEXIF.aperture },
                      { label: 'Shutter', value: currentEXIF.shutter },
                      { label: 'ISO', value: currentEXIF.iso },
                      { label: 'Focal', value: currentEXIF.focalLength }
                    ].map(item => (
                      <div key={item.label} className="space-y-1">
                        <div className="text-xs text-muted-foreground">{item.label}</div>
                        <div className="text-sm font-semibold">{item.value}</div>
                      </div>
                    ))}
                  </div>
                </Card>
                
                <EXIFInsightPanel
                  genre="Portrait"
                  currentSettings={currentEXIF}
                  currentPhoto={currentPhoto}
                  currentScore={84}
                />
              </TabsContent>
            </Tabs>
          </div>
        );

      case 'details-b':
        if (!analysisResult) {
          return (
            <div className="px-5 pt-8">
              <ErrorState title="No critique yet" description="Bring a photograph and I'll look at it with you. Nothing is scored until that look succeeds." actionLabel="Upload a photo" onRetry={handleUploadClick} onCancel={() => navigate('home')} />
            </div>
          );
        }
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('result-a')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Detailed Critique</h2>
            </div>
            
            <div className="w-full h-28 bg-muted/50 rounded-2xl overflow-hidden">
              <ImageWithFallback src={currentPhoto} alt="" className="w-full h-full object-cover opacity-80" />
            </div>
            
            <div className="space-y-4">
              <SegmentedTabs
                tabs={['What Works', 'Improve', 'Reshoot', 'EXIF']}
                activeTab={activeDetailTab === 'works' ? 'What Works' : 
                         activeDetailTab === 'improve' ? 'Improve' : 
                         activeDetailTab === 'reshoot' ? 'Reshoot' : 'EXIF'}
                onTabChange={(tab) => {
                  const tabMap: Record<string, string> = {
                    'What Works': 'works', 'Improve': 'improve', 'Reshoot': 'reshoot', 'EXIF': 'exif'
                  };
                  setActiveDetailTab(tabMap[tab]);
                }}
              />
              
              <div className="space-y-3">
                {activeDetailTab === 'works' && (
                  analysisResult ? (
                    analysisResult.works.map((item, index) => (
                      <CritiqueCard key={index} title={item.title} content={item.content} icon={<CheckCircle className="h-5 w-5 text-[#00C853]" />} />
                    ))
                  ) : (
                    <>
                      <CritiqueCard title="Strong Subject Focus" content="The shallow depth of field effectively isolates your subject." icon={<CheckCircle className="h-5 w-5 text-[#00C853]" />} />
                      <CritiqueCard title="Good Eye Contact" content="Direct gaze creates an immediate connection with the viewer." icon={<CheckCircle className="h-5 w-5 text-[#00C853]" />} />
                    </>
                  )
                )}
                {activeDetailTab === 'improve' && (
                  analysisResult ? (
                    analysisResult.improve.map((item, index) => (
                      <CritiqueCard key={index} title={item.title} content={item.content} icon={<Lightbulb className="h-5 w-5 text-[#FF6D00]" />} />
                    ))
                  ) : (
                    <>
                      <CritiqueCard title="Lighting Direction" content="Reposition to avoid harsh shadows. Soft, even lighting would enhance the portrait." icon={<Lightbulb className="h-5 w-5 text-[#FF6D00]" />} />
                      <CritiqueCard title="Background Elements" content="Simplify or reposition for a cleaner composition." icon={<Lightbulb className="h-5 w-5 text-[#FF6D00]" />} />
                    </>
                  )
                )}
                {activeDetailTab === 'reshoot' && (
                  analysisResult ? (
                    analysisResult.reshootSteps.map((step, index) => (
                      <CritiqueCard key={index} title={`${index + 1}. ${step.title}`} content={step.detail} icon={<Target className="h-5 w-5 text-primary" />} />
                    ))
                  ) : (
                    <>
                      <CritiqueCard title="Golden Hour Timing" content="Try golden hour for warmer, flattering natural light." icon={<Target className="h-5 w-5 text-primary" />} />
                      <CritiqueCard title="Reflector Usage" content="Use a white reflector to fill shadow areas." icon={<Target className="h-5 w-5 text-primary" />} />
                    </>
                  )
                )}
                {activeDetailTab === 'exif' && (
                  <>
                    <Card className="p-4 space-y-3 bg-muted/30 border-none rounded-xl">
                      <h4 className="text-sm font-medium">Camera Settings</h4>
                      <div className="grid grid-cols-4 gap-3 text-center">
                        {[
                          { label: 'Aperture', value: currentEXIF.aperture },
                          { label: 'Shutter', value: currentEXIF.shutter },
                          { label: 'ISO', value: currentEXIF.iso },
                          { label: 'Focal', value: currentEXIF.focalLength }
                        ].map(item => (
                          <div key={item.label} className="space-y-1">
                            <div className="text-xs text-muted-foreground">{item.label}</div>
                            <div className="text-sm font-semibold">{item.value}</div>
                          </div>
                        ))}
                      </div>
                    </Card>
                    <EXIFInsightPanel genre="Portrait" currentSettings={currentEXIF} currentPhoto={currentPhoto} currentScore={84} />
                  </>
                )}
              </div>
            </div>
          </div>
        );

      // ==================== OVERLAYS ====================
      case 'overlays-a':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('result-a')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Visual Overlays</h2>
            </div>
            
            <div className="w-full h-60 rounded-2xl relative overflow-hidden shadow-lg">
              <ImageWithFallback src={currentPhoto} alt="Portrait with overlays" className="w-full h-full object-cover" />
              
              {overlayStates.thirds && (
                <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="border border-primary/40 border-dashed" />
                  ))}
                </div>
              )}
              
              {overlayStates.horizon && (
                <div className="absolute inset-0 flex items-center pointer-events-none">
                  <div className="w-full h-0.5 bg-accent shadow-lg" />
                  {analysisResult?.horizonTiltDeg != null && (
                    <div className="absolute right-3 bg-accent text-white px-2 py-0.5 rounded text-xs font-medium">{analysisResult.horizonTiltDeg > 0 ? "+" : ""}{analysisResult.horizonTiltDeg.toFixed(1)}°</div>
                  )}
                </div>
              )}
              
              {overlayStates.crop && (
                <div className="absolute inset-5 border-2 border-dashed border-warning rounded-lg pointer-events-none">
                  <div className="absolute -top-5 left-0 bg-warning text-white px-2 py-0.5 rounded text-xs font-medium">Suggested Crop</div>
                  <div className="absolute -top-1 -left-1 w-2.5 h-2.5 bg-warning rounded-full" />
                  <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-warning rounded-full" />
                  <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 bg-warning rounded-full" />
                  <div className="absolute -bottom-1 -right-1 w-2.5 h-2.5 bg-warning rounded-full" />
                </div>
              )}
              
              {overlayStates.lines && (
                <>
                  <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <defs>
                      <marker id="arrow" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
                        <polygon points="0 0, 10 3.5, 0 7" fill="#2962FF" />
                      </marker>
                    </defs>
                    <line x1="10" y1="80" x2="50" y2="20" stroke="#2962FF" strokeWidth="0.5" strokeDasharray="2,1" markerEnd="url(#arrow)" />
                    <line x1="90" y1="85" x2="50" y2="20" stroke="#2962FF" strokeWidth="0.5" strokeDasharray="2,1" markerEnd="url(#arrow)" />
                  </svg>
                  <div className="absolute top-3 left-3 bg-primary text-white px-2 py-0.5 rounded text-xs font-medium">Leading Lines</div>
                </>
              )}
            </div>
            
            <div className="grid grid-cols-2 gap-2.5">
              <OverlayButton icon={<Grid3X3 className="h-5 w-5" />} label="Rule of Thirds" active={overlayStates.thirds} onClick={() => setOverlayStates(prev => ({ ...prev, thirds: !prev.thirds }))} />
              <OverlayButton icon={<div className="w-5 h-px bg-current rounded" />} label="Horizon Line" active={overlayStates.horizon} onClick={() => setOverlayStates(prev => ({ ...prev, horizon: !prev.horizon }))} />
              <OverlayButton icon={<div className="w-5 h-5 border-2 border-dashed border-current rounded" />} label="Crop Guide" active={overlayStates.crop} onClick={() => setOverlayStates(prev => ({ ...prev, crop: !prev.crop }))} />
              <OverlayButton icon={<Compass className="h-5 w-5" />} label="Leading Lines" active={overlayStates.lines} onClick={() => setOverlayStates(prev => ({ ...prev, lines: !prev.lines }))} />
            </div>
            
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="outline" className="h-11 rounded-xl" onClick={() => setOverlayStates({ thirds: false, horizon: false, crop: false, lines: false })}>
                Reset All
              </Button>
              <Button className="h-11 rounded-xl" onClick={() => navigate('learning')}>
                Learn More
              </Button>
            </div>
          </div>
        );

      case 'overlays-b':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('result-a')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Visual Overlays</h2>
            </div>
            
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <div className="w-full h-60 rounded-2xl relative overflow-hidden shadow-lg">
                  <ImageWithFallback src={currentPhoto} alt="Portrait with overlays" className="w-full h-full object-cover" />
                  {overlayStates.thirds && (
                    <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                      {Array.from({ length: 9 }).map((_, i) => (
                        <div key={i} className="border border-primary/40 border-dashed" />
                      ))}
                    </div>
                  )}
                  {overlayStates.horizon && (
                    <div className="absolute inset-0 flex items-center pointer-events-none">
                      <div className="w-full h-0.5 bg-accent shadow-lg" />
                    </div>
                  )}
                </div>
              </div>
              
              <SidePanelOverlays
                overlayStates={overlayStates}
                onOverlayChange={(overlay, value) => setOverlayStates(prev => ({ ...prev, [overlay]: value }))}
              />
            </div>
            
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="outline" className="h-11 rounded-xl" onClick={() => setOverlayStates({ thirds: false, horizon: false, crop: false, lines: false })}>
                Reset All
              </Button>
              <Button className="h-11 rounded-xl" onClick={() => navigate('learning')}>
                Learn More
              </Button>
            </div>
          </div>
        );

      // ==================== LEARNING ====================
      case 'learning':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('overlays-a')}>
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <h2 className="font-semibold">Learn Photography</h2>
              </div>
              <Button variant="outline" size="sm" className="h-8 rounded-lg text-xs" onClick={() => navigate('learning-journey')}>
                <Award className="h-3.5 w-3.5 mr-1" />
                Journey
              </Button>
            </div>
            
            <Card className="p-4 space-y-3 border-primary/10 shadow-sm">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 bg-primary/10 rounded-lg">
                  <BookOpen className="h-4 w-4 text-primary" />
                </div>
                <h3 className="text-sm font-semibold">Today's Micro-Lesson</h3>
              </div>
              <div className="aspect-video bg-muted/50 rounded-xl overflow-hidden">
                <ImageWithFallback 
                  src={currentPhoto}
                  alt="Rule of thirds"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-primary">Understanding the Rule of Thirds</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">Learn how to position key elements along grid lines for more dynamic compositions.</p>
                <div className="flex items-center justify-between">
                  <span className="text-xs bg-accent/15 text-accent px-2 py-0.5 rounded-full font-medium">5 min read</span>
                  <Button size="sm" className="h-7 text-xs bg-gradient-to-r from-primary to-accent rounded-lg">
                    Start Lesson
                  </Button>
                </div>
              </div>
            </Card>
            
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Lesson Library</h3>
              <div className="flex space-x-3 overflow-x-auto pb-1 -mx-1 px-1">
                {[
                  { title: 'Portrait Lighting', description: 'Master natural light', duration: '8 min' },
                  { title: 'Street Photography', description: 'Capture candid moments', duration: '12 min' },
                  { title: 'Landscape Basics', description: 'Epic outdoor shots', duration: '15 min' },
                  { title: 'Night Photography', description: 'Low light mastery', duration: '18 min' }
                ].map((lesson, i) => (
                  <LearningCard key={i} title={lesson.title} description={lesson.description} duration={lesson.duration} />
                ))}
              </div>
            </div>
            
            <Card className="p-4 space-y-3 bg-muted/30 border-none rounded-xl">
              <blockquote className="text-sm italic leading-relaxed">"The best camera is the one that's with you."</blockquote>
              <cite className="text-xs text-muted-foreground">— Chase Jarvis</cite>
            </Card>
            
            <Button className="w-full h-11 rounded-xl" onClick={() => navigate('practice')}>
              View Practice Plan
            </Button>
          </div>
        );

      case 'learning-empty':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('overlays-a')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Learn Photography</h2>
            </div>
            <EmptyState icon="📚" title="No lessons unlocked yet" description="Upload photos to reveal personalized practice tips." actionLabel="Upload Photo" onAction={() => navigate('home')} />
          </div>
        );

      // ==================== PRACTICE ====================
      case 'practice':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('learning')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Practice Plan</h2>
            </div>
            
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Weekly Drills</h3>
              <div className="space-y-2.5">
                <DrillCard title="Rule of Thirds Practice" description="Take 10 photos using rule of thirds" completed={true} />
                <DrillCard title="Golden Hour Portraits" description="Capture 5 portraits during golden hour" completed={true} />
                <DrillCard title="Leading Lines Challenge" description="Find and photograph 8 leading lines" completed={false} />
                <DrillCard title="Depth of Field Experiment" description="Same subject at f/1.4, f/2.8, f/5.6, f/11" completed={false} />
              </div>
            </div>
            
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Skill Progress</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { skill: 'Composition', score: 78, color: '#00C853' },
                  { skill: 'Lighting', score: 65, color: '#FF6D00' },
                  { skill: 'Framing', score: 82, color: '#2962FF' },
                  { skill: 'Exposure', score: 71, color: '#7C4DFF' }
                ].map((item) => (
                  <Card key={item.skill} className="p-4 text-center space-y-2 bg-muted/30 border-none rounded-xl">
                    <h4 className="text-xs text-muted-foreground uppercase tracking-wider">{item.skill}</h4>
                    <div className="tabular-nums" style={{ color: item.color, fontSize: '1.5rem', fontWeight: 700 }}>{item.score}</div>
                    <div className="w-full h-1.5 bg-muted rounded-full">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${item.score}%`, backgroundColor: item.color }} />
                    </div>
                  </Card>
                ))}
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="outline" className="h-11 rounded-xl" onClick={() => navigate('learning-journey')}>
                <Award className="h-4 w-4 mr-1.5" />
                Journey
              </Button>
              <Button className="h-11 rounded-xl">Start Practice</Button>
            </div>
          </div>
        );

      case 'practice-empty':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('learning')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Practice Plan</h2>
            </div>
            <EmptyState icon="🎯" title="Drills unlock after 3 critiques" description="Upload more photos to unlock personalized practice drills." actionLabel="Upload Photo" onAction={() => navigate('home')} />
          </div>
        );

      case 'missing-exif':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('result-a')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Camera Data</h2>
            </div>
            <ErrorState title="No camera data found" description="This photo doesn't contain EXIF metadata. Here are general tips instead." actionLabel="View General Tips" onRetry={() => navigate('details-a')} onCancel={() => navigate('result-a')} variant="default" />
          </div>
        );

      // ==================== EXPORT ====================
      case 'export':
        if (!analysisResult) {
          return (
            <div className="px-5 pt-8">
              <ErrorState title="No critique yet" description="Bring a photograph and I'll look at it with you. Nothing is scored until that look succeeds." actionLabel="Upload a photo" onRetry={handleUploadClick} onCancel={() => navigate('home')} />
            </div>
          );
        }
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('result-a')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Export Critique Card</h2>
            </div>
            
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Preview</h3>
              <div className="flex justify-center">
                <ExportCard
                  imageUrl={currentPhoto}
                  score={analysisResult!.overallScore}
                  genre={selectedGenres[0] || "Portrait"}
                  confidence={analysisResult?.genreConfidence ?? undefined}
                  scores={analysisResult!.scores}
                  exifData={{
                    aperture: displayExif(currentEXIF.aperture),
                    shutter: displayExif(currentEXIF.shutter),
                    iso: displayExif(currentEXIF.iso),
                    focalLength: displayExif(currentEXIF.focalLength),
                  }}
                  format="mobile"
                  works={analysisResult ? analysisResult.works : undefined}
                  improve={analysisResult ? analysisResult.improve : undefined}
                  reshoot={analysisResult ? analysisResult.reshoot : undefined}
                />
              </div>
            </div>
            
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Export Options</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <Button variant="outline" className="h-16 flex flex-col space-y-1 rounded-xl border-primary/15">
                  <div className="text-xl">📱</div>
                  <span className="text-xs">Social Media</span>
                  <span className="text-xs text-muted-foreground">1080x1350</span>
                </Button>
                <Button variant="outline" className="h-16 flex flex-col space-y-1 rounded-xl border-accent/15">
                  <div className="text-xl">🖨️</div>
                  <span className="text-xs">Print Ready</span>
                  <span className="text-xs text-muted-foreground">A4 Format</span>
                </Button>
              </div>
              <Button 
                className="w-full h-12 bg-gradient-to-r from-[#2962FF] to-[#00C853] shadow-lg rounded-xl" 
                onClick={() => {
                  const genreLabel = analysisResult?.detectedGenre || "Uncertain";
                  const scoreValue = analysisResult!.overallScore;
                  const exifAperture = displayExif(currentEXIF.aperture);
                  const exifShutter = displayExif(currentEXIF.shutter);
                  const exifISO = displayExif(currentEXIF.iso);
                  const exifFocal = displayExif(currentEXIF.focalLength);
                  const exifCamera = currentEXIF.camera ?? "Missing";
                  const exifLens = currentEXIF.lens ?? "Missing";

                  const pointText = (points: typeof analysisResult.works) =>
                    points.map((point) => `* **${point.title}**: ${point.observation} Why: ${point.why} Try: ${point.howToImprove}`).join("\n");
                  const worksText = pointText(analysisResult!.works);
                  const improveText = pointText(analysisResult!.improve);
                  const reshootText = analysisResult!.reshootSteps.map((step, index) => `${index + 1}. **${step.title}**: ${step.detail}`).join("\n");

                  const markdownContent = `# Blikra Critique Card\n\n* **Genre**: ${genreLabel}\n* **Overall Score**: ${scoreValue}/100\n* **Camera**: ${exifCamera}\n* **Lens**: ${exifLens}\n* **EXIF**: ${exifAperture} | ${exifShutter} | ${exifISO} | ${exifFocal}\n\n${analysisResult!.opening}\n\n## What works\n${worksText}\n\n## In the way\n${improveText}\n\n## Reshoot this\n${reshootText}\n\n## One thing for the next frame\n${analysisResult!.topFix}\n\n---\nWritten by Blikra\n`;

                  const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.setAttribute("href", url);
                  link.setAttribute("download", `blikra-critique-${Date.now()}.md`);
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                }}
              >
                Download Critique Card
              </Button>
            </div>
          </div>
        );

      case 'export-error':
        return (
          <div className="px-5 pt-2 pb-4">
            <div className="flex items-center space-x-3 mb-6">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('export')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Export Failed</h2>
            </div>
            <ErrorState title="Export failed" description="We couldn't generate your critique card. Please retry or try a different format." actionLabel="Try Again" onRetry={() => navigate('export')} onCancel={() => navigate('result-a')} variant="destructive" />
          </div>
        );

      // ==================== PROGRESS ====================
      case 'progress':
        if (history.length === 0) {
          return (
            <div className="px-5 pt-2 pb-4 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Your Progress</h2>
                <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('settings')}>
                  <Settings className="h-4 w-4" />
                </Button>
              </div>
              <EmptyState icon="📈" title="Nothing to chart yet" description="After a critique lands, your scores and the days you showed up will live here on this device." actionLabel="Upload a photo" onAction={handleUploadClick} />
            </div>
          );
        }
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Your Progress</h2>
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('settings')}>
                <Settings className="h-4 w-4" />
              </Button>
            </div>
            
            <UserProfile
              name={userProgressData.name}
              overallScore={progress.latestScore ?? 0}
              timelineData={userProgressData.timelineData}
            />
            
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Monthly Improvement</h3>
                <span className="text-xs text-muted-foreground">{new Date().toLocaleString("en-US", { month: "long", year: "numeric" })}</span>
              </div>
              
              <div className="space-y-2.5">
                <ProgressInsightCard pillar="Composition" improvement={userProgressData.pillarTrends.composition.improvement} timeframe="Recent critiques" currentScore={userProgressData.pillarTrends.composition.current} recommendation={userProgressData.weakestArea === "Composition" ? history[0]?.result.topFix : undefined} />
                <ProgressInsightCard pillar="Exposure" improvement={userProgressData.pillarTrends.exposure.improvement} timeframe="Recent critiques" currentScore={userProgressData.pillarTrends.exposure.current} recommendation={userProgressData.weakestArea === "Exposure" ? history[0]?.result.topFix : undefined} />
                <ProgressInsightCard pillar="Framing" improvement={userProgressData.pillarTrends.framing.improvement} timeframe="Recent critiques" currentScore={userProgressData.pillarTrends.framing.current} recommendation={userProgressData.weakestArea === "Framing" ? history[0]?.result.topFix : undefined} />
                <ProgressInsightCard pillar="Lighting" improvement={userProgressData.pillarTrends.lighting.improvement} timeframe="Recent critiques" currentScore={userProgressData.pillarTrends.lighting.current} recommendation={userProgressData.weakestArea === "Lighting" ? history[0]?.result.topFix : undefined} />
              </div>
            </div>
            
            <AdaptiveFeedback
              weakestArea={userProgressData.weakestArea}
              currentScore={userProgressData.pillarTrends[userProgressData.weakestArea.toLowerCase() as "framing" | "composition" | "lighting" | "exposure"].current}
              targetScore={85}
              personalizedTip={history[0]?.result.topFix || "Bring another photograph to see what changes."}
            />
            
            <div className="space-y-3">
              <h3 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Pillar Trends</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {Object.entries(userProgressData.pillarTrends).map(([pillar, data]) => (
                  <Card key={pillar} className="p-3 space-y-1.5 bg-muted/10 border border-white/5 rounded-none shadow-none">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">{pillar}</h4>
                    <MiniTimelineChart 
                      data={data.series}
                      pillar={pillar as any}
                    />
                  </Card>
                ))}
              </div>
            </div>
            
            <Button variant="leica" className="w-full h-11 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('practice')}>
              View Practice Plan
            </Button>
          </div>
        );

      // ==================== LIVE SHOOT ====================
      case 'live-shoot':
        return (
          <div className="w-full h-screen">
            <LiveShootMode
              onCapture={(imageData) => {
                const newCapture = {
                  id: Date.now().toString(),
                  imageUrl: imageData,
                  timestamp: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
                };
                setLiveSessionCaptures(prev => [newCapture, ...prev]);
                navigate('live-session');
              }}
              onClose={() => navigate('home')}
            />
          </div>
        );

      // ==================== LIVE SESSION ====================
      case 'live-session':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('home')}>
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <h2 className="font-semibold text-sm uppercase tracking-wider text-foreground">Live Session</h2>
              </div>
              <Button variant="leica" size="sm" className="h-8 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('live-shoot')}>
                <Camera className="h-3.5 w-3.5 mr-1" />
                New
              </Button>
            </div>
            
            {liveSessionCaptures.length === 0 ? (
              <EmptyState icon="📸" title="No live captures yet" description="Use Live Shoot mode to capture photos with real-time guidance." actionLabel="Start Live Shoot" onAction={() => navigate('live-shoot')} />
            ) : (
              <>
                <Card className="p-3 bg-muted/10 border border-white/5 rounded-none shadow-none">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-8 h-8 bg-foreground/10 rounded-none flex items-center justify-center">
                      <Camera className="h-4 w-4 text-foreground" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">Session Active</h3>
                      <p className="text-xs text-muted-foreground font-mono">{liveSessionCaptures.length} capture{liveSessionCaptures.length !== 1 ? 's' : ''} ready</p>
                    </div>
                  </div>
                </Card>
                
                <div className="space-y-3">
                  <h3 className="text-sm font-medium">Captured Photos</h3>
                  <div className="space-y-2.5">
                    {liveSessionCaptures.map((capture) => (
                      <LiveSessionCard
                        key={capture.id}
                        imageUrl={capture.imageUrl}
                        timestamp={capture.timestamp}
                        exposureHint={capture.exposureHint}
                        tilt={capture.tilt}
                        onAnalyze={() => {
                          const base64 = capture.imageUrl.split(",")[1] || "";
                          openIntent({
                            previewUrl: capture.imageUrl,
                            base64,
                            mimeType: "image/jpeg",
                            exif: emptyExif(),
                            gps: null,
                            capturedAt: null,
                          });
                        }}
                        onDelete={() => {
                          setLiveSessionCaptures(prev => prev.filter(c => c.id !== capture.id));
                        }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        );

      // ==================== COMMUNITY ====================
      case 'community':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Community</h2>
              <Button size="sm" className="h-8 rounded-lg text-xs bg-gradient-to-r from-primary to-accent" onClick={() => navigate('share-community')}>
                <Plus className="h-3.5 w-3.5 mr-1" />
                Share
              </Button>
            </div>

            <Card className="p-3 bg-gradient-to-r from-primary/8 to-accent/8 border-none rounded-xl">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 bg-primary/15 rounded-lg flex items-center justify-center">
                  <Users className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <h3 className="text-sm font-medium">Share & Learn Together</h3>
                  <p className="text-xs text-muted-foreground">Get feedback from photographers worldwide</p>
                </div>
              </div>
            </Card>

            <div className="space-y-3">
              <h3 className="text-sm font-medium">Recent Posts</h3>
              <div className="space-y-3">
                {communityPosts.map((post) => (
                  <CommunityPostCard
                    key={post.id}
                    {...post}
                    onViewDetails={() => {
                      setSelectedCommunityPost(post.id);
                      navigate('community-post');
                    }}
                    onComment={() => {
                      setSelectedCommunityPost(post.id);
                      navigate('community-post');
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        );

      // ==================== COMMUNITY POST ====================
      case 'community-post':
        const currentPost = communityPosts.find(p => p.id === selectedCommunityPost);
        const postFeedback = communityFeedback[selectedCommunityPost || ''] || [];
        if (!currentPost) return <div>Post not found</div>;

        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('community')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Community Feedback</h2>
            </div>

            <div className="relative w-full h-56 rounded-2xl overflow-hidden shadow-lg">
              <ImageWithFallback src={currentPost.imageUrl} alt={`${currentPost.genre} photo`} className="w-full h-full object-cover" />
              <div className="absolute bottom-2 right-2 bg-black/40 backdrop-blur-sm text-white/70 text-xs px-1.5 py-0.5 rounded">Blikra</div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 bg-gradient-to-br from-primary/20 to-accent/20 rounded-full flex items-center justify-center">
                  <span className="text-xs font-semibold">{currentPost.author.split(' ').map(n => n[0]).join('')}</span>
                </div>
                <div>
                  <h4 className="text-sm font-medium">{currentPost.author}</h4>
                  <p className="text-xs text-muted-foreground">{currentPost.timestamp}</p>
                </div>
              </div>
              <GenreBadge genre={currentPost.genre} />
            </div>

            <DualScoreMeter aiScore={currentPost.aiScore} communityScore={currentPost.communityScore} communityCount={postFeedback.length} />

            <Card className="p-3 space-y-2.5 bg-muted/30 border-none rounded-xl">
              <Label className="text-xs">Add Your Feedback</Label>
              <Textarea placeholder="Share constructive feedback..." maxLength={280} className="resize-none h-16 bg-background rounded-lg text-sm" />
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">Be respectful and constructive</span>
                <Button size="sm" className="h-7 text-xs rounded-lg bg-gradient-to-r from-primary to-accent">Post</Button>
              </div>
            </Card>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Feedback</h3>
                <span className="text-xs text-muted-foreground">{postFeedback.length} comments</span>
              </div>
              {postFeedback.length === 0 ? (
                <EmptyState icon="💬" title="No feedback yet" description="Be the first to share constructive feedback." actionLabel="Add Feedback" onAction={() => {}} />
              ) : (
                <div className="space-y-2.5">
                  {postFeedback.map((feedback) => (
                    <CommunityFeedbackCard
                      key={feedback.id}
                      {...feedback}
                      onUpvote={() => {
                        setCommunityFeedback(prev => ({
                          ...prev,
                          [selectedCommunityPost || '']: prev[selectedCommunityPost || ''].map(f =>
                            f.id === feedback.id
                              ? { ...f, upvotes: f.isUpvoted ? f.upvotes - 1 : f.upvotes + 1, isUpvoted: !f.isUpvoted }
                              : f
                          )
                        }));
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        );

      // ==================== SHARE ====================
      case 'share-community':
        return (
          <div className="px-5 pt-2 pb-4">
            <ShareToCommunityDialog
              imageUrl={currentPhoto}
              aiScore={84}
              genre="Portrait Photography"
              onShare={(options) => {
                navigate('community');
              }}
              onCancel={() => navigate('community')}
            />
          </div>
        );

      // ==================== LEARNING JOURNEY ====================
      case 'learning-journey':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm uppercase tracking-wider text-foreground">Learning Journey</h2>
              <Button variant="leica" size="sm" className="h-8 text-xs uppercase tracking-widest font-semibold" onClick={() => navigate('certification-path')}>
                <GraduationCap className="h-3.5 w-3.5 mr-1" />
                Certs
              </Button>
            </div>

            <Card className="p-3 bg-muted/10 border border-white/5 rounded-none shadow-none">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 bg-foreground/10 rounded-none flex items-center justify-center">
                  <BookOpen className="h-4 w-4 text-foreground" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">Personalized Path</h3>
                  <p className="text-xs text-muted-foreground">Lessons unlock based on your critiques</p>
                </div>
              </div>
            </Card>

            <ReflectionPromptCard
              originalPhoto={{
                imageUrl: currentPhoto || SAMPLE_PHOTO,
                score: 68,
                date: 'Sep 15, 2025',
                weaknesses: ['Lighting', 'Exposure']
              }}
              hasReshoot={false}
              onUploadReshoot={() => navigate('loading')}
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Your Badges</h3>
                <span className="text-xs text-muted-foreground font-mono">{badges.filter(b => b.earned).length} / {badges.length} earned</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {badges.map((badge, index) => (
                  <BadgeCard key={index} {...badge} />
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Available Lessons</h3>
                <span className="text-xs text-muted-foreground font-mono">{microLessons.filter(l => l.status === 'completed').length} / {microLessons.length}</span>
              </div>
              <div className="space-y-2.5">
                {microLessons.map((lesson) => (
                  <MicroLessonCard key={lesson.id} {...lesson} onStart={() => {}} />
                ))}
              </div>
            </div>

            <Card className="p-3 bg-muted/10 border border-white/5 rounded-none shadow-none">
              <p className="text-xs text-muted-foreground text-center leading-relaxed">Upload more photos to unlock personalized lessons based on your weaknesses</p>
            </Card>
          </div>
        );

      // ==================== CERTIFICATION ====================
      case 'certification-path':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('learning-journey')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold text-sm uppercase tracking-wider text-foreground">Certification Paths</h2>
            </div>

            <Card className="p-5 space-y-4 bg-muted/10 border border-white/5 rounded-none shadow-none">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-foreground text-background rounded-none flex items-center justify-center">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm uppercase tracking-wider text-foreground">Master Photographer</h3>
                  <p className="text-xs text-muted-foreground">Complete all certifications</p>
                </div>
              </div>
              
              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/5 font-mono">
                <div className="text-center">
                  <div className="text-xl font-bold text-foreground">35</div>
                  <div className="text-[9px] uppercase tracking-widest text-muted-foreground mt-0.5">Lessons</div>
                </div>
                <div className="text-center">
                  <div className="text-xl font-bold text-foreground">1</div>
                  <div className="text-[9px] uppercase tracking-widest text-muted-foreground mt-0.5">Badges</div>
                </div>
                <div className="text-center">
                  <div className="text-xl font-bold text-foreground">87</div>
                  <div className="text-[9px] uppercase tracking-widest text-muted-foreground mt-0.5">Avg Score</div>
                </div>
              </div>
            </Card>

            <div className="space-y-3">
              <h3 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Available Certifications</h3>
              <div className="space-y-2.5">
                {certifications.map((cert, index) => (
                  <CertificationPathCard
                    key={index}
                    certificationName={cert.name}
                    description={cert.description}
                    totalLessons={cert.totalLessons}
                    completedLessons={cert.completedLessons}
                    badgesRequired={cert.badgesRequired}
                    badgesEarned={cert.badgesEarned}
                    unlocked={cert.unlocked}
                    onDownloadCertificate={() => {}}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Certificate Preview</h3>
              <p className="text-xs text-muted-foreground">What your certificate looks like when unlocked</p>
              <CertificatePreview
                userName={userProgressData.name}
                certificationName="Photography Fundamentals"
                completionDate="October 25, 2025"
                lessonsCompleted={40}
                badgesEarned={4}
                overallScore={87}
                certificateId="PS-2025-AC-001234"
              />
            </div>

            <Button variant="leica" className="w-full h-11 text-xs uppercase tracking-wider font-semibold" onClick={() => navigate('learning-journey')}>
              Continue Learning
            </Button>
          </div>
        );

      // ==================== SETTINGS ====================
      case 'settings':
        return (
          <div className="px-5 pt-2 pb-4 space-y-5">
            <div className="flex items-center space-x-3">
              <Button variant="ghost" size="icon" className="w-9 h-9 rounded-none" onClick={() => navigate('home')}>
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <h2 className="font-semibold">Settings</h2>
            </div>
            
            <div className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-xs text-muted-foreground uppercase tracking-wider">How we talk</h3>
                <p className="text-xs text-muted-foreground">This changes the words, never the score.</p>
                <div className="grid grid-cols-3 gap-2">
                  {(["beginner", "intermediate", "advanced"] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => {
                        const next = { ...profile, experienceLevel: level };
                        setProfile(next);
                        saveProfile(next);
                      }}
                      className={`h-11 text-[10px] uppercase tracking-wider border ${profile.experienceLevel === level ? "bg-foreground text-background border-foreground" : "border-white/15"}`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs text-muted-foreground uppercase tracking-wider">Advanced · your own Gemini key</h3>
                <p className="text-xs text-muted-foreground">Optional. Blikra uses the server key when one is set. Add a key here only if you want critiques to use your own Google AI Studio quota.</p>
                <input 
                  type="password"
                  placeholder="Optional"
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    localStorage.setItem('blikra.gemini_api_key', e.target.value);
                  }}
                  className="w-full px-3.5 py-2 bg-muted/30 border border-border rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="space-y-3">
                <h3 className="text-xs text-muted-foreground uppercase tracking-wider">Analysis</h3>
                <SettingsToggle label="On-device preference" description="Saved on this device. The critique itself still runs through Blikra's server." checked={settingsStates.onDevice} onCheckedChange={(checked) => setSettingsStates(prev => ({ ...prev, onDevice: checked }))} />
              </div>
              
              <div className="space-y-3">
                <h3 className="text-xs text-muted-foreground uppercase tracking-wider">Data Consent</h3>
                <div className="space-y-2">
                  <SettingsToggle label="Share Analytics" description="Help improve Blikra with anonymous data" checked={settingsStates.analytics} onCheckedChange={(checked) => setSettingsStates(prev => ({ ...prev, analytics: checked }))} />
                  <SettingsToggle label="Photo Storage" description="Store photos for critique history" checked={settingsStates.photoStorage} onCheckedChange={(checked) => setSettingsStates(prev => ({ ...prev, photoStorage: checked }))} />
                </div>
              </div>
              
              <div className="space-y-3">
                <h3 className="text-xs text-muted-foreground uppercase tracking-wider">Export Defaults</h3>
                <div className="space-y-2">
                  <SettingsToggle label="Include Original Photo" description="Add original image to critique cards" checked={settingsStates.includeOriginal} onCheckedChange={(checked) => setSettingsStates(prev => ({ ...prev, includeOriginal: checked }))} />
                  <SettingsToggle label="Watermark Cards" description="Add Blikra branding to exports" checked={settingsStates.watermark} onCheckedChange={(checked) => setSettingsStates(prev => ({ ...prev, watermark: checked }))} />
                </div>
              </div>
              
              <div className="space-y-3">
                <h3 className="text-xs text-muted-foreground uppercase tracking-wider">Genre Expertise</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">Select photography genres to enable specialized analysis modules.</p>
                <GenreSelector
                  selectedGenres={selectedGenres}
                  onGenreToggle={(genre) => {
                    setSelectedGenres(prev => 
                      prev.includes(genre) ? prev.filter(g => g !== genre) : [...prev, genre]
                    );
                  }}
                />
              </div>

              <div className="space-y-3">
                <h3 className="text-xs text-muted-foreground uppercase tracking-wider">Theme</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button 
                    variant={theme === 'light' ? 'outline' : 'ghost'} 
                    className="h-11 justify-start rounded-xl w-full"
                    onClick={() => {
                      setTheme('light');
                      document.documentElement.classList.remove('dark');
                      localStorage.setItem('theme', 'light');
                      window.dispatchEvent(new Event('theme-change'));
                    }}
                  >
                    <div className="w-4 h-4 bg-white border border-border rounded-full mr-2.5" />
                    Light
                  </Button>
                  <Button 
                    variant={theme === 'dark' ? 'outline' : 'ghost'} 
                    className="h-11 justify-start rounded-xl w-full"
                    onClick={() => {
                      setTheme('dark');
                      document.documentElement.classList.add('dark');
                      localStorage.setItem('theme', 'dark');
                      window.dispatchEvent(new Event('theme-change'));
                    }}
                  >
                    <div className="w-4 h-4 bg-foreground rounded-full mr-2.5" />
                    Dark
                  </Button>
                </div>
              </div>
              
              <div className="space-y-3">
                <h3 className="text-xs text-muted-foreground uppercase tracking-wider">Accessibility</h3>
                <div className="space-y-2">
                  <SettingsToggle label="Large Text" description="Increase text size throughout the app" checked={settingsStates.largeText} onCheckedChange={(checked) => setSettingsStates(prev => ({ ...prev, largeText: checked }))} />
                  <SettingsToggle label="High Contrast" description="Enhance visual contrast" checked={settingsStates.highContrast} onCheckedChange={(checked) => setSettingsStates(prev => ({ ...prev, highContrast: checked }))} />
                  <SettingsToggle label="Reduce Motion" description="Minimize animations and transitions" checked={settingsStates.reduceMotion} onCheckedChange={(checked) => setSettingsStates(prev => ({ ...prev, reduceMotion: checked }))} />
                </div>
              </div>

              {/* App info footer */}
              <div className="text-center py-4 space-y-1">
                <p className="text-xs text-muted-foreground">Blikra</p>
                <p className="text-xs text-muted-foreground/60">AI-Powered Photography Coach</p>
              </div>
            </div>
          </div>
        );

      default:
        return <div>Screen not found</div>;
    }
  };

  const showStatusBar = !NO_STATUS_BAR_SCREENS.has(currentScreen);
  const showTabBar = TAB_BAR_SCREENS.has(currentScreen);

  return (
    <div className="w-full max-w-md mx-auto min-h-screen bg-background relative flex flex-col shadow-lg border-x border-border/10">
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        accept="image/*" 
        className="hidden" 
      />
      
      {/* Main Content */}
      <div 
        className={`flex-1 overflow-y-auto overflow-x-hidden transition-opacity duration-150 ${
          isTransitioning ? 'opacity-0' : 'opacity-100'
        }`}
        style={{ 
          scrollbarWidth: 'none',
          maxHeight: showTabBar ? 'calc(100vh - 64px)' : '100vh'
        }}
      >
        <GlossaryProvider entries={analysisResult?.glossary} beginner={profile.experienceLevel === 'beginner'}>{renderScreen()}</GlossaryProvider>
      </div>
      
      {/* Bottom Tab Bar */}
      {showTabBar && (
        <BottomTabBar
          activeTab={getActiveTab()}
          onTabChange={handleTabChange}
        />
      )}
    </div>
  );
}
