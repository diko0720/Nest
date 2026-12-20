import React from 'react';
import {
  Armchair, AppWindow, Award, Baby, BadgeCheck, BadgePercent, BedDouble, Bike, Bitcoin, BookOpen, Brain, Briefcase, Building2,
  Bus, Calculator, Car, CarFront, CarTaxiFront, CircleHelp, CircleParking, Clapperboard, ClipboardCheck, Cloud, Coffee, Coins,
  CookingPot, CreditCard, Croissant, Droplets, Dumbbell, Film, Flower2, Fuel, Gamepad2, Gem, Gift, Glasses, GraduationCap,
  Hammer, Heart, HeartHandshake, HeartPulse, Home, Hospital, Hotel, KeyRound, Lamp, Landmark, Languages, Laptop, Map, Megaphone,
  MonitorSmartphone, Mountain, MoreHorizontal, Music, Newspaper, Package, Palette, PartyPopper, PawPrint, Percent, PiggyBank, Pill,
  Plane, Plug, PlugZap, Receipt, RefreshCw, RotateCcw, Scale, Scissors, Send, Server, Shirt, ShieldCheck, ShoppingBag, ShoppingCart,
  Smartphone, Sparkles, Stamp, Stethoscope, Tag, TestTube, Ticket, ToyBrick, TrainFront, TrendingUp, Tv, Users, UtensilsCrossed,
  Wallet, Wifi, Wine, Wrench, Zap, Cigarette, House, Utensils, ShoppingBasket, CircleDollarSign, Banknote, type LucideIcon,
} from 'lucide-react';

export const ICON_MAP: Record<string, LucideIcon> = {
  Armchair, AppWindow, Award, Baby, BadgeCheck, BadgePercent, BedDouble, Bike, Bitcoin, BookOpen, Brain, Briefcase, Building2,
  Bus, Calculator, Car, CarFront, CarTaxiFront, CircleHelp, CircleParking, Clapperboard, ClipboardCheck, Cloud, Coffee, Coins,
  CookingPot, CreditCard, Croissant, Droplets, Dumbbell, Film, Flower2, Fuel, Gamepad2, Gem, Gift, Glasses, GraduationCap,
  Hammer, Heart, HeartHandshake, HeartPulse, Home, Hospital, Hotel, KeyRound, Lamp, Landmark, Languages, Laptop, Map, Megaphone,
  MonitorSmartphone, Mountain, MoreHorizontal, Music, Newspaper, Package, Palette, PartyPopper, PawPrint, Percent, PiggyBank, Pill,
  Plane, Plug, PlugZap, Receipt, RefreshCw, RotateCcw, Scale, Scissors, Send, Server, Shirt, ShieldCheck, ShoppingBag, ShoppingCart,
  Smartphone, Sparkles, Stamp, Stethoscope, Tag, TestTube, Ticket, ToyBrick, TrainFront, TrendingUp, Tv, Users, UtensilsCrossed,
  Wallet, Wifi, Wine, Wrench, Zap, Cigarette, House, Utensils, ShoppingBasket, CircleDollarSign, Banknote,
};

export const ICON_NAMES = Object.keys(ICON_MAP);

export function CategoryIcon({ name, size = 19 }: { name: string; size?: number }) {
  const Icon = ICON_MAP[name] ?? Tag;
  return <Icon size={size} strokeWidth={2} />;
}
