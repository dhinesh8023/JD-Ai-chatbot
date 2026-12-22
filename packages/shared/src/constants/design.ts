export const JD_AI_BRAND = {
  name: 'JD-AI',
  fullName: 'JD-AI — Personal AI Twin',
  ownerName: 'Dhinesh Jayavel',
  tagline: 'Intelligent Digital Identity & Interactive AI Twin',
  defaultPorts: {
    web: 5173,
    server: 5000,
  },
  palette: {
    deepBlack: '#07070B',
    charcoal: '#111119',
    surface: '#171723',
    deepPurple: '#5B21B6',
    neonMagenta: '#EC4899',
    warmGold: '#F59E0B',
  },
} as const;

export const PERSONALITY_MODES = [
  {
    id: 'auto',
    label: 'Automatic',
    description: 'Adapts tone automatically to personal or recruiter questions',
  },
  {
    id: 'personal',
    label: 'Personal',
    description: 'Friendly, conversational, supports Tamil & Thanglish',
  },
  {
    id: 'professional',
    label: 'Professional',
    description: 'Structured, recruiter-friendly career & project insights',
  },
] as const;

export const SUPPORTED_LANGUAGES = [
  { id: 'auto', label: 'Auto Detect' },
  { id: 'en', label: 'English' },
  { id: 'ta', label: 'Tamil' },
  { id: 'thanglish', label: 'Thanglish' },
  { id: 'hi', label: 'Hindi' },
] as const;
