// AI Studio options shown in the UI. Ids must match EDIT_OPTIONS / STADIUM_PROMPTS in
// functions/src/index.ts — the prompts themselves live only on the server.

import {
  Box,
  Dumbbell,
  Film,
  Footprints,
  Gamepad2,
  Glasses,
  HandFist,
  Heart,
  Landmark,
  Laugh,
  Moon,
  Palette,
  PartyPopper,
  Pointer,
  Shield,
  Smile,
  SmilePlus,
  Sparkles,
  Star,
  Sunset,
  Target,
  ThumbsUp,
  Trophy,
  Volleyball,
  Zap,
  type LucideIcon,
} from "lucide-react";

export type EditKind = "pose" | "emotion" | "style";

export interface StudioOption {
  id: string;
  label: string;
  icon: LucideIcon;
  premium: boolean;
}

export const POSE_OPTIONS: StudioOption[] = [
  { id: "celebrate", label: "Oslava gólu", icon: PartyPopper, premium: true },
  { id: "fist", label: "Vítězná pěst", icon: HandFist, premium: true },
  { id: "arms_crossed", label: "Založené ruce", icon: Dumbbell, premium: true },
  { id: "thumbs_up", label: "Palec nahoru", icon: ThumbsUp, premium: true },
  { id: "point", label: "Ukazuje na tebe", icon: Pointer, premium: true },
  { id: "heart", label: "Srdíčko", icon: Heart, premium: true },
  { id: "ball", label: "Míč v ruce", icon: Volleyball, premium: true },
  { id: "trophy", label: "S pohárem", icon: Trophy, premium: true },
  { id: "kick", label: "Kop do míče", icon: Footprints, premium: true },
];

export const EMOTION_OPTIONS: StudioOption[] = [
  { id: "smile", label: "Úsměv", icon: Smile, premium: true },
  { id: "focused", label: "Odhodlání", icon: Target, premium: true },
  { id: "joy", label: "Radost z gólu", icon: Laugh, premium: true },
  { id: "cool", label: "V pohodě", icon: Glasses, premium: true },
  { id: "wink", label: "Mrknutí", icon: SmilePlus, premium: true },
];

export const STYLE_OPTIONS: StudioOption[] = [
  { id: "fifa", label: "Herní karta", icon: Gamepad2, premium: false },
  { id: "panini", label: "Retro 90. léta", icon: Film, premium: false },
  { id: "comic", label: "Komiks", icon: Zap, premium: false },
  { id: "anime", label: "Anime", icon: Sparkles, premium: true },
  { id: "cartoon", label: "3D animák", icon: Box, premium: true },
  { id: "fantasy", label: "Malba", icon: Palette, premium: true },
  { id: "superhero", label: "Superhrdina", icon: Shield, premium: true },
];

export const STADIUM_OPTIONS: StudioOption[] = [
  { id: "night", label: "Noční zápas", icon: Moon, premium: true },
  { id: "sunset", label: "Západ slunce", icon: Sunset, premium: true },
  { id: "champions", label: "Liga mistrů", icon: Star, premium: true },
  { id: "empty", label: "Dramatický", icon: Landmark, premium: true },
];
