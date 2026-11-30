import {
  Archive, Bell, Book, Briefcase, Calendar, CircleHelp, Clock, File, FileText, Folder, Globe,
  Heart, House, IdCard, Image, Key, Mail, MapPin, Package, Receipt, Shield, Star, Tag, User,
  Users, Wrench,
  type LucideIcon,
} from 'lucide-react';

/** Req 24.7: one closed registry from `AppConfig` icon names to bundled icon components. */
export type IconComponent = LucideIcon;

const REGISTRY: Readonly<Record<string, IconComponent>> = Object.freeze({
  archive: Archive,
  bell: Bell,
  book: Book,
  briefcase: Briefcase,
  calendar: Calendar,
  clock: Clock,
  file: File,
  'file-text': FileText,
  folder: Folder,
  globe: Globe,
  heart: Heart,
  home: House,
  'id-card': IdCard,
  image: Image,
  key: Key,
  mail: Mail,
  'map-pin': MapPin,
  package: Package,
  receipt: Receipt,
  shield: Shield,
  star: Star,
  tag: Tag,
  user: User,
  users: Users,
  wrench: Wrench,
});

export const GENERIC_ICON: IconComponent = CircleHelp;

/** Known icon names, for tests and docs. */
export const ICON_NAMES: readonly string[] = Object.freeze(Object.keys(REGISTRY));

/** Returns the component for `name`, or the generic icon when the name is missing or unknown. */
export function resolveIcon(name: string | undefined): IconComponent {
  if (name === undefined || !Object.prototype.hasOwnProperty.call(REGISTRY, name)) return GENERIC_ICON;
  return REGISTRY[name] ?? GENERIC_ICON;
}
